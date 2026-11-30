-- Public demo plant (id = QRcall): sample machines, a private leads table,
-- rate-limit log, and a rule that demo calls must be inserted by the server
-- (so the website can apply rate limits and keep phone numbers off the public
-- service_calls table). Real plants such as ppi are not changed, except that
-- the operator insert policy is restated so it no longer allows a browser to
-- insert a row with plant_id = 'QRcall'.

-- Sample machines used by the on-screen QR codes and the printable sheet.
insert into public.equipment (name, location, plant_id, default_priority)
select 'Conveyor 1', 'Line 1', 'QRcall', 'Medium'
where exists (select 1 from public.plants where id = 'QRcall')
  and not exists (
    select 1 from public.equipment
    where plant_id = 'QRcall' and name = 'Conveyor 1'
  );

insert into public.equipment (name, location, plant_id, default_priority)
select 'Filler', 'Filling Room', 'QRcall', 'Medium'
where exists (select 1 from public.plants where id = 'QRcall')
  and not exists (
    select 1 from public.equipment
    where plant_id = 'QRcall' and name = 'Filler'
  );

insert into public.equipment (name, location, plant_id, default_priority)
select 'Case Packer', 'Packing', 'QRcall', 'Medium'
where exists (select 1 from public.plants where id = 'QRcall')
  and not exists (
    select 1 from public.equipment
    where plant_id = 'QRcall' and name = 'Case Packer'
  );

-- Demo leads are server-only. Browsers must not read or write this table.
-- service_call_id is a plain uuid (no foreign key) so a lead can be saved
-- first, then the matching service call, and the SMS function can find the
-- lead when the existing sms-on-new-call trigger runs.
create table if not exists public.demo_leads (
  id uuid primary key default gen_random_uuid(),
  service_call_id uuid,
  name text,
  company text,
  phone text,
  consented boolean not null default false,
  equipment_name text,
  location text,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists demo_leads_created_at_idx
  on public.demo_leads (created_at desc);

create index if not exists demo_leads_service_call_id_idx
  on public.demo_leads (service_call_id);

alter table public.demo_leads enable row level security;
revoke all on table public.demo_leads from public, anon, authenticated;
grant all on table public.demo_leads to service_role;

-- Hashed visitor IPs, used only to rate-limit the public demo form.
create table if not exists public.demo_submit_log (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists demo_submit_log_ip_created_idx
  on public.demo_submit_log (ip_hash, created_at desc);

alter table public.demo_submit_log enable row level security;
revoke all on table public.demo_submit_log from public, anon, authenticated;
grant all on table public.demo_submit_log to service_role;

-- Operators at real plants can still submit a call from a QR code in the
-- browser. Demo-plant calls must go through the website's server.
drop policy if exists service_calls_insert_operator on public.service_calls;
create policy service_calls_insert_operator
  on public.service_calls
  for insert
  to anon, authenticated
  with check (plant_id is distinct from 'QRcall');

-- Completes open QRcall (demo) calls older than one hour. Refuses to touch
-- any other plant. Called from the website; service_role only.
create or replace function public.qrcall_clear_old_demo_calls()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  update public.service_calls
     set status = 'Completed',
         completed_at = coalesce(completed_at, now()),
         updated_at = now(),
         work_notes = case
           when work_notes is null or btrim(work_notes) = '' then 'Demo call auto-cleared after one hour.'
           else work_notes
         end
   where plant_id = 'QRcall'
     and status in ('Open', 'Waiting', 'Arrived', 'Needs More Work')
     and submitted_at < now() - interval '1 hour';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.qrcall_clear_old_demo_calls() from public, anon, authenticated;
grant execute on function public.qrcall_clear_old_demo_calls() to service_role;

notify pgrst, 'reload schema';
