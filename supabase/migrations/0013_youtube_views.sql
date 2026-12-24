-- Leaderboard views now come from the YouTube API, not from numbers members type in.
-- Nothing is deleted. It ADDS two columns, zeroes the old typed numbers (the production board was
-- empty) and drops the trigger that used to copy typed views onto the board. That trigger and its
-- function were created by migrations 0009 and 0012 for this feature only.
-- After this, only the server (service key, via POST /api/leaderboard) can put views on the board.

alter table public.leaderboard_entries add column if not exists top_video_id text not null default '' check (char_length(top_video_id) <= 11);
alter table public.leaderboard_entries add column if not exists refreshed_at timestamptz;

update public.leaderboard_entries set top_views = 0, top_platform = '' where top_views <> 0 or top_platform <> '';

drop trigger if exists workspaces_leaderboard on public.workspaces;
drop function if exists public.refresh_leaderboard_entry();
