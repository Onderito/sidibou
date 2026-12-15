-- Development project only. Running again creates another fictitious ticket.
do $$
declare
  table_token uuid;
  dish uuid := 'b20c2900-bd17-497f-a74f-2ea4a70cc5d2';
begin
  insert into kitchen.dining_tables(label) values ('TEST-2')
    on conflict(label) do nothing;
  select qr_token into strict table_token from kitchen.dining_tables where label='TEST-2';
  insert into kitchen.items(id,name_th,name_ar,price_satang)
    values (dish,'บริกตูนิเซีย','بريك تونسي',20000) on conflict(id) do nothing;
  perform public.submit_kitchen_order(table_token, gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('item_id',dish,'quantity',2)));
end;
$$;
