import { describe, expect, it } from 'vitest'
import { MAX_VIEWS, readViews, viewsProblem } from './views.js'
import { validatePost } from '../data/validators.js'
import { normalizeWorkspace } from '../data/workspaceSchema.js'

describe('readViews', () => {
  it('reads whole numbers, with or without commas', () => {
    expect(readViews('12400')).toBe(12400)
    expect(readViews('12,400')).toBe(12400)
    expect(readViews(0)).toBe(0)
  })
  it('returns null for blanks and bad values', () => {
    for (const bad of ['', '  ', 'abc', '-5', '1.5', null, undefined, MAX_VIEWS + 1]) expect(readViews(bad)).toBeNull()
  })
  it('only complains about text that was typed but cannot be read', () => {
    expect(viewsProblem('')).toBe(false)
    expect(viewsProblem('12,400')).toBe(false)
    expect(viewsProblem('lots')).toBe(true)
  })
})

describe('views on a post', () => {
  it('validatePost rejects unreadable views', () => {
    const result = validatePost({ title: 'A post', platform: 'YouTube', status: 'Draft', views: 'lots' })
    expect(result.errors.views).toMatch(/whole number/)
  })
  it('normalizePost keeps readable views and drops junk', () => {
    const post = (id, views) => ({ id, title: id, platform: 'YouTube', status: 'Draft', views })
    const { data, errors } = normalizeWorkspace({ brands: [], interactions: [], posts: [post('p1', 500), post('p2', 'junk')] })
    expect(errors).toEqual([])
    expect(data.posts.find((item) => item.id === 'p1').views).toBe(500)
    expect('views' in data.posts.find((item) => item.id === 'p2')).toBe(false)
  })
})
