// Helpers for YouTube handles. Shared by the app and the server.

// "@Nova.Studio", " nova.studio " and "https://www.youtube.com/@nova.studio" all give "nova.studio".
// Returns '' when the text is not a usable handle (letters, digits, dot, underscore, dash).
export function parseHandle(input) {
  if (typeof input !== 'string') return ''
  let text = input.trim()
  const link = text.match(/^(?:https?:\/\/)?(?:www\.|m\.)?youtube\.com\/@([^/?#\s]+)/i)
  if (link) text = link[1]
  text = text.replace(/^@/, '')
  return /^[A-Za-z0-9._-]{2,40}$/.test(text) ? text : ''
}

// For comparing handles: no @, any case.
export const handleKey = (handle) => (typeof handle === 'string' ? handle.trim().replace(/^@/, '').toLowerCase() : '')

// The handle as shown publicly, only if it is safe to show.
export const publicHandle = (handle) => {
  const text = typeof handle === 'string' ? handle.trim().replace(/^@/, '') : ''
  return /^[A-Za-z0-9._-]{2,40}$/.test(text) ? text : ''
}

// The first YouTube handle saved on any brand ("@name"), or '' when there is none.
export function savedYouTubeHandle(brands) {
  for (const brand of Array.isArray(brands) ? brands : []) {
    for (const account of Array.isArray(brand?.accounts) ? brand.accounts : []) {
      const handle = account?.platform === 'YouTube' ? parseHandle(account.handle) : ''
      if (handle) return `@${handle}`
    }
  }
  return ''
}
