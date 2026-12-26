-- A member links ONE YouTube channel and proves it is theirs with a code placed in the channel's
-- public description. The leaderboard then reads that channel's views from the YouTube API.
-- Safe on top of 0009, 0012 and 0013: it only ADDS columns and one index. Nothing is deleted.
--
--   channel_id / verified_at        the proven channel (unique: one member per channel)
--   pending_channel_id / pending_handle / verify_code   a channel being proved, and its code
--   checked_at                      when the member last started or ran a check (rate limit)
-- The browser still has no access to this table (row-level security on, no policies).

alter table public.leaderboard_entries add column if not exists channel_id text check (channel_id is null or char_length(channel_id) <= 64);
alter table public.leaderboard_entries add column if not exists verified_at timestamptz;
alter table public.leaderboard_entries add column if not exists pending_channel_id text check (pending_channel_id is null or char_length(pending_channel_id) <= 64);
alter table public.leaderboard_entries add column if not exists pending_handle text not null default '' check (char_length(pending_handle) <= 40);
alter table public.leaderboard_entries add column if not exists verify_code text not null default '' check (char_length(verify_code) <= 40);
alter table public.leaderboard_entries add column if not exists checked_at timestamptz;

create unique index if not exists leaderboard_entries_channel_unique
  on public.leaderboard_entries (channel_id) where verified_at is not null;
