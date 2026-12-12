-- Connected platform accounts (YouTube today). Safe to run on top of 0001-0003; it only
-- ADDS a table. Run it in Supabase -> SQL Editor.
--
-- The stored login (refresh_token_enc) is encrypted by the server before it is saved.
-- Row-level security is ON with NO policies, so the browser (anon key) can never read or
-- write this table. Only the server, using the service key, can.

create table if not exists public.platform_connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  provider           text not null check (provider in ('youtube')),
  account_id         text not null default '',
  account_name       text not null default '',
  scopes             text not null default '',
  refresh_token_enc  text not null,
  -- needs_reconnect: the platform no longer accepts the saved login (access was removed).
  status             text not null default 'active' check (status in ('active', 'needs_reconnect')),
  connected_at       timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.platform_connections enable row level security;
-- Intentionally no policies.
