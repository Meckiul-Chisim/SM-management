// The YouTube Data API, read with a member's own read-only access token. The token is sent in a
// header, never in the URL, so it cannot end up in a log. Only the member's channel id and handle
// and the view counts of its videos are read.

const API = 'https://www.googleapis.com/youtube/v3'

export class YouTubeError extends Error {
  constructor(message, kind) {
    super(message)
    this.kind = kind
  }
}

async function ask(path, params, { token, fetchImpl }) {
  const response = await fetchImpl(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const reason = body?.error?.errors?.[0]?.reason || ''
    if (reason === 'quotaExceeded' || reason === 'rateLimitExceeded') throw new YouTubeError('YouTube quota used up for today.', 'quota')
    if (response.status === 401 || response.status === 403) throw new YouTubeError(`YouTube refused the request (${response.status} ${reason}).`, 'denied')
    throw new YouTubeError(`YouTube request failed (${response.status}).`, 'unavailable')
  }
  return response.json()
}

// The signed-in member's own channel: { id, handle, uploads }, or null when the account has none.
export async function myChannel({ token, fetchImpl = fetch }) {
  const data = await ask('channels', { part: 'snippet,contentDetails', mine: 'true', fields: 'items(id,snippet/customUrl,contentDetails/relatedPlaylists/uploads)' }, { token, fetchImpl })
  const item = data.items?.[0]
  return item ? { id: item.id, handle: item.snippet?.customUrl || '', uploads: item.contentDetails?.relatedPlaylists?.uploads || '' } : null
}

// Ids of the channel's most recent uploads (50 per page, newest first).
export async function uploadIds(playlistId, { token, fetchImpl = fetch, pages = 2 }) {
  const ids = []
  let pageToken = ''
  for (let page = 0; page < pages; page += 1) {
    const params = { part: 'contentDetails', playlistId, maxResults: '50', fields: 'nextPageToken,items/contentDetails/videoId' }
    if (pageToken) params.pageToken = pageToken
    const data = await ask('playlistItems', params, { token, fetchImpl })
    for (const item of data.items || []) if (item.contentDetails?.videoId) ids.push(item.contentDetails.videoId)
    pageToken = data.nextPageToken || ''
    if (!pageToken) break
  }
  return ids
}

// ids: any number of video ids. Returns Map(id -> views). Private or removed videos are missing.
export async function fetchViews(ids, { token, fetchImpl = fetch }) {
  const views = new Map()
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50)
    const data = await ask('videos', { part: 'statistics', id: batch.join(','), maxResults: '50', fields: 'items(id,statistics/viewCount)' }, { token, fetchImpl })
    for (const item of data.items || []) {
      const count = Number(item.statistics?.viewCount)
      views.set(item.id, Number.isFinite(count) && count >= 0 ? count : 0)
    }
  }
  return views
}
