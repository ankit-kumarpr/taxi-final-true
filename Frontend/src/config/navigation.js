import {
  LayoutDashboard, CalendarDays, Users, UserCheck, Car,
  FileText, CreditCard, BarChart3, Settings, Building2,
  Bell, Briefcase, BadgeCheck, Network, KeyRound,
  Store, Tags, Layers, ListTree, BookOpen, User,
} from 'lucide-react'

/**
 * Sidebar + route ACL source of truth.
 *
 * - always: visible to every logged-in user
 * - permissions: ANY key grants access (super admin always passes)
 */
export const NAVIGATION = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, permissions: ['dashboard.view'] },

  {
    label: 'Leads',
    icon: CalendarDays,
    permissions: ['leads.view'],
    children: [
      { to: '/leads', label: 'All Leads', icon: CalendarDays, permissions: ['leads.view'] },
      {
        to: '/bookings/unassigned',
        label: 'Unassigned',
        icon: CalendarDays,
        permissions: ['leads.view'],
      },
      {
        to: '/bookings/assigned',
        label: 'Assigned',
        icon: CalendarDays,
        permissions: ['leads.view'],
      },
    ],
  },
  { to: '/customers', label: 'Customers', icon: Users, permissions: ['customers.view'] },
  { to: '/drivers', label: 'Drivers', icon: UserCheck, permissions: ['drivers.view'] },
  {
    label: 'Vehicles',
    icon: Car,
    permissions: ['vehicles.view', 'car_categories.view'],
    children: [
      { to: '/vehicles', label: 'All Vehicles', icon: Car, permissions: ['vehicles.view'] },
      { to: '/car-categories', label: 'Car Categories', icon: Layers, permissions: ['car_categories.view'] },
    ],
  },
  {
    to: '/trip-types',
    label: 'Trip Types',
    icon: ListTree,
    permissions: ['trip_types.view'],
  },
  {
    label: 'Billing',
    icon: FileText,
    permissions: ['leads.quotations', 'invoices.view', 'leads.bookings_confirm', 'accounts.view'],
    children: [
      {
        to: '/quotations',
        label: 'Quotations',
        icon: FileText,
        permissions: ['leads.view', 'leads.quotations'],
      },
      {
        to: '/invoices',
        label: 'Invoices',
        icon: FileText,
        permissions: ['invoices.view', 'leads.bookings_confirm', 'accounts.view'],
      },
    ],
  },
  {
    label: 'Accounts',
    icon: CreditCard,
    permissions: ['accounts.view', 'accounts.payments', 'accounts.ledger', 'leads.payments'],
    children: [
      {
        to: '/accounts',
        label: 'Dashboard',
        icon: BarChart3,
        permissions: ['accounts.view'],
      },
      {
        to: '/accounts/day-book',
        label: 'Day Book',
        icon: BookOpen,
        permissions: ['accounts.view', 'accounts.ledger'],
      },
      {
        to: '/payments',
        label: 'Payments',
        icon: CreditCard,
        permissions: ['accounts.view', 'accounts.payments', 'leads.payments'],
      },
      {
        to: '/accounts/outstanding',
        label: 'Outstanding',
        icon: CreditCard,
        permissions: ['accounts.view'],
      },
      {
        to: '/accounts/split',
        label: 'Company / Driver',
        icon: CreditCard,
        permissions: ['accounts.view'],
      },
    ],
  },
  {
    label: 'Reports',
    icon: BarChart3,
    permissions: ['reports.view', 'accounts.view'],
    children: [
      {
        to: '/reports',
        label: 'Overview',
        permissions: ['reports.view', 'accounts.view'],
      },
      {
        to: '/reports/revenue',
        label: 'Revenue',
        permissions: ['reports.view', 'accounts.view'],
      },
      {
        to: '/reports/performance',
        label: 'Performance',
        permissions: ['reports.view', 'accounts.view'],
      },
    ],
  },
  {
    label: 'Organization',
    icon: Network,
    permissions: ['departments.view', 'designations.view', 'staff.view'],
    children: [
      { to: '/departments', label: 'Departments', icon: Building2, permissions: ['departments.view'] },
      { to: '/designations', label: 'Designations', icon: BadgeCheck, permissions: ['designations.view'] },
      { to: '/employees', label: 'Employees', icon: Briefcase, permissions: ['staff.view'] },
    ],
  },
  {
    label: 'Vendors',
    icon: Store,
    permissions: ['vendors.view', 'vendor_types.view'],
    children: [
      { to: '/vendors', label: 'All Vendors', icon: Store, permissions: ['vendors.view'] },
      { to: '/vendor-types', label: 'Vendor Types', icon: Tags, permissions: ['vendor_types.view'] },
    ],
  },
  { to: '/profile', label: 'My Profile', icon: User, always: true },
  { to: '/settings', label: 'Settings', icon: Settings, always: true },
  { to: '/company', label: 'Company Profile', icon: Building2, permissions: ['company.view', 'company.edit'] },
  { to: '/api-keys', label: 'API Keys', icon: KeyRound, permissions: ['api_keys.view', 'api_keys.edit'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, always: true, badge: true },
]

export function getRouteAccess(pathname) {
  const flat = []
  for (const item of NAVIGATION) {
    if (item.to) flat.push(item)
    if (item.children) flat.push(...item.children)
  }

  const exact = flat.find((i) => i.to === pathname)
  if (exact) return exact

  const sorted = flat
    .filter((i) => i.to && i.to !== '/' && pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)

  return sorted[0] || { to: pathname, always: true }
}
