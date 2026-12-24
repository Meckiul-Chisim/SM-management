// The YouTube Data API, asked only for public facts about public videos: how many views a video
// has and which channel owns it. The key is sent in a header, never in the URL, so it cannot end
// up in a log. Nothing here reads any member's account.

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

// ids: up to 50 video ids. Returns Map(id -> { views, channelId }). Unknown or private videos
// are simply missing from the map.
export async function fetchVideos(ids, { key, fetchImpl = fetch }) {
  const found = new Map()
  if (ids.length === 0) return found
  const data = await ask('videos', { part: 'statistics,snippet', id: ids.join(','), maxResults: '50', fields: 'items(id,statistics/viewCount,snippet/channelId)' }, { key, fetchImpl })
  for (const item of data.items || []) {
    const views = Number(item.statistics?.viewCount)
    found.set(item.id, { views: Number.isFinite(views) && views >= 0 ? views : 0, channelId: item.snippet?.channelId || '' })
  }
  return found
}

// channelIds: up to 50. Returns Map(channelId -> "@handle", or "" when the channel has none).
export async function fetchChannelHandles(channelIds, { key, fetchImpl = fetch }) {
  const handles = new Map()
  const unique = [...new Set(channelIds.filter(Boolean))]
  if (unique.length === 0) return handles
  const data = await ask('channels', { part: 'snippet', id: unique.join(','), maxResults: '50', fields: 'items(id,snippet/customUrl)' }, { key, fetchImpl })
  for (const item of data.items || []) handles.set(item.id, item.snippet?.customUrl || '')
  return handles
}
