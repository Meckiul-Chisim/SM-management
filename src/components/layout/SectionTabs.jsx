import { NavLink, useLocation } from 'react-router-dom'
import { sectionFor } from '../../app/navigation.js'

// Pages in the same area of the sidebar appear as a tidy segmented bar at the top of the page.
// Areas with a single page show nothing.
function SectionTabs() {
  const section = sectionFor(useLocation().pathname)
  if (!section || section.pages.length < 2) return null
  return (
    <nav aria-label="Section pages" className="mb-6 max-w-full overflow-x-auto pb-1">
      <div className="inline-flex gap-1 rounded-full border border-line bg-surface p-1">
        {section.pages.map(({ label, icon: Icon, to }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-brand-50 text-brand-800 shadow-sm' : 'text-muted hover:text-ink'
              }`
            }
          >
            {Icon && <Icon size={16} strokeWidth={1.8} aria-hidden="true" />}
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export default SectionTabs
