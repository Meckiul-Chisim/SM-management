// Numbers and lists for the dashboard, worked out only from the person's own workspace.
// Nothing here knows how a post performed on any platform.

import { dateKeyOf, toDateKey } from './dates.js'
import { isOpen } from './followUps.js'

// The content pipeline in order, from a loose idea to a post marked as published.
// Each stage links to the list that shows it.
export function pipelineCounts({ ideas = [], posts = [] }) {
  const count = (status) => posts.filter((post) => post.status === status).length
  return [
    { key: 'ideas', label: 'Ideas', count: ideas.length, to: '/content' },
    { key: 'draft', label: 'Draft', count: count('Draft'), to: '/content?status=Draft' },
    { key: 'ready', label: 'Ready', count: count('Ready'), to: '/content?status=Ready' },
    { key: 'planned', label: 'Planned', count: count('Planned'), to: '/content?status=Planned' },
    { key: 'published', label: 'Published', count: count('Published'), to: '/content?status=Published' },
  ]
}

const addDaysToKey = (key, days) => {
  const [year, month, day] = key.split('-').map(Number)
  return toDateKey(new Date(year, month - 1, day + days))
}

// A short "what needs me next" list: follow-ups that are overdue or due within `windowDays`,
// planned posts that are coming up (or whose date has passed), soonest first.
// Each item: { id, kind, title, subtitle, date, overdue, to }.
export function buildReminders({ posts = [], interactions = [] }, now = new Date(), { limit = 5, windowDays = 14 } = {}) {
  const today = toDateKey(now)
  const horizon = addDaysToKey(today, windowDays)
  const items = []

  for (const item of interactions) {
    if (!isOpen(item) || !item.followUpDate || item.followUpDate > horizon) continue
    items.push({
      id: `followup-${item.id}`,
      kind: 'followup',
      title: `Follow up with ${item.person}`,
      subtitle: item.message,
      date: item.followUpDate,
      overdue: item.followUpDate < today,
      to: `/engagement?item=${item.id}`,
    })
  }

  for (const post of posts) {
    if (post.status !== 'Planned' || !post.scheduledAt) continue
    const date = dateKeyOf(post.scheduledAt)
    if (date > horizon) continue
    items.push({
      id: `post-${post.id}`,
      kind: 'post',
      title: post.title,
      subtitle: post.platform,
      date,
      overdue: date < today,
      to: `/content?post=${post.id}`,
    })
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)).slice(0, limit)
}
