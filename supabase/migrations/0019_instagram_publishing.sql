-- Optional Instagram publishing (Reels).
--
--   platform_connections.provider   now also allows 'instagram'. Existing rows are untouched.
--   platform_connections.expires_at when the saved Instagram login stops working (Instagram logins
--                                   last 60 days and are renewed on use). Null for other providers.
--   instagram_publish_log           one row per Reel started, so the server can cap posts per member.
--
-- The browser has no access to the log: row-level security is on and there are no policies.

alter table public.platform_connections drop constraint if exists platform_connections_provider_check;
alter table public.platform_connections add constraint platform_connections_provider_check check (provider in ('youtube', 'youtube_publish', 'instagram'));
alter table public.platform_connections add column if not exists expires_at timestamptz;

create table if not exists public.instagram_publish_log (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  issued_at timestamptz not null default now()
);
create index if not exists instagram_publish_log_user_idx on public.instagram_publish_log (user_id, issued_at desc);

alter table public.instagram_publish_log enable row level security;
-- Intentionally no policies.
