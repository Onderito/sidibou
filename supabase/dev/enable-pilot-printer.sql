-- Run once after checking paper and GPOS. Never authorize a backlog blindly.
do $$
begin
  if exists(select from kitchen.print_jobs where state in ('pending','sending','needs_review')) then
    raise exception 'Check outstanding jobs first';
  end if;
  if exists(select from kitchen.preview_terminals where enabled and can_print) then
    raise exception 'Printer already paired';
  end if;
end;
$$;
with credential as materialized (
  select gen_random_uuid()::text || gen_random_uuid()::text as token
), saved as (
  insert into kitchen.preview_terminals(token_digest,can_print)
  select sha256(convert_to(token,'UTF8')),true from credential returning token_digest
)
select token as printer_token from credential,saved;
