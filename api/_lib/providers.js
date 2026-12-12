// The platforms a person can connect. Each entry knows how to talk to ONE platform's
// sign-in (OAuth). Adding a platform later means adding an entry here, nothing else.
//
// Only YouTube exists today. The other platforms need their own developer app first
// (see docs/connections-setup.md); until then they are listed as "not available yet".

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'
const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke'
const GOOGLE_PROFILE = 'https://openidconnect.googleapis.com/v1/userinfo'
const YOUTUBE_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload'
const YOUTUBE_MANAGE_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl'

async function postForm(url, fields, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  })
  const body = await response.json().catch(() => ({}))
  return { ok: response.ok, status: response.status, body }
}

export const PROVIDERS = {
  youtube: {
    label: 'YouTube',
    // The names of the server settings that hold this platform's app credentials.
    credentialEnv: { clientId: 'GOOGLE_CLIENT_ID', clientSecret: 'GOOGLE_CLIENT_SECRET' },

    // Where to send the person to approve access. "offline" + "consent" make Google
    // return a refresh token, which is what lets us stay connected.
    authUrl({ clientId, redirectUri, state }) {
      const url = new URL(GOOGLE_AUTH)
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: `openid email profile ${YOUTUBE_UPLOAD_SCOPE} ${YOUTUBE_MANAGE_SCOPE}`,
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'false',
        state,
      }).toString()
      return url.toString()
    },

    // Trades the one-time code for tokens and finds out which account was connected.
    async exchangeCode({ code, clientId, clientSecret, redirectUri }, fetchImpl) {
      const token = await postForm(GOOGLE_TOKEN, { code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }, fetchImpl)
      if (!token.ok || !token.body.access_token) return { error: 'exchange_failed' }
      // The person can untick the upload permission on Google's screen. Without it the
      // connection would look fine and then fail at upload time, so refuse it now.
      const grantedScopes = String(token.body.scope || '').split(' ')
      if (!grantedScopes.includes(YOUTUBE_UPLOAD_SCOPE) || !grantedScopes.includes(YOUTUBE_MANAGE_SCOPE)) return { error: 'missing_permission' }
      const profileResponse = await fetchImpl(GOOGLE_PROFILE, { headers: { Authorization: `Bearer ${token.body.access_token}` } })
      const profile = profileResponse.ok ? await profileResponse.json().catch(() => ({})) : {}
      return {
        refreshToken: token.body.refresh_token || '',
        scopes: String(token.body.scope || ''),
        accountId: String(profile.sub || ''),
        accountName: String(profile.email || profile.name || 'Google account').slice(0, 200),
      }
    },

    // A short-lived access token from the stored refresh token.
    async refresh({ refreshToken, clientId, clientSecret }, fetchImpl) {
      const result = await postForm(GOOGLE_TOKEN, { refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' }, fetchImpl)
      if (result.ok && result.body.access_token) return { accessToken: result.body.access_token, expiresIn: Number(result.body.expires_in) || 3000 }
      // invalid_grant = the person removed access in their Google account (or it expired).
      return { error: result.body?.error === 'invalid_grant' ? 'revoked' : 'refresh_failed' }
    },

    async revoke({ refreshToken }, fetchImpl) {
      await postForm(GOOGLE_REVOKE, { token: refreshToken }, fetchImpl).catch(() => {})
    },
  },
}

// Platforms shown in the app but not connectable yet, with the honest reason.
export const UNAVAILABLE = {
  instagram: 'Needs a Meta developer app and an Instagram Business or Creator account.',
  facebook: 'Needs a Meta developer app and a Facebook Page.',
  tiktok: 'Needs a TikTok developer app and its audit.',
  linkedin: 'Needs a LinkedIn developer app.',
}
