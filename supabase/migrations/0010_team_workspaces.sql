-- Team workspaces: a shared workspace with roles and an approval step on posts.
-- Safe to run on top of 0001-0009; it only ADDS tables, functions and triggers. It never
-- changes or deletes existing data, and personal workspaces (public.workspaces) are untouched.
--
-- Roles: owner, editor, approver, viewer.
--   owner     manages members, invites and the team; can do everything an approver can.
--   approver  can edit, and is the only role (besides owner) that can approve a post or
--             request changes on it.
--   editor    can edit and submit posts for approval.
--   viewer    can read only.
--
-- Who may do what is enforced here, in the database, so a modified browser cannot bypass it.
-- Membership, invites and seat limits are changed ONLY by the server (service key): the
-- browser has no write access to teams, team_members or team_invites.
-- A team uses its OWNER's plan for limits. Seats: business 5, agency 15, every other plan 0
-- (no teams). Keep team_seat_limit() in step with src/config/plans.js; a test checks this.

-- ---------------------------------------------------------------- tables

create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 60),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists teams_owner_idx on public.teams (owner_id);

create table if not exists public.team_members (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('owner', 'editor', 'approver', 'viewer')),
  created_at  timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user_idx on public.team_members (user_id);
-- Exactly one owner per team.
create unique index if not exists team_members_one_owner_idx on public.team_members (team_id) where role = 'owner';

