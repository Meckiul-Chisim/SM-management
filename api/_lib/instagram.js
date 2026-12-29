import { decrypt, encrypt, signState, verifyState } from './crypto.js'
import { fail, json, readJson } from './runtime.js'

const SCOPES = ['instagram_business_basic', 'instagram_business_content_publish']
const STATE_LIFETIME_MS = 10 * 60 * 1000
const clean = (value) => typeof value === 'string' ? value.trim() : ''
const eq = (value) => `eq.${encodeURIComponent(value)}`

export function createInstagramStore(rest) {
  return {
    async connection(userId) {
      const rows = await rest.select('platform_connections',
        `user_id=${eq(userId)}&provider=eq.instagram&limit=1&select=account_id,account_name,scopes,refresh_token_enc,status,token_expires_at`)
      return rows?.[0] || null
    },
    async saveConnection(row) {
      await rest.upsert('platform_connections', row, 'user_id,provider')
    },
    async removeConnection(userId) {
      await rest.remove('platform_connections', `user_id=${eq(userId)}&provider=eq.instagram`)
    },
    async setConnectionStatus(userId, status) {
      await rest.patch('platform_connections', `user_id=${eq(userId)}&provider=eq.instagram`,
        { status, updated_at: new Date().toISOString() })
    },
    async insertJob(row) {
      const rows = await rest.insert('publishing_jobs', row)
      return rows?.[0] || null
    },
    async updateJob(id, userId, values) {
      return rest.patch('publishing_jobs', `id=${eq(id)}&user_id=${eq(userId)}`, values)
    },
    async listJobs(userId) {
      return (await rest.select('publishing_jobs',
        `user_id=${eq(userId)}&order=created_at.desc&limit=30&select=id,media_type,caption,status,external_post_id,error_message,scheduled_at,published_at,created_at`)) || []
    },
  }
}

async function tokenRequest(url, fields, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  })
  const body = await response.json().catch(() => ({}))
  return response.ok ? body : { error: body?.error?.message || body?.error_description || 'Meta token request failed.' }
}

async function graph(path, { token, version, method = 'GET', params = {}, fetchImpl }) {
  const url = new URL(`https://graph.instagram.com/${version}/${path.replace(/^\/+/, '')}`)
  if (method === 'GET') {
    Object.entries({ ...params, access_token: token }).forEach(([key, value]) => url.searchParams.set(key, String(value)))
  }
  const response = await fetchImpl(url, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {},
    body: method === 'POST' ? new URLSearchParams({ ...params, access_token: token }).toString() : undefined,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok || body.error) {
    const message = body?.error?.message || `Instagram API request failed (${response.status}).`
    throw new Error(message.slice(0, 300))
  }
  return body
}

async function exchangeInstagramCode({ code, config, fetchImpl }) {
  const short = await tokenRequest('https://api.instagram.com/oauth/access_token', {
    client_id: config.appId,
    client_secret: config.appSecret,
    grant_type: 'authorization_code',
    redirect_uri: config.redirectUri,
    code,
  }, fetchImpl)
  if (short.error || !short.access_token) return { error: 'Instagram could not complete the login.' }

  const longUrl = new URL('https://graph.instagram.com/access_token')
  longUrl.search = new URLSearchParams({
    grant_type: 'ig_exchange_token',
    client_secret: config.appSecret,
    access_token: short.access_token,
  }).toString()
  const response = await fetchImpl(longUrl)
  const long = await response.json().catch(() => ({}))
  if (!response.ok || !long.access_token) return { error: 'Instagram did not issue a long-lived account token.' }

  const profile = await graph('me', {
    token: long.access_token, version: config.graphVersion, params: { fields: 'user_id,username' }, fetchImpl,
  })
  const granted = String(short.permissions || short.scope || SCOPES.join(',')).split(/[ ,]+/)
  if (!SCOPES.every((scope) => granted.includes(scope))) return { error: 'The required Instagram publishing permissions were not granted.' }
  return {
    token: long.access_token,
    accountId: String(profile.user_id || profile.id || ''),
    accountName: String(profile.username || 'Instagram account').slice(0, 200),
    expiresAt: new Date(Date.now() + Number(long.expires_in || 5184000) * 1000).toISOString(),
    scopes: SCOPES.join(' '),
  }
}

async function accessTokenFor(connection, deps) {
  const key = deps.config.key
  const token = decrypt(connection.refresh_token_enc, key)
  const expiresAt = Date.parse(connection.token_expires_at || '')
  if (Number.isFinite(expiresAt) && expiresAt - Date.now() > 7 * 24 * 60 * 60 * 1000) return token

  const url = new URL('https://graph.instagram.com/refresh_access_token')
  url.search = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: token }).toString()
  const response = await deps.fetchImpl(url)
  const body = await response.json().catch(() => ({}))
  if (!response.ok || !body.access_token) {
    await deps.store.setConnectionStatus(deps.userId, 'needs_reconnect')
    throw new Error('Your Instagram connection needs to be renewed. Reconnect the account and try again.')
  }
  await deps.store.saveConnection({
    user_id: deps.userId, provider: 'instagram', account_id: connection.account_id,
    account_name: connection.account_name, scopes: connection.scopes,
    refresh_token_enc: encrypt(body.access_token, key), status: 'active',
    token_expires_at: new Date(Date.now() + Number(body.expires_in || 5184000) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  })
  return body.access_token
}

