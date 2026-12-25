-- Optional team rule: "posts need approval before they are Ready or Planned".
-- Safe on top of 0010: it ADDS one column and one trigger. Nothing is deleted and the rule is
-- OFF for every existing team until the owner turns it on in the Team page.
--
-- When the rule is on, for people saving from a browser (the server's own saves are not limited):
--   1. A post can only become Ready or Planned if it is approved.
--   2. A post can only become approved from "waiting for approval" (it must be submitted first).
--   3. Nobody can approve a post they submitted themselves. The database records who submitted
--      ("sid" inside the post's approval) from the signed-in account, so it cannot be forged.
-- Posts that are already Ready or Planned when the rule is switched on are left alone until
-- someone changes their status.

alter table public.teams add column if not exists require_approval boolean not null default false;

create or replace function public.enforce_approval_rule()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uid       uuid := auth.uid();
  required  boolean;
  post      jsonb;
  before    jsonb;
  out_posts jsonb := '[]'::jsonb;
  st        text;
  old_st    text;
  old_sid   text;
begin
  if uid is null or jsonb_typeof(new.data -> 'posts') <> 'array' then
    return new;
  end if;
  select t.require_approval into required from public.teams t where t.id = new.team_id;
  if not coalesce(required, false) then
    return new;
  end if;

  for post in select * from jsonb_array_elements(new.data -> 'posts') loop
    if jsonb_typeof(post) = 'object' then
      select p into before
        from jsonb_array_elements(case when jsonb_typeof(old.data -> 'posts') = 'array' then old.data -> 'posts' else '[]'::jsonb end) p
        where jsonb_typeof(p) = 'object' and p ->> 'id' = post ->> 'id'
        limit 1;

      st      := coalesce(post -> 'approval' ->> 'state', 'none');
      old_st  := coalesce(before -> 'approval' ->> 'state', 'none');
      old_sid := before -> 'approval' ->> 'sid';

      -- Who submitted: always taken from the account, never from what the browser sent.
      if st = 'pending' and old_st <> 'pending' then
        post := jsonb_set(post, '{approval,sid}', to_jsonb(uid::text));
      elsif st in ('pending', 'approved', 'changes_requested') then
        post := post #- '{approval,sid}';
        if old_sid is not null then
          post := jsonb_set(post, '{approval,sid}', to_jsonb(old_sid));
        end if;
      end if;

      if st = 'approved' and old_st <> 'approved' then
        if old_st <> 'pending' then
          raise exception 'approval_forbidden' using errcode = 'check_violation', hint = 'Submit the post for approval first.';
        end if;
        if old_sid = uid::text then
          raise exception 'self_approval' using errcode = 'check_violation', hint = 'Someone else has to approve a post you submitted.';
        end if;
      end if;

      if post ->> 'status' in ('Ready', 'Planned') and st <> 'approved'
         and (before is null or before ->> 'status' is distinct from post ->> 'status') then
        raise exception 'approval_required' using errcode = 'check_violation', hint = 'This team needs a post approved before it is Ready or Planned.';
      end if;
    end if;
    out_posts := out_posts || jsonb_build_array(post);
  end loop;

  new.data := jsonb_set(new.data, '{posts}', out_posts);
  return new;
end;
$$;

drop trigger if exists team_workspace_approval_rule on public.team_workspaces;
create trigger team_workspace_approval_rule
  before update of data on public.team_workspaces
  for each row execute function public.enforce_approval_rule();

revoke all on function public.enforce_approval_rule() from public, anon, authenticated;
