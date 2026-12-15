-- Run after migration in an isolated test database. Fixtures roll back.
begin;
do $$
declare
  token uuid;
  request uuid := gen_random_uuid();
  dish uuid;
  cart jsonb;
  num bigint;
  ticket jsonb;
begin
  insert into kitchen.dining_tables(label) values ('TEST-2') returning qr_token into token;
  insert into kitchen.items(name_th,name_ar,price_satang)
    values ('บริกตูนิเซีย','بريك تونسي',20000) returning id into dish;
  cart := jsonb_build_array(jsonb_build_object('item_id',dish,'quantity',2));
  num := public.submit_kitchen_order(token,request,cart);
  update kitchen.items set available = false, name_ar = 'تعديل' where id = dish;
  assert public.submit_kitchen_order(token,request,cart) = num;
  select j.ticket into strict ticket from kitchen.print_jobs j where order_id = num and state = 'pending';
  assert ticket #>> '{lines,0,name_th}' = 'บริกตูนิเซีย';
  assert ticket #>> '{lines,0,name_ar}' = 'بريك تونسي';
  assert (select total_satang from kitchen.orders where id = num) = 40000;
  begin
    perform public.submit_kitchen_order(token, gen_random_uuid(), cart);
    raise exception 'Unavailable item accepted';
  exception when no_data_found then null;
  end;
  assert (select count(*) from kitchen.orders where table_id = (select id from kitchen.dining_tables where qr_token=token)) = 1;
  assert not has_function_privilege('anon','public.submit_kitchen_order(uuid,uuid,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.submit_kitchen_order(uuid,uuid,jsonb)','execute');
end;
$$;
rollback;
