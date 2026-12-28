import { createBrowserRouter } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout.jsx'
import LoadingScreen from '../components/ui/LoadingScreen.jsx'
import NotFound from '../pages/NotFound.jsx'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import HomeRedirect from '../pages/public/HomeRedirect.jsx'
import RouteError from '../pages/RouteError.jsx'
import LeaderboardFrame from '../components/layout/LeaderboardFrame.jsx'

// Each page is loaded when it is first opened, so the first visit downloads less code.
// `props` are passed to the page (for example the sign-in / sign-up mode).
const lazyPage = (load, props = {}) => ({
  lazy: async () => {
    const { default: Page } = await load()
    return { Component: () => <Page {...props} /> }
  },
})

// Shown for a moment on the very first load, while the first page's code arrives.
const loadingScreen = <LoadingScreen />

// Old addresses from earlier versions still work and redirect to the current pages.
export const routes = [
  {
    // Pages anyone can open.
    element: <PublicLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: loadingScreen,
    children: [
      { path: '/', element: <HomeRedirect /> },
      // The earlier landing page, kept but no longer linked. To bring it back, point '/' at it.
      { path: 'welcome', ...lazyPage(() => import('../pages/public/Landing.jsx')) },
      { path: 'pricing', ...lazyPage(() => import('../pages/public/Pricing.jsx')) },
      { path: 'login', ...lazyPage(() => import('../pages/public/AuthPage.jsx'), { mode: 'login' }) },
      { path: 'signup', ...lazyPage(() => import('../pages/public/AuthPage.jsx'), { mode: 'signup' }) },
      { path: 'join/:token', ...lazyPage(() => import('../pages/public/JoinTeam.jsx')) },
      { path: 'forgot-password', ...lazyPage(() => import('../pages/public/PasswordPage.jsx'), { mode: 'forgot' }) },
      { path: 'reset-password', ...lazyPage(() => import('../pages/public/PasswordPage.jsx'), { mode: 'reset' }) },
    ],
  },
  {
    path: '/leaderboard',
    element: <LeaderboardFrame />,
    errorElement: <RouteError />,
    hydrateFallbackElement: loadingScreen,
    children: [{ index: true, ...lazyPage(() => import('../pages/Leaderboard.jsx')) }],
  },
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: loadingScreen,
    children: [
      { path: 'dashboard', ...lazyPage(() => import('../pages/Dashboard.jsx')) },
      { path: 'brands', ...lazyPage(() => import('../pages/Brands.jsx')) },
      { path: 'properties', ...lazyPage(() => import('../pages/Brands.jsx')) },
      { path: 'content', ...lazyPage(() => import('../pages/ContentStudio.jsx')) },
      { path: 'calendar', ...lazyPage(() => import('../pages/MarketingCalendar.jsx')) },
      { path: 'engagement', ...lazyPage(() => import('../pages/Engagement.jsx')) },
      { path: 'inquiries', ...lazyPage(() => import('../pages/Engagement.jsx')) },
      { path: 'network', ...lazyPage(() => import('../pages/Network.jsx')) },
      { path: 'profile', ...lazyPage(() => import('../pages/MyProfile.jsx')) },
      { path: 'creators/:handle', ...lazyPage(() => import('../pages/CreatorProfile.jsx')) },
      { path: 'team', ...lazyPage(() => import('../pages/Team.jsx')) },
      { path: 'insights', ...lazyPage(() => import('../pages/Insights.jsx')) },
      { path: 'roadmap', ...lazyPage(() => import('../pages/Roadmap.jsx')) },
      { path: 'billing', ...lazyPage(() => import('../pages/Billing.jsx')) },
      { path: 'settings', ...lazyPage(() => import('../pages/Settings.jsx')) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
