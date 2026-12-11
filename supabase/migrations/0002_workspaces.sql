-- One workspace (brands, posts, calendar, follow-ups) per account. Safe to run on top of
-- 0001; it only ADDS a table. Run it in Supabase -> SQL Editor.
--
-- The browser reads and writes this table directly with the signed-in person's token.
-- Row-level security makes sure a person can only ever touch their own row.

create table if not exists public.workspaces (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  data        jsonb not null,
  -- Goes up by one on every save. A save only succeeds if the revision it started from is
  -- still current, so a second device cannot silently overwrite newer work.
  revision    bigint not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint workspaces_data_size check (pg_column_size(data) < 8000000)
);

alter table public.workspaces enable row level security;

drop policy if exists "read own workspace" on public.workspaces;
create policy "read own workspace" on public.workspaces for select using (auth.uid() = user_id);

drop policy if exists "create own workspace" on public.workspaces;
create policy "create own workspace" on public.workspaces for insert with check (auth.uid() = user_id);

drop policy if exists "update own workspace" on public.workspaces;
create policy "update own workspace" on public.workspaces for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- No delete policy: deleting the account removes the row (on delete cascade).
