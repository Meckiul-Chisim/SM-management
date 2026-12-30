import { useEffect, useState } from 'react'
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import LoadingScreen from '../ui/LoadingScreen.jsx'
import Notice from '../ui/Notice.jsx'
import Button from '../ui/Button.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useWorkspace } from '../../hooks/useWorkspace.js'
import CommandPalette from './CommandPalette.jsx'
import Header from './Header.jsx'
import MainContent from './MainContent.jsx'
import MobileNavigation from './MobileNavigation.jsx'
import SectionTabs from './SectionTabs.jsx'
import Sidebar from './Sidebar.jsx'

function AppLayout() {
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const { notice, dismissNotice, saveFailed, status, loadError, readOnly } = useWorkspace()
  const { configured, loading: authLoading, user } = useAuth()
  const location = useLocation()

  // Ctrl/Cmd+K opens quick actions from anywhere.
  useEffect(() => {
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // Escape closes the mobile menu and puts focus back on the button that opened it.
  useEffect(() => {
    if (!mobileNavigationOpen) return undefined
    function onKeyDown(event) {
      if (event.key !== 'Escape') return
      setMobileNavigationOpen(false)
      document.getElementById('menu-button')?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileNavigationOpen])

  // With accounts on, the workspace belongs to a signed-in account.
  if (configured) {
    if (!authLoading && !user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
    if (authLoading || status === 'loading') {
      return <LoadingScreen message="Loading your workspace…" />
    }
    if (status === 'error') {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center text-ink">
          <p className="max-w-sm text-sm text-muted">We could not load your workspace. Check your connection and try again. Nothing has been lost.</p>
          {loadError && <p className="max-w-md break-words text-xs text-faint">Details: {loadError}</p>}
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </div>
      )
    }
  }

  return (
    <div className="haven-app min-h-screen bg-canvas text-ink">
      <a className="haven-skip-link" href="#main-content">Skip to content</a>
      {/*
        A soft animated gradient sits behind the workspace and adapts to the active theme.
      */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="mp-animated-gradient absolute inset-0" />
        {/* A soft veil keeps text comfortable to read over moving light. */}
        <div className="haven-veil absolute inset-0" />
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <Sidebar onSearch={() => setPaletteOpen(true)} />
      <div className="relative z-1 min-h-screen min-w-0 pt-[4.1rem] md:pt-24 md:pl-70">
        <Header
          onQuickActions={() => setPaletteOpen(true)}
        />
        <MobileNavigation
          open={mobileNavigationOpen}
          onNavigate={() => setMobileNavigationOpen(false)}
          onToggle={() => setMobileNavigationOpen((open) => !open)}
        />
        <MainContent>
          {notice && (
            <Notice tone={notice.tone} onDismiss={dismissNotice} className="mb-6">
              {notice.message}
            </Notice>
          )}
          {readOnly && !notice && (
            <Notice tone="info" className="mb-6">You have view-only access to this team workspace. You can read everything, but changes are not saved.</Notice>
          )}
          {saveFailed && !notice && (
            <Notice tone="warning" className="mb-6">
              Your latest changes could not be saved in this browser (storage is blocked or full). Export a backup from Settings to keep your work.
            </Notice>
          )}
          <SectionTabs />
          <Outlet />
        </MainContent>
      </div>
      <ScrollRestoration />
    </div>
  )
}

export default AppLayout
