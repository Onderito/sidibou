-- Base de test uniquement. Toutes les écritures sont annulées.
begin;
do $$
declare
  actor uuid := gen_random_uuid();
  today date := (now() at time zone 'Asia/Bangkok')::date;
  tab uuid;
  dish uuid := 'a86b5e7a-18d1-4890-8d70-000000000002';
  payload jsonb := '{"sales":1000000,"guests":50,"supplies":200000,"wages":0,"bills":0,"other":0,"revision":0,"expenses":[{"category":"supplies","amount":200000,"supplier":"Marché","invoice":"A1"}]}';
  report jsonb;
  placed bigint;
begin
  if has_function_privilege('anon','public.manager_dashboard(date)','EXECUTE') or
     has_function_privilege('authenticated','public.manager_day(date,jsonb)','EXECUTE')
    then raise exception 'Unexpected access'; end if;
  insert into auth.users(id) values(actor);
  perform set_config('request.jwt.claim.sub', actor::text, true);
  begin
    perform public.manager_dashboard(today);
    raise exception 'Non-manager allowed';
  exception when insufficient_privilege then null;
  end;
  insert into management.managers values(actor);
  begin
    perform public.manager_save(today,jsonb_set(payload,'{expenses,0,receipt}',to_jsonb(gen_random_uuid()::text||'.jpg')));
    raise exception 'Missing receipt accepted';
  exception when raise_exception then if sqlerrm<>'Missing receipt' then raise; end if;
  end;
  assert not exists(select from management.days where business_day=today);
  perform public.manager_save(today,payload);
  report := public.manager_dashboard(today);
  assert (report->'days'->-1->>'balance')::int=800000;
  begin
    perform public.manager_save(today,payload);
    raise exception 'Duplicate accepted';
  exception when unique_violation then null;
  end;
  insert into kitchen.dining_tables(label) values(actor::text) returning qr_token into tab;
  perform public.manager_update('item',jsonb_build_object('id',dish,'price',255,'oldPrice',200,'available',true,'oldAvailable',true));
  assert (public.menu_prices(tab)->dish::text->>'price')::int=255;
  begin
    perform public.place_menu_order(tab,gen_random_uuid(),jsonb_build_array(jsonb_build_object('item_id',dish,'quantity',1,'price',200)),'');
    raise exception 'Unexpected stale order';
  exception when raise_exception then if sqlerrm<>'menu changed' then raise; end if;
  end;
  placed:=public.place_menu_order(tab,gen_random_uuid(),jsonb_build_array(jsonb_build_object('item_id',dish,'quantity',1,'price',255)),'');
  report:=public.manager_dashboard(today);
  assert (report->'orders'->0->>'id')::bigint=placed;
  assert (report->'orders'->0->>'total')::int=25500;
  assert (report->'days'->-1->>'sales')::int=1000000;
end; $$;
rollback;
