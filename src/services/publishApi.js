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
  missing_permission: 'A permission was not allowed on the sign-in screen. Connect again and leave them all ticked.',
  unavailable: 'Publishing is not set up on this server yet.',
  not_professional: 'That Instagram account is a personal account. Switch it to a Professional (Business or Creator) account in Instagram’s settings, then connect again.',
  exchange_failed: 'Instagram did not accept the sign-in. Please try again.',
}
export const connectErrorText = (code) => CONNECT_ERRORS[code] || 'Could not connect YouTube. Please try again.'

// ---- Instagram (Reels) ----
// Same endpoint, `platform: 'instagram'`. The saved login stays on the server.
const instagram = (token, body) => call('/api/publish', token, { method: 'POST', body: { platform: 'instagram', ...body } })

// { available, status: 'none' | 'active' | 'needs_reconnect', accountName, postsLeftToday, dailyLimit }
export const fetchInstagramStatus = (token) => call('/api/publish?platform=instagram', token)
export const startInstagramConnect = (token) => instagram(token, { action: 'start', origin: window.location.origin })
export const disconnectInstagram = (token) => instagram(token, { action: 'disconnect' })
// Step 1: Instagram starts processing the video from a temporary link. Returns { containerId }.
export const createInstagramReel = (token, { videoUrl, caption }) => instagram(token, { action: 'publish', videoUrl, caption })
// Step 2: { state: 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED', detail }.
export const instagramReelStatus = (token, containerId) => instagram(token, { action: 'status', containerId })
// Step 3: publishes the processed video. Returns { mediaId, url }.
export const finishInstagramReel = (token, containerId) => instagram(token, { action: 'finish', containerId })
