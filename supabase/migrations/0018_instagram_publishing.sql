-- Instagram publishing connection support. Existing YouTube connections are preserved.
alter table public.platform_connections
  drop constraint if exists platform_connections_provider_check;

alter table public.platform_connections
  add constraint platform_connections_provider_check
  check (provider in ('youtube', 'instagram'));

alter table public.platform_connections
  add column if not exists token_expires_at timestamptz;

-- A durable publishing history. OAuth credentials remain in platform_connections and
-- are never readable from the browser. This table intentionally has no client policies.
create table if not exists public.publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'instagram'),
  account_id text not null,
  media_type text not null check (media_type in ('IMAGE', 'REELS')),
  media_url text not null,
  caption text not null default '',
  status text not null default 'queued'
    check (status in ('queued', 'publishing', 'published', 'failed')),
  external_post_id text,
  error_message text,
  scheduled_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists publishing_jobs_user_created_idx
  on public.publishing_jobs(user_id, created_at desc);
create index if not exists publishing_jobs_due_idx
  on public.publishing_jobs(status, scheduled_at)
  where status = 'queued' and scheduled_at is not null;

alter table public.publishing_jobs enable row level security;
-- No browser policies: all access goes through authenticated server endpoints.
