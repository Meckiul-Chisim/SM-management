-- Creator leaderboard: the creators a person follows and their public numbers over time.
-- Safe to run on top of 0001-0007; it only ADDS tables, one function and one trigger.
--
-- Nothing here comes from a person's own social accounts. YouTube numbers are public channel
-- statistics fetched by the server; Instagram numbers are typed in by the person.
--
-- Row-level security is ON with NO policies: the browser can never read or write these
-- tables directly. Only the server (service key), after checking the person's sign-in, can.

create table if not exists public.tracked_creators (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  platform       text not null check (platform in ('youtube', 'instagram')),
  -- Lower-case handle without the leading @.
  handle         text not null check (char_length(handle) between 1 and 40),
  display_name   text not null default '' check (char_length(display_name) <= 80),
  -- YouTube channel id (empty for manual entries).
  external_id    text not null default '',
  -- api: refreshed from the platform. manual: numbers entered by the person, not verified.
  source         text not null check (source in ('api', 'manual')),
  -- Subscribers (YouTube) or followers (Instagram). Null when the channel hides it.
  audience       bigint check (audience is null or audience >= 0),
  views          bigint check (views is null or views >= 0),
  videos         bigint check (videos is null or videos >= 0),
  checked_at     timestamptz,
  created_at     timestamptz not null default now(),
  unique (user_id, platform, handle)
);

create table if not exists public.creator_snapshots (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null references public.tracked_creators (id) on delete cascade,
  audience    bigint check (audience is null or audience >= 0),
  views       bigint check (views is null or views >= 0),
  taken_at    timestamptz not null default now()
);

create index if not exists creator_snapshots_creator_time_idx
  on public.creator_snapshots (creator_id, taken_at desc);
create index if not exists tracked_creators_user_idx
  on public.tracked_creators (user_id);

alter table public.tracked_creators enable row level security;
alter table public.creator_snapshots enable row level security;
-- Intentionally no policies.

-- At most 25 tracked creators per person. This protects the shared YouTube quota and is
-- enforced here so it holds however a request is made. Keep in step with MAX_TRACKED in
-- api/_lib/creators.js (a test checks this).
create or replace function public.enforce_creator_cap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.tracked_creators where user_id = new.user_id) >= 25 then
    raise exception 'creator_limit_reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists tracked_creators_cap on public.tracked_creators;
create trigger tracked_creators_cap
  before insert on public.tracked_creators
  for each row execute function public.enforce_creator_cap();
