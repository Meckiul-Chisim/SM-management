import { describe, expect, it } from 'vitest'
import { DETAIL_LIMITS, cleanDetails, cleanTags, formatDetails, parseTags, tagsLength, tagsProblem, tooLong } from './postDetails.js'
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
    expect(cleanDetails({ visibility: 'Secret', category: 'Nope' })).toBeNull()
    expect(cleanDetails({ visibility: 'Unlisted' })).toMatchObject({ visibility: 'Unlisted', category: '' })
  })

  it('reports over-long fields', () => {
    expect(tooLong({ chapters: 'x'.repeat(DETAIL_LIMITS.chapters + 1) })).toMatch(/chapters/i)
    expect(tooLong({ playlist: 'ok' })).toBe('')
    expect(tagsProblem('x'.repeat(DETAIL_LIMITS.tag + 1))).toMatch(/each tag/i)
    expect(tagsProblem(Array.from({ length: DETAIL_LIMITS.tags + 1 }, (_, i) => `t${i}`).join(','))).toMatch(/at most/i)
    expect(tagsProblem('a, b')).toBe('')
    expect(cleanTags(' #A, a ,B')).toEqual(['A', 'B'])
  })

  it('formats everything as copyable text, skipping empty fields', () => {
    const text = formatDetails(post({ tags: ['a', 'b'], details: { visibility: 'Public', chapters: '0:00 Intro', pinnedComment: 'Thanks!' } }))
    expect(text).toBe('Title: My video\n\nDescription:\nAbout this\n\nTags: a, b\nVisibility: Public\n\nChapters:\n0:00 Intro\n\nPinned comment:\nThanks!')
    expect(formatDetails(post({ caption: '' }))).toBe('Title: My video')
  })

  it('is validated with the post and only kept for YouTube posts', () => {
    const ok = validatePost({ ...post(), details: { visibility: 'Private' } })
    expect(ok.errors).toEqual({})
    expect(ok.values.details).toMatchObject({ visibility: 'Private' })
    expect(validatePost({ ...post(), details: { chapters: 'x'.repeat(6000) } }).errors.details).toBeTruthy()
    // Moving a post to another platform clears the details; a post that never had any gets no key.
    expect(validatePost({ ...post({ platform: 'Instagram' }), details: { visibility: 'Public' } }).values.details).toBeNull()
    expect('details' in validatePost(post({ platform: 'Instagram' })).values).toBe(false)
  })

  it('survives saving and reloading, and is dropped from non-YouTube posts', () => {
    const details = { category: 'Education', visibility: 'Public', audience: '', playlist: '', language: '', comments: '', chapters: '', pinnedComment: '' }
    const { data, errors } = normalizeWorkspace(workspace([post({ details }), post({ id: 'p2', platform: 'Instagram', details })]), { now: NOW })
    expect(errors).toEqual([])
    expect(data.posts[0].details).toEqual(details)
    expect(data.posts[1].details).toBeUndefined()
  })
})

describe('post tags', () => {
  it('are validated and cleaned with the post, on any platform', () => {
    const ok = validatePost({ ...post({ platform: 'Instagram' }), tags: 'Launch, #launch, behind the scenes' })
    expect(ok.errors).toEqual({})
    expect(ok.values.tags).toEqual(['Launch', 'behind the scenes'])
    expect(validatePost({ ...post(), tags: 'x'.repeat(DETAIL_LIMITS.tag + 1) }).errors.tags).toBeTruthy()
    expect('tags' in validatePost(post()).values).toBe(false)
  })

  it('survive save and reload, and tags saved inside YouTube details move to the post', () => {
    const { data, errors } = normalizeWorkspace(
      workspace([
        post({ id: 'a', platform: 'Instagram', tags: ['one', 'two'] }),
        post({ id: 'b', details: { tags: ['old', 'style'], visibility: 'Public' } }),
        post({ id: 'c', tags: [] }),
      ]),
      { now: NOW },
    )
    expect(errors).toEqual([])
    expect(data.posts[0].tags).toEqual(['one', 'two'])
    expect(data.posts[1].tags).toEqual(['old', 'style'])
    expect(data.posts[1].details).not.toHaveProperty('tags')
    expect(data.posts[2].tags).toBeUndefined()
  })
})
