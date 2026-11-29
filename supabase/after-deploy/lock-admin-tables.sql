-- OPTIONAL, recommended: stop browsers from changing schedules, equipment and plants directly.
--
-- RUN THIS ONLY AFTER the "per-plant admin sign-in" change is merged and live on Vercel,
-- and you have checked that saving a schedule on qrcall.app/<plant>/admin works.
-- (Before that change, the admin pages saved schedules straight from the browser, so
-- running this too early would make "Save Weekly Rules" fail.)
--
-- Why: until now the public browser key could add, change and delete rows in these
-- tables, so the admin password only hid the buttons. After the new code, all admin
-- changes go through the website's server, which checks the plant/owner sign-in. This
-- removes the browser's write access so the sign-in really protects them.
--
-- What stays the same: everyone can still READ these tables (the status board, call form
-- and plant pages need that). The technicians table is NOT changed here, because tech
-- sign-up still saves from the browser; that is a later step.
--
-- Safe to run more than once. To undo, see the bottom of this file.

drop policy if exists "Allow public insert" on public.schedules;
drop policy if exists "Allow public update" on public.schedules;
drop policy if exists "Allow public delete" on public.schedules;
revoke insert, update, delete on table public.schedules from anon, authenticated;

drop policy if exists "Public write overrides" on public.schedule_overrides;
drop policy if exists "Allow public delete" on public.schedule_overrides;
revoke insert, update, delete on table public.schedule_overrides from anon, authenticated;

drop policy if exists "Allow public insert" on public.equipment;
drop policy if exists "Allow public update" on public.equipment;
revoke insert, update, delete on table public.equipment from anon, authenticated;

revoke insert, update, delete on table public.plants from anon, authenticated;

-- Undo (only if something you rely on stops working; paste and run):
--   grant insert, update, delete on table public.schedules, public.schedule_overrides, public.equipment to anon, authenticated;
--   create policy "Allow public insert" on public.schedules for insert to public with check (true);
--   create policy "Allow public update" on public.schedules for update to public using (true);
--   create policy "Allow public delete" on public.schedules for delete to anon, authenticated using (true);
--   create policy "Public write overrides" on public.schedule_overrides for all to anon, authenticated using (true) with check (true);
--   create policy "Allow public insert" on public.equipment for insert to public with check (true);
--   create policy "Allow public update" on public.equipment for update to public using (true);
