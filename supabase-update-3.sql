-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Adds tripleS and ARTMS: every ranking and collection now says which group it's for.
alter table public.rankings add column if not exists artist text not null default 'idntt';
alter table public.collections add column if not exists artist text not null default 'idntt';
create index if not exists rankings_artist on public.rankings (artist, created_at desc);
create index if not exists collections_artist on public.collections (artist, season, collection_no);

-- every season and collection number found so far, with how many members have it
create or replace view public.collection_index as
  select artist, season, collection_no, count(*)::int as members
  from public.collections
  group by artist, season, collection_no;
grant select on public.collection_index to service_role;
