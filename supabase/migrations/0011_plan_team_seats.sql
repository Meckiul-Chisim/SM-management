-- Team seats follow the plan the team owner has purchased. Safe to run on top of 0010; it only
-- REPLACES one small function (granting and revoking stay as they were) and changes no data.
--
--   free 1 (just the owner), creator 2, pro 3, business 5, agency 15.
--
-- Keep these numbers in step with `limits.seats` in src/config/plans.js; a test checks it.
-- Only growth is ever refused: a team over its limit after a downgrade keeps its members.
-- This also gives the function a fixed search path, as the Supabase advisor asked.

create or replace function public.team_seat_limit(plan text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case plan
    when 'free' then 1
    when 'creator' then 2
    when 'pro' then 3
    when 'business' then 5
    when 'agency' then 15
    else 1
  end;
$$;
