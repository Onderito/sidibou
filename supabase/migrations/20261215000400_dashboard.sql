begin;
-- Un seul restaurant. Les lignes détaillent les totaux de catégories déjà saisis.
alter table management.days add column expenses jsonb not null default '[]';
create table management.profile (
  singleton boolean primary key default true check(singleton),
  name text not null check(length(trim(name)) between 1 and 55),
  target bigint not null check(target between 0 and 999999999)
);
alter table management.profile enable row level security;
revoke all on management.profile from public,anon,authenticated;
insert into management.profile(name,target) values('Sidi Bou',0);

-- Les justificatifs restent dans Storage, jamais dans le JSON du journal.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('sidi-bou-receipts','sidi-bou-receipts',false,524288,array['image/jpeg']);

create function public.manager_receipts_allowed() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from management.managers where user_id=auth.uid());
$$;
revoke all on function public.manager_receipts_allowed() from public,anon,authenticated;
grant execute on function public.manager_receipts_allowed() to authenticated;
create policy manager_receipt_read on storage.objects for select to authenticated
  using (bucket_id='sidi-bou-receipts' and (select public.manager_receipts_allowed()));
create policy manager_receipt_insert on storage.objects for insert to authenticated
  with check (bucket_id='sidi-bou-receipts' and (select public.manager_receipts_allowed())
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$');

create function public.manager_dashboard(p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_day is null or not isfinite(p_day) or p_day>(now() at time zone 'Asia/Bangkok')::date then raise exception 'Invalid date'; end if;
  return jsonb_build_object(
    'profile',(select jsonb_build_object('name',name,'target',target) from management.profile),
    'days',coalesce((select jsonb_agg(to_jsonb(d)-'updated_by' order by business_day)
        from management.days d where business_day between p_day-30 and p_day),'[]'),
    'orders',coalesce((select jsonb_agg(jsonb_build_object(
        'id',j.order_id,'state',j.state,'table',j.ticket->>'table','time',j.ticket->>'created_at',
        'note',j.ticket->>'note','lines',j.ticket->'lines','total',o.total_satang) order by j.order_id desc)
        from kitchen.print_jobs j join kitchen.orders o on o.id=j.order_id
        where ((j.ticket->>'created_at')::timestamptz at time zone 'Asia/Bangkok')::date=p_day),'[]'),
    'items',(select jsonb_object_agg(id,jsonb_build_object('price',price_satang/100,'available',available)) from kitchen.items)
  );
end; $$;

create function public.manager_save(p_day date, p_values jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  lines jsonb := p_values->'expenses';
  entry jsonb;
  category text;
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines)>100 then raise exception 'Invalid expenses'; end if;
  for entry in select value from jsonb_array_elements(lines) loop
    if coalesce(entry->>'category','') not in ('supplies','wages','bills','other')
      or coalesce(entry->>'amount','') !~ '^[1-9][0-9]{0,8}$'
      or length(trim(coalesce(entry->>'supplier',''))) not between 1 and 90
      or length(coalesce(entry->>'invoice',''))>80
      or jsonb_typeof(entry->'supplier') is distinct from 'string'
      or jsonb_typeof(entry->'invoice') is distinct from 'string'
      or jsonb_typeof(entry->'amount') is distinct from 'number'
      or entry-'amount'-'category'-'supplier'-'invoice'-'receipt' <> '{}'::jsonb then raise exception 'Invalid expense'; end if;
    if entry ? 'receipt' and (
      jsonb_typeof(entry->'receipt') is distinct from 'string'
      or (entry->>'receipt') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.]jpg$'
      or not exists(select from storage.objects where bucket_id='sidi-bou-receipts' and name=entry->>'receipt')
    ) then raise exception 'Missing receipt'; end if;
  end loop;
  foreach category in array array['supplies','wages','bills','other'] loop
    if (p_values->>category)::bigint < (select sum((x->>'amount')::bigint) from jsonb_array_elements(lines) x where x->>'category'=category)
    then raise exception 'Expense mismatch'; end if;
  end loop;
  perform public.manager_day(p_day,p_values);
  update management.days set expenses=lines where business_day=p_day;
end; $$;

create function public.manager_update(p_type text,p_values jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_type='profile' then
    update management.profile set name=trim(p_values->>'name'),target=(p_values->>'target')::bigint where singleton;
  elsif p_type='item' and (p_values->>'price') ~ '^[1-9][0-9]{0,4}$' then
    update kitchen.items set price_satang=(p_values->>'price')::int*100,available=(p_values->>'available')::boolean
      where id=(p_values->>'id')::uuid and price_satang=(p_values->>'oldPrice')::int*100 and available=(p_values->>'oldAvailable')::boolean;
    if not found then raise exception 'Conflict' using errcode='23505'; end if;
  else raise exception 'Unknown update'; end if;
end; $$;
-- Le serveur du menu ne transmet que les prix et les disponibilités.
create function public.menu_prices(p_token uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(id,jsonb_build_object('price',price_satang/100,'available',available))
  from kitchen.items where exists(select from kitchen.dining_tables where active and qr_token=p_token);
$$;
revoke all on function public.menu_prices(uuid), public.manager_dashboard(date), public.manager_save(date,jsonb), public.manager_update(text,jsonb) from public,anon,authenticated;
grant execute on function public.menu_prices(uuid) to service_role;
grant execute on function public.manager_dashboard(date), public.manager_save(date,jsonb), public.manager_update(text,jsonb) to authenticated;
-- Empêcher l'ancien formulaire de remplacer des totaux détaillés.
revoke execute on function public.manager_day(date,jsonb) from authenticated;
commit;
