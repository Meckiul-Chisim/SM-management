import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router-dom'
import ButtonLink from '../ui/ButtonLink.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import Wordmark from './Wordmark.jsx'
import { useAuth } from '../../hooks/useAuth.js'

// Frame for the pages anyone can open: landing, pricing, sign in and sign up.
function PublicLayout() {
  const { user } = useAuth()
  const link = ({ isActive }) => `rounded-full px-2 py-2 text-[0.8125rem] font-medium sm:px-3 sm:text-sm transition-colors ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`

  return (
    <div className="haven-app relative min-h-screen bg-canvas text-ink">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="mp-animated-gradient absolute inset-0" />
        <div className="haven-veil absolute inset-0" />
      </div>
      <div className="relative z-1 flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 w-full border-b border-line bg-canvas/90 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-4 sm:px-6">
            <Link to="/" aria-label="TSOMA home" className="shrink-0"><Wordmark compactOnPhones /></Link>
            <nav aria-label="Site" className="ml-auto flex min-w-0 items-center gap-0.5 sm:gap-1">
              <NavLink to="/pricing" className={link}>Pricing</NavLink>
              {/* Very narrow phones drop this link to keep the bar on one line; it is still in the app menu. */}
              <NavLink to="/leaderboard" className={(state) => `${link(state)} hidden min-[380px]:inline-block`}>Leaderboard</NavLink>
              {!user && <NavLink to="/login" className={`${link({ isActive: false })} hidden sm:inline-block`}>Sign in</NavLink>}
              <ThemeToggle />
              <ButtonLink to="/dashboard" size="sm" className="ml-1 whitespace-nowrap"><span className="sm:hidden">Open app</span><span className="hidden sm:inline">Open workspace</span></ButtonLink>
            </nav>
          </div>
        </header>
        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-sm text-muted sm:px-6">
          TSOMA · Plan content, organise brands and track follow-ups. You publish on each platform yourself, except YouTube and Instagram posts you choose to make from the app.
        </footer>
      </div>
      <ScrollRestoration />
    </div>
  )
}

export default PublicLayout
