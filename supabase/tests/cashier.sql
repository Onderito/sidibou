-- Base de test uniquement
begin;
do $$
declare
  actor uuid := gen_random_uuid(); a text := repeat('c',72);
  code_ text := upper(left(encode(sha256(convert_to(a,'UTF8')),'hex'),16));
  today date := (now() at time zone 'Asia/Bangkok')::date;
  t bigint; o1 bigint; o2 bigint; o3 bigint; p bigint; r jsonb; req uuid := gen_random_uuid(); pr uuid := gen_random_uuid();
  dish text := 'a86b5e7a-18d1-4890-8d70-0000000000';
  body jsonb;
begin
  assert not has_table_privilege('anon','kitchen.payments','select');
  assert not has_function_privilege('anon','kitchen.order_view(kitchen.orders)','execute');
  insert into auth.users(id) values(actor); insert into management.managers(user_id) values(actor);
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin perform public.cashier(a,'state'); raise exception 'open'; exception when insufficient_privilege then null; end;
  perform public.manager_pair('approve',code_); assert public.pair_preview(a);
  begin perform public.cashier(a,'state'); raise exception 'read-only till'; exception when insufficient_privilege then null; end;
  perform public.manager_pair('print_on',code_);
  insert into kitchen.dining_tables(label) values('CAISSE') returning id into t;
  body := jsonb_build_object('table',t,'request',req,'note','','cart',jsonb_build_array(
    jsonb_build_object('item_id',dish||'15','quantity',2,'price',400,'options',jsonb_build_array('kiri','mayo')),
    jsonb_build_object('item_id',dish||'31','quantity',1,'price',70,'options','[]'::jsonb)));
  o1 := (public.cashier(a,'order',body)->>'order')::bigint;
  assert o1=(public.cashier(a,'order',body)->>'order')::bigint, 'retry must not duplicate';
  o2 := (public.cashier(a,'order',jsonb_set(jsonb_set(body,'{request}',to_jsonb(gen_random_uuid())),'{cart}',(body->'cart')-0))->>'order')::bigint;
  begin perform public.cashier(a,'order',jsonb_set(jsonb_set(body,'{request}',to_jsonb(gen_random_uuid())),'{cart,1,price}','60')); raise exception 'wrong price';
  exception when raise_exception then assert sqlerrm='menu changed',sqlerrm; end;
  r := public.cashier(a,'state');
  assert jsonb_array_length(r->'orders')=2 and r->'orders'->0->'lines'->0->>'item'=dish||'15' and (r->'orders'->0->'lines'->0->>'unit')::int=40000;
  body := jsonb_build_object('request',pr,'table',t,'orders',jsonb_build_array(o1),'total',87000,'method','cash','received',100000);
  begin perform public.cashier(a,'pay',jsonb_set(body,'{total}','86000')); raise exception 'wrong total';
  exception when raise_exception then assert sqlerrm='bill changed',sqlerrm; end;
  begin perform public.cashier(a,'pay',jsonb_set(body,'{received}','80000')); raise exception 'short cash';
  exception when check_violation then null; end;
  p := (public.cashier(a,'pay',body)->>'payment')::bigint;
  assert p=(public.cashier(a,'pay',body)->>'payment')::bigint, 'payment retry';
  begin perform public.cashier(a,'pay',jsonb_set(body,'{request}',to_jsonb(gen_random_uuid()))); raise exception 'paid twice';
  exception when raise_exception then assert sqlerrm='bill changed',sqlerrm; end;
  begin perform public.cashier(a,'void',jsonb_build_object('order',o1,'reason','erreur')); raise exception 'void paid';
  exception when raise_exception then assert sqlerrm='bill changed',sqlerrm; end;
  -- automatic revenue without any manual entry
  r := public.manager_dashboard(today);
  assert (r->'days'->-1->>'sales')::int=87000 and (r->'days'->-1->>'revision')::int=0 and (r->'payments'->>'cash')::int=87000;
  perform public.manager_save(today,'{"sales":10000,"guests":2,"supplies":5000,"wages":0,"bills":0,"other":0,"revision":0,"expenses":[]}');
  r := public.manager_dashboard(today)->'days'->-1;
  assert (r->>'sales')::int=97000 and (r->>'manual')::int=10000 and (r->>'balance')::int=92000 and (r->>'revision')::int=1;
  -- void and cancellation keep a trace
  perform public.cashier(a,'void',jsonb_build_object('order',o2,'reason','Client parti'));
  assert (select state from kitchen.print_jobs where order_id=o2)='dismissed';
  perform public.cashier(a,'cancel',jsonb_build_object('payment',p,'reason','Mauvais mode'));
  r := public.manager_dashboard(today);
  assert (r->'days'->-1->>'sales')::int=10000 and jsonb_array_length(r->'corrections')=2;
  assert jsonb_array_length(public.cashier(a,'state')->'orders')=1, 'bill open again';
  body := body||jsonb_build_object('request',gen_random_uuid(),'method','promptpay','received',null);
  perform public.cashier(a,'pay',body);
  assert (public.manager_dashboard(today)->'payments'->>'promptpay')::int=87000;
  assert public.cashier(a,'state')->'payments'->0->'orders'->0->'lines' is not null;
  perform public.manager_pair('print_off',code_);
  begin perform public.cashier(a,'state'); raise exception 'still open'; exception when insufficient_privilege then null; end;
end; $$;
rollback;
