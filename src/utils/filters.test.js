import { describe, expect, it } from 'vitest'
import { collectTags, filterPosts } from './filters.js'

describe('tags', () => {
  const tagged = [
    { id: '1', title: 'A', caption: '', platform: 'YouTube', status: 'Draft', tags: ['Launch', 'tutorial'] },
    { id: '2', title: 'B', caption: '', platform: 'Instagram', status: 'Draft', tags: ['launch'] },
    { id: '3', title: 'C', caption: '', platform: 'Instagram', status: 'Draft' },
  ]

  it('filters by tag ignoring case, and search also looks at tags', () => {
    expect(filterPosts(tagged, { tag: 'LAUNCH' }).map((post) => post.id)).toEqual(['1', '2'])
    expect(filterPosts(tagged, { tag: 'tutorial' }).map((post) => post.id)).toEqual(['1'])
    expect(filterPosts(tagged, { search: 'tutor' }).map((post) => post.id)).toEqual(['1'])
    expect(filterPosts(tagged, {})).toHaveLength(3)
  })

  it('lists every tag once, most used first', () => {
    expect(collectTags(tagged)).toEqual(['Launch', 'tutorial'])
    expect(collectTags([])).toEqual([])
  })
})
