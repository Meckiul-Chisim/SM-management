// The creator network: public profiles, following and reports. Reading needs no sign-in;
// following, reporting and saving your own profile do.

import { call } from './apiCall.js'

const act = (token, body) => call('/api/network', token, { method: 'POST', body })

// token may be '' for a visitor who is not signed in.
export const fetchCreators = (token = '') => call('/api/network', token)
export const fetchFollowing = (token) => call('/api/network?view=following', token)
export const fetchCreator = (handle, token = '') => call(`/api/network?handle=${encodeURIComponent(handle)}`, token)
export const fetchMyProfile = (token) => call('/api/network?view=me', token)

export const saveMyProfile = (token, { bio, isPublic }) => act(token, { action: 'saveProfile', bio, public: isPublic })
export const followCreator = (token, handle) => act(token, { action: 'follow', handle })
export const unfollowCreator = (token, handle) => act(token, { action: 'unfollow', handle })
export const reportCreator = (token, handle, reason) => act(token, { action: 'report', handle, reason })
