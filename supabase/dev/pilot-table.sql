-- Private test table. The returned link is valid only on the development Mac.
insert into kitchen.dining_tables(label) values ('PILOTE-1') on conflict(label) do nothing;
select 'http://127.0.0.1:3002/?table=' || qr_token::text as lien_test_mac
from kitchen.dining_tables where label='PILOTE-1' and active;
