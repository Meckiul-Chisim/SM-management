-- Public members leaderboard: each member's highest self-reported post views.
-- Safe to run on top of 0001-0008; it only ADDS one table, one function and one trigger.
-- (Tables from 0008 are left in place and are no longer used.)
--
-- The numbers are typed in by members on their posts, so they are NOT verified.
-- Nothing personal is stored here: a member appears as "Creator" plus a short code unless
-- they choose a public display name, and they can hide themselves.
--
-- Row-level security is ON with NO policies: the browser cannot read or write this table.
-- Only the server (service key) can, and it returns just the public fields.

create table if not exists public.leaderboard_entries (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  -- Five characters derived from the user id; the only identity shown unless a name is chosen.
  public_code   text not null,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  hidden        boolean not null default false,
  top_views     bigint not null default 0 check (top_views >= 0),
  top_platform  text not null default '',
  updated_at    timestamptz not null default now()
);

create index if not exists leaderboard_entries_rank_idx
  on public.leaderboard_entries (top_views desc)
  where hidden = false and top_views > 0;

alter table public.leaderboard_entries enable row level security;
-- Intentionally no policies.

-- Keeps a member's entry up to date every time their workspace is saved. It reads the
-- "views" typed on each post and keeps the highest one (up to 2,000,000,000).
create or replace function public.refresh_leaderboard_entry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  best          bigint;
  best_platform text;
begin
  select s.views, s.platform
    into best, best_platform
  from (
    select
      case
        when jsonb_typeof(p) = 'object' and (p ->> 'views') ~ '^[0-9]{1,10}$'
        then (p ->> 'views')::bigint
      end as views,
      coalesce(p ->> 'platform', '') as platform
    from jsonb_array_elements(
      case when jsonb_typeof(new.data -> 'posts') = 'array' then new.data -> 'posts' else '[]'::jsonb end
    ) as p
  ) s
  where s.views is not null and s.views <= 2000000000
  order by s.views desc
  limit 1;

  insert into public.leaderboard_entries (user_id, public_code, top_views, top_platform)
  values (
    new.user_id,
    upper(substr(encode(sha256(convert_to(new.user_id::text, 'utf8')), 'hex'), 1, 5)),
    coalesce(best, 0),
    coalesce(best_platform, '')
  )
  on conflict (user_id) do update
    set top_views = excluded.top_views,
        top_platform = excluded.top_platform,
        updated_at = now();

  return new;
end;
$$;

-- Only the trigger should run it.
revoke all on function public.refresh_leaderboard_entry() from public, anon, authenticated;

drop trigger if exists workspaces_leaderboard on public.workspaces;
create trigger workspaces_leaderboard
  after insert or update of data on public.workspaces
  for each row execute function public.refresh_leaderboard_entry();
