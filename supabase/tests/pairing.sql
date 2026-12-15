begin;
do $$
declare
  actor uuid := gen_random_uuid();
  secret text := repeat('a',72);
  code_ text := upper(left(encode(sha256(convert_to(secret,'UTF8')),'hex'),16));
begin
  assert not has_function_privilege('anon','public.manager_pair(text,text)','execute');
  assert not has_table_privilege('anon','kitchen.preview_pairings','select');
  assert has_function_privilege('anon','public.pair_preview(text)','execute');
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin
    perform public.manager_pair('approve',code_);
    raise exception 'non-manager accepted';
  exception when insufficient_privilege then null; end;
  insert into auth.users(id) values(actor);
  insert into management.managers(user_id) values(actor);
  assert not public.pair_preview(secret);
  perform public.manager_pair('approve',code_);
  assert not public.pair_preview(repeat('b',72));
  update kitchen.preview_pairings set expires_at=now()-interval '1 minute' where code=code_;
  assert not public.pair_preview(secret);
  perform public.manager_pair('approve',code_);
  assert public.pair_preview(secret);
  assert public.pair_preview(secret);
  assert public.preview_kitchen_tickets(secret) is not null;
  assert (public.manager_pair('list','')->0->>'connected')::boolean;
  begin
    perform public.kitchen_transfer(secret,'claim',gen_random_uuid());
    raise exception 'print allowed';
  exception when insufficient_privilege then null; end;
  perform public.manager_pair('revoke',code_);
  assert not public.pair_preview(secret);
  begin
    perform public.preview_kitchen_tickets(secret);
    raise exception 'revoked terminal accepted';
  exception when insufficient_privilege then null; end;
  perform public.manager_pair('approve',code_);
  assert public.pair_preview(secret);
end;
$$;
rollback;
