// Google sign-in for TSOMA's two separate YouTube connections. A member can have either or both.
//
//   youtube          READ-ONLY (youtube.readonly). Used only by the Leaderboard to read the views of
//                    the member's own channel. It cannot upload, edit or delete anything.
//   youtubePublish   UPLOAD (youtube.upload). Optional. Lets the member upload a video from a post
//                    to their own channel, and set its thumbnail. It cannot read, edit or delete
//                    existing videos.

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_PROFILE = 'https://openidconnect.googleapis.com/v1/userinfo'
export const YOUTUBE_READ_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'
export const YOUTUBE_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload'

async function postForm(url, fields, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  })
  const body = await response.json().catch(() => ({}))
  return { ok: response.ok, status: response.status, body }
}

// One Google sign-in, for one YouTube permission.
const makeProvider = (permission) => ({
  // Where to send the person to approve access. "offline" + "consent" make Google return a
  // refresh token, which is what lets the server keep reading views without them signing in again.
  authUrl({ clientId, redirectUri, state }) {
    const url = new URL(GOOGLE_AUTH)
    url.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: `openid email ${permission}`,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'false',
      state,
    }).toString()
    return url.toString()
  },

  // Trades the one-time code for tokens. Refuses the connection if the person unticked the
  // YouTube permission on Google's screen, since it would look fine and then never work.
  async exchangeCode({ code, clientId, clientSecret, redirectUri }, fetchImpl) {
    const token = await postForm(GOOGLE_TOKEN, { code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }, fetchImpl)
    if (!token.ok || !token.body.access_token) return { error: 'exchange_failed' }
    if (!String(token.body.scope || '').split(' ').includes(permission)) return { error: 'missing_permission' }
    const profileResponse = await fetchImpl(GOOGLE_PROFILE, { headers: { Authorization: `Bearer ${token.body.access_token}` } })
    const profile = profileResponse.ok ? await profileResponse.json().catch(() => ({})) : {}
    return {
      refreshToken: token.body.refresh_token || '',
      scopes: String(token.body.scope || ''),
      accountId: String(profile.sub || ''),
      accountName: String(profile.email || 'Google account').slice(0, 200),
    }
  },

  // A short-lived access token from the stored refresh token.
  async refresh({ refreshToken, clientId, clientSecret }, fetchImpl) {
    const result = await postForm(GOOGLE_TOKEN, { refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' }, fetchImpl)
    if (result.ok && result.body.access_token) return { accessToken: result.body.access_token }
    // invalid_grant = access was removed, or Google's 7-day limit for apps in testing mode.
    return { error: result.body?.error === 'invalid_grant' ? 'revoked' : 'refresh_failed' }
  },

  async revoke({ refreshToken }, fetchImpl) {
    await postForm(GOOGLE_REVOKE, { token: refreshToken }, fetchImpl).catch(() => {})
  },
})

export const youtube = makeProvider(YOUTUBE_READ_SCOPE)
export const youtubePublish = makeProvider(YOUTUBE_UPLOAD_SCOPE)
