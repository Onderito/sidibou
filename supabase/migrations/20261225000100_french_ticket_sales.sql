-- Ticket cuisine en français, thaï et arabe. Ventes par plat sur le mois.
begin;
alter table kitchen.items add column name_fr text;
alter table kitchen.modifiers add column name_fr text;
-- Noms de cuisine : sandwichs et grillades se distinguent sans regarder la carte.
update kitchen.items i set name_fr=v.name from (values
  (1,'Salade tunisienne'),(2,'Brik tunisien'),(3,'Brik au poulet'),(4,'Salade méchouia'),(5,'Tajine tunisien'),
  (6,'Loubia à la viande'),(7,'Jilbena'),(8,'Pâtes tunisiennes'),(9,'Couscous'),(10,'Mloukhiya'),(11,'Keftaji'),
  (12,'Sandwich brochette de poulet'),(13,'Sandwich bœuf Wagyu'),(14,'Sandwich kefta'),(15,'Sandwich merguez'),(16,'Sandwich mixte'),
  (17,'Brochettes de poulet'),(18,'Brochettes de bœuf Wagyu'),(19,'Merguez grillées'),(20,'Kefta grillée'),(21,'Grillade mixte'),
  (22,'Chapati tunisien'),(23,'Fricassé tunisien'),(24,'Frites maison'),(25,'Tiramisu Nutella'),(26,'Tiramisu spéculoos'),
  (27,'Café'),(28,'Eau'),(29,'Coca-Cola'),(30,'Fanta orange'),(31,'Sprite')) v(n,name)
  where i.id=('a86b5e7a-18d1-4890-8d70-0000000000'||lpad(v.n::text,2,'0'))::uuid;
update kitchen.modifiers m set name_fr=v.name from (values
  ('mechouia','Slata méchouia'),('harissa','Harissa'),('mayo','Mayonnaise'),('ketchup','Ketchup'),('bbq','Sauce barbecue'),
  ('kiri','Supplément Kiri'),('meat','Supplément viande'),('mild','Sans piment'),('onion','Sans oignon'),('apart','Sauce à part')) v(code,name)
  where m.code=v.code;

-- Un nom manquant n'empêche jamais une commande : la ligne garde le thaï et l'arabe.
create function kitchen.french_ticket() returns trigger language plpgsql set search_path='' as $$
begin
  new.ticket := jsonb_set(new.ticket,'{lines}',coalesce((
    select jsonb_agg(l.value||jsonb_strip_nulls(jsonb_build_object('name_fr',i.name_fr||coalesce(
        (select string_agg(E'\n  + '||coalesce(m.name_fr,x.value),'' order by x.ordinality)
          from jsonb_array_elements_text(coalesce(c.value->'options','[]')) with ordinality x
          left join kitchen.modifiers m on m.code=x.value),''))) order by l.ordinality)
    from jsonb_array_elements(new.ticket->'lines') with ordinality l
    left join jsonb_array_elements((select cart from kitchen.orders where id=new.order_id)) with ordinality c on c.ordinality=l.ordinality
    left join kitchen.items i on i.id=(c.value->>'item_id')::uuid),new.ticket->'lines'));
  return new;
end; $$;
revoke all on function kitchen.french_ticket() from public, anon, authenticated;
create trigger french_ticket before insert on kitchen.print_jobs for each row
  when (jsonb_typeof(new.ticket->'lines')='array') execute function kitchen.french_ticket();

-- Plats payés dans Sidi Bou pendant le mois de p_day (heure de Phuket), les plus vendus d'abord.
create function public.manager_sales(p_day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  first_day date := date_trunc('month',p_day::timestamp)::date;
begin
  if not exists(select from management.managers where user_id=auth.uid()) then raise insufficient_privilege; end if;
  if p_day is null or not isfinite(p_day) then raise exception 'Invalid date'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('item',s.item,'quantity',s.quantity,'total',s.total)
      order by s.quantity desc,s.total desc,s.item) from (
    select c.value->>'item_id' item,sum((l.value->>'quantity')::int) quantity,
      sum((l.value->>'quantity')::bigint*(l.value->>'unit_price_satang')::bigint) total
    from kitchen.payments p
      join kitchen.orders o on o.payment_id=p.id
      join kitchen.print_jobs j on j.order_id=o.id
      cross join lateral jsonb_array_elements(j.ticket->'lines') with ordinality l
      join lateral jsonb_array_elements(o.cart) with ordinality c on c.ordinality=l.ordinality
    where p.cancelled_at is null
      and p.created_at >= first_day::timestamp at time zone 'Asia/Bangkok'
      and p.created_at < (first_day+interval '1 month') at time zone 'Asia/Bangkok'
    group by 1) s),'[]');
end; $$;
revoke all on function public.manager_sales(date) from public, anon, authenticated;
grant execute on function public.manager_sales(date) to authenticated;
commit;
