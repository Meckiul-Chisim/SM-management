// Optional YouTube publishing. A separate permission from the Leaderboard's read-only connection.
// The saved Google login stays on the server; for each upload the server hands the browser a
// short-lived token (and counts it against the daily limits).

import { call } from './apiCall.js'

const act = (token, body) => call('/api/publish', token, { method: 'POST', body })

// { available, status: 'none' | 'active' | 'needs_reconnect', accountName, uploadsLeftToday, dailyLimit }
export const fetchPublishStatus = (token) => call('/api/publish', token)
// The Google address to send the member to. `origin` brings them back to the same site.
export const startPublishConnect = (token) => act(token, { action: 'start', origin: window.location.origin })
export const fetchUploadToken = (token) => act(token, { action: 'token' })
export const disconnectPublishing = (token) => act(token, { action: 'disconnect' })

// What to tell the member when Google sends them back with ?connect_error=...
const CONNECT_ERRORS = {
  denied: 'You did not allow access, so nothing was connected.',
  expired: 'That sign-in took too long. Please try again.',
  missing_permission: 'The upload permission was not ticked on Google’s screen. Connect again and leave it ticked.',
  unavailable: 'YouTube publishing is not set up on this server yet.',
}
export const connectErrorText = (code) => CONNECT_ERRORS[code] || 'Could not connect YouTube. Please try again.'
