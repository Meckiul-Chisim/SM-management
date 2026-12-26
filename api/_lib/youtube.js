// The YouTube Data API, asked only for public facts about public channels and videos. The key
// is sent in a header, never in the URL, so it cannot end up in a log. Nothing here reads any
// member's account: ownership of a channel is proved by a code in its public description.

const API = 'https://www.googleapis.com/youtube/v3'

export class YouTubeError extends Error {
  constructor(message, kind) {
    super(message)
    this.kind = kind
  }
}

async function ask(path, params, { key, fetchImpl }) {
  const response = await fetchImpl(`${API}/${path}?${new URLSearchParams(params)}`, { headers: { 'x-goog-api-key': key } })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const reason = body?.error?.errors?.[0]?.reason || ''
    if (reason === 'quotaExceeded' || reason === 'rateLimitExceeded') throw new YouTubeError('YouTube quota used up for today.', 'quota')
    if (response.status === 400 || response.status === 403) throw new YouTubeError(`YouTube refused the request (${response.status} ${reason}).`, 'key')
    throw new YouTubeError(`YouTube request failed (${response.status}).`, 'unavailable')
  }
  return response.json()
}

const FIELDS = 'items(id,snippet(customUrl,description),contentDetails/relatedPlaylists/uploads)'
const shape = (item) => (item ? {
  id: item.id,
  handle: item.snippet?.customUrl || '',
  description: item.snippet?.description || '',
  uploads: item.contentDetails?.relatedPlaylists?.uploads || '',
} : null)

// A channel from its @handle. Returns { id, handle, description, uploads } or null.
export async function channelByHandle(handle, { key, fetchImpl = fetch }) {
  const data = await ask('channels', { part: 'snippet,contentDetails', forHandle: `@${handle}`, fields: FIELDS }, { key, fetchImpl })
  return shape(data.items?.[0])
}

// The same, from the channel id kept after the member proved they own it.
export async function channelById(id, { key, fetchImpl = fetch }) {
  const data = await ask('channels', { part: 'snippet,contentDetails', id, fields: FIELDS }, { key, fetchImpl })
  return shape(data.items?.[0])
}

// Ids of the channel's most recent uploads (50 per page, newest first).
export async function uploadIds(playlistId, { key, fetchImpl = fetch, pages = 2 }) {
  const ids = []
  let pageToken = ''
  for (let page = 0; page < pages; page += 1) {
    const params = { part: 'contentDetails', playlistId, maxResults: '50', fields: 'nextPageToken,items/contentDetails/videoId' }
    if (pageToken) params.pageToken = pageToken
    const data = await ask('playlistItems', params, { key, fetchImpl })
    for (const item of data.items || []) if (item.contentDetails?.videoId) ids.push(item.contentDetails.videoId)
    pageToken = data.nextPageToken || ''
    if (!pageToken) break
  }
  return ids
}

// ids: any number of video ids. Returns Map(id -> views). Private or removed videos are missing.
export async function fetchViews(ids, { key, fetchImpl = fetch }) {
  const views = new Map()
  for (let start = 0; start < ids.length; start += 50) {
    const batch = ids.slice(start, start + 50)
    const data = await ask('videos', { part: 'statistics', id: batch.join(','), maxResults: '50', fields: 'items(id,statistics/viewCount)' }, { key, fetchImpl })
    for (const item of data.items || []) {
      const count = Number(item.statistics?.viewCount)
      views.set(item.id, Number.isFinite(count) && count >= 0 ? count : 0)
    }
  }
  return views
}
