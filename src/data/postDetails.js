// Tags (every platform) and pre-posting details for a YouTube video: the extra fields YouTube Studio asks for.
//
// These are PLANNING NOTES. MultiPublish never sends them to YouTube. The person prepares them
// here, then copies them into YouTube Studio themselves ("Copy all details" on the post card).
// The post's own title and text are used as the video title and description.

export const YOUTUBE_CATEGORIES = [
  'Education',
  'Science & Technology',
  'Entertainment',
  'People & Blogs',
  'Howto & Style',
  'Gaming',
  'Music',
  'News & Politics',
  'Film & Animation',
  'Travel & Events',
  'Sports',
  'Comedy',
  'Autos & Vehicles',
  'Pets & Animals',
  'Nonprofits & Activism',
]
export const YOUTUBE_VISIBILITY = ['Public', 'Unlisted', 'Private']
export const YOUTUBE_AUDIENCE = ['Not made for kids', 'Made for kids']
export const YOUTUBE_COMMENTS = ['On', 'Hold potentially inappropriate comments', 'Off']

// YouTube accepts about 500 characters of tags in total. It is a guide only, never enforced.
export const TAGS_GUIDE = 500

export const DETAIL_LIMITS = {
  tag: 100,
  tags: 100,
  playlist: 150,
  language: 60,
  chapters: 5000,
  pinnedComment: 2000,
}

const text = (value) => (typeof value === 'string' ? value.trim() : '')
const oneOf = (value, allowed) => (allowed.includes(value) ? value : '')

// "coding, #startup\nbuild in public" -> ['coding', 'startup', 'build in public'] (no repeats, no #).
export function parseTags(value) {
  const parts = Array.isArray(value) ? value : String(value || '').split(/[,\n]/)
  const seen = new Set()
  const tags = []
  for (const part of parts) {
    const tag = text(part).replace(/^#+\s*/, '')
    if (!tag || seen.has(tag.toLowerCase())) continue
    seen.add(tag.toLowerCase())
    tags.push(tag)
  }
  return tags
}

// How many characters the tags use, counting the commas between them.
export const tagsLength = (tags) => tags.join(',').length

// Post tags (any platform): cleaned list, capped in count and length. Used to group and find
// posts, and as the video tags for YouTube.
export const cleanTags = (value) => parseTags(value).map((tag) => tag.slice(0, DETAIL_LIMITS.tag)).slice(0, DETAIL_LIMITS.tags)

// Names the problem with tags the person is typing, or '' when they are fine.
export function tagsProblem(value) {
  const tags = parseTags(value)
  if (tags.length > DETAIL_LIMITS.tags) return `Use at most ${DETAIL_LIMITS.tags} tags.`
  if (tags.some((tag) => tag.length > DETAIL_LIMITS.tag)) return `Keep each tag under ${DETAIL_LIMITS.tag} characters.`
  return ''
}

// Returns { category, visibility, audience, playlist, language, comments, chapters, pinnedComment }
// or null when nothing was filled in. Unknown choices become "not set" and over-long text is cut,
// so damaged saved data can never break the app (forms check the lengths first, see tooLong).
export function cleanDetails(input) {
  if (!input || typeof input !== 'object') return null
  const details = {
    category: oneOf(input.category, YOUTUBE_CATEGORIES),
    visibility: oneOf(input.visibility, YOUTUBE_VISIBILITY),
    audience: oneOf(input.audience, YOUTUBE_AUDIENCE),
    playlist: text(input.playlist).slice(0, DETAIL_LIMITS.playlist),
    language: text(input.language).slice(0, DETAIL_LIMITS.language),
    comments: oneOf(input.comments, YOUTUBE_COMMENTS),
    chapters: text(input.chapters).slice(0, DETAIL_LIMITS.chapters),
    pinnedComment: text(input.pinnedComment).slice(0, DETAIL_LIMITS.pinnedComment),
  }
  const empty = Object.values(details).every((value) => (Array.isArray(value) ? value.length === 0 : value === ''))
  return empty ? null : details
}

// Names the first field that is longer than allowed, or '' when everything fits.
export function tooLong(input) {
  if (!input || typeof input !== 'object') return ''
  for (const [field, label] of [['playlist', 'The playlist'], ['language', 'The language'], ['chapters', 'The chapters'], ['pinnedComment', 'The pinned comment']]) {
    if (text(input[field]).length > DETAIL_LIMITS[field]) return `${label} is too long (the limit is ${DETAIL_LIMITS[field].toLocaleString()} characters).`
  }
  return ''
}

// Everything on a post laid out as plain text, ready to copy into YouTube Studio.
export function formatDetails(post) {
  const details = post.details || {}
  const lines = [`Title: ${post.title}`]
  if (post.caption) lines.push('', 'Description:', post.caption)
  const fields = [
    ['Tags', (post.tags || []).join(', ')],
    ['Category', details.category],
    ['Visibility', details.visibility],
    ['Audience', details.audience],
    ['Playlist', details.playlist],
    ['Language', details.language],
    ['Comments', details.comments],
  ].filter(([, value]) => value)
  if (fields.length) lines.push('', ...fields.map(([label, value]) => `${label}: ${value}`))
  if (details.chapters) lines.push('', 'Chapters:', details.chapters)
  if (details.pinnedComment) lines.push('', 'Pinned comment:', details.pinnedComment)
  return lines.join('\n')
}
