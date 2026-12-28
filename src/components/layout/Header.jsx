import { isInstalledApp } from '../../utils/platform.js'
import { Command, Download, Search, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { sectionFor } from '../../app/navigation.js'
import IconButton from '../ui/IconButton.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { useWorkspace } from '../../hooks/useWorkspace.js'

const pageNames = {
  '/dashboard': 'Dashboard',
  '/brands': 'Brands & profiles',
  '/properties': 'Brands & profiles',
  '/content': 'Content studio',
  '/calendar': 'Planning calendar',
  '/engagement': 'Manual follow-ups',
  '/inquiries': 'Manual follow-ups',
  '/insights': 'Planning insights',
  '/leaderboard': 'Leaderboard',
  '/network': 'Discover creators',
  '/profile': 'Your profile',
  '/team': 'Team',
  '/roadmap': 'Roadmap',
  '/billing': 'Billing',
  '/settings': 'Settings',
}

function Header({ onQuickActions }) {
  const { data } = useWorkspace()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const initial = (data.workspaceName || 'M').trim().slice(0, 1).toUpperCase()
  const installedApp = isInstalledApp()
  // Pages in the same area of the sidebar, shown in the header on wide screens.
  const section = sectionFor(location.pathname)
  const subpages = section && section.pages.length > 1 ? section.pages : null

  function submitSearch(event) {
    event.preventDefault()
    if (!query.trim()) return
    navigate(`/content?search=${encodeURIComponent(query.trim())}`)
    setMobileSearchOpen(false)
    setQuery('')
  }

  function closeSearch() {
    setMobileSearchOpen(false)
    setQuery('')
  }

  const searchField = (
    <label className="relative block w-full">
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
      <input
        autoFocus={mobileSearchOpen}
        className="field !min-h-10 !bg-surface !py-2 !pl-9 text-sm"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape') closeSearch() }}
        placeholder="Search posts"
        aria-label="Search posts"
      />
    </label>
  )

  return (
    <header className="haven-header fixed left-0 right-0 top-0 z-10 flex h-18 items-center gap-3 px-4 md:left-70 sm:px-7 xl:px-10">
      {mobileSearchOpen ? (
        <form onSubmit={submitSearch} className="flex flex-1 items-center gap-2 sm:hidden">
          {searchField}
          <IconButton label="Close search" onClick={closeSearch}><X size={18} /></IconButton>
        </form>
      ) : (
        <span className="font-display text-base font-semibold tracking-tight text-ink sm:hidden">
          {pageNames[location.pathname] || 'TSOMA'}
        </span>
      )}

      <form onSubmit={submitSearch} className={`hidden w-full max-w-sm sm:block ${subpages ? 'xl:max-w-60' : ''}`}>
        {searchField}
      </form>

      {subpages && (
        <nav aria-label="Section pages in the header" className="ml-2 hidden items-center gap-1 xl:flex">
          {subpages.map(({ label, short, to }) => (
            <NavLink
              key={to}
              to={to}
              title={label}
              className={({ isActive }) => `rounded-full px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-brand-50 text-brand-800' : 'text-muted hover:bg-surface hover:text-ink'}`}
            >
              {short}
            </NavLink>
          ))}
        </nav>
      )}

      <div className="ml-auto flex items-center gap-2">
        {!mobileSearchOpen && (
          <IconButton label="Search posts" onClick={() => setMobileSearchOpen(true)} className="sm:hidden">
            <Search size={18} />
          </IconButton>
        )}
        <IconButton label="Quick actions (Ctrl+K)" onClick={onQuickActions} className="hidden sm:inline-flex"><Command size={18} aria-hidden="true" /></IconButton>
        {!installedApp && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('multipublish:open-install'))}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
            aria-label="Install TSOMA"
          >
            <Download size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Install</span>
          </button>
        )}
        <ThemeToggle />
        <button
          type="button"
          onClick={() => navigate('/settings')}
          aria-label="Workspace settings"
          className="flex size-9 items-center justify-center rounded-full bg-brand-50 font-display text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-100"
        >
          {initial}
        </button>
      </div>
    </header>
  )
}

export default Header