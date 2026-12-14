import { describe, expect, it } from 'vitest'
import { DETAIL_LIMITS, cleanDetails, formatDetails, parseTags, tagsLength, tooLong } from './postDetails.js'
import { validatePost } from './validators.js'
import { normalizeWorkspace } from './workspaceSchema.js'

const NOW = new Date(2026, 11, 14, 12, 0)
const post = (extra = {}) => ({ id: 'p1', title: 'My video', caption: 'About this', platform: 'YouTube', status: 'Draft', ...extra })
const workspace = (posts) => ({ brands: [], posts, interactions: [] })

describe('YouTube pre-posting details', () => {
  it('splits tags on commas and new lines, drops # and repeats', () => {
    expect(parseTags('coding, #Startup,\nbuild in public, coding')).toEqual(['coding', 'Startup', 'build in public'])
    expect(parseTags(['a', ' A ', ''])).toEqual(['a'])
    expect(tagsLength(['ab', 'cd'])).toBe(5)
  })

  it('returns null when nothing is filled in and ignores unknown choices', () => {
    expect(cleanDetails(undefined)).toBeNull()
    expect(cleanDetails({ tags: '', visibility: 'Secret', category: 'Nope' })).toBeNull()
    expect(cleanDetails({ visibility: 'Unlisted', tags: 'a' })).toMatchObject({ visibility: 'Unlisted', tags: ['a'], category: '' })
  })

  it('reports over-long fields', () => {
    expect(tooLong({ chapters: 'x'.repeat(DETAIL_LIMITS.chapters + 1) })).toMatch(/chapters/i)
    expect(tooLong({ tags: 'x'.repeat(DETAIL_LIMITS.tag + 1) })).toMatch(/each tag/i)
    expect(tooLong({ tags: 'a, b', playlist: 'ok' })).toBe('')
  })

  it('formats everything as copyable text, skipping empty fields', () => {
    const text = formatDetails(post({ details: { tags: ['a', 'b'], visibility: 'Public', chapters: '0:00 Intro', pinnedComment: 'Thanks!' } }))
    expect(text).toBe('Title: My video\n\nDescription:\nAbout this\n\nTags: a, b\nVisibility: Public\n\nChapters:\n0:00 Intro\n\nPinned comment:\nThanks!')
    expect(formatDetails(post({ caption: '' }))).toBe('Title: My video')
  })

  it('is validated with the post and only kept for YouTube posts', () => {
    const ok = validatePost({ ...post(), details: { tags: 'a, b', visibility: 'Private' } })
    expect(ok.errors).toEqual({})
    expect(ok.values.details).toMatchObject({ tags: ['a', 'b'], visibility: 'Private' })
    expect(validatePost({ ...post(), details: { chapters: 'x'.repeat(6000) } }).errors.details).toBeTruthy()
    // Moving a post to another platform clears the details; a post that never had any gets no key.
    expect(validatePost({ ...post({ platform: 'Instagram' }), details: { tags: 'a' } }).values.details).toBeNull()
    expect('details' in validatePost(post({ platform: 'Instagram' })).values).toBe(false)
  })

  it('survives saving and reloading, and is dropped from non-YouTube posts', () => {
    const details = { tags: ['a'], category: 'Education', visibility: 'Public', audience: '', playlist: '', language: '', comments: '', chapters: '', pinnedComment: '' }
    const { data, errors } = normalizeWorkspace(workspace([post({ details }), post({ id: 'p2', platform: 'Instagram', details })]), { now: NOW })
    expect(errors).toEqual([])
    expect(data.posts[0].details).toEqual(details)
    expect(data.posts[1].details).toBeUndefined()
  })
})
