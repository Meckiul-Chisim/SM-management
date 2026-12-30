-- Optional YouTube publishing, kept apart from the read-only Leaderboard connection.
-- Safe on top of 0017: it only WIDENS one rule and ADDS one table. Nothing is deleted.
--
--   platform_connections.provider   now also allows 'youtube_publish' (the upload permission).
--                                   The existing 'youtube' row (read-only, Leaderboard) is untouched,
--                                   so a member can have either, both, or neither.
--   youtube_upload_log              one row each time the server hands out an upload token. It lets
--                                   the server cap uploads per member and for the whole app, because
--                                   YouTube charges every upload against one shared daily quota.
--
-- The browser has no access to the log: row-level security is on and there are no policies.

alter table public.platform_connections drop constraint if exists platform_connections_provider_check;
alter table public.platform_connections add constraint platform_connections_provider_check check (provider in ('youtube', 'youtube_publish'));

create table if not exists public.youtube_upload_log (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  issued_at timestamptz not null default now()
);
create index if not exists youtube_upload_log_user_idx on public.youtube_upload_log (user_id, issued_at desc);
create index if not exists youtube_upload_log_time_idx on public.youtube_upload_log (issued_at desc);

alter table public.youtube_upload_log enable row level security;
