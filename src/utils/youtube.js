// Reading a YouTube link, and tidying a channel handle. Used by the post form and the server.

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be'])
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
export const VIDEO_URL_MAX = 200

// The 11-character video id inside a YouTube link, or '' when it is not a video link.
// Accepts watch, youtu.be, shorts, live and embed links. Nothing else is trusted.
export function youtubeVideoId(input) {
  if (typeof input !== 'string' || input.trim().length === 0 || input.length > 500) return ''
  let url
  try {
    const text = input.trim()
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`)
  } catch {
    return ''
  }
  if (!['https:', 'http:'].includes(url.protocol) || !HOSTS.has(url.hostname.toLowerCase())) return ''
  const parts = url.pathname.split('/').filter(Boolean)
  let id = ''
  if (url.hostname.toLowerCase().endsWith('youtu.be')) id = parts[0] || ''
  else if (parts[0] === 'watch') id = url.searchParams.get('v') || ''
  else if (['shorts', 'live', 'embed'].includes(parts[0])) id = parts[1] || ''
  return VIDEO_ID.test(id) ? id : ''
}

// "@Some.Name " -> "some.name", for comparing handles. Not for display.
export const handleKey = (handle) => String(handle || '').trim().replace(/^@+/, '').toLowerCase()

// A handle that is safe to show publicly: letters, digits, dot, underscore, dash. Else ''.
export function publicHandle(handle) {
  const value = String(handle || '').trim().replace(/^@+/, '')
  return /^[A-Za-z0-9._-]{2,40}$/.test(value) ? value : ''
}
