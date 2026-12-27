// Helper for YouTube handles. Shared by the app and the server.

// The handle as shown publicly, only if it is safe to show.
export const publicHandle = (handle) => {
  const text = typeof handle === 'string' ? handle.trim().replace(/^@/, '') : ''
  return /^[A-Za-z0-9._-]{2,40}$/.test(text) ? text : ''
}
