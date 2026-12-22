// The members leaderboard. Reading it needs no sign-in; a signed-in member also gets their own
// listing back. Nothing is written from here: the board is built from members' own posts.

import { call } from './apiCall.js'

// token may be '' for a visitor who is not signed in.
export const fetchLeaderboard = (token = '') => call('/api/leaderboard', token)
