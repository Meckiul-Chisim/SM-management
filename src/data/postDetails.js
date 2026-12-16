import { isValidDateKey } from '../utils/dates.js'

// Tags (every platform) and pre-posting details for a YouTube video: the extra fields YouTube Studio asks for.
//
// These are PLANNING NOTES. Creators Space never sends them to YouTube. The person prepares them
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
export const YOUTUBE_COMMENT_SORT = ['Top', 'Newest']
export const YOUTUBE_LICENSES = ['Standard YouTube License', 'Creative Commons - Attribution']

// Yes / No questions YouTube Studio asks while uploading. Each is saved as 'Yes', 'No' or '' (not decided).
export const YES_NO = ['Yes', 'No']
export const YES_NO_FIELDS = [
  ['ageRestricted', 'Age restriction (18+)'],
  ['paidPromotion', 'Paid promotion'],
  ['alteredContent', 'Altered or synthetic content'],
  ['allowEmbedding', 'Allow embedding'],
  ['notifySubscribers', 'Notify subscribers'],
  ['premiere', 'Set as a Premiere'],
]

// YouTube accepts about 500 characters of tags in total. It is a guide only, never enforced.
export const TAGS_GUIDE = 500

export const DETAIL_LIMITS = {
  tag: 100,
  tags: 100,
  playlist: 150,
  language: 60,
  chapters: 5000,
  pinnedComment: 2000,
  thumbnailPlan: 1000,
  relatedVideo: 300,
  endScreen: 1000,
  subtitles: 300,
  location: 150,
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

// Plain-text fields of the details, with the label used in messages and in the copied block.
const TEXT_FIELDS = [
  ['thumbnailPlan', 'The thumbnail plan'],
  ['playlist', 'The playlist'],
  ['language', 'The language'],
  ['location', 'The location'],
  ['relatedVideo', 'The related video'],
  ['endScreen', 'The end screen notes'],
  ['subtitles', 'The subtitles note'],
  ['chapters', 'The chapters'],
  ['pinnedComment', 'The pinned comment'],
]

// Returns the YouTube details (every field a string, '' when not set) or null when nothing was
// filled in. Unknown choices become "not set" and over-long text is cut, so damaged saved data can
// never break the app (forms check the lengths first, see tooLong).
export function cleanDetails(input) {
  if (!input || typeof input !== 'object') return null
  const details = {
    category: oneOf(input.category, YOUTUBE_CATEGORIES),
    visibility: oneOf(input.visibility, YOUTUBE_VISIBILITY),
    audience: oneOf(input.audience, YOUTUBE_AUDIENCE),
    comments: oneOf(input.comments, YOUTUBE_COMMENTS),
    commentSort: oneOf(input.commentSort, YOUTUBE_COMMENT_SORT),
    license: oneOf(input.license, YOUTUBE_LICENSES),
    recordingDate: isValidDateKey(input.recordingDate) ? input.recordingDate : '',
  }
  for (const [field] of YES_NO_FIELDS) details[field] = oneOf(input[field], YES_NO)
  for (const [field] of TEXT_FIELDS) details[field] = text(input[field]).slice(0, DETAIL_LIMITS[field])
  const empty = Object.values(details).every((value) => value === '')
  return empty ? null : details
}

// Names the first field that is longer than allowed, or '' when everything fits.
export function tooLong(input) {
  if (!input || typeof input !== 'object') return ''
  for (const [field, label] of TEXT_FIELDS) {
    if (text(input[field]).length > DETAIL_LIMITS[field]) return `${label} is too long (the limit is ${DETAIL_LIMITS[field].toLocaleString()} characters).`
  }
  return ''
}

// Everything on a post laid out as plain text, in the order of YouTube Studio's upload steps
// (Details, Video elements, Visibility), ready to copy into YouTube Studio.
export function formatDetails(post) {
  const d = post.details || {}
  const lines = [`Title: ${post.title}`]
  if (post.caption) lines.push('', 'Description:', post.caption)
  const group = (heading, fields) => {
    const filled = fields.filter(([, value]) => value)
    if (filled.length) lines.push('', `${heading}:`, ...filled.map(([label, value]) => `${label}: ${value}`))
  }
  group('Details', [
    ['Tags', (post.tags || []).join(', ')],
    ['Playlist', d.playlist],
    ['Category', d.category],
    ['Language', d.language],
    ['Audience', d.audience],
    ...YES_NO_FIELDS.filter(([field]) => ['ageRestricted', 'paidPromotion', 'alteredContent', 'allowEmbedding'].includes(field)).map(([field, label]) => [label, d[field]]),
    ['License', d.license],
    ['Recording date', d.recordingDate],
    ['Location', d.location],
    ['Comments', d.comments],
    ['Sort comments by', d.commentSort],
  ])
  group('Video elements', [['Related video', d.relatedVideo], ['End screen', d.endScreen], ['Subtitles', d.subtitles]])
  group('Visibility', [['Visibility', d.visibility], ['Premiere', d.premiere], ['Notify subscribers', d.notifySubscribers]])
  if (d.thumbnailPlan) lines.push('', 'Thumbnail plan:', d.thumbnailPlan)
  if (d.chapters) lines.push('', 'Chapters:', d.chapters)
  if (d.pinnedComment) lines.push('', 'Pinned comment:', d.pinnedComment)
  return lines.join('\n')
}
