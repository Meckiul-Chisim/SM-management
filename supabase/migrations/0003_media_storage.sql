-- Private file storage for post attachments (videos and images). Safe to run on top of
-- 0001 and 0002; it only ADDS a storage bucket and its access rules.
-- Run it in Supabase -> SQL Editor.
--
-- Files live at  media/<user id>/<file id>.  The rules below let a signed-in person
-- read, add and delete ONLY inside their own <user id> folder. The bucket is private:
-- nobody can open a file by guessing its address.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', false,
  52428800, -- 50 MB per file (the Supabase free-plan maximum)
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "read own media" on storage.objects;
create policy "read own media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "add own media" on storage.objects;
create policy "add own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own media" on storage.objects;
create policy "delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
