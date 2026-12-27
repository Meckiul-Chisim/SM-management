// The members leaderboard. Reading it needs no sign-in; a signed-in member also gets their own
// listing back. Views are read by the server from YouTube, from the channel of the Google account
// the member connected with read-only access. Nothing is typed in.

import { call } from './apiCall.js'

// token may be '' for a visitor who is not signed in.
export const fetchLeaderboard = (token = '') => call('/api/leaderboard', token)

const act = (token, body) => call('/api/leaderboard', token, { method: 'POST', body })

// Read the connected channel's views again (the server limits this to once every 2 minutes).
export const refreshViews = (token) => act(token, { action: 'refresh' })
// The Google address to send the member to. `origin` brings them back to the same site.
export const startConnect = (token) => act(token, { action: 'connect', origin: window.location.origin })
// Revoke the saved login and leave the board.
export const unlinkChannel = (token) => act(token, { action: 'unlink' })
