-- Files attached to posts in a TEAM workspace.
-- Safe on top of 0003 and 0010: it only ADDS one helper function and three storage rules.
-- Personal files are untouched (they stay at  media/<user id>/<file id>  under the 0003 rules).
--
-- Team files live at  media/team/<team id>/<file id>.
--   read:   any member of that team, viewers included
--   add:    owner, editor, approver
--   delete: owner, editor, approver
-- The first folder is the word "team", never a user id, so these rules cannot overlap with the
-- personal ones. A path whose second folder is not a valid team id matches nothing.

create or replace function public.team_media_role(object_name text)
returns text
language sql
stable
set search_path = public
as $$
  select case
    when (storage.foldername(object_name))[1] = 'team'
     and (storage.foldername(object_name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.team_role(((storage.foldername(object_name))[2])::uuid)
  end;
$$;

revoke all on function public.team_media_role(text) from public, anon;
grant execute on function public.team_media_role(text) to authenticated;

drop policy if exists "read team media" on storage.objects;
create policy "read team media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.team_media_role(name) is not null);

drop policy if exists "add team media" on storage.objects;
create policy "add team media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.team_media_role(name) in ('owner', 'editor', 'approver'));

drop policy if exists "delete team media" on storage.objects;
create policy "delete team media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.team_media_role(name) in ('owner', 'editor', 'approver'));
