-- Server-only manual plan grants. These never create or impersonate a Dodo subscription.
create table if not exists public.admin_plan_overrides (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_id text not null check (plan_id = 'agency'),
  active boolean not null default true,
  reason text not null default 'Administrative Agency access grant',
  granted_by text not null default 'platform_admin',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_plan_overrides enable row level security;
revoke all on table public.admin_plan_overrides from public, anon, authenticated;
grant all on table public.admin_plan_overrides to service_role;
