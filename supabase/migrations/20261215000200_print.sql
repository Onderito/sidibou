begin;

alter table kitchen.preview_terminals add column if not exists can_print boolean not null default false;
alter table kitchen.print_jobs
  add column if not exists claimed_by bytea references kitchen.preview_terminals(token_digest),
  add column if not exists attempt uuid,
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.kitchen_transfer(p_terminal_token text,p_action text,p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  terminal bytea := sha256(convert_to(p_terminal_token,'UTF8'));
  job kitchen.print_jobs;
begin
  if p_attempt is null or not exists(select from kitchen.preview_terminals where token_digest=terminal and enabled and can_print) then
    raise insufficient_privilege using message='Terminal unavailable';
  end if;
  if p_action='claim' then
    perform pg_advisory_xact_lock(36172254);
    if exists(select from kitchen.print_jobs where state='sending') then
      return jsonb_build_object('blocked',true);
    end if;
    select * into job from kitchen.print_jobs where state='pending' order by order_id limit 1 for update;
    if not found then return '{}'::jsonb; end if;
    update kitchen.print_jobs set state='sending',claimed_by=terminal,attempt=p_attempt,updated_at=now()
      where order_id=job.order_id;
    return jsonb_build_object('ticket',job.ticket);
  elsif p_action in ('transfer_complete','needs_review') then
    update kitchen.print_jobs set state=p_action,updated_at=now()
      where claimed_by=terminal and attempt=p_attempt and state='sending';
    if not found then raise exception 'Unknown attempt'; end if;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end;
$$;
revoke all on function public.kitchen_transfer(text,text,uuid) from public,anon,authenticated;
grant execute on function public.kitchen_transfer(text,text,uuid) to anon;

commit;
