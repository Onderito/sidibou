-- Remplacer uniquement UUID_DU_COMPTE par le User UID vérifié dans Authentication > Users.
with cible as (
  select id from auth.users
  where id = 'UUID_DU_COMPTE'::uuid
    and email_confirmed_at is not null
    and deleted_at is null
), ajout as (
  insert into management.managers (user_id)
  select id from cible
  on conflict (user_id) do nothing
  returning user_id
)
select case
  when exists (select from ajout) then 'Accès activé'
  when exists (select from cible) then 'Accès déjà actif'
  else 'Compte absent ou non confirmé'
end as resultat;
