-- Encaissement dans Sidi Bou : additions, paiements et recettes automatiques.
begin;
create table kitchen.payments (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  table_id bigint not null references kitchen.dining_tables,
  order_ids bigint[] not null,
  method text not null check (method in ('cash','card','promptpay')),
  total_satang bigint not null check (total_satang >= 0),
  received_satang bigint not null check (received_satang >= total_satang),
  terminal bytea not null references kitchen.preview_terminals(token_digest),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_reason text
);
create index payments_time on kitchen.payments(created_at);
alter table kitchen.payments enable row level security;
revoke all on kitchen.payments from public, anon, authenticated;

alter table kitchen.orders
  add column payment_id bigint references kitchen.payments,
  add column voided_at timestamptz,
  add column void_reason text;
create index orders_open on kitchen.orders(table_id) where payment_id is null and voided_at is null;
-- Les commandes d'essai antérieures ne sont pas des additions à encaisser. Elles restent consultables.
update kitchen.orders set voided_at=now(), void_reason='Avant mise en service de la caisse';

create function kitchen.order_view(o kitchen.orders) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',o.id,'table',o.table_id,'total',o.total_satang,'state',j.state,
    'time',j.ticket->>'created_at','note',coalesce(j.ticket->>'note',''),
    'lines',(select jsonb_agg(jsonb_build_object('item',c.value->>'item_id','quantity',l.value->'quantity',
        'unit',l.value->'unit_price_satang','options',coalesce(l.value->'options','[]'),'name_th',l.value->>'name_th') order by l.ordinality)
      from jsonb_array_elements(j.ticket->'lines') with ordinality l
      join jsonb_array_elements(o.cart) with ordinality c on c.ordinality=l.ordinality))
  from kitchen.print_jobs j where j.order_id=o.id;
$$;
revoke all on function kitchen.order_view(kitchen.orders) from public, anon, authenticated;

-- Réservé à la caisse jumelée et activée dans Manager.
create function public.cashier(p_terminal_token text, p_action text, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  till bytea := sha256(convert_to(p_terminal_token,'UTF8'));
  today date := (now() at time zone 'Asia/Bangkok')::date;
  pay kitchen.payments;
  ids bigint[];
  due bigint;
  n int;
  qr uuid;
  reason text := trim(coalesce(p_data->>'reason',''));
begin
  if length(p_terminal_token) is distinct from 72 or not exists(
    select from kitchen.preview_terminals where token_digest=till and enabled and can_print) then
    raise insufficient_privilege using message='Terminal unavailable';
  end if;
  if p_action='state' then
    return jsonb_build_object(
      'tables',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label) order by length(t.label),t.label)
        from kitchen.dining_tables t where t.active or exists(
          select from kitchen.orders o where o.table_id=t.id and o.payment_id is null and o.voided_at is null)),'[]'),
      'orders',coalesce((select jsonb_agg(kitchen.order_view(o) order by o.id) from kitchen.orders o
        where o.payment_id is null and o.voided_at is null),'[]'),
      'items',(select jsonb_object_agg(id,jsonb_build_object('price',price_satang/100,'available',available)) from kitchen.items),
      'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'table',t.label,'method',p.method,'total',p.total_satang,
          'received',p.received_satang,'time',p.created_at,'cancelled',p.cancelled_at is not null,
          'orders',(select jsonb_agg(kitchen.order_view(o) order by o.id) from kitchen.orders o where o.id=any(p.order_ids))) order by p.id desc)
        from kitchen.payments p join kitchen.dining_tables t on t.id=p.table_id
        where p.created_at >= today::timestamp at time zone 'Asia/Bangkok'),'[]'));
  elsif p_action='order' then
    select qr_token into qr from kitchen.dining_tables where id=(p_data->>'table')::bigint and active;
    if not found then raise exception 'table closed'; end if;
    return jsonb_build_object('order',public.place_custom_order(qr,(p_data->>'request')::uuid,p_data->'cart',p_data->>'note'));
  elsif p_action='pay' then
    -- Une addition à la fois : une répétition réseau retrouve le même paiement.
    perform pg_advisory_xact_lock(36172256);
    select * into pay from kitchen.payments where request_id=(p_data->>'request')::uuid;
    if found then
      if pay.table_id<>(p_data->>'table')::bigint or pay.total_satang<>(p_data->>'total')::bigint
        or pay.method<>(p_data->>'method') then raise exception 'different request'; end if;
      return jsonb_build_object('payment',pay.id);
    end if;
    select array_agg(distinct v::bigint) into ids from jsonb_array_elements_text(p_data->'orders') v;
    if ids is null then raise exception 'bill changed'; end if;
    perform 1 from kitchen.orders where id=any(ids) order by id for update;
    select count(*),sum(total_satang) into n,due from kitchen.orders
      where id=any(ids) and table_id=(p_data->>'table')::bigint and payment_id is null and voided_at is null;
    if n<>cardinality(ids) or due is distinct from (p_data->>'total')::bigint then raise exception 'bill changed'; end if;
    insert into kitchen.payments(request_id,table_id,order_ids,method,total_satang,received_satang,terminal)
      values((p_data->>'request')::uuid,(p_data->>'table')::bigint,ids,p_data->>'method',due,
        case when p_data->>'method'='cash' then (p_data->>'received')::bigint else due end,till) returning * into pay;
    update kitchen.orders set payment_id=pay.id where id=any(ids);
    return jsonb_build_object('payment',pay.id);
  elsif p_action='void' then
    if length(reason) not between 2 and 90 then raise exception 'reason required'; end if;
    update kitchen.orders set voided_at=now(),void_reason=reason
      where id=(p_data->>'order')::bigint and payment_id is null and voided_at is null;
    if not found then raise exception 'bill changed'; end if;
    update kitchen.print_jobs set state='dismissed',updated_at=now() where order_id=(p_data->>'order')::bigint and state='pending';
    return '{}';
  elsif p_action='cancel' then
    if length(reason) not between 2 and 90 then raise exception 'reason required'; end if;
    perform pg_advisory_xact_lock(36172256);
    update kitchen.payments set cancelled_at=now(),cancel_reason=reason
      where id=(p_data->>'payment')::bigint and cancelled_at is null
        and (created_at at time zone 'Asia/Bangkok')::date=today returning * into pay;
    if not found then raise exception 'bill changed'; end if;
    update kitchen.orders set payment_id=null where payment_id=pay.id;
    return '{}';
  end if;
  raise exception 'Unknown action';
