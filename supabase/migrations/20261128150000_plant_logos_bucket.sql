-- Plant logos: a public Storage bucket for the pictures plant admins upload.
--
-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query > paste > Run).
-- It is safe to run more than once.
--
-- What it does:
--   * Creates the public Storage bucket "plant-logos" (PNG or JPG, 2 MB or less each).
--     Anyone can VIEW a logo (plant pages and phone icons need that), but only the server
--     can add or remove one: uploads go through /api/plant/logo with the service-role key,
--     so no extra upload policy is created and the browser (anon key) cannot upload.
--   * Makes sure public.plants has a logo_url column. It already exists today (PPI uses
--     "/ppi-logo.png"), so this normally changes nothing.
--
-- It does not change any existing plant, technician, schedule or service call.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plant-logos', 'plant-logos', true, 2097152, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

alter table public.plants add column if not exists logo_url text;
