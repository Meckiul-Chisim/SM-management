import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getMonthGrid, getWeekdayLabels, shiftMonth } from '../../utils/calendar.js'

// Small month picker for the right rail. A dot marks days that have a post;
// a day links to the calendar page.
function MiniCalendar({ postsByDay, today }) {
  const [view, setView] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const weeks = useMemo(() => getMonthGrid(view.year, view.month), [view])
  const labels = useMemo(() => getWeekdayLabels(1, undefined, 'narrow'), [])
  const title = new Date(view.year, view.month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <section className="mp-rail-card" aria-label="Mini calendar">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        <div className="flex gap-1">
          <button type="button" className="mp-mini-nav" aria-label="Previous month" onClick={() => setView((v) => shiftMonth(v, -1))}><ChevronLeft size={16} aria-hidden="true" /></button>
          <button type="button" className="mp-mini-nav" aria-label="Next month" onClick={() => setView((v) => shiftMonth(v, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="mp-mini-grid" role="grid" aria-label={title}>
        {labels.map((label, index) => <span key={`${label}-${index}`} className="mp-mini-head" role="columnheader">{label}</span>)}
        {weeks.flat().map((cell) => {
          const has = (postsByDay[cell.key] || []).length > 0
          return (
            <Link
              key={cell.key}
              to="/calendar"
              role="gridcell"
              className="mp-mini-day"
              data-today={cell.key === today || undefined}
              data-outside={!cell.inMonth || undefined}
              aria-label={`${cell.key}${has ? ', has posts' : ''}`}
            >
              {cell.day}
              {has && <i aria-hidden="true" />}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export default MiniCalendar
