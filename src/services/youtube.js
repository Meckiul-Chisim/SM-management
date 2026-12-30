// Uploading a video to YouTube directly from the browser after the server has
// authorized the Google account the member chose for publishing and issued a short-lived access token.
//
// The server keeps the saved Google login and counts uploads. This module only handles
// the resumable upload, metadata and progress. The permission is upload-only: it cannot read,
// change or delete existing videos, so none of that is done here.
const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status'

// YouTube's own limits.
export const YOUTUBE_LIMITS = { title: 100, description: 5000, maxBytes: 256 * 1024 * 1024 * 1024 }
export const PRIVACY_OPTIONS = [
  { value: 'private', label: 'Private (only you can watch)' },
  { value: 'unlisted', label: 'Unlisted (anyone with the link)' },
  { value: 'public', label: 'Public' },
]

// The title and description sent to YouTube. YouTube rejects "<" and ">" in titles.
export function buildMetadata({ title, caption, privacy = 'private', madeForKids }) {
  const cleanTitle = String(title || '').replace(/[<>]/g, '').trim().slice(0, YOUTUBE_LIMITS.title)
  return {
    snippet: {
      title: cleanTitle || 'Untitled video',
      description: String(caption || '').replace(/[<>]/g, '').slice(0, YOUTUBE_LIMITS.description),
    },
    status: {
      privacyStatus: ['private', 'unlisted', 'public'].includes(privacy) ? privacy : 'private',
      // YouTube requires this answer; the person chooses it, it is never guessed.
      selfDeclaredMadeForKids: madeForKids === true,
    },
  }
}

// Returns an error message if this file cannot be uploaded, otherwise ''.
export function checkVideoFile(file) {
  if (!file) return 'Attach a video file to this post first.'
  if (!String(file.type || '').startsWith('video/')) return 'YouTube needs a video file. Attach a video to this post.'
  if (file.size > YOUTUBE_LIMITS.maxBytes) return 'This video is larger than YouTube allows.'
  if (file.size === 0) return 'This video file is empty.'
  return ''
}

// Turns an HTTP status from Google into a plain-language message.
export function explainFailure(status, body) {
  const reason = body?.error?.errors?.[0]?.reason || body?.error?.status || ''
  if (status === 401) return 'Google sign-in expired. Try the upload again.'
  if (reason === 'quotaExceeded' || reason === 'RESOURCE_EXHAUSTED') return 'The daily YouTube upload limit for this Google project is used up. Try again tomorrow.'
  if (reason === 'uploadLimitExceeded') return 'This YouTube channel has reached its upload limit. Try again later.'
  if (reason === 'youtubeSignupRequired') return 'This Google account has no YouTube channel yet. Create one on youtube.com first.'
  if (status === 403) return 'Google refused the upload. Connect YouTube for publishing again in Settings and approve the upload permission.'
  if (status === 400) return 'YouTube rejected the video details. Check the title and description.'
  if (status >= 500) return 'YouTube had a temporary problem. Try again in a few minutes.'
  return `The upload failed (error ${status || 'network'}).`
}

// Step 2: asks YouTube for an upload address.
export async function startUpload({ accessToken, file, metadata, fetchImpl = fetch, signal }) {
  const response = await fetchImpl(UPLOAD_URL, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(file.size),
      'X-Upload-Content-Type': file.type || 'video/*',
    },
    body: JSON.stringify(metadata),
  })
  if (!response.ok) {
    let body = null
    try { body = await response.json() } catch { /* no details available */ }
    throw new Error(explainFailure(response.status, body))
  }
  const location = response.headers.get('Location')
  if (!location) throw new Error('YouTube did not return an upload address. Try again.')
  return location
}

// Step 3: sends the file. XMLHttpRequest is used because fetch cannot report upload progress.
export function sendFile({ uploadUrl, file, onProgress, signal, XHR = XMLHttpRequest }) {
  return new Promise((resolve, reject) => {
    const xhr = new XHR()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', file.type || 'video/*')
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      let body = null
      try { body = JSON.parse(xhr.responseText) } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && body?.id) resolve({ videoId: body.id })
      else reject(new Error(explainFailure(xhr.status, body)))
    }
    xhr.onerror = () => reject(new Error('The connection dropped during the upload. Try again.'))
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    if (signal) {
      if (signal.aborted) { xhr.abort(); return }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(file)
  })
}


// The whole upload. Resolves with { videoId, url }. Rejects with an Error whose
// message is safe to show; an AbortError means the person cancelled.
export async function uploadVideo({ accessToken, file, metadata, onProgress, signal, fetchImpl, XHR }) {
  const problem = checkVideoFile(file)
  if (problem) throw new Error(problem)
  const uploadUrl = await startUpload({ accessToken, file, metadata, fetchImpl, signal })
  const { videoId } = await sendFile({ uploadUrl, file, onProgress, signal, XHR })
  return { videoId, url: `https://www.youtube.com/watch?v=${videoId}` }
}
