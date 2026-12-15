import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import Button from '../ui/Button.jsx'
import Card from '../ui/Card.jsx'
import StatusBadge from '../ui/StatusBadge.jsx'
import { getWeekDays, shiftWeek, summariseWeek } from '../../utils/calendar.js'
import { DEFAULT_BRAND_COLOUR } from '../../utils/colour.js'
import { formatTime, fromDateKey } from '../../utils/dates.js'

// One week at a glance: what is planned each day, and which days are still free.
// A free day offers a one-click "Plan a post" so gaps in the posting rhythm are easy to fill.
function WeekStrip({ postsByDate, brands, weekStart, today }) {
  const [anchor, setAnchor] = useState(today)
  const days = useMemo(() => getWeekDays(anchor, weekStart), [anchor, weekStart])
  const { daysWithPosts, free } = summariseWeek(days, postsByDate, today)
  const brandColour = (id) => brands.find((brand) => brand.id === id)?.color || DEFAULT_BRAND_COLOUR

  const first = fromDateKey(days[0])
  const last = fromDateKey(days[6])
  const range = `${first.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
  const isThisWeek = days.includes(today)

  return (
    <Card as="section" aria-labelledby="week-heading" className="mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div>
          <h2 id="week-heading" className="font-semibold text-ink">{isThisWeek ? 'This week' : 'Week of'} · {range}</h2>
          <p className="text-xs text-muted" aria-live="polite">
            {daysWithPosts} of 7 days {daysWithPosts === 1 ? 'has' : 'have'} a post
            {free.length > 0 ? ` · ${free.length} ${free.length === 1 ? 'day' : 'days'} still free` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" aria-label="Previous week" onClick={() => setAnchor(shiftWeek(anchor, -1))}><ChevronLeft size={17} aria-hidden="true" /></Button>
          <Button variant="secondary" size="sm" onClick={() => setAnchor(today)} disabled={isThisWeek}>This week</Button>
          <Button variant="secondary" size="sm" aria-label="Next week" onClick={() => setAnchor(shiftWeek(anchor, 1))}><ChevronRight size={17} aria-hidden="true" /></Button>
        </div>
      </div>

      <ol className="grid divide-y divide-line sm:grid-cols-7 sm:divide-x sm:divide-y-0">
        {days.map((key) => {
          const date = fromDateKey(key)
          const posts = postsByDate[key] || []
          const isToday = key === today
          const isPastDay = key < today
          return (
            <li key={key} className={`min-w-0 p-3 ${isToday ? 'bg-brand-50' : ''}`} aria-current={isToday ? 'date' : undefined}>
              <p className="flex items-baseline gap-1.5 text-xs font-medium text-muted sm:block">
                <span className={isToday ? 'font-semibold text-brand-800' : undefined}>{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                <span className="text-sm font-semibold text-ink sm:block">{date.getDate()}</span>
              </p>
              {posts.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {posts.map((post) => (
                    <li key={post.id}>
                      <Link
                        to={`/content?post=${post.id}`}
                        className="spine block min-w-0 rounded-r-md bg-surface px-2 py-1.5 text-xs hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-700"
                        style={{ '--spine-colour': brandColour(post.brandId) }}
                      >
                        <span className="block truncate font-medium text-ink">{post.title}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-muted">{formatTime(post.scheduledAt)} <StatusBadge status={post.status} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : isPastDay ? (
                <p className="mt-2 text-xs text-muted">No post</p>
              ) : (
                <Link
                  to={`/content?new=1&date=${key}`}
                  className="mt-2 flex items-center gap-1 rounded-md border border-dashed border-line px-2 py-1.5 text-xs font-medium text-brand-800 hover:border-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-700"
                  aria-label={`Plan a post for ${date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`}
                >
                  <Plus size={13} aria-hidden="true" /> Plan a post
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export default WeekStrip
