-- Server-side plan quotas for brands and posts. Safe to run on top of 0001-0005; it only
-- ADDS functions and a trigger and never changes or deletes stored data.
--
-- Why: the app also checks limits in the browser, but a browser can be bypassed. This trigger
-- runs inside the database, so a workspace save that would ADD brands or posts beyond the
-- person's plan is refused no matter how the request was made.
--
-- Rules:
--  * Only GROWTH is refused. Saves that keep or reduce the count always work, so a person who
--    is over a limit (for example after a downgrade) can still edit and delete.
--  * "Posts per month" counts posts whose createdAt falls in the current UTC month.
--  * The plan comes from verified records only: an active manual override, or a subscription
--    written by the payment webhook. Nothing the browser sends is trusted.
--  * Keep the numbers in plan_limit() in step with src/config/plans.js. A test checks this.

create or replace function public.plan_limit(plan text, kind text)
returns integer
language sql
immutable
as $$
  select case kind
    when 'brands' then case plan when 'free' then 1 when 'creator' then 2 when 'pro' then 5 else null end
    when 'postsPerMonth' then case plan when 'free' then 20 when 'creator' then 60 when 'pro' then 200 else null end
    else null
  end;
$$;

-- The plan a person is entitled to right now. SECURITY DEFINER because the override table is
-- not readable by signed-in users. Not callable from the browser.
create or replace function public.effective_plan(uid uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  best text := 'free';
  rank_best integer := 1; -- position of 'free'
  row record;
  rank integer;
begin
  if exists (
    select 1 from public.admin_plan_overrides o
    where o.user_id = uid and o.active and o.plan_id = 'agency'
      and (o.expires_at is null or o.expires_at > now())
  ) then
    return 'agency';
  end if;

  for row in
    select plan_id, status, past_due_ends_at from public.subscriptions where user_id = uid
  loop
    -- Mirrors resolveEntitlement(): active gives the plan; past_due keeps it until the grace
    -- period Dodo reported has ended; every other status gives Free.
    if row.status = 'active' or (row.status = 'past_due' and row.past_due_ends_at is not null and row.past_due_ends_at > now()) then
      rank := array_position(array['free','creator','pro','business','agency'], row.plan_id);
      if rank is not null and rank > rank_best then
        best := row.plan_id;
        rank_best := rank;
      end if;
    end if;
  end loop;
  return best;
end;
$$;

-- Counts this month's posts without trusting the shape of the stored JSON.
create or replace function public.count_posts_this_month(workspace jsonb)
returns integer
language sql
immutable
as $$
  select count(*)::integer
  from jsonb_array_elements(case when jsonb_typeof(workspace->'posts') = 'array' then workspace->'posts' else '[]'::jsonb end) as post
  where jsonb_typeof(post) = 'object'
    and (post->>'createdAt') ~ '^\d{4}-\d{2}-\d{2}T'
    and (post->>'createdAt')::timestamptz >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

create or replace function public.count_brands(workspace jsonb)
returns integer
language sql
immutable
as $$
  select case when jsonb_typeof(workspace->'brands') = 'array' then jsonb_array_length(workspace->'brands') else 0 end;
$$;

create or replace function public.enforce_workspace_quotas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan text := public.effective_plan(new.user_id);
  brand_limit integer := public.plan_limit(plan, 'brands');
  post_limit integer := public.plan_limit(plan, 'postsPerMonth');
  old_data jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  new_brands integer := public.count_brands(new.data);
  new_posts integer := public.count_posts_this_month(new.data);
begin
  if brand_limit is not null and new_brands > brand_limit and new_brands > public.count_brands(old_data) then
    raise exception 'plan_limit:brands' using errcode = 'check_violation', hint = format('Your %s plan includes %s brands.', plan, brand_limit);
  end if;
  if post_limit is not null and new_posts > post_limit and new_posts > public.count_posts_this_month(old_data) then
    raise exception 'plan_limit:postsPerMonth' using errcode = 'check_violation', hint = format('Your %s plan includes %s new posts a month.', plan, post_limit);
  end if;
  return new;
end;
$$;

drop trigger if exists workspace_quotas on public.workspaces;
create trigger workspace_quotas
  before insert or update of data on public.workspaces
  for each row execute function public.enforce_workspace_quotas();

-- Only the trigger needs these. Signed-in users and anonymous visitors cannot call them.
revoke all on function public.effective_plan(uuid) from public, anon, authenticated;
revoke all on function public.enforce_workspace_quotas() from public, anon, authenticated;
