-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Lets the catalogue keep unit objekts (two or more members on one card).
alter table public.collections add column if not exists members text;
alter table public.collections add column if not exists unit_name text;
