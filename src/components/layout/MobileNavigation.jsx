import { NavLink, useLocation } from 'react-router-dom'
import { CalendarDays, Grid2X2, Home, MessageSquareText, Plus, X } from 'lucide-react'
import { navigationSections, sectionFor } from '../../app/navigation.js'
import WorkspaceSwitcher from './WorkspaceSwitcher.jsx'

const primaryItems = [
  { label: 'Home', to: '/dashboard', icon: Home },
  { label: 'Create', to: '/content?new=1', icon: Plus, action: true },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays },
  { label: 'Follow-ups', to: '/engagement', icon: MessageSquareText },
]

// The bottom bar covers Home, Create, Calendar and Follow-ups. The menu holds the other areas.
const moreItems = navigationSections
  .filter(({ id }) => ['network', 'team', 'account'].includes(id))
  .map(({ id, label, icon, pages }) => ({ id, label, icon, to: pages[0].to }))

function MobileNavigation({ open, onToggle, onNavigate }) {
  const location = useLocation()
  const moreActive = moreItems.some(({ id }) => sectionFor(location.pathname)?.id === id)

  return (
    <>
      {open && (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close navigation menu"
            onClick={onNavigate}
            className="fixed inset-0 z-40 bg-scrim md:hidden"
          />
          <nav
            id="mobile-navigation"
            aria-label="More navigation"
            className="mp-mobile-more fixed inset-x-3 z-50 rounded-2xl border border-line bg-panel p-3 shadow-2xl md:hidden"
          >
            <div className="mb-2 flex items-center justify-between px-2 py-1">
              <span className="text-xs font-bold uppercase tracking-[.12em] text-muted">Workspace</span>
              <button type="button" onClick={onNavigate} aria-label="Close menu" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface">
                <X size={18} />
              </button>
            </div>
            <WorkspaceSwitcher className="mb-3 px-1" />
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map(({ id, label, to, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  className={() => `flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${sectionFor(location.pathname)?.id === id ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-surface hover:text-ink'}`}
                >
                  <Icon size={17} aria-hidden="true" />
                  <span className="min-w-0 truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        </>
      )}

      <nav aria-label="Primary navigation" className="mp-mobile-tabbar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 md:hidden">
        {primaryItems.map(({ label, to, icon: Icon, action }) => (
          <NavLink
            key={label}
            to={to}
            onClick={onNavigate}
            aria-label={label === 'Create' ? 'Create a post' : label}
            className={({ isActive }) => `mp-mobile-tab ${isActive && !action ? 'is-active' : ''} ${action ? 'mp-mobile-tab--create' : ''}`}
          >
            <span className="mp-mobile-tab__icon"><Icon size={19} strokeWidth={1.9} aria-hidden="true" /></span>
            <span>{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="mobile-navigation"
          className={`mp-mobile-tab ${moreActive ? 'is-active' : ''} ${open ? 'is-open' : ''}`}
        >
          <span className="mp-mobile-tab__icon"><Grid2X2 size={19} strokeWidth={1.9} aria-hidden="true" /></span>
          <span>More</span>
        </button>
      </nav>
    </>
  )
}

export default MobileNavigation
