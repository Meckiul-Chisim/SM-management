// Account storage for attached files: a private Supabase Storage bucket.
//
// Personal files live at  media/<your user id>/<file id>. Row-level rules in the database
// (see supabase/migrations/0003_media_storage.sql) allow a person to reach only their own
// folder, so one account can never read another account's files.
//
// Files of a team workspace live at  media/team/<team id>/<file id>, readable by every member
// and writable by owner, editor and approver (supabase/migrations/0014_team_media.sql).

import { getSupabase } from './supabase.js'

const BUCKET = 'media'
export const MAX_FILE_BYTES = 50 * 1024 * 1024 // matches the bucket limit in the migration

// The signed-in person's id, or null when nobody is signed in.
async function currentUserId(client) {
  const { data } = await client.auth.getSession()
  return data?.session?.user?.id || null
}

async function bucket() {
  const client = await getSupabase()
  if (!client) return null
  const userId = await currentUserId(client)
  if (!userId) return null
  return { storage: client.storage.from(BUCKET), userId }
}

// Which workspace the open files belong to: '' for the personal workspace, else a team id.
// WorkspaceProvider sets it whenever the open workspace changes.
let mediaScope = ''
export const setMediaScope = (teamId) => { mediaScope = teamId || '' }

export const mediaPath = (userId, id, teamId = mediaScope) => (teamId ? `team/${teamId}/${id}` : `${userId}/${id}`)
const pathFor = (userId, id) => mediaPath(userId, id)

// Reads the failure from a storage call and gives a plain-language message.
function explain(error, fallback) {
  const message = String(error?.message || '')
  if (/exceeded|too large|maximum allowed size/i.test(message)) return 'This file is larger than 50 MB.'
  if (/mime|not supported|invalid.*type/i.test(message)) return 'Only JPG, PNG, GIF, WebP, MP4, MOV and WebM files can be uploaded.'
  if (/bucket not found/i.test(message)) return 'File storage is not set up yet. Run the 0003 database script (see docs/billing-setup.md).'
  return fallback
}

export async function uploadRemoteFile(id, file) {
  const target = await bucket()
  if (!target) throw new Error('Sign in again to upload files.')
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 50 MB.')
  const { error } = await target.storage.upload(pathFor(target.userId, id), file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw new Error(explain(error, 'The file could not be uploaded. Check your connection and try again.'))
}

// Returns the file as a Blob, or null when it is not in account storage.
export async function downloadRemoteFile(id) {
  const target = await bucket()
  if (!target) return null
  const { data, error } = await target.storage.download(pathFor(target.userId, id))
  return error ? null : data
}

export async function removeRemoteFile(id) {
  const target = await bucket()
  if (!target) return
  await target.storage.remove([pathFor(target.userId, id)])
}

// A temporary link (one hour unless told otherwise) so a file can be shown, or handed to another
// service, without making it public.
export async function remoteFileUrl(id, seconds = 3600) {
  const target = await bucket()
  if (!target) return null
  const { data, error } = await target.storage.createSignedUrl(pathFor(target.userId, id), seconds)
  return error ? null : data.signedUrl
}
