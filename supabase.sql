-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.rankings (
  id bigint generated always as identity primary key,
  ranking text[] not null,
  country text,
  pool text not null default 'all',
  voter text,
  created_at timestamptz not null default now()
);
create index if not exists rankings_created_at on public.rankings (created_at desc);
create index if not exists rankings_voter on public.rankings (voter, created_at desc);

-- Row level security on, with no public policies: only the site's server functions
-- (using the service role key) can read or write.
alter table public.rankings enable row level security;
