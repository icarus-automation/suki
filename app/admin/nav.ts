import {
  CalendarClockIcon,
  CalendarDaysIcon,
  CarrotIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  PackageCheckIcon,
  ReceiptTextIcon,
  TruckIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  /** The item is also highlighted on pages under this path. Defaults to href. */
  match?: string
  /** A page outside the admin, opened in a new tab. */
  external?: boolean
}

export type NavSection = { label: string; items: NavItem[] }

/** The admin sidebar, top to bottom. To add a page to the sidebar, add its entry here. */
export const NAV: NavSection[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboardIcon }],
  },
  {
    label: 'Weekly',
    items: [
      // href is the admin home, so match the week pages under it rather than everything.
      { label: 'Weeks', href: '/admin', match: '/admin/weeks', icon: CalendarDaysIcon },
      { label: 'Orders', href: '/admin/orders', icon: ClipboardListIcon },
      { label: 'Supplier list', href: '/admin/supplier', icon: TruckIcon },
      { label: 'Packing', href: '/admin/packing', icon: PackageCheckIcon },
    ],
  },
  {
    label: 'Billing',
    items: [
      { label: 'Bills', href: '/admin/bills', icon: ReceiptTextIcon },
      { label: 'Sales', href: '/admin/sales', icon: ChartColumnIcon },
    ],
  },
  {
    label: 'Customers',
    items: [{ label: 'Suki', href: '/admin/suki', icon: UsersIcon }],
  },
  {
    label: 'Catalog',
    items: [{ label: 'Items', href: '/admin/items', icon: CarrotIcon }],
  },
  {
    label: 'Public',
    items: [
      { label: 'Price page', href: '/prices', icon: GlobeIcon, external: true },
      { label: 'Schedule', href: '/schedule', icon: CalendarClockIcon, external: true },
    ],
  },
]

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.external) return false
  const base = item.match ?? item.href
  return pathname === item.href || pathname === base || pathname.startsWith(`${base}/`)
}
