-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Lets the scanner go back through history several times, a little shifted each time,
-- so it also finds collections that only have a few copies.
alter table public.scan_state add column if not exists pass int not null default 0;
