-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Every idntt collection the scanner has seen, for the "see all their objekts" view.
create table if not exists public.collections (
  collection_id text primary key,
  member text not null,
  season text,
  collection_no text,
  class text,
  image text not null,
  background text,
  first_seen timestamptz not null default now()
);
create index if not exists collections_member on public.collections (lower(member));
alter table public.collections enable row level security;
grant all on public.collections to service_role;

-- start the catalogue with what's already found
insert into public.collections (collection_id, member, season, collection_no, class, image, background)
select data->>'collectionId', member, data->>'season', data->>'collectionNo', data->>'class', data->>'image', data->>'background'
from public.objekts
on conflict do nothing;
