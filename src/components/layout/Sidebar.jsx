import { isAuthConfigured } from '../../services/supabase.js'
import { Plus, Sparkles } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { navigationSections, PRODUCT_NAME, sectionFor } from '../../app/navigation.js'
import { useAuth } from '../../hooks/useAuth.js'
import { useWorkspace } from '../../hooks/useWorkspace.js'
import WorkspaceSwitcher from './WorkspaceSwitcher.jsx'
import Wordmark from './Wordmark.jsx'

function Sidebar() {
  const { data } = useWorkspace()
  const { user } = useAuth()
  const currentSection = sectionFor(useLocation().pathname)
  // The signed-in email name when there is an account, otherwise the workspace name.
  const displayName = user?.email ? user.email.split('@')[0] : data.workspaceName
  return (
    <aside className="haven-sidebar fixed inset-y-0 left-0 z-30 hidden w-65 flex-col md:flex">
      <Link to="/dashboard" className="haven-brand mb-8 block" aria-label="Go to dashboard">
        {/* Avoid repeating the app name when the workspace still has its default name. */}
        <Wordmark
          name={PRODUCT_NAME}
          caption={data.workspaceName === PRODUCT_NAME ? 'Content workspace' : data.workspaceName}
          captionTitle={data.workspaceName}
        />
      </Link>

      <WorkspaceSwitcher className="mb-4" />
      <div className="haven-nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation" className="haven-nav flex min-h-0 flex-col space-y-1 overflow-y-auto">
        {navigationSections.map(({ id, label, icon: Icon, secondary, pages }, index) => {
          const isActive = currentSection?.id === id
          return (
            <Link
              key={id}
              to={pages[0].to}
              aria-current={isActive ? 'page' : undefined}
              className={`haven-nav-link ${isActive ? 'is-active' : ''} ${secondary && !navigationSections[index - 1]?.secondary ? '!mt-4' : ''}`}
            >
              <span className="haven-nav-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="flex-1">{label}</span>
              {isActive && <span className="haven-active-dot" aria-hidden="true" />}
            </Link>
          )
        })}
      </nav>

      <div className="haven-sidebar-bottom">
        <div className="haven-tip">
          <span className="haven-tip-icon"><Sparkles size={16} aria-hidden="true" /></span>
          <p className="font-semibold text-sm">A little more focus.</p>
          <p className="mt-1 text-xs leading-5 text-muted">Keep your content, calendar and follow-ups in one calm workspace.</p>
          <Link to="/calendar" className="haven-tip-link">View your plan <span aria-hidden="true">→</span></Link>
        </div>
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