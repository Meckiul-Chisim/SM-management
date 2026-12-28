-- Creator network: an optional public profile, following, and reports.
-- Safe on top of 0016: it only ADDS two columns and two tables. Nothing is deleted or changed.
--
--   leaderboard_entries.bio              a short plain-text line, at most 160 characters
--   leaderboard_entries.profile_public   the member chose to appear in the Network (default off)
--   creator_follows                      who follows whom (a member cannot follow themself)
--   creator_reports                      a member's report about another profile, one per pair
--
-- A profile can only be public when the member has a verified YouTube channel (the server checks
-- this), so the name shown is a channel the member really owns.
-- The browser has no access to these tables: row-level security is on and there are no policies.
-- Only the server, with its service key, reads and writes them.

alter table public.leaderboard_entries add column if not exists bio text not null default '' check (char_length(bio) <= 160);
alter table public.leaderboard_entries add column if not exists profile_public boolean not null default false;

create table if not exists public.creator_follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists creator_follows_followee_idx on public.creator_follows (followee_id);

create table if not exists public.creator_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  target_id   uuid not null references auth.users (id) on delete cascade,
  reason      text not null default '' check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  unique (reporter_id, target_id),
  check (reporter_id <> target_id)
);

alter table public.creator_follows enable row level security;
alter table public.creator_reports enable row level security;
