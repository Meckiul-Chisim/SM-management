import { Plus } from 'lucide-react'
import ButtonLink from '../ui/ButtonLink.jsx'

// Big friendly card at the top of the dashboard. The sentence is built from the
// person's own workspace counts, nothing else.
function WelcomeCard({ greeting, name, workspaceName, plannedThisWeek, dueToday, overdue }) {
  const parts = [
    `${plannedThisWeek} ${plannedThisWeek === 1 ? 'post' : 'posts'} planned in the next 7 days`,
    `${dueToday} ${dueToday === 1 ? 'follow-up' : 'follow-ups'} due today`,
  ]
  if (overdue > 0) parts.push(`${overdue} overdue`)

  return (
    <section className="mp-hero mb-6" aria-label="Welcome">
      <div className="relative z-[1] max-w-xl">
        <p className="mp-hero__eyebrow">{workspaceName}</p>
        <p className="mp-hero__title">{name ? `${greeting}, ${name}` : greeting}</p>
        <p className="mp-hero__text">{parts.join(' · ')}.</p>
        <p className="mp-hero__sub">A live view of your drafts, planned dates and manual follow-ups. Counts come from this workspace, not from any social platform.</p>
        <ButtonLink to="/content?new=1" className="mp-hero__cta mt-5"><Plus size={16} aria-hidden="true" /> New post</ButtonLink>
      </div>
      {/* Decorative, original shapes only. */}
      <svg className="mp-hero__art" viewBox="0 0 220 160" aria-hidden="true" focusable="false">
        <circle cx="150" cy="70" r="62" fill="currentColor" opacity="0.14" />
        <circle cx="185" cy="110" r="34" fill="currentColor" opacity="0.22" />
        <rect x="70" y="30" width="74" height="96" rx="16" fill="currentColor" opacity="0.18" />
        <rect x="84" y="48" width="46" height="8" rx="4" fill="currentColor" opacity="0.45" />
        <rect x="84" y="66" width="32" height="8" rx="4" fill="currentColor" opacity="0.3" />
        <rect x="84" y="84" width="40" height="8" rx="4" fill="currentColor" opacity="0.3" />
      </svg>
    </section>
  )
}

export default WelcomeCard
