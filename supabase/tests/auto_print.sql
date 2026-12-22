-- Base de test uniquement
begin;
do $$
declare
  actor uuid := gen_random_uuid();
  a text := repeat('a',72); b text := repeat('b',72);
  ca text := upper(left(encode(sha256(convert_to(a,'UTF8')),'hex'),16));
  cb text := upper(left(encode(sha256(convert_to(b,'UTF8')),'hex'),16));
  t bigint; ids bigint[] := '{}'; o bigint;
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); a4 uuid := gen_random_uuid();
  r jsonb;
begin
  assert not has_function_privilege('anon','public.manager_queue(text,bigint)','execute');
  assert has_function_privilege('anon','public.kitchen_transfer(text,text,uuid)','execute');
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin perform public.manager_queue('waiting'); raise exception 'open'; exception when insufficient_privilege then null; end;
  insert into auth.users(id) values(actor);
  insert into management.managers(user_id) values(actor);
  update kitchen.print_jobs set state='dismissed';
  insert into kitchen.dining_tables(label) values('AUTO') returning id into t;
  for i in 1..4 loop
    insert into kitchen.orders(table_id,request_id,cart,total_satang) values(t,gen_random_uuid(),'[]',0) returning id into o;
    insert into kitchen.print_jobs(order_id,ticket) values(o,jsonb_build_object('order_number',o,'created_at',now()));
    ids := ids||o;
  end loop;
  perform public.manager_pair('approve',ca); perform public.manager_pair('approve',cb);
  assert public.pair_preview(a) and public.pair_preview(b);
  begin perform public.kitchen_transfer(a,'claim',a1); raise exception 'read-only terminal prints'; exception when insufficient_privilege then null; end;
  perform public.manager_pair('print_on',ca);
  assert public.pair_preview(a), 'still paired while printing';
  begin perform public.manager_pair('print_on',cb); raise exception 'two printers';
  exception when raise_exception then assert sqlerrm='Another terminal prints', sqlerrm; end;
  -- lost claim response: same attempt gives the same ticket
  assert (public.kitchen_transfer(a,'claim',a1)->'ticket'->>'order_number')::bigint=ids[1];
  assert (public.kitchen_transfer(a,'claim',a1)->'ticket'->>'order_number')::bigint=ids[1];
  assert (public.kitchen_transfer(a,'claim',a2)->>'blocked')::boolean;
  -- lost acknowledgement: repeatable, never offered again
  assert (public.kitchen_transfer(a,'transfer_complete',a1)->>'ok')::boolean;
  assert (public.kitchen_transfer(a,'transfer_complete',a1)->>'ok')::boolean;
  assert (public.kitchen_transfer(a,'claim',a1)->>'closed')::boolean;
  -- uncertain transfer, person asks for a reprint, twice
  assert (public.kitchen_transfer(a,'claim',a2)->'ticket'->>'order_number')::bigint=ids[2];
  perform public.kitchen_transfer(a,'needs_review',a2);
  assert (public.kitchen_transfer(a,'reprint',a2)->>'ok')::boolean;
  assert (public.kitchen_transfer(a,'reprint',a2)->>'ok')::boolean;
  assert (public.kitchen_transfer(a,'claim',a3)->'ticket'->>'order_number')::bigint=ids[2];
  assert not (public.kitchen_transfer(a,'reprint',a2)->>'ok')::boolean, 'old attempt is void';
  perform public.kitchen_transfer(a,'needs_review',a3);
  assert (public.kitchen_transfer(a,'printed',a3)->>'ok')::boolean;
  assert (select state from kitchen.print_jobs where order_id=ids[2])='printed';
  -- abandoned terminal: replacement does not inherit a silent reprint
  assert (public.kitchen_transfer(a,'claim',a4)->'ticket'->>'order_number')::bigint=ids[3];
  perform public.manager_pair('revoke',ca);
  assert not public.pair_preview(a);
  begin perform public.kitchen_transfer(a,'transfer_complete',a4); raise exception 'revoked'; exception when insufficient_privilege then null; end;
  perform public.manager_pair('print_on',cb);
  assert (select state from kitchen.print_jobs where order_id=ids[3])='needs_review';
  r := public.manager_queue('waiting');
  assert (r->>'count')::int=1 and (r->>'last')::bigint=ids[4];
  perform public.manager_queue('reprint',ids[3]);
  begin perform public.manager_queue('reprint',ids[3]); raise exception 'twice';
  exception when raise_exception then assert sqlerrm='Ticket changed', sqlerrm; end;
  assert (public.manager_queue('dismiss',ids[3])->>'count')::int=1;
  assert (public.kitchen_transfer(b,'claim',gen_random_uuid())->'ticket'->>'order_number')::bigint=ids[4];
  assert (select x->>'prints' from jsonb_array_elements(public.manager_pair('print_off',cb)) x where x->>'code'=cb)='false';
end;
$$;
rollback;
