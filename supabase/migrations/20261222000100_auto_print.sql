-- Impression automatique par une seule caisse, avec reprise sans doublon.
begin;
alter table kitchen.print_jobs drop constraint print_jobs_state_check;
alter table kitchen.print_jobs add constraint print_jobs_state_check
  check (state in ('pending','sending','transfer_complete','needs_review','printed','dismissed'));
create index print_jobs_attempt on kitchen.print_jobs(attempt);

-- claim            : même tentative = même ticket (réponse réseau perdue).
-- transfer_complete: octets transférés, le papier n'est pas confirmé.
-- printed / reprint: réponse humaine après contrôle du papier.
-- ok=false         : le ticket a déjà été traité ailleurs, la caisse n'a plus rien à faire.
create or replace function public.kitchen_transfer(p_terminal_token text,p_action text,p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  terminal bytea := sha256(convert_to(p_terminal_token,'UTF8'));
  job kitchen.print_jobs;
  target text;
begin
  if p_attempt is null or not exists(select from kitchen.preview_terminals where token_digest=terminal and enabled and can_print) then
    raise insufficient_privilege using message='Terminal unavailable';
  end if;
  if p_action='claim' then
    perform pg_advisory_xact_lock(36172254);
    select * into job from kitchen.print_jobs where attempt=p_attempt and claimed_by=terminal;
    if found then
      if job.state='sending' then return jsonb_build_object('ticket',job.ticket); end if;
      return jsonb_build_object('closed',true);
    end if;
    if exists(select from kitchen.print_jobs where state='sending') then
      return jsonb_build_object('blocked',true);
    end if;
    select * into job from kitchen.print_jobs where state='pending' order by order_id limit 1 for update;
    if not found then return '{}'::jsonb; end if;
    update kitchen.print_jobs set state='sending',claimed_by=terminal,attempt=p_attempt,updated_at=now()
      where order_id=job.order_id;
    return jsonb_build_object('ticket',job.ticket);
  elsif p_action in ('transfer_complete','needs_review','printed','reprint') then
    target := case p_action when 'reprint' then 'pending' else p_action end;
    select * into job from kitchen.print_jobs where attempt=p_attempt and claimed_by=terminal for update;
    if not found then return jsonb_build_object('ok',false); end if;
    if job.state=target then return jsonb_build_object('ok',true); end if;
    if job.state='sending' or (p_action in ('printed','reprint') and job.state in ('needs_review','transfer_complete')) then
      update kitchen.print_jobs set state=target,updated_at=now() where order_id=job.order_id;
      return jsonb_build_object('ok',true);
    end if;
    return jsonb_build_object('ok',false);
  end if;
  raise exception 'Unknown action';
end;
$$;

create or replace function public.pair_preview(p_terminal_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  fingerprint bytea;
  short_code text;
  paired bytea;
begin
  if length(p_terminal_token) is distinct from 72 then return false; end if;
  fingerprint := sha256(convert_to(p_terminal_token,'UTF8'));
  short_code := upper(left(encode(fingerprint,'hex'),16));
  select digest into paired from kitchen.preview_pairings
    where code=short_code and (expires_at>clock_timestamp() or digest is not null) for update;
  if not found then return false; end if;
  if paired is not null then
    return paired=fingerprint and exists(select from kitchen.preview_terminals
      where token_digest=fingerprint and enabled);
  end if;
  insert into kitchen.preview_terminals(token_digest,can_print) values(fingerprint,false)
    on conflict(token_digest) do update set enabled=true where not preview_terminals.can_print;
  if not found then return false; end if;
  update kitchen.preview_pairings set digest=fingerprint where code=short_code;
  return true;
end;
$$;

create or replace function public.manager_pair(p_action text, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target bytea;
begin
  if not exists(select from management.managers where user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  if p_action in ('approve','revoke','print_on','print_off') and (p_code is null or p_code !~ '^[A-F0-9]{16}$') then
    raise invalid_parameter_value;
  end if;
  if p_action='approve' then
    insert into kitchen.preview_pairings(code,expires_at) values(p_code,now()+interval '10 minutes')
      on conflict(code) do update set expires_at=excluded.expires_at
      where preview_pairings.digest is null;
  elsif p_action='revoke' then
    delete from kitchen.preview_pairings where code=p_code returning digest into target;
    update kitchen.preview_terminals set enabled=false,can_print=false where token_digest=target;
  elsif p_action in ('print_on','print_off') then
    perform pg_advisory_xact_lock(36172254);
    select t.token_digest into target from kitchen.preview_pairings p
      join kitchen.preview_terminals t on t.token_digest=p.digest where p.code=p_code and t.enabled;
    if not found then raise exception 'Terminal not paired'; end if;
    if p_action='print_on' then
      if exists(select from kitchen.preview_terminals where enabled and can_print and token_digest<>target) then
        raise exception 'Another terminal prints';
      end if;
      -- Un envoi abandonné par une autre caisse demande un contrôle humain.
      update kitchen.print_jobs set state='needs_review',updated_at=now()
        where state='sending' and claimed_by is distinct from target;
    end if;
    update kitchen.preview_terminals set can_print=(p_action='print_on') where token_digest=target;
  elsif p_action is distinct from 'list' then
    raise invalid_parameter_value;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code',p.code,'connected',p.digest is not null,
      'prints',coalesce(t.can_print,false)) order by p.expires_at desc)
    from kitchen.preview_pairings p
    left join kitchen.preview_terminals t on t.token_digest=p.digest
    where (p.digest is null and p.expires_at>now()) or t.enabled), '[]'::jsonb);
end;
$$;

-- waiting / dismiss : tickets jamais envoyés. printed / reprint : un ticket à vérifier.
create function public.manager_queue(p_action text, p_order bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select from management.managers where user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  if p_action='dismiss' then
    if p_order is null then raise invalid_parameter_value; end if;
    update kitchen.print_jobs set state='dismissed',updated_at=now() where state='pending' and order_id<=p_order;
  elsif p_action in ('printed','reprint') then
    update kitchen.print_jobs set state=case p_action when 'reprint' then 'pending' else 'printed' end,
        attempt=null,claimed_by=null,updated_at=now()
      where order_id=p_order and state='needs_review';
    if not found then raise exception 'Ticket changed'; end if;
  elsif p_action is distinct from 'waiting' then
    raise invalid_parameter_value;
  end if;
  return (select jsonb_build_object('count',count(*),'last',max(order_id)) from kitchen.print_jobs where state='pending');
end;
$$;
revoke all on function public.manager_queue(text,bigint) from public,anon,authenticated;
grant execute on function public.manager_queue(text,bigint) to authenticated;
commit;
