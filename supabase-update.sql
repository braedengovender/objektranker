-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- (Your rankings table from before stays as it is.)

-- the newest objekt found for each member
create table if not exists public.objekts (
  member text primary key,
  token_id bigint not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- where the chain scan got to, so each refresh only reads new tokens
create table if not exists public.scan_state (
  id int primary key default 1,
  newest bigint,
  backfill bigint,
  running_until timestamptz not null default 'epoch',
  scanned_at timestamptz
);
insert into public.scan_state (id) values (1) on conflict do nothing;

alter table public.objekts enable row level security;
alter table public.scan_state enable row level security;
grant all on public.objekts, public.scan_state to service_role;
