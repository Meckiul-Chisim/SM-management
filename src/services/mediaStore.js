// Where attached video and image files are kept.
//
//   - Account mode (Supabase is set up): the file is uploaded to your private cloud
//     storage (see remoteMedia.js), so it follows your account to any device.
//   - Local mode (no Supabase): the file stays in this browser's IndexedDB. IndexedDB can
//     hold the file itself (a Blob) with no 5 MB limit, unlike localStorage.
//
// Files are NOT part of the JSON backup (see Settings). A file attached before accounts
// existed is still found in this browser, so reading falls back to local storage.

import { isAuthConfigured } from './supabase.js'
import { downloadRemoteFile, remoteFileUrl, removeRemoteFile, uploadRemoteFile } from './remoteMedia.js'

const DB_NAME = 'haven-media'
const STORE = 'files'

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser does not allow saving files.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open file storage.'))
  })
}

// Runs one request inside a transaction and resolves with its result.
async function run(mode, action) {
  const db = await openDb()
  try {
    return await new Promise((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error || new Error('File storage failed.'))
    })
  } finally {
    db.close()
  }
}

const saveLocal = (id, file) => run('readwrite', (store) => store.put(file, id))
const getLocal = (id) => run('readonly', (store) => store.get(id))
const deleteLocal = (id) => run('readwrite', (store) => store.delete(id))

export const isCloudMedia = () => isAuthConfigured()

export const saveMediaFile = (id, file) => (isCloudMedia() ? uploadRemoteFile(id, file) : saveLocal(id, file))

export async function getMediaFile(id) {
  if (isCloudMedia()) {
    const remote = await downloadRemoteFile(id).catch(() => null)
    if (remote) return remote
  }
  return getLocal(id).catch(() => undefined)
}

// Removes the file from both places; a missing file is not an error.
export async function deleteMediaFile(id) {
  if (isCloudMedia()) await removeRemoteFile(id).catch(() => {})
  await deleteLocal(id).catch(() => {})
}

// A short-lived address for showing an image; null when there is none.
export async function getMediaUrl(id) {
  if (isCloudMedia()) {
    const url = await remoteFileUrl(id).catch(() => null)
    if (url) return url
  }
  const local = await getLocal(id).catch(() => null)
  return local ? URL.createObjectURL(local) : null
}