-- Invite links. Only a hash of the secret token is stored, so a database leak cannot be used
-- to join a team. Single use; expires; can be revoked.
create table if not exists public.team_invites (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  token_hash  text not null unique,
  role        text not null check (role in ('editor', 'approver', 'viewer')),
  created_by  uuid not null references auth.users (id) on delete cascade,
  expires_at  timestamptz not null,
  revoked     boolean not null default false,
  used_by     uuid references auth.users (id) on delete set null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists team_invites_team_idx on public.team_invites (team_id);

-- The shared data. Same shape and same revision-based saving as public.workspaces.
create table if not exists public.team_workspaces (
  team_id     uuid primary key references public.teams (id) on delete cascade,
  data        jsonb not null,
  revision    bigint not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint team_workspaces_data_size check (pg_column_size(data) < 8000000)
);

-- ---------------------------------------------------------------- helpers

-- The signed-in person's role in a team, or null. Used by the policies below.
create or replace function public.team_role(p_team uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.team_members where team_id = p_team and user_id = auth.uid();
$$;

create or replace function public.team_seat_limit(plan text)
returns integer
language sql
immutable
as $$
  select case plan when 'business' then 5 when 'agency' then 15 else 0 end;
$$;

-- ---------------------------------------------------------------- row-level security

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.team_workspaces enable row level security;

-- Members can see their own teams and their own membership row. Nobody can write these from
-- the browser. The member list (with emails) is served by the server.
drop policy if exists "members read team" on public.teams;
create policy "members read team" on public.teams for select using (public.team_role(id) is not null);

drop policy if exists "read own membership" on public.team_members;
create policy "read own membership" on public.team_members for select using (user_id = auth.uid());

-- team_invites: intentionally no policies (server only).

drop policy if exists "members read team workspace" on public.team_workspaces;
create policy "members read team workspace" on public.team_workspaces for select using (public.team_role(team_id) is not null);

-- Viewers cannot write. The team workspace row itself is created by the server.
drop policy if exists "writers update team workspace" on public.team_workspaces;
create policy "writers update team workspace" on public.team_workspaces for update
  using (public.team_role(team_id) in ('owner', 'editor', 'approver'))
  with check (public.team_role(team_id) in ('owner', 'editor', 'approver'));

-- ---------------------------------------------------------------- limits

-- A person may own at most 3 teams.
create or replace function public.enforce_team_cap()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.teams where owner_id = new.owner_id) >= 3 then
    raise exception 'team_limit:teams' using errcode = 'check_violation', hint = 'You can own up to 3 teams.';
  end if;
  return new;
end;
$$;
drop trigger if exists teams_cap on public.teams;
create trigger teams_cap before insert on public.teams for each row execute function public.enforce_team_cap();

-- Seats follow the owner's plan. Only growth is refused: a team that is over its limit after a
-- downgrade keeps its members, but cannot add more.
create or replace function public.enforce_team_seats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  plan text;
  seats integer;
begin
  select owner_id into owner from public.teams where id = new.team_id;
  plan := public.effective_plan(owner);
  seats := public.team_seat_limit(plan);
  if (select count(*) from public.team_members where team_id = new.team_id) >= seats then
    raise exception 'team_limit:seats' using errcode = 'check_violation', hint = format('Your %s plan includes %s team seats.', plan, seats);
  end if;
  return new;
end;
$$;
drop trigger if exists team_members_seats on public.team_members;
create trigger team_members_seats before insert on public.team_members for each row execute function public.enforce_team_seats();

-- The same brand and post limits as personal workspaces, using the OWNER's plan.
create or replace function public.enforce_team_workspace_quotas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid := (select owner_id from public.teams where id = new.team_id);
  plan text := public.effective_plan(owner);
  brand_limit integer := public.plan_limit(plan, 'brands');
  post_limit integer := public.plan_limit(plan, 'postsPerMonth');
  old_data jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  new_brands integer := public.count_brands(new.data);
  new_posts integer := public.count_posts_this_month(new.data);
begin
  if brand_limit is not null and new_brands > brand_limit and new_brands > public.count_brands(old_data) then
    raise exception 'plan_limit:brands' using errcode = 'check_violation', hint = format('The team owner''s %s plan includes %s brands.', plan, brand_limit);
  end if;
  if post_limit is not null and new_posts > post_limit and new_posts > public.count_posts_this_month(old_data) then
    raise exception 'plan_limit:postsPerMonth' using errcode = 'check_violation', hint = format('The team owner''s %s plan includes %s new posts a month.', plan, post_limit);
  end if;
  return new;
end;
$$;
drop trigger if exists team_workspace_quotas on public.team_workspaces;
create trigger team_workspace_quotas
  before insert or update of data on public.team_workspaces
  for each row execute function public.enforce_team_workspace_quotas();

-- ---------------------------------------------------------------- approval rule

-- A post carries an "approval" object: { state, by, at, note }.
-- state is none, pending, approved or changes_requested. Editors may set none or pending.
-- A post may only END UP approved or changes_requested if that approval is unchanged from
-- before, unless the saver is an approver or the owner. So an editor can neither approve their
-- own post nor forge a decision, but can still edit other fields of a post that already has one.
create or replace function public.enforce_team_approvals()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  role text := public.team_role(new.team_id);
  post jsonb;
  before jsonb;
begin
  -- Saves made by the server itself (no signed-in person) are not restricted here.
  if auth.uid() is null or role in ('owner', 'approver') then
    return new;
  end if;
  if jsonb_typeof(new.data->'posts') <> 'array' then
    return new;
  end if;
  for post in select * from jsonb_array_elements(new.data->'posts') loop
    continue when jsonb_typeof(post) <> 'object';
    continue when coalesce(post->'approval'->>'state', 'none') not in ('approved', 'changes_requested');
    select p into before
      from jsonb_array_elements(case when jsonb_typeof(old.data->'posts') = 'array' then old.data->'posts' else '[]'::jsonb end) p
      where jsonb_typeof(p) = 'object' and p->>'id' = post->>'id'
      limit 1;
    if before is null or (before->'approval') is distinct from (post->'approval') then
      raise exception 'approval_forbidden' using errcode = 'check_violation', hint = 'Only an approver or the owner can approve a post or request changes.';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists team_workspace_approvals on public.team_workspaces;
create trigger team_workspace_approvals
  before update of data on public.team_workspaces
  for each row execute function public.enforce_team_approvals();

-- ---------------------------------------------------------------- server-only helpers

-- Emails of a team's members, for the members list. Server only.
create or replace function public.team_member_emails(p_team uuid)
returns table (user_id uuid, email text)
language sql
stable
security definer
set search_path = public, auth
as $$
  select m.user_id, u.email::text
  from public.team_members m join auth.users u on u.id = m.user_id
  where m.team_id = p_team;
$$;

-- The owner's current plan, for the server to show in the Team page. Server only.
create or replace function public.team_owner_plan(p_team uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select public.effective_plan(owner_id) from public.teams where id = p_team;
$$;

-- Browsers may ask "what is my role?" but nothing else here.
revoke all on function public.team_role(uuid) from public, anon;
grant execute on function public.team_role(uuid) to authenticated;
revoke all on function public.team_seat_limit(text) from public, anon, authenticated;
revoke all on function public.enforce_team_cap() from public, anon, authenticated;
revoke all on function public.enforce_team_seats() from public, anon, authenticated;
revoke all on function public.enforce_team_workspace_quotas() from public, anon, authenticated;
revoke all on function public.enforce_team_approvals() from public, anon, authenticated;
revoke all on function public.team_member_emails(uuid) from public, anon, authenticated;
revoke all on function public.team_owner_plan(uuid) from public, anon, authenticated;
grant execute on function public.team_member_emails(uuid) to service_role;
grant execute on function public.team_owner_plan(uuid) to service_role;
grant execute on function public.team_seat_limit(text) to service_role;
