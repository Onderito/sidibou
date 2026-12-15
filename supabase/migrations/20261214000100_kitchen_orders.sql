-- Private schema. Only the server-side order entry point is exposed.
create schema kitchen;
revoke all on schema kitchen from public, anon, authenticated;

create table kitchen.dining_tables (
  id bigint generated always as identity primary key,
  label text not null unique check (trim(label) <> ''),
  qr_token uuid not null unique default gen_random_uuid(),
  active boolean not null default true
);

-- A kitchen item is an orderable variant, including its validated options.
create table kitchen.items (
  id uuid primary key default gen_random_uuid(),
  name_th text not null check (trim(name_th) <> ''),
  name_ar text not null check (trim(name_ar) <> ''),
  price_satang integer not null check (price_satang >= 0),
  available boolean not null default true
);

create table kitchen.orders (
  id bigint generated always as identity primary key,
  table_id bigint not null references kitchen.dining_tables,
  request_id uuid not null,
  cart jsonb not null,
  total_satang bigint not null,
  unique (table_id, request_id)
);

create table kitchen.print_jobs (
  order_id bigint primary key references kitchen.orders,
  ticket jsonb not null,
  state text not null default 'pending' check (state in ('pending','sending','transfer_complete','needs_review'))
);
create index print_jobs_pending on kitchen.print_jobs(order_id) where state = 'pending';

alter table kitchen.dining_tables enable row level security;
alter table kitchen.items enable row level security;
alter table kitchen.orders enable row level security;
alter table kitchen.print_jobs enable row level security;

create function public.submit_kitchen_order(p_token uuid, p_request uuid, p_cart jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  dining kitchen.dining_tables;
  previous kitchen.orders;
  item kitchen.items;
  entry jsonb;
  lines jsonb := '[]';
  qty integer;
  total bigint := 0;
  order_number bigint;
begin
  if p_request is null or jsonb_typeof(p_cart) is distinct from 'array' then
    raise exception 'Invalid request';
  end if;
  if jsonb_array_length(p_cart) not between 1 and 50 then raise exception 'Invalid cart size'; end if;

  -- Serialize submissions per table, including concurrent network retries.
  select * into strict dining from kitchen.dining_tables where qr_token = p_token and active for update;
  select * into previous from kitchen.orders where table_id = dining.id and request_id = p_request;
  if found then
    if previous.cart <> p_cart then raise exception 'Request already used for a different cart'; end if;
    return previous.id;
  end if;

  for entry in select value from jsonb_array_elements(p_cart) loop
    if jsonb_typeof(entry) is distinct from 'object' then raise exception 'Invalid line'; end if;
    if entry - 'item_id' - 'quantity' <> '{}'::jsonb
       or jsonb_typeof(entry->'quantity') is distinct from 'number'
       or (entry->>'quantity') !~ '^[1-9][0-9]?$' then raise exception 'Invalid line'; end if;
    qty := (entry->>'quantity')::integer;
    select * into strict item from kitchen.items where id = (entry->>'item_id')::uuid and available for share;
    total := total + qty::bigint * item.price_satang;
    lines := lines || jsonb_build_array(jsonb_build_object('name_th',item.name_th,'name_ar',item.name_ar,
      'quantity',qty,'unit_price_satang',item.price_satang));
  end loop;

  insert into kitchen.orders(table_id,request_id,cart,total_satang)
    values (dining.id,p_request,p_cart,total) returning id into order_number;
  insert into kitchen.print_jobs(order_id,ticket) values (order_number,jsonb_build_object(
    'version',1,'order_number',order_number,'table',dining.label,
    'created_at',now(),'timezone','Asia/Bangkok','lines',lines));
  return order_number;
end;
$$;
revoke all on function public.submit_kitchen_order(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.submit_kitchen_order(uuid,uuid,jsonb) to service_role;
