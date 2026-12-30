import { isAuthConfigured } from '../../services/supabase.js'
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { navigationSections, PRODUCT_NAME, sectionFor } from '../../app/navigation.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useWorkspace } from '../../hooks/useWorkspace.js'
import WorkspaceSwitcher from './WorkspaceSwitcher.jsx'
import Wordmark from './Wordmark.jsx'

// The desktop sidebar. Five areas; the area you are in opens to show its pages as a short tree,
// so you can see where you are and jump between pages without leaving the sidebar.
// `onSearch` opens the quick-actions palette (also Ctrl/Cmd+K).
function Sidebar({ onSearch }) {
  const { data } = useWorkspace()
  const { user } = useAuth()
  const currentSection = sectionFor(useLocation().pathname)
  // The signed-in email name when there is an account, otherwise the workspace name.
  const displayName = user?.email ? user.email.split('@')[0] : data.workspaceName
  return (
    <aside className="haven-sidebar fixed inset-y-0 left-0 z-30 hidden w-65 flex-col md:flex">
      <Link to="/dashboard" className="sb-brand" aria-label="Go to dashboard">
        {/* Avoid repeating the app name when the workspace still has its default name. */}
        <Wordmark
          name={PRODUCT_NAME}
          caption={data.workspaceName === PRODUCT_NAME ? 'Content workspace' : data.workspaceName}
          captionTitle={data.workspaceName}
        />
      </Link>

      <WorkspaceSwitcher className="mb-3" />

      <button type="button" className="sb-search" onClick={onSearch} aria-label="Search and quick actions">
        <Search size={17} strokeWidth={1.8} aria-hidden="true" />
        <span className="flex-1 text-left">Search</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>

      <nav aria-label="Main navigation" className="sb-nav min-h-0 flex-1 overflow-y-auto">
        <ul>
          {navigationSections.map(({ id, label, icon: Icon, secondary, pages }, index) => {
            const isActive = currentSection?.id === id
            const hasPages = pages.length > 1
            const Chevron = isActive ? ChevronDown : ChevronRight
            return (
              <li key={id} className={secondary && !navigationSections[index - 1]?.secondary ? 'sb-gap' : ''}>
                <Link to={pages[0].to} aria-current={isActive ? 'page' : undefined} className={`sb-link ${isActive ? 'is-active' : ''}`}>
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  {hasPages && <Chevron size={15} strokeWidth={1.8} aria-hidden="true" className="sb-chevron" />}
                </Link>
                {hasPages && isActive && (
                  <ul className="sb-children">
                    {pages.map((page) => (
                      <li key={page.to}>
                        <NavLink to={page.to} className={({ isActive: here }) => `sb-child ${here ? 'is-active' : ''}`}>{page.label}</NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="sb-bottom">
        <Link to="/content?new=1" className="haven-create-button"><Plus size={17} aria-hidden="true" /> Create a post</Link>
        <div className="haven-profile">
          <span className="haven-avatar" aria-hidden="true">{(displayName || 'M').trim().slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink" title={displayName}>{displayName}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <span className="haven-status-dot" aria-hidden="true" />
              <span className="truncate">{isAuthConfigured() ? 'Saved to your account' : 'Saved in this browser'}</span>
            </span>
          </span>
        </div>
      </div>
    </aside>
  )
}
export default Sidebar
