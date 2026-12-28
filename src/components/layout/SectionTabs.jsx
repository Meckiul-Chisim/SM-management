import { NavLink, useLocation } from 'react-router-dom'
import { sectionFor } from '../../app/navigation.js'

// Pages in the same area of the sidebar appear as tabs at the top of the page.
// Areas with a single page show nothing. On wide screens the same pages sit in the header instead.
function SectionTabs() {
  const section = sectionFor(useLocation().pathname)
  if (!section || section.pages.length < 2) return null
  return (
    <nav aria-label="Section pages" className="mb-5 -mx-1 flex xl:hidden gap-1 overflow-x-auto px-1 pb-1">
      {section.pages.map(({ label, to }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-surface hover:text-ink'}`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

export default SectionTabs
