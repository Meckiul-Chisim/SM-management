create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table public.workspaces (user_id uuid primary key references auth.users(id), data jsonb not null, revision bigint default 1);
create table public.admin_plan_overrides (user_id uuid, active boolean, plan_id text, expires_at timestamptz);
create table public.subscriptions (user_id uuid, plan_id text, status text, past_due_ends_at timestamptz);
grant usage on schema public, auth to authenticated, service_role;