end;
$$;
revoke all on function public.cashier(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.cashier(text,text,jsonb) to anon;

-- sales = saisie manuelle (GPOS ou autre) + paiements Sidi Bou. manual garde la saisie seule.
create or replace function public.manager_dashboard(p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_day is null or not isfinite(p_day) or p_day>(now() at time zone 'Asia/Bangkok')::date then raise exception 'Invalid date'; end if;
  return jsonb_build_object(
    'profile',(select jsonb_build_object('name',name,'target',target) from management.profile),
    'days',coalesce((
      with paid as (
        select (created_at at time zone 'Asia/Bangkok')::date as day,sum(total_satang)::bigint as amount
        from kitchen.payments where cancelled_at is null
          and created_at >= (p_day-30)::timestamp at time zone 'Asia/Bangkok'
          and created_at < (p_day+1)::timestamp at time zone 'Asia/Bangkok' group by 1
      ), entered as (select * from management.days where business_day between p_day-30 and p_day)
      select jsonb_agg(
        coalesce(to_jsonb(d)-'updated_by','{"guests":null,"supplies":0,"wages":0,"bills":0,"other":0,"revision":0,"expenses":[]}')
        || jsonb_build_object('business_day',coalesce(d.business_day,p.day),'manual',coalesce(d.sales,0),'paid',coalesce(p.amount,0),
          'sales',coalesce(d.sales,0)+coalesce(p.amount,0),'balance',coalesce(d.balance,0)+coalesce(p.amount,0))
        order by coalesce(d.business_day,p.day))
      from entered d full join paid p on p.day=d.business_day),'[]'),
    'payments',(select jsonb_build_object('cash',coalesce(sum(total_satang) filter(where method='cash'),0),
        'card',coalesce(sum(total_satang) filter(where method='card'),0),
        'promptpay',coalesce(sum(total_satang) filter(where method='promptpay'),0),'count',count(*))
      from kitchen.payments where cancelled_at is null and (created_at at time zone 'Asia/Bangkok')::date=p_day),
    'corrections',(select coalesce(jsonb_agg(x order by x->>'time'),'[]') from (
        select jsonb_build_object('kind','payment','id',id,'total',total_satang,'reason',cancel_reason,'time',cancelled_at) x
          from kitchen.payments where (cancelled_at at time zone 'Asia/Bangkok')::date=p_day
        union all select jsonb_build_object('kind','order','id',id,'total',total_satang,'reason',void_reason,'time',voided_at)
          from kitchen.orders where (voided_at at time zone 'Asia/Bangkok')::date=p_day
            and void_reason<>'Avant mise en service de la caisse') y),
    'orders',coalesce((select jsonb_agg(jsonb_build_object(
        'id',j.order_id,'state',j.state,'table',j.ticket->>'table','time',j.ticket->>'created_at',
        'paid',o.payment_id is not null,'voided',o.voided_at is not null,
        'note',j.ticket->>'note','lines',j.ticket->'lines','total',o.total_satang) order by j.order_id desc)
        from kitchen.print_jobs j join kitchen.orders o on o.id=j.order_id
        where ((j.ticket->>'created_at')::timestamptz at time zone 'Asia/Bangkok')::date=p_day),'[]'),
    'items',(select jsonb_object_agg(id,jsonb_build_object('price',price_satang/100,'available',available)) from kitchen.items)
  );
end; $$;
commit;
