import { describe, expect, it } from 'vitest'
import { buildReminders, pipelineCounts } from './dashboard.js'

const NOW = new Date(2026, 11, 15, 12, 0) // 15 Dec 2026

describe('dashboard pipeline', () => {
  it('counts ideas and each post status in order, linking to the filtered list', () => {
    const stages = pipelineCounts({
      ideas: [{}, {}],
      posts: [{ status: 'Draft' }, { status: 'Draft' }, { status: 'Planned' }, { status: 'Published' }],
    })
    expect(stages.map((stage) => [stage.key, stage.count])).toEqual([['ideas', 2], ['draft', 2], ['ready', 0], ['planned', 1], ['published', 1]])
    expect(stages[1].to).toBe('/content?status=Draft')
  })

  it('is all zeros for an empty workspace', () => {
    expect(pipelineCounts({}).every((stage) => stage.count === 0)).toBe(true)
  })
})

describe('dashboard reminders', () => {
  const posts = [
    { id: 'p1', title: 'Soon', platform: 'YouTube', status: 'Planned', scheduledAt: '2026-12-17T10:00' },
    { id: 'p2', title: 'Late', platform: 'Instagram', status: 'Planned', scheduledAt: '2026-12-10T09:00' },
    { id: 'p3', title: 'Far', platform: 'Instagram', status: 'Planned', scheduledAt: '2027-02-01T09:00' },
    { id: 'p4', title: 'Draft only', platform: 'Instagram', status: 'Draft', scheduledAt: '2026-12-16T09:00' },
  ]
  const interactions = [
    { id: 'i1', person: 'Sam', message: 'Reply about the collab', status: 'Follow up', followUpDate: '2026-12-15' },
    { id: 'i2', person: 'Done Dee', message: 'x', status: 'Done', followUpDate: '2026-12-15' },
    { id: 'i3', person: 'No Date', message: 'x', status: 'Unread', followUpDate: '' },
  ]

  it('lists open follow-ups and planned posts soonest first, flags overdue, skips the rest', () => {
    const items = buildReminders({ posts, interactions }, NOW)
    expect(items.map((item) => item.id)).toEqual(['post-p2', 'followup-i1', 'post-p1'])
    expect(items[0].overdue).toBe(true)
    expect(items[1].overdue).toBe(false)
    expect(items[1].title).toBe('Follow up with Sam')
  })

  it('respects the limit and the window, and is empty for an empty workspace', () => {
    expect(buildReminders({ posts, interactions }, NOW, { limit: 1 })).toHaveLength(1)
    expect(buildReminders({ posts }, NOW, { windowDays: 100 }).map((item) => item.id)).toContain('post-p3')
    expect(buildReminders({}, NOW)).toEqual([])
  })
})
