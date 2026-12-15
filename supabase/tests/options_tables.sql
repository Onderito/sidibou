-- Base de test uniquement
begin;
do $$
declare
  actor uuid := gen_random_uuid();
  qr uuid;
  request uuid := gen_random_uuid();
  oid_ bigint;
  receipt jsonb;
  bad jsonb;
  cart jsonb := '[
    {"item_id":"a86b5e7a-18d1-4890-8d70-000000000015","quantity":1,"price":350,"options":["mayo"]},
    {"item_id":"a86b5e7a-18d1-4890-8d70-000000000015","quantity":2,"price":500,"options":["harissa","kiri","meat","apart","onion"]}
  ]';
begin
  assert (select count(*) from kitchen.customizable where full_options)=12;
  assert not has_function_privilege('anon','public.manager_tables(text,text,uuid)','EXECUTE');
  assert not has_function_privilege('authenticated','public.place_custom_order(uuid,uuid,jsonb,text)','EXECUTE');
  insert into auth.users(id) values(actor);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin
    perform public.manager_tables('list');
    raise exception 'Unexpected access';
  exception when insufficient_privilege then null;
  end;
  insert into management.managers values(actor);
  perform public.manager_tables('create','TEST-OPTIONS');
  select (x->>'token')::uuid into strict qr from jsonb_array_elements(public.manager_tables('list')) x where x->>'label'='TEST-OPTIONS';
  assert public.menu_table(qr)='TEST-OPTIONS';
  foreach bad in array array[
    jsonb_set(cart,'{0,options}','["mayo","bbq"]'),
    jsonb_set(cart,'{0,options}','["mild","harissa"]'),
    jsonb_set(cart,'{0,options}','["apart"]'),
    jsonb_set(cart,'{0,options}','["invented"]'),
    jsonb_set(cart,'{1,price}','350'),
    jsonb_set(cart,'{1,item_id}','"a86b5e7a-18d1-4890-8d70-000000000028"')
  ] loop
    begin
      perform public.place_custom_order(qr,request,bad,'');
      raise exception 'invalid cart accepted';
    exception when raise_exception then if sqlerrm not in ('invalid options','menu changed') then raise; end if;
    end;
  end loop;
  oid_:=public.place_custom_order(qr,request,cart,'Test');
  assert public.place_custom_order(qr,request,cart,'Test')=oid_;
  assert (select total_satang from kitchen.orders where id=oid_)=135000;
  select ticket into strict receipt from kitchen.print_jobs where order_id=oid_;
  assert receipt->'lines'->0->>'name_th' like '%มายองเนส%';
  assert receipt->'lines'->1->>'name_ar' like '%جبنة كيري%';
  assert receipt->'lines'->1->>'name_th' like '%เพิ่มเนื้อ%';
  assert receipt->'lines'->1->>'name_ar' like '%بدون بصل%';
  perform public.manager_tables('disable','TEST-OPTIONS',qr);
  assert public.menu_table(qr) is null;
  perform public.manager_tables('enable','TEST-OPTIONS',qr);
  assert public.menu_table(qr)='TEST-OPTIONS';
  perform public.manager_tables('renew','TEST-OPTIONS',qr);
  assert public.menu_table(qr) is null;
  assert exists(select from kitchen.dining_tables where label='TEST-OPTIONS' and qr_token<>qr and active);
end; $$;
rollback;
