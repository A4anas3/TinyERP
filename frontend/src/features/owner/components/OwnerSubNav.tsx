import {
  Award,
  BarChart3,
  BookOpen,
  Car,
  IndianRupee,
  LayoutDashboard,
  PackagePlus,
  Receipt,
  Settings,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

interface SubNavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const OWNER_NAV_ITEMS: readonly SubNavItem[] = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/owner/finance', label: 'Finance', icon: Receipt },
  { to: '/owner/payroll', label: 'Payroll', icon: Wallet },
  { to: '/owner/reports', label: 'Reports & Shares', icon: BarChart3 },
  { to: '/owner/courses', label: 'Courses', icon: BookOpen },
  { to: '/owner/skills', label: 'Skills', icon: Award },
  { to: '/owner/rates', label: 'Pay Rates', icon: IndianRupee },
  { to: '/owner/fleet', label: 'Fleet Costs', icon: Car },
  { to: '/owner/packages', label: 'Package Backfill', icon: PackagePlus },
  { to: '/owner/settings', label: 'Settings', icon: Settings },
  { to: '/owner/users', label: 'Roles & Access', icon: ShieldCheck },
];

/**
 * Compact Odoo-style secondary navigation bar giving owners one-click access
 * to every WP9 module without modifying WP7's shared sidebar config.
 */
export function OwnerSubNav() {
  return (
    <nav
      aria-label="Owner workspace sections"
      className="no-print erp-scroll mb-3 flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xs"
    >
      {OWNER_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-10 sm:min-h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
              isActive
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-black',
            )
          }
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
