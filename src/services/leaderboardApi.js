// The members leaderboard. Reading it needs no sign-in; a signed-in member also gets their own
// listing back. Nothing is typed in: views are read from YouTube by the server, from video links on members' posts.

import { call } from './apiCall.js'

// token may be '' for a visitor who is not signed in.
export const fetchLeaderboard = (token = '') => call('/api/leaderboard', token)

// Asks the server to read the member's linked YouTube videos and update their place.
export const refreshViews = (token) => call('/api/leaderboard', token, { method: 'POST', body: {} })
