import {
  BarChart3,
  Building2,
  CreditCard,
  CalendarDays,
  Compass,
  LayoutDashboard,
  Network,
  MessageSquareText,
  Route,
  Settings2,
  SlidersHorizontal,
  Trophy,
  Sparkles,
  UserRound,
  Users,
  UsersRound,
  FileText,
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

// The sidebar shows five areas. Each area groups related pages, which appear as tabs at the
// top of the page (see SectionTabs). Every page keeps its own address, so old links still work.
// Order matters: the first page of an area is where its sidebar link goes.
export const navigationSections = [
  {
    id: 'home',
    label: 'Home',
    icon: LayoutDashboard,
    pages: [
      { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
      { label: 'Planning insights', icon: BarChart3, to: '/insights' },
    ],
  },
  {
    id: 'create',
    label: 'Create',
    icon: Sparkles,
    pages: [
      { label: 'Content studio', icon: FileText, to: '/content' },
      { label: 'Planning calendar', icon: CalendarDays, to: '/calendar' },
      { label: 'Manual follow-ups', icon: MessageSquareText, to: '/engagement' },
      { label: 'Brands & profiles', icon: Building2, to: '/brands' },
    ],
  },
  {
    id: 'network',
    label: 'Network',
    icon: Network,
    // /creators/<handle> is a creator's profile page, shown under Network too.
    also: ['/creators'],
    pages: [
      { label: 'Leaderboard', icon: Trophy, to: '/leaderboard' },
      { label: 'Discover creators', icon: Compass, to: '/network' },
      { label: 'Your profile', icon: UserRound, to: '/profile' },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    icon: Users,
    pages: [{ label: 'Team', to: '/team' }],
  },
  {
    id: 'account',
    label: 'Account',
    icon: Settings2,
    secondary: true,
    pages: [
      { label: 'Settings', icon: SlidersHorizontal, to: '/settings' },
      { label: 'Billing', icon: CreditCard, to: '/billing' },
      { label: 'Roadmap', icon: Route, to: '/roadmap' },
    ],
  },
]

// The area that contains an address, or undefined for pages outside the workspace.
export function sectionFor(pathname) {
  const matches = (to) => pathname === to || pathname.startsWith(`${to}/`)
  return navigationSections.find((section) => section.pages.some(({ to }) => matches(to)) || (section.also || []).some(matches))
}
