-- Base de test uniquement
begin;
do $$
declare
  actor uuid := gen_random_uuid(); a text := repeat('d',72);
  code_ text := upper(left(encode(sha256(convert_to(a,'UTF8')),'hex'),16));
  today date := (now() at time zone 'Asia/Bangkok')::date;
  dish text := 'a86b5e7a-18d1-4890-8d70-0000000000';
  t bigint; qr uuid; o1 bigint; o2 bigint; o3 bigint; p bigint; line jsonb; r jsonb;
begin
  assert (select count(*) from kitchen.items where name_fr is null)=0, 'French dish names';
  assert (select count(*) from kitchen.modifiers where name_fr is null)=0, 'French option names';
  assert not has_function_privilege('anon','public.manager_sales(date)','execute');
  begin perform public.manager_sales(today); raise exception 'open'; exception when insufficient_privilege then null; end;
  insert into auth.users(id) values(actor); insert into management.managers(user_id) values(actor);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  perform public.manager_pair('approve',code_); assert public.pair_preview(a); perform public.manager_pair('print_on',code_);
  insert into kitchen.dining_tables(label) values('VENTES') returning id,qr_token into t,qr;
  o1 := public.place_custom_order(qr,gen_random_uuid(),jsonb_build_array(
    jsonb_build_object('item_id',dish||'15','quantity',2,'price',400,'options',jsonb_build_array('kiri','mayo')),
    jsonb_build_object('item_id',dish||'09','quantity',3,'price',480,'options','[]'::jsonb)),'');
  select ticket->'lines'->0 into line from kitchen.print_jobs where order_id=o1;
  assert line->>'name_fr'=E'Sandwich merguez\n  + Supplément Kiri\n  + Mayonnaise', line->>'name_fr';
  assert line->>'name_th' like 'แซนด์วิช%' and line ? 'name_ar' and (line->>'quantity')::int=2;
  -- simple menu order, the one without options
  o2 := public.place_menu_order(qr,gen_random_uuid(),jsonb_build_array(jsonb_build_object('item_id',dish||'09','quantity',1,'price',480)),'sans sel');
  select ticket into r from kitchen.print_jobs where order_id=o2;
  assert r->'lines'->0->>'name_fr'='Couscous' and r->>'note'='sans sel';
  -- a missing French name never blocks an order
  update kitchen.items set name_fr=null where id=(dish||'27')::uuid;
  o3 := public.place_menu_order(qr,gen_random_uuid(),jsonb_build_array(jsonb_build_object('item_id',dish||'27','quantity',1,'price',60)),'');
  select ticket->'lines'->0 into line from kitchen.print_jobs where order_id=o3;
  assert line->>'name_th' is not null and not line ? 'name_fr';
  -- only paid orders count
  assert public.manager_sales(today)='[]'::jsonb;
  p := (public.cashier(a,'pay',jsonb_build_object('request',gen_random_uuid(),'table',t,'orders',jsonb_build_array(o1,o2),
    'total',272000,'method','cash','received',272000))->>'payment')::bigint;
  r := public.manager_sales(today);
  assert jsonb_array_length(r)=2 and r->0->>'item'=dish||'09' and (r->0->>'quantity')::int=4 and (r->0->>'total')::int=192000, r::text;
  assert (r->1->>'quantity')::int=2 and (r->1->>'total')::int=80000, r::text;
  -- month limits follow Phuket time
  update kitchen.payments set created_at=(date_trunc('month',today::timestamp)-interval '1 minute') at time zone 'Asia/Bangkok' where id=p;
  assert public.manager_sales(today)='[]'::jsonb, 'previous month';
  assert jsonb_array_length(public.manager_sales((date_trunc('month',today::timestamp)-interval '1 day')::date))=2;
  update kitchen.payments set created_at=date_trunc('month',today::timestamp) at time zone 'Asia/Bangkok' where id=p;
  assert jsonb_array_length(public.manager_sales(today))=2, 'first minute';
  perform public.manager_pair('print_off',code_);
end $$;
rollback;
