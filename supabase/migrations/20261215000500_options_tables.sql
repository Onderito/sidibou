begin;
create table kitchen.modifiers(
 code text primary key, kind text not null check(kind in ('sauce','extra','request')),
 name_th text not null, name_ar text not null, satang int not null check(satang>=0)
);
alter table kitchen.modifiers enable row level security;
revoke all on kitchen.modifiers from public,anon,authenticated;
insert into kitchen.modifiers values
 ('mechouia','sauce','สลัดเมชูยา','سلطة مشوية',0),
 ('harissa','sauce','ซอสฮาริสซา','هريسة',0),
 ('mayo','sauce','มายองเนส','مايونيز',0),
 ('ketchup','sauce','ซอสมะเขือเทศ','كاتشب',0),
 ('bbq','sauce','ซอสบาร์บีคิว','صلصة الشواء',0),
 ('kiri','extra','เพิ่มชีสคีรี','جبنة كيري إضافية',5000),
 ('meat','extra','เพิ่มเนื้อ','لحم إضافي',10000),
 ('mild','request','ไม่ใส่พริก','بدون فلفل حار',0),
 ('onion','request','ไม่ใส่หัวหอม','بدون بصل',0),
 ('apart','request','แยกซอส','الصلصة على الجانب',0);
create table kitchen.customizable(
 item_id uuid primary key references kitchen.items, full_options boolean not null
);
alter table kitchen.customizable enable row level security;
revoke all on kitchen.customizable from public,anon,authenticated;
insert into kitchen.customizable
select id,right(id::text,2)::int between 12 and 23 from kitchen.items
where id::text ~ '^a86b5e7a-18d1-4890-8d70-0000000000(0[1-9]|1[0-9]|2[0-4])$';

-- Les commandes sans choix continuent de passer par place_menu_order.
create function public.place_custom_order(p_token uuid,p_request uuid,p_cart jsonb,p_note text)
returns bigint language plpgsql security definer set search_path='' as $$
declare
  dining kitchen.dining_tables;
  previous kitchen.orders;
  dish kitchen.items;
  opt kitchen.modifiers;
  line jsonb;
  choices jsonb;
  code_in text;
  is_full boolean;
  qty int;
  sauces int;
  unit int;
  th text;
  ar text;
  lines jsonb := '[]';
  total bigint := 0;
  num bigint;
  note text := trim(coalesce(p_note,''));
begin
  if p_request is null or length(note)>200 or jsonb_typeof(p_cart) is distinct from 'array'
    or jsonb_array_length(p_cart) not between 1 and 31 then raise exception 'invalid cart'; end if;
  select * into strict dining from kitchen.dining_tables where active and qr_token=p_token for update;
  select * into previous from kitchen.orders where table_id=dining.id and request_id=p_request;
  if found then
    if previous.cart is distinct from p_cart or
      (select coalesce(ticket->>'note','') from kitchen.print_jobs where order_id=previous.id) is distinct from note
    then raise exception 'different request'; end if;
    return previous.id;
  end if;
  if (select count(*) from kitchen.print_jobs j join kitchen.orders o on o.id=j.order_id
      where o.table_id=dining.id and (j.ticket->>'created_at')::timestamptz>now()-interval '1 minute')>=5
      then raise exception 'too many orders'; end if;
  for line in select value from jsonb_array_elements(p_cart) loop
    choices:=line->'options';
    if jsonb_typeof(choices) is distinct from 'array' or jsonb_array_length(choices)>6
      or jsonb_typeof(line->'quantity') is distinct from 'number'
      or (line->>'quantity') !~ '^([1-9]|1[0-9]|20)$'
      or (select count(distinct value) from jsonb_array_elements_text(choices))<>jsonb_array_length(choices)
      or (choices ? 'mild' and choices ? 'harissa') then raise exception 'invalid options'; end if;
    select * into dish from kitchen.items where id=(line->>'item_id')::uuid and available for share;
    if not found then raise exception 'menu changed'; end if;
    select full_options into is_full from kitchen.customizable where item_id=dish.id;
    qty:=(line->>'quantity')::int;
    unit:=dish.price_satang; th:=dish.name_th; ar:=dish.name_ar; sauces:=0;
    for code_in in select value from jsonb_array_elements_text(choices) loop
      select * into opt from kitchen.modifiers where code=code_in for share;
      if not found or is_full is null or (not is_full and (opt.kind<>'request' or opt.code='apart'))
        then raise exception 'invalid options'; end if;
      if opt.kind='sauce' then sauces:=sauces+1; end if;
      unit:=unit+opt.satang;
      th:=th||E'\n  + '||opt.name_th;
      ar:=ar||E'\n  + '||opt.name_ar;
    end loop;
    if sauces>1 or (choices ? 'apart' and sauces=0) then raise exception 'invalid options'; end if;
    if (line->>'price')::bigint*100 is distinct from unit then raise exception 'menu changed'; end if;
    total:=total+unit::bigint*qty;
    lines:=lines||jsonb_build_array(jsonb_build_object('name_th',th,'name_ar',ar,'quantity',qty,'unit_price_satang',unit,'options',choices));
  end loop;
  insert into kitchen.orders(table_id,request_id,cart,total_satang) values(dining.id,p_request,p_cart,total) returning id into num;
  insert into kitchen.print_jobs(order_id,ticket) values(num,jsonb_build_object('version',1,'order_number',num,
    'table',dining.label,'created_at',now(),'timezone','Asia/Bangkok','lines',lines,'note',note));
  return num;
end; $$;
revoke all on function public.place_custom_order(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.place_custom_order(uuid,uuid,jsonb,text) to service_role;

create function public.manager_tables(p_action text,p_label text default null,p_token uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  label_in text:=trim(p_label);
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_action='create' then
    if coalesce(label_in,'')='' or length(label_in)>24 or label_in ~ '[[:cntrl:]]' then raise exception 'invalid label'; end if;
    perform pg_advisory_xact_lock(36172255);
    if exists(select from kitchen.dining_tables where lower(label)=lower(label_in)) then raise unique_violation; end if;
    insert into kitchen.dining_tables(label) values(label_in);
  elsif p_action in ('disable','enable','renew') then
    update kitchen.dining_tables set active=case when p_action='renew' then active else p_action='enable' end,
      qr_token=case when p_action='renew' then gen_random_uuid() else qr_token end
      where qr_token=p_token and label=label_in;
    if not found then raise exception 'table changed'; end if;
  elsif p_action is distinct from 'list' then raise exception 'unknown action'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('label',label,'token',qr_token,'active',active)
    order by length(label),label) from kitchen.dining_tables),'[]'::jsonb);
end; $$;
revoke all on function public.manager_tables(text,text,uuid) from public,anon,authenticated;
grant execute on function public.manager_tables(text,text,uuid) to authenticated;
commit;
