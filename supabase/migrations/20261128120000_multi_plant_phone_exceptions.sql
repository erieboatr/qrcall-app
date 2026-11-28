-- Multi-plant exceptions: let approved mobile numbers be technicians at more than one plant.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query > paste > Run).
-- It is safe to run more than once.
--
-- Before this migration, the database had UNIQUE (phone) on public.technicians, so a
-- mobile number could exist on only one technician row and therefore at only one plant.
--
-- What it does:
--   * Adds public.multi_plant_phones: the owner's list of numbers allowed at more than one
--     plant. It starts EMPTY, so right after this runs everyone is still limited to one
--     plant exactly as before. The browser (anon key) cannot read or change this list.
--     The owner manages it from /admin (it goes through the server and needs
--     TECH_SESSION_SECRET), or with the SQL at the bottom of this file.
--   * Replaces UNIQUE (phone) with UNIQUE (plant_id, phone): a number still appears once
--     per plant.
--   * Adds a trigger that keeps the one-plant rule for every number NOT on the list. It
--     compares the last 10 digits, so "(419) 555-0100" and "4195550100" count as the same
--     number. Rows that already exist are not touched; the check runs only when a row is
--     added or its phone/plant changes.
--   * Adds public.is_multi_plant_phone(phone): returns only true/false so the signup page
--     can decide whether to add an approved number to a second plant.
--
-- Text-message STOP replies already turn off every technician row with that number, so
-- STOP applies to all plants for a multi-plant number.

create or replace function public.qrcall_phone_key(p_phone text)
returns text
language sql
immutable
as $$
  select case
    when length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) >= 10
      then right(regexp_replace(p_phone, '\D', '', 'g'), 10)
    else null
  end
$$;

create table if not exists public.multi_plant_phones (
  phone_key text primary key check (phone_key ~ '^[0-9]{10}$'),
  label text,
  created_at timestamptz not null default now()
);

alter table public.multi_plant_phones enable row level security;
revoke all on table public.multi_plant_phones from public, anon, authenticated;
grant select, insert, update, delete on table public.multi_plant_phones to service_role;

create or replace function public.is_multi_plant_phone(p_phone text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from multi_plant_phones where phone_key = qrcall_phone_key(p_phone)
  )
$$;

revoke all on function public.is_multi_plant_phone(text) from public;
grant execute on function public.is_multi_plant_phone(text) to anon, authenticated, service_role;

-- One row per number per plant (was: one row per number, anywhere).
alter table public.technicians drop constraint if exists technicians_phone_key;
create unique index if not exists technicians_plant_phone_key
  on public.technicians (plant_id, phone);

create or replace function public.enforce_one_plant_per_phone()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_key text := qrcall_phone_key(new.phone);
begin
  if tg_op = 'UPDATE'
     and new.phone is not distinct from old.phone
     and new.plant_id is not distinct from old.plant_id then
    return new;
  end if;

  if exists (
    select 1
    from technicians t
    where t.id <> new.id
      and (t.phone = new.phone or (new_key is not null and qrcall_phone_key(t.phone) = new_key))
      and lower(t.plant_id) is distinct from lower(new.plant_id)
  ) and not exists (
    select 1 from multi_plant_phones m where m.phone_key = new_key
  ) then
    raise exception 'phone_at_other_plant'
      using errcode = '23505',
            hint = 'This mobile number is already at a different plant. Only numbers the owner approves can be at more than one plant.';
  end if;

  return new;
end;
$$;

drop trigger if exists technicians_one_plant_per_phone on public.technicians;
create trigger technicians_one_plant_per_phone
  before insert or update of phone, plant_id on public.technicians
  for each row execute function public.enforce_one_plant_per_phone();

notify pgrst, 'reload schema';

-- OPTIONAL: approve your own number right here instead of using /admin.
-- Replace the number, remove the two leading dashes, and run just that line:
-- insert into public.multi_plant_phones (phone_key, label) values (public.qrcall_phone_key('419-555-0100'), 'Owner') on conflict (phone_key) do nothing;
