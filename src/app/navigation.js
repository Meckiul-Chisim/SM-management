import {
  BarChart3,
  CreditCard,
  CalendarDays,
  Compass,
  LayoutDashboard,
  MessageSquareText,
  Settings2,
  Trophy,
  Sparkles,
  Users,
  UsersRound,
} from 'lucide-react'

// The product name is used for the sidebar, tab titles and page metadata.
export const PRODUCT_NAME = 'TSOMA'

// One list drives the sidebar, the mobile menu, the header title and the page title.
export const navigationItems = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Brands & profiles', to: '/brands', icon: UsersRound },
  { label: 'Content studio', to: '/content', icon: Sparkles },
  { label: 'Planning calendar', to: '/calendar', icon: CalendarDays },
  { label: 'Manual follow-ups', to: '/engagement', icon: MessageSquareText },
  { label: 'Leaderboard', to: '/leaderboard', icon: Trophy },
  { label: 'Team', to: '/team', icon: Users },
  { label: 'Planning insights', to: '/insights', icon: BarChart3 },
  { label: 'Roadmap', to: '/roadmap', icon: Compass, secondary: true },
  { label: 'Billing', to: '/billing', icon: CreditCard, secondary: true },
  { label: 'Settings', to: '/settings', icon: Settings2, secondary: true },
]