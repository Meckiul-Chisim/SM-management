import { CalendarDays, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDay } from '../../utils/dates.js'

// What needs attention next: open follow-ups and planned posts, soonest first.
function Reminders({ items }) {
  return (
    <section className="mp-rail-card" aria-labelledby="reminders-heading">
      <h2 id="reminders-heading" className="mb-3 text-sm font-semibold text-ink">Reminders</h2>
      {items.length ? (
        <ul className="space-y-2">
          {items.map((item) => {
            const Icon = item.kind === 'post' ? CalendarDays : MessageCircle
            return (
              <li key={item.id}>
                <Link to={item.to} className="mp-reminder">
                  <span className="mp-reminder__icon" data-kind={item.kind}><Icon size={15} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                    <span className="block truncate text-xs text-muted">{item.subtitle}</span>
                  </span>
                  <span className={`shrink-0 text-xs font-semibold ${item.overdue ? 'text-danger' : 'text-muted'}`}>
                    {item.overdue ? 'Overdue' : formatDay(item.date)}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">Nothing needs you right now.</p>
      )}
    </section>
  )
}

export default Reminders