async function publishMedia({ accountId, token, mediaUrl, mediaType, caption, config, fetchImpl }) {
  const params = mediaType === 'REELS'
    ? { media_type: 'REELS', video_url: mediaUrl, caption, share_to_feed: 'true' }
    : { image_url: mediaUrl, caption }
  const container = await graph(`${accountId}/media`, {
    token, version: config.graphVersion, method: 'POST', params, fetchImpl,
  })
  if (!container.id) throw new Error('Instagram did not create a media container.')

  if (mediaType === 'REELS') {
    let ready = false
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const status = await graph(container.id, {
        token, version: config.graphVersion, params: { fields: 'status_code' }, fetchImpl,
      })
      if (status.status_code === 'FINISHED') { ready = true; break }
      if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') {
        throw new Error('Instagram could not process this Reel. Check the video format and try again.')
      }
      await new Promise((resolve) => setTimeout(resolve, 2500))
    }
    if (!ready) throw new Error('Instagram is still processing this Reel. Try again shortly.')
  }

  const published = await graph(`${accountId}/media_publish`, {
    token, version: config.graphVersion, method: 'POST', params: { creation_id: container.id }, fetchImpl,
  })
  if (!published.id) throw new Error('Instagram did not confirm that the post was published.')
  return String(published.id)
}

export async function handleInstagram(request, deps) {
  const user = await deps.authenticate(request)
  if (!user) return fail(401, 'not_signed_in', 'Sign in to continue.')
  if (!deps.config) return fail(503, 'instagram_not_configured', 'Instagram publishing is not configured on this server yet.')
  const body = await readJson(request)
  if (!body) return fail(400, 'bad_request', 'The request was not valid.')
  const action = clean(body.action)
  const config = deps.config

  if (action === 'connect') {
    const origin = body.origin === config.siteOrigin ? body.origin : config.siteOrigin
    const state = signState({ uid: user.id, origin, exp: Date.now() + STATE_LIFETIME_MS }, config.key)
    const url = new URL('https://www.instagram.com/oauth/authorize')
    url.search = new URLSearchParams({
      client_id: config.appId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: SCOPES.join(','),
      state,
      enable_fb_login: '0',
      force_authentication: '1',
    }).toString()
    return json(200, { url: url.toString() })
  }

  if (action === 'status') {
    const connection = await deps.store.connection(user.id)
    return json(200, { connected: Boolean(connection && connection.status === 'active'), account: connection ? {
      username: connection.account_name, status: connection.status, expiresAt: connection.token_expires_at,
    } : null, jobs: await deps.store.listJobs(user.id) })
  }

  if (action === 'disconnect') {
    await deps.store.removeConnection(user.id)
    return json(200, { disconnected: true })
  }

  if (action === 'publish') {
    const connection = await deps.store.connection(user.id)
    if (!connection || connection.status !== 'active') return fail(409, 'instagram_not_connected', 'Connect an Instagram professional account first.')
    const mediaUrl = clean(body.mediaUrl)
    const caption = clean(body.caption)
    const mediaType = body.mediaType === 'REELS' ? 'REELS' : 'IMAGE'
    let parsed
    try { parsed = new URL(mediaUrl) } catch { return fail(400, 'invalid_media_url', 'Choose an uploaded image or video before publishing.') }
    if (parsed.protocol !== 'https:' || !['supabase.co', 'vercel-storage.com'].some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))) {
      return fail(400, 'invalid_media_url', 'Media must use a secure, supported TSOMA storage URL.')
    }
    if (caption.length > 2200) return fail(400, 'caption_too_long', 'Instagram captions must be 2,200 characters or fewer.')
    const job = await deps.store.insertJob({
      user_id: user.id, provider: 'instagram', account_id: connection.account_id,
      media_type: mediaType, media_url: mediaUrl, caption, status: 'publishing',
    })
    try {
      const token = await accessTokenFor(connection, { ...deps, userId: user.id })
      const externalId = await publishMedia({ accountId: connection.account_id, token, mediaUrl, mediaType, caption, config, fetchImpl: deps.fetchImpl })
      await deps.store.updateJob(job.id, user.id, {
        status: 'published', external_post_id: externalId, published_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      return json(200, { published: true, id: externalId, jobId: job.id })
    } catch (error) {
      await deps.store.updateJob(job.id, user.id, {
        status: 'failed', error_message: String(error?.message || 'Publishing failed.').slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      return fail(502, 'instagram_publish_failed', String(error?.message || 'Instagram could not publish this post.').slice(0, 300))
    }
  }

  return fail(400, 'unknown_action', 'That Instagram action is not supported.')
}

export async function handleInstagramCallback(request, deps) {
  const url = new URL(request.url)
  const state = verifyState(url.searchParams.get('state'), deps.config.key, Date.now())
  const back = (query) => new Response(null, {
    status: 302,
    headers: { Location: `${deps.config.siteOrigin}/settings?${query}`, 'Cache-Control': 'no-store' },
  })
  if (!state) return back('instagram_error=expired')
  if (url.searchParams.get('error')) return back('instagram_error=denied')
  const code = clean(url.searchParams.get('code'))
  if (!code) return back('instagram_error=missing_code')

  const result = await exchangeInstagramCode({ code, config: deps.config, fetchImpl: deps.fetchImpl })
  if (result.error || !result.token || !result.accountId) return back('instagram_error=exchange_failed')
  await deps.store.saveConnection({
    user_id: state.uid, provider: 'instagram', account_id: result.accountId,
    account_name: result.accountName, scopes: result.scopes,
    refresh_token_enc: encrypt(result.token, deps.config.key), status: 'active',
    token_expires_at: result.expiresAt, updated_at: new Date().toISOString(),
  })
  return back('instagram=connected')
}
