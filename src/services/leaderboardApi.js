// The members leaderboard. Reading it needs no sign-in; a signed-in member also gets their own
// listing back. Nothing is typed in per post: the server reads views from YouTube for the one
// channel the member linked and proved with a code in the channel description.

import { call } from './apiCall.js'

// token may be '' for a visitor who is not signed in.
export const fetchLeaderboard = (token = '') => call('/api/leaderboard', token)

const act = (token, body) => call('/api/leaderboard', token, { method: 'POST', body })

// Read the linked channel's views again (the server limits this to once every 2 minutes).
export const refreshViews = (token) => act(token, { action: 'refresh' })
// Step 1: look the channel up and get a code to put in its description.
export const startChannel = (token, handle) => act(token, { action: 'start', handle })
// Step 2: the server reads the description; if the code is there the channel is linked.
export const verifyChannel = (token) => act(token, { action: 'verify' })
// Forget the channel and leave the board.
export const unlinkChannel = (token) => act(token, { action: 'unlink' })
