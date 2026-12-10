import {
  BarChart3,
  CreditCard,
  CalendarDays,
  Compass,
  LayoutDashboard,
  MessageSquareText,
  Settings2,
  Sparkles,
  UsersRound,
} from 'lucide-react'

// The product name is used for the sidebar, tab titles and page metadata.
export const PRODUCT_NAME = 'MultiPublish'

// One list drives the sidebar, the mobile menu, the header title and the page title.
export const navigationItems = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Brands & accounts', to: '/brands', icon: UsersRound },
  { label: 'Content studio', to: '/content', icon: Sparkles },
  { label: 'Content calendar', to: '/calendar', icon: CalendarDays },
  { label: 'Engagement', to: '/engagement', icon: MessageSquareText },
  { label: 'Insights', to: '/insights', icon: BarChart3 },
  { label: 'Roadmap', to: '/roadmap', icon: Compass, secondary: true },
  { label: 'Billing', to: '/billing', icon: CreditCard, secondary: true },
  { label: 'Settings', to: '/settings', icon: Settings2, secondary: true },
]