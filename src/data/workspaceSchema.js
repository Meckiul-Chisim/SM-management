// The shape of a workspace, and the checks that keep bad data out.
//
// normalizeWorkspace() is used in two places:
//   - when reading saved data from the browser, and
//   - when importing a backup file.
// It returns clean data plus two lists:
//   errors    records that could not be used (they are left out).
//   warnings  small repairs that were made (for example a brand reference that no
//             longer exists was cleared).
// The caller decides what to do. An import is rejected if there are any errors.

import {
  APP_ID,
  DEFAULT_WORKSPACE_NAME,
  INTERACTION_STATUSES,
  LEGACY_SAMPLE_IDS,
  LIMITS,
  PLATFORMS,
  POST_STATUSES,
  SNIPPET_KINDS,
  SCHEMA_VERSION,
} from './constants.js'
import { cleanChecklist } from './postChecklist.js'
import { cleanDetails, cleanTags } from './postDetails.js'
import { DEFAULT_BRAND_COLOUR } from '../utils/colour.js'
import { isValidDateKey, isValidDateTimeValue } from '../utils/dates.js'
import { cleanApproval } from '../utils/approval.js'

const HEX_COLOUR = /^#[0-9a-f]{6}$/i
const LEGACY_SAMPLE_ID_SET = new Set(LEGACY_SAMPLE_IDS)

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const isIsoDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))

export function createEmptyWorkspace() {
  return { workspaceName: DEFAULT_WORKSPACE_NAME, brands: [], posts: [], interactions: [], ideas: [], snippets: [] }
}

// Reads a record's id and makes sure it is usable and not already taken.
function readId(input, label, seenIds, context) {
  const id = text(input.id)
  if (!id || id.length > LIMITS.id) {
    context.errors.push(`${label}: it has no valid id.`)
    return null
  }
  if (seenIds.has(id)) {
    context.errors.push(`${label}: its id is used by another record.`)
    return null
  }
  seenIds.add(id)
  return id
}

function normalizeBrand(input, index, seenIds, context) {
  const label = `Brand ${index + 1}`
  if (!isPlainObject(input)) {
    context.errors.push(`${label} is not a valid record.`)
    return null
  }

  const name = text(input.name)
  if (!name) {
    context.errors.push(`${label}: the name is missing.`)
    return null
  }
  if (name.length > LIMITS.brandName) {
    context.errors.push(`${label} ("${name.slice(0, 30)}…"): the name is too long.`)
    return null
  }
  const id = readId(input, `${label} ("${name}")`, seenIds, context)
  if (!id) return null

  const industry = text(input.industry)
  if (industry.length > LIMITS.industry) {
    context.errors.push(`${label} ("${name}"): the industry is too long.`)
    return null
  }

  // Profiles are references only, so "connected" is always false.
  const accounts = []
  const seenPlatforms = new Set()
  for (const account of Array.isArray(input.accounts) ? input.accounts : []) {
    if (!isPlainObject(account) || !PLATFORMS.includes(account.platform)) {
      context.warnings.push(`${label} ("${name}"): a profile on an unsupported platform was skipped.`)
      continue
    }
    if (seenPlatforms.has(account.platform)) {
      context.warnings.push(`${label} ("${name}"): a duplicate ${account.platform} profile was skipped.`)
      continue
    }
    seenPlatforms.add(account.platform)
    accounts.push({
      platform: account.platform,
      handle: text(account.handle).slice(0, LIMITS.handle),
      connected: false,
    })
  }

  return {
    id,
    name,
    industry,
    color: HEX_COLOUR.test(text(input.color)) ? text(input.color).toLowerCase() : DEFAULT_BRAND_COLOUR,
    accounts,
    createdAt: isIsoDate(input.createdAt) ? input.createdAt : context.nowIso,
    isSample: input.isSample === true || LEGACY_SAMPLE_ID_SET.has(id),
  }
}

// A reference to a brand that does not exist is cleared (the record stays in "General workspace").
function readBrandId(input, label, brandIds, context) {
  const brandId = text(input.brandId)
  if (!brandId) return ''
  if (brandIds.has(brandId)) return brandId
  context.warnings.push(`${label}: its brand no longer exists, so it was moved to General workspace.`)
  return ''
}

// An attached video or image. Only the description is saved here; the file itself
// lives in this browser's file storage (see services/mediaStore.js).
function readMedia(value) {
  if (!isPlainObject(value)) return null
  const id = text(value.id)
  const name = text(value.name)
  if (!id || id.length > LIMITS.id || !name) return null
  const size = Number(value.size)
  return {
    id,
    name: name.slice(0, 200),
    type: text(value.type).slice(0, 100),
    size: Number.isFinite(size) && size >= 0 ? size : 0,
  }
}

// Legacy field. Earlier versions saved a video link on a post. The app no longer creates it;
// it is still read so existing saved records and backups are kept exactly as they were.
const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/
function readYouTube(value) {
  if (!isPlainObject(value) || !YOUTUBE_VIDEO_ID.test(text(value.videoId))) return null
  const videoId = text(value.videoId)
  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    privacy: ['private', 'unlisted', 'public'].includes(value.privacy) ? value.privacy : 'private',
    uploadedAt: isIsoDate(value.uploadedAt) ? value.uploadedAt : '',
  }
}

// Set when a post was published to Instagram from the app: where it is, and when.
function readInstagram(value) {
  if (!isPlainObject(value)) return null
  const url = text(value.url)
  if (!/^https:\/\/(www\.)?instagram\.com\//.test(url)) return null
  return { url, mediaId: text(value.mediaId), postedAt: isIsoDate(value.postedAt) ? value.postedAt : '' }
}

function normalizePost(input, index, seenIds, brandIds, context) {
  const title = isPlainObject(input) ? text(input.title) : ''
  const label = `Post ${index + 1}${title ? ` ("${title.slice(0, 40)}")` : ''}`
  if (!isPlainObject(input)) {
    context.errors.push(`${label} is not a valid record.`)
    return null
  }

  const caption = text(input.caption)
  if (!title && !caption) {
    context.errors.push(`${label}: it has no title and no text.`)
    return null
  }
  if (title.length > LIMITS.postTitle || caption.length > LIMITS.caption) {
    context.errors.push(`${label}: the text is too long.`)
    return null
  }
  if (!PLATFORMS.includes(input.platform)) {
    context.errors.push(`${label}: the platform "${String(input.platform)}" is not supported.`)
    return null
  }
  if (!POST_STATUSES.includes(input.status)) {
    context.errors.push(`${label}: the status "${String(input.status)}" is not recognised.`)
    return null
  }
  const id = readId(input, label, seenIds, context)
  if (!id) return null

  let scheduledAt = typeof input.scheduledAt === 'string' ? input.scheduledAt.trim() : ''
  if (scheduledAt && !isValidDateTimeValue(scheduledAt)) {
    context.warnings.push(`${label}: its planned date was not valid and was removed.`)
    scheduledAt = ''
  }
  let status = input.status
  if (status === 'Planned' && !scheduledAt) {
    context.warnings.push(`${label}: it was planned without a date, so it was changed to Draft.`)
    status = 'Draft'
  }

  const media = readMedia(input.media)
  const youtube = readYouTube(input.youtube)
  const instagram = readInstagram(input.instagram)
  // YouTube pre-posting details only belong to YouTube posts (see postDetails.js).
  const checklist = cleanChecklist(input.checklist)
  // Tags first lived inside YouTube details; keep those for posts saved before tags became general.
  const tags = cleanTags(input.tags ?? input.details?.tags)
  const details = input.platform === 'YouTube' ? cleanDetails(input.details) : null
  const approval = cleanApproval(input.approval)

  return {
    id,
    title,
    caption,
    brandId: readBrandId(input, label, brandIds, context),
    platform: input.platform,
    status,
    scheduledAt,
    ...(media ? { media } : {}),
    ...(tags.length ? { tags } : {}),
    ...(approval ? { approval } : {}),
    ...(details ? { details } : {}),
    ...(checklist.length ? { checklist } : {}),
    ...(youtube ? { youtube } : {}),
    ...(instagram ? { instagram } : {}),
    createdAt: isIsoDate(input.createdAt) ? input.createdAt : context.nowIso,
    updatedAt: isIsoDate(input.updatedAt) ? input.updatedAt : context.nowIso,
    isSample: input.isSample === true || LEGACY_SAMPLE_ID_SET.has(id),
  }
}

function normalizeInteraction(input, index, seenIds, brandIds, context) {
  const person = isPlainObject(input) ? text(input.person) : ''
  const label = `Follow-up ${index + 1}${person ? ` (${person.slice(0, 40)})` : ''}`
  if (!isPlainObject(input)) {
    context.errors.push(`${label} is not a valid record.`)
    return null
  }

  const message = text(input.message)
  if (!person || !message) {
    context.errors.push(`${label}: the person or the message is missing.`)
    return null
  }
  const notes = text(input.notes)
  if (person.length > LIMITS.person || message.length > LIMITS.message || notes.length > LIMITS.notes) {
    context.errors.push(`${label}: the text is too long.`)
    return null
  }
  if (!PLATFORMS.includes(input.platform)) {
    context.errors.push(`${label}: the platform "${String(input.platform)}" is not supported.`)
    return null
  }
  if (!INTERACTION_STATUSES.includes(input.status)) {
    context.errors.push(`${label}: the status "${String(input.status)}" is not recognised.`)
    return null
  }
  const id = readId(input, label, seenIds, context)
  if (!id) return null

  let followUpDate = typeof input.followUpDate === 'string' ? input.followUpDate.trim() : ''
  if (followUpDate && !isValidDateKey(followUpDate)) {
    context.warnings.push(`${label}: its follow-up date was not valid and was removed.`)
    followUpDate = ''
  }

  return {
    id,
    person,
    platform: input.platform,
    brandId: readBrandId(input, label, brandIds, context),
    message,
    status: input.status,
    followUpDate,
    notes,
    createdAt: isIsoDate(input.createdAt) ? input.createdAt : context.nowIso,
    isSample: input.isSample === true || LEGACY_SAMPLE_ID_SET.has(id),
  }
}

// A saved content idea. Ideas are quick notes (not posts), so only a title is required.
// `platform` is optional: an empty string means "not decided yet".
function normalizeIdea(input, index, seenIds, brandIds, context) {
  const title = isPlainObject(input) ? text(input.title) : ''
  const label = `Idea ${index + 1}${title ? ` ("${title.slice(0, 40)}")` : ''}`
  if (!isPlainObject(input)) {
    context.errors.push(`${label} is not a valid record.`)
    return null
  }
  const notes = text(input.notes)
  if (!title) {
    context.errors.push(`${label}: the title is missing.`)
    return null
  }
  if (title.length > LIMITS.ideaTitle || notes.length > LIMITS.notes) {
    context.errors.push(`${label}: the text is too long.`)
    return null
  }
  const id = readId(input, label, seenIds, context)
  if (!id) return null
  return {
    id,
    title,
    notes,
    brandId: readBrandId(input, label, brandIds, context),
    platform: PLATFORMS.includes(input.platform) ? input.platform : '',
    createdAt: isIsoDate(input.createdAt) ? input.createdAt : context.nowIso,
  }
}

// A saved piece of reusable text (hashtags, a call to action, a sign-off).
function normalizeSnippet(input, index, seenIds, context) {
  const name = isPlainObject(input) ? text(input.name) : ''
  const label = `Snippet ${index + 1}${name ? ` ("${name.slice(0, 40)}")` : ''}`
  if (!isPlainObject(input)) {
    context.errors.push(`${label} is not a valid record.`)
    return null
  }
  const body = text(input.text)
  if (!name || !body) {
    context.errors.push(`${label}: the name or the text is missing.`)
    return null
  }
  if (name.length > LIMITS.snippetName || body.length > LIMITS.snippetText) {
    context.errors.push(`${label}: the text is too long.`)
    return null
  }
  const id = readId(input, label, seenIds, context)
  if (!id) return null
  return {
    id,
    name,
    text: body,
    kind: SNIPPET_KINDS.includes(input.kind) ? input.kind : 'Other',
    createdAt: isIsoDate(input.createdAt) ? input.createdAt : context.nowIso,
  }
}

// Checks and cleans a workspace (from storage or from a backup file).
// Returns { data, errors, warnings }. `data` is null when the whole thing is unusable.
export function normalizeWorkspace(raw, { now = new Date() } = {}) {
  const unusable = (message) => ({ data: null, errors: [message], warnings: [] })

  if (!isPlainObject(raw)) return unusable('This is not a workspace backup. Expected a JSON object.')
  if (raw.app !== undefined && raw.app !== APP_ID) return unusable('This file was not created by this app.')
  if (raw.schemaVersion !== undefined) {
    if (!Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1) {
      return unusable('The backup has an invalid version number.')
    }
    if (raw.schemaVersion > SCHEMA_VERSION) {
      return unusable('This backup was made by a newer version of the app and cannot be opened here.')
    }
  }
  for (const key of ['brands', 'posts', 'interactions']) {
    if (!Array.isArray(raw[key])) return unusable(`The backup is missing its "${key}" list.`)
    if (raw[key].length > LIMITS[key]) return unusable(`The backup has too many ${key} (the limit is ${LIMITS[key]}).`)
  }
  // "snippets" is optional for the same reason.
  if (raw.snippets !== undefined) {
    if (!Array.isArray(raw.snippets)) return unusable('The backup has an invalid "snippets" list.')
    if (raw.snippets.length > LIMITS.snippets) return unusable(`The backup has too many snippets (the limit is ${LIMITS.snippets}).`)
  }
  // "ideas" arrived later than the other lists, so older backups and saved data do not have it.
  if (raw.ideas !== undefined) {
    if (!Array.isArray(raw.ideas)) return unusable('The backup has an invalid "ideas" list.')
    if (raw.ideas.length > LIMITS.ideas) return unusable(`The backup has too many ideas (the limit is ${LIMITS.ideas}).`)
  }

  const context = { errors: [], warnings: [], nowIso: now.toISOString() }

  let workspaceName = text(raw.workspaceName)
  // Replace the old default brand label without overwriting a workspace name
  // that the person deliberately customised.
  if (!workspaceName || workspaceName === 'Haven' || workspaceName === 'MultiPublish' || workspaceName === 'Creators Space') {
    workspaceName = DEFAULT_WORKSPACE_NAME
  } else if (workspaceName.length > LIMITS.workspaceName) {
    workspaceName = workspaceName.slice(0, LIMITS.workspaceName)
    context.warnings.push('The workspace name was shortened.')
  }

  const brandIds = new Set()
  const brands = raw.brands
    .map((item, index) => normalizeBrand(item, index, brandIds, context))
    .filter(Boolean)

  const validBrandIds = new Set(brands.map((brand) => brand.id))
  const postIds = new Set()
  const posts = raw.posts
    .map((item, index) => normalizePost(item, index, postIds, validBrandIds, context))
    .filter(Boolean)

  const interactionIds = new Set()
  const interactions = raw.interactions
    .map((item, index) => normalizeInteraction(item, index, interactionIds, validBrandIds, context))
    .filter(Boolean)

  const ideaIds = new Set()
  const ideas = (Array.isArray(raw.ideas) ? raw.ideas : [])
    .map((item, index) => normalizeIdea(item, index, ideaIds, validBrandIds, context))
    .filter(Boolean)

  const snippetIds = new Set()
  const snippets = (Array.isArray(raw.snippets) ? raw.snippets : [])
    .map((item, index) => normalizeSnippet(item, index, snippetIds, context))
    .filter(Boolean)

  return {
    data: { workspaceName, brands, posts, interactions, ideas, snippets },
    errors: context.errors,
    warnings: context.warnings,
  }
}
