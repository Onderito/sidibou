-- Execute once per test terminal. Enter the returned secret directly in the app.
with credential as materialized (
  select gen_random_uuid()::text || gen_random_uuid()::text as token
), saved as (
  insert into kitchen.preview_terminals(token_digest)
    select sha256(convert_to(token, 'UTF8')) from credential returning token_digest
)
select token as terminal_token from credential, saved;
