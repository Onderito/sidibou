begin;
create schema if not exists management;
revoke all on schema management from public, anon, authenticated;

create table management.managers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table management.managers enable row level security;

create table management.days (
  business_day date primary key,
  sales bigint not null check (sales between 0 and 999999999),
  guests integer check (guests between 0 and 9999),
  supplies bigint not null check (supplies between 0 and 999999999),
  wages bigint not null check (wages between 0 and 999999999),
  bills bigint not null check (bills between 0 and 999999999),
  other bigint not null check (other between 0 and 999999999),
  balance bigint generated always as (sales-supplies-wages-bills-other) stored,
  revision integer not null default 1,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
alter table management.days enable row level security;
revoke all on all tables in schema management from public, anon, authenticated;

-- Montants en satangs. Une seule fiche par date pour le restaurant.
create function public.manager_day(p_day date, p_values jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result management.days;
  values_in management.days;
begin
  if not exists (select from management.managers where user_id=actor) then
    raise insufficient_privilege;
  end if;
  if p_day is null or not isfinite(p_day) or p_day > (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'Invalid date';
  end if;
  if p_values is null then
    select * into result from management.days where business_day=p_day;
    if not found then return '{}'::jsonb; end if;
  else
    select * into values_in from jsonb_populate_record(null::management.days,p_values);
    if values_in.revision=0 then
      insert into management.days(business_day,sales,guests,supplies,wages,bills,other,updated_by)
      values(p_day,values_in.sales,values_in.guests,values_in.supplies,values_in.wages,values_in.bills,values_in.other,actor)
      returning * into result;
    else
      update management.days set sales=values_in.sales, guests=values_in.guests,
        supplies=values_in.supplies,wages=values_in.wages,bills=values_in.bills,other=values_in.other,
        revision=revision+1,updated_by=actor,updated_at=now()
      where business_day=p_day and revision=values_in.revision returning * into result;
      if not found then raise exception 'Conflict' using errcode='23505'; end if;
    end if;
  end if;
  return to_jsonb(result)-'updated_by';
end;
$$;
revoke all on function public.manager_day(date,jsonb) from public,anon,authenticated;
grant execute on function public.manager_day(date,jsonb) to authenticated;
commit;
