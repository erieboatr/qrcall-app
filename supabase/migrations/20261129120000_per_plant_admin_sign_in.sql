-- Per-plant admin passwords and an owner sign-in (security upgrade, phase 1).
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query > paste > Run).
-- It is safe to run more than once, and safe to run BEFORE the matching code is deployed:
-- it only adds two new tables and one function. Nothing existing is changed, so the live
-- site, technician PINs and technician phone sign-ins keep working exactly as before.
--
-- What it adds:
--   * public.plant_admins   one admin password per plant (stored only as a scrypt hash),
--                           plus a lockout counter (5 wrong tries = locked 15 minutes).
--   * public.owner_account  one row: the QRcall owner's password hash, lockout counter,
--                           a one-time setup code (hash only), and empty columns for the
--                           phase 2 authenticator-app codes (totp_*), not used yet.
--   * public.qrcall_owner_setup_code()  makes a one-time code (good for 30 minutes) that
--                           lets the owner choose or reset the owner password at
--                           qrcall.app/admin. Only someone signed in to the Supabase
--                           dashboard can run it; the website and browsers cannot.
--
-- The browser (anon key) and signed-in Supabase users cannot read or change either table.
-- Only the website's server (service role) can.
--
-- To make a setup code (first-time setup, or if you forget the owner password), run:
--     select public.qrcall_owner_setup_code();

create table if not exists public.plant_admins (
  plant_id text primary key references public.plants(id) on delete cascade,
  password_hash text not null check (password_hash like 'scrypt$%'),
  session_version integer not null default 1,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.plant_admins enable row level security;
revoke all on table public.plant_admins from public, anon, authenticated;
grant select, insert, update, delete on table public.plant_admins to service_role;

create table if not exists public.owner_account (
  id boolean primary key default true check (id),
  password_hash text check (password_hash is null or password_hash like 'scrypt$%'),
  session_version integer not null default 1,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  setup_code_hash text,
  setup_code_expires_at timestamptz,
  -- Phase 2 (authenticator app). Not used yet.
  totp_secret text,
  totp_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.owner_account enable row level security;
revoke all on table public.owner_account from public, anon, authenticated;
grant select, insert, update, delete on table public.owner_account to service_role;

insert into public.owner_account (id) values (true) on conflict (id) do nothing;

create or replace function public.qrcall_owner_setup_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  raw text := replace(gen_random_uuid()::text, '-', '');
begin
  insert into owner_account (id) values (true) on conflict (id) do nothing;
  update owner_account
     set setup_code_hash = encode(sha256(convert_to(raw, 'UTF8')), 'hex'),
         setup_code_expires_at = now() + interval '30 minutes',
         failed_attempts = 0,
         locked_until = null,
         updated_at = now()
   where id;
  -- Shown as 8 groups of 4 so it is easy to copy; dashes are ignored when it is typed in.
  return regexp_replace(raw, '(.{4})(?!$)', '\1-', 'g');
end;
$$;

-- Only the dashboard (postgres) may make codes. Not the website, not browsers.
revoke all on function public.qrcall_owner_setup_code() from public, anon, authenticated, service_role;
