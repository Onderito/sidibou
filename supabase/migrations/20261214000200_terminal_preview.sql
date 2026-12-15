-- Read-only credentials issued by the operator to individual preview terminals.
create table kitchen.preview_terminals (
  token_digest bytea primary key,
  created_at timestamptz not null default now(),
  enabled boolean not null default true
);
alter table kitchen.preview_terminals enable row level security;

create function public.preview_kitchen_tickets(p_terminal_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if length(p_terminal_token) is distinct from 72 or not exists (
    select 1 from kitchen.preview_terminals
    where enabled and token_digest = sha256(convert_to(p_terminal_token, 'UTF8'))
  ) then raise insufficient_privilege using message = 'Terminal unavailable'; end if;

  return coalesce((select jsonb_agg(j.ticket order by j.order_id desc)
    from (select order_id, ticket from kitchen.print_jobs where state = 'pending'
      order by order_id desc limit 10) j), '[]'::jsonb);
end;
$$;
revoke all on function public.preview_kitchen_tickets(text) from public, anon, authenticated;
grant execute on function public.preview_kitchen_tickets(text) to anon;
