-- The leaderboard shows each member's saved profile handle instead of a typed name.
-- Safe to run on top of 0009; it only ADDS one column and REPLACES one function. No data is
-- deleted. (display_name and hidden stay in the table, unused by the app; "hidden" remains a
-- way for the site owner to take an entry off the board.)
--
-- The handle is read from the member's own workspace: the handle they saved for the platform
-- of their top post under Brands & profiles (that post's brand first, otherwise any profile
-- on the same platform). Only letters, digits, dot, underscore and dash survive, so no link,
-- email or other text can reach the public board. No handle saved means "Creator" plus a code.

alter table public.leaderboard_entries add column if not exists handle text not null default '' check (char_length(handle) <= 40);

create or replace function public.refresh_leaderboard_entry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  best          bigint;
  best_platform text;
  best_brand    text;
  found_handle  text;
begin
  select s.views, s.platform, s.brand
    into best, best_platform, best_brand
  from (
    select
      case
        when jsonb_typeof(p) = 'object' and (p ->> 'views') ~ '^[0-9]{1,10}$'
        then (p ->> 'views')::bigint
      end as views,
      coalesce(p ->> 'platform', '') as platform,
      coalesce(p ->> 'brandId', '') as brand
    from jsonb_array_elements(
      case when jsonb_typeof(new.data -> 'posts') = 'array' then new.data -> 'posts' else '[]'::jsonb end
    ) as p
  ) s
  where s.views is not null and s.views <= 2000000000
  order by s.views desc
  limit 1;

  -- The profile handle for that platform: the post's own brand first, then any brand.
  if best is not null then
    select regexp_replace(btrim(a ->> 'handle'), '^@+', '')
      into found_handle
    from jsonb_array_elements(
           case when jsonb_typeof(new.data -> 'brands') = 'array' then new.data -> 'brands' else '[]'::jsonb end
         ) b,
         jsonb_array_elements(
           case when jsonb_typeof(b -> 'accounts') = 'array' then b -> 'accounts' else '[]'::jsonb end
         ) a
    where jsonb_typeof(b) = 'object' and jsonb_typeof(a) = 'object'
      and a ->> 'platform' = best_platform
      and regexp_replace(btrim(coalesce(a ->> 'handle', '')), '^@+', '') ~ '^[A-Za-z0-9._-]{2,40}$'
    order by (b ->> 'id' = best_brand) desc
    limit 1;
  end if;

  insert into public.leaderboard_entries (user_id, public_code, top_views, top_platform, handle)
  values (
    new.user_id,
    upper(substr(encode(sha256(convert_to(new.user_id::text, 'utf8')), 'hex'), 1, 5)),
    coalesce(best, 0),
    coalesce(best_platform, ''),
    coalesce(found_handle, '')
  )
  on conflict (user_id) do update
    set top_views = excluded.top_views,
        top_platform = excluded.top_platform,
        handle = excluded.handle,
        updated_at = now();

  return new;
end;
$$;
