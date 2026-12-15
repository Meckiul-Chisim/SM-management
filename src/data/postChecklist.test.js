import { describe, expect, it } from 'vitest'
import { CHECKLIST_LIMITS, INITIAL_CHECK_STEPS, checklistProblem, checklistProgress, cleanChecklist, suggestedSteps } from './postChecklist.js'
import { validatePost } from './validators.js'
import { normalizeWorkspace } from './workspaceSchema.js'

const NOW = new Date(2026, 11, 14, 12, 0)
const post = (extra = {}) => ({ id: 'p1', title: 'T', caption: 'c', platform: 'Instagram', status: 'Draft', ...extra })

describe('posting checklist', () => {
  it('drops empty steps, trims text and treats only true as done', () => {
    expect(cleanChecklist([{ text: ' A ', done: true }, { text: '  ', done: true }, { text: 'B', done: 'yes' }, null, 'x'])).toEqual([
      { text: 'A', done: true },
      { text: 'B', done: false },
    ])
    expect(cleanChecklist('nope')).toEqual([])
  })

  it('caps the number of steps and the text length when loading', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ text: `s${i}`, done: false }))
    expect(cleanChecklist(many)).toHaveLength(CHECKLIST_LIMITS.items)
    expect(cleanChecklist([{ text: 'x'.repeat(500) }])[0].text).toHaveLength(CHECKLIST_LIMITS.text)
  })

  it('reports problems in the form before anything is cut', () => {
    expect(checklistProblem([{ text: 'x'.repeat(CHECKLIST_LIMITS.text + 1) }])).toMatch(/under/)
    expect(checklistProblem(Array.from({ length: 21 }, () => ({ text: 'a' })))).toMatch(/at most/)
    expect(checklistProblem([{ text: 'fine' }])).toBe('')
  })

  it('counts progress and suggests extra steps for YouTube', () => {
    expect(checklistProgress([{ done: true }, { done: false }, { done: true }])).toEqual({ done: 2, total: 3 })
    expect(checklistProgress(undefined)).toEqual({ done: 0, total: 0 })
    expect(suggestedSteps('YouTube').length).toBeGreaterThan(suggestedSteps('Instagram').length)
    // YouTube's own post-upload checks are offered as steps to do by hand beforehand.
    expect(suggestedSteps('YouTube')).toEqual(expect.arrayContaining(INITIAL_CHECK_STEPS))
    expect(suggestedSteps('Instagram')).not.toEqual(expect.arrayContaining(INITIAL_CHECK_STEPS))
  })

  it('is validated with the post and kept through save and reload', () => {
    const result = validatePost({ ...post(), checklist: [{ text: 'Check links', done: true }, { text: '', done: false }] })
    expect(result.errors).toEqual({})
    expect(result.values.checklist).toEqual([{ text: 'Check links', done: true }])
    expect('checklist' in validatePost(post()).values).toBe(false)

    const { data, errors } = normalizeWorkspace({ brands: [], posts: [post({ checklist: result.values.checklist }), post({ id: 'p2', checklist: [] })], interactions: [] }, { now: NOW })
    expect(errors).toEqual([])
    expect(data.posts[0].checklist).toEqual([{ text: 'Check links', done: true }])
    expect(data.posts[1].checklist).toBeUndefined()
  })
})
