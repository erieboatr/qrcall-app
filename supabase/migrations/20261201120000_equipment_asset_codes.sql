-- Asset codes for equipment (every plant), plus duplicate protection.
--
-- RUN THIS IN THE SUPABASE SQL EDITOR BEFORE MERGING the "equipment asset codes" change.
-- Safe to run more than once.
--
-- What it does:
--   1. equipment.asset_code: optional text, e.g. "323" or "PPI-0042". Printed on QR labels
--      as "#323" and put in the QR link as &id=323 (the same format as PPI's first stickers).
--   2. service_calls.asset_code: optional text. The call form saves the asset code from the
--      QR link here, so techs and the board can see exactly which machine it was.
--   3. Removes exact duplicate equipment rows that no call points to (today only the three
--      leftover "Demo ..." rows under plant_id 'qrcall' are doubled), then adds a unique
--      index so the same machine (plant + name + location + asset code) cannot be added twice.
--   4. A call's equipment link becomes "set empty" when that machine is deleted, so a plant
--      admin can delete a machine without losing its past calls.
--
-- What it does NOT change: row security and grants. Browsers can still READ equipment and
-- still cannot add, change or delete it (see supabase/after-deploy/lock-admin-tables.sql).
-- Plant admins change equipment only through the website's server after signing in.

alter table public.equipment add column if not exists asset_code text;
alter table public.service_calls add column if not exists asset_code text;

-- Tidy: blank asset codes count as "none".
update public.equipment set asset_code = null where asset_code is not null and btrim(asset_code) = '';

-- Remove exact duplicates (keep the oldest), but only rows no service call points to.
delete from public.equipment e
using public.equipment keep
where keep.plant_id is not distinct from e.plant_id
  and lower(btrim(keep.name)) = lower(btrim(e.name))
  and lower(coalesce(btrim(keep.location), '')) = lower(coalesce(btrim(e.location), ''))
  and coalesce(btrim(keep.asset_code), '') = coalesce(btrim(e.asset_code), '')
  and (keep.created_at, keep.id::text) < (e.created_at, e.id::text)
  and not exists (select 1 from public.service_calls s where s.equipment_id = e.id);

create index if not exists equipment_plant_id_idx on public.equipment (plant_id);

create unique index if not exists equipment_plant_name_location_asset_key
  on public.equipment (
    plant_id,
    lower(btrim(name)),
    lower(coalesce(btrim(location), '')),
    coalesce(btrim(asset_code), '')
  );

-- Deleting a machine keeps its old calls (they already store the name and location as text).
alter table public.service_calls drop constraint if exists service_calls_equipment_id_fkey;
alter table public.service_calls
  add constraint service_calls_equipment_id_fkey
  foreign key (equipment_id) references public.equipment (id) on delete set null;

-- Check: should list asset_code for both tables.
select table_name, column_name
from information_schema.columns
where table_schema = 'public' and column_name = 'asset_code'
order by table_name;
