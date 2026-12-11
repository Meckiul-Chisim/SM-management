import { createBrowserRouter } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout.jsx'
import Calendar from '../pages/MarketingCalendar.jsx'
import ContentStudio from '../pages/ContentStudio.jsx'
import Dashboard from '../pages/Dashboard.jsx'
import Engagement from '../pages/Engagement.jsx'
import NotFound from '../pages/NotFound.jsx'
import Brands from '../pages/Brands.jsx'
import Settings from '../pages/Settings.jsx'
import Insights from '../pages/Insights.jsx'
import Roadmap from '../pages/Roadmap.jsx'
import Billing from '../pages/Billing.jsx'
import AuthPage from '../pages/public/AuthPage.jsx'
import PasswordPage from '../pages/public/PasswordPage.jsx'
import Landing from '../pages/public/Landing.jsx'
import Pricing from '../pages/public/Pricing.jsx'
import PublicLayout from '../components/layout/PublicLayout.jsx'
import RouteError from '../pages/RouteError.jsx'

// Old addresses from earlier versions still work and redirect to the current pages.
export const routes = [
  {
    // Pages anyone can open.
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Landing /> },
      { path: 'pricing', element: <Pricing /> },
      { path: 'login', element: <AuthPage mode="login" /> },
      { path: 'signup', element: <AuthPage mode="signup" /> },
      { path: 'forgot-password', element: <PasswordPage mode="forgot" /> },
      { path: 'reset-password', element: <PasswordPage mode="reset" /> },
    ],
  },
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { path: 'dashboard', element: <Dashboard /> },
      { path: 'brands', element: <Brands /> },
      { path: 'properties', element: <Brands /> },
      { path: 'content', element: <ContentStudio /> },
      { path: 'calendar', element: <Calendar /> },
      { path: 'engagement', element: <Engagement /> },
      { path: 'inquiries', element: <Engagement /> },
      { path: 'insights', element: <Insights /> },
      { path: 'roadmap', element: <Roadmap /> },
      { path: 'billing', element: <Billing /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
