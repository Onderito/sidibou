begin;
create table kitchen.preview_pairings (
  code text primary key check (code ~ '^[A-F0-9]{16}$'),
  expires_at timestamptz not null,
  digest bytea unique references kitchen.preview_terminals(token_digest)
);
alter table kitchen.preview_pairings enable row level security;
revoke all on kitchen.preview_pairings from public, anon, authenticated;

create function public.manager_pair(p_action text, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  target bytea;
begin
  if not exists(select from management.managers where user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  if p_action in ('approve','revoke') and (p_code is null or p_code !~ '^[A-F0-9]{16}$') then
    raise invalid_parameter_value;
  end if;
  if p_action='approve' then
    insert into kitchen.preview_pairings(code,expires_at) values(p_code,now()+interval '10 minutes')
      on conflict(code) do update set expires_at=excluded.expires_at
      where preview_pairings.digest is null;
  elsif p_action='revoke' then
    delete from kitchen.preview_pairings where code=p_code returning digest into target;
    update kitchen.preview_terminals set enabled=false where token_digest=target and not can_print;
  elsif p_action is distinct from 'list' then
    raise invalid_parameter_value;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('code',p.code,'connected',p.digest is not null)
    order by p.expires_at desc) from kitchen.preview_pairings p
    left join kitchen.preview_terminals t on t.token_digest=p.digest
    where (p.digest is null and p.expires_at>now()) or (t.enabled and not t.can_print)), '[]'::jsonb);
end;
$$;

create function public.pair_preview(p_terminal_token text)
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
      where token_digest=fingerprint and enabled and not can_print);
  end if;
  insert into kitchen.preview_terminals(token_digest,can_print) values(fingerprint,false)
    on conflict(token_digest) do update set enabled=true where not preview_terminals.can_print;
  if not found then return false; end if;
  update kitchen.preview_pairings set digest=fingerprint where code=short_code;
  return true;
end;
$$;
revoke all on function public.manager_pair(text,text),public.pair_preview(text) from public,anon,authenticated;
grant execute on function public.manager_pair(text,text) to authenticated;
grant execute on function public.pair_preview(text) to anon;
commit;
