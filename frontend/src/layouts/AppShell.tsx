import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  Car,
  ChevronRight,
  ClipboardCheck,
  Clock,
  GraduationCap,
  IdCard,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  PhoneIncoming,
  Receipt,
  Search,
  Settings,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { cn } from '@/lib/cn';
import { readViewPref, writeViewPref } from '@/lib/viewPrefs';
import {
  canPerformAction,
  getMenuForRole,
  getMobileNavForRole,
  getRoleHomePath,
  getRoleLabel,
  NAV_GROUP_LABELS,
} from '@/permissions/permissions';
import { searchService } from '@/services/search';
import type { NavGroupKey, NavIconName } from '@/types/navigation';
import type { SearchResultResponse } from '@/types/shared';
import { Badge } from '@/components/ui/Badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';

function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const props = { className: cn('h-4 w-4 shrink-0', className), 'aria-hidden': true as const };
  switch (name) {
    case 'layout-dashboard':
      return <LayoutDashboard {...props} />;
    case 'phone-incoming':
      return <PhoneIncoming {...props} />;
    case 'users':
      return <Users {...props} />;
    case 'book-open':
      return <BookOpen {...props} />;
    case 'calendar-clock':
      return <CalendarClock {...props} />;
    case 'phone-call':
      return <PhoneCall {...props} />;
    case 'user-check':
      return <UserCheck {...props} />;
    case 'car':
      return <Car {...props} />;
    case 'clipboard-check':
      return <ClipboardCheck {...props} />;
    case 'id-card':
      return <IdCard {...props} />;
    case 'receipt':
      return <Receipt {...props} />;
    case 'bell':
      return <Bell {...props} />;
    case 'bar-chart-3':
      return <BarChart3 {...props} />;
    case 'settings':
      return <Settings {...props} />;
    case 'baby':
      return <Baby {...props} />;
    case 'clock':
      return <Clock {...props} />;
    case 'wallet':
      return <Wallet {...props} />;
    case 'graduation-cap':
      return <GraduationCap {...props} />;
  }
}

const GROUP_ORDER: readonly NavGroupKey[] = [
  'overview',
  'operations',
  'training',
  'finance',
  'system',
];

function GlobalQuickSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultResponse[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const items = await searchService.search(trimmed, controller.signal);
        setResults(items);
        setOpen(true);
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const openResult = (item: SearchResultResponse) => {
    setOpen(false);
    setQuery('');
    const t = item.type.toUpperCase();
    if (t.includes('ENQUIRY')) {
      navigate(`/staff/enquiries/${encodeURIComponent(item.id)}`);
    } else {
      navigate(`/staff/learners/${encodeURIComponent(item.id)}`);
    }
  };

  return (
    <div ref={containerRef} className="relative hidden w-full max-w-xs md:block lg:max-w-sm">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-600"
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        onFocus={() => results.length > 0 && setOpen(true)}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          if (next.trim().length < 2) {
            setResults([]);
            setSearching(false);
            setOpen(false);
          }
        }}
        placeholder="Search learners or enquiries…"
        aria-label="School-wide quick search"
        className="h-9 w-full rounded-md border border-slate-300 bg-slate-50 pr-3 pl-8 text-xs text-black placeholder:text-slate-600 focus:border-indigo-600 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
      />
      {open && (query.trim().length >= 2 || searching) && (
        <div
          role="listbox"
          aria-label="Search results"
          className="absolute top-full right-0 left-0 z-50 mt-1 max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          {searching ? (
            <p className="px-3 py-3 text-xs text-slate-600">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-xs text-slate-600">No matches found.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <button
                    type="button"
                    onClick={() => openResult(item)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-indigo-50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-black">{item.name}</p>
                      <p className="text-[11px] text-slate-600">
                        {item.type}
                        {item.phone ? ` · ${item.phone}` : ''}
                      </p>
                    </div>
                    {item.status && <Badge tone="neutral">{item.status}</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function buildBreadcrumbs(pathname: string): Array<{ label: string; to?: string }> {
  const segments = pathname.split('/').filter(Boolean);
  const crumbs: Array<{ label: string; to?: string }> = [];
  let acc = '';
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    acc += `/${seg}`;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(seg);
    const label = isUuid
      ? 'Record'
      : seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    crumbs.push(i < segments.length - 1 ? { label, to: acc } : { label });
  }
  return crumbs;
}

export function AppShell() {
  const { user, authProfile, isDevManualToken, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    readViewPref<boolean>('sidebar-collapsed', false),
  );

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      writeViewPref('sidebar-collapsed', next);
      return next;
    });
  };

  const menuItems = useMemo(() => (user ? getMenuForRole(user.role) : []), [user]);
  const mobileNav = useMemo(() => (user ? getMobileNavForRole(user.role) : []), [user]);
  const showSchoolSearch = canPerformAction(user, 'schoolWideSearch');
  const breadcrumbs = useMemo(() => buildBreadcrumbs(location.pathname), [location.pathname]);

  const groupedMenu = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      label: NAV_GROUP_LABELS[group],
      items: menuItems.filter((item) => item.group === group),
    })).filter((section) => section.items.length > 0);
  }, [menuItems]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName = authProfile?.fullName || user?.email || 'Account';
  const roleLabel = user ? getRoleLabel(user.role) : '';
  const homePath = user ? getRoleHomePath(user.role) : '/';

  return (
    <div className="flex min-h-screen bg-slate-50 text-zinc-950">
      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/35 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left collapsible Odoo-style sidebar */}
      <aside
        aria-label="Primary modules"
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-150 lg:static lg:z-auto lg:translate-x-0',
          collapsed ? 'lg:w-16' : 'lg:w-60',
          mobileOpen ? 'w-64 translate-x-0 shadow-xl' : 'w-64 -translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3">
          <Link to={homePath} className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Car className="h-4 w-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-black">FirstGear</p>
                <p className="truncate text-[11px] text-slate-600">{roleLabel} workspace</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="erp-scroll flex-1 overflow-y-auto px-2 py-3">
          <div className="space-y-4">
            {groupedMenu.map((section) => (
              <div key={section.group}>
                {!collapsed && (
                  <p className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {section.label}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {section.items.map((item) => (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-11 lg:min-h-9 items-center gap-2.5 rounded-md px-2.5 text-xs sm:text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
                              : 'text-zinc-900 border border-transparent hover:bg-slate-100',
                            collapsed && 'lg:justify-center lg:px-0',
                          )
                        }
                      >
                        <NavIcon name={item.icon} />
                        {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                        {!collapsed && item.badgeKey === 'notifications' && unreadCount > 0 && (
                          <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="hidden border-t border-slate-200 p-2 lg:block">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-black cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header
          data-shell-topbar="true"
          className="no-print sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4"
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-zinc-900 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-xs sm:flex">
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1">
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="truncate text-slate-700 hover:text-indigo-700 hover:underline"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="truncate font-semibold text-black">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
            <span className="truncate text-sm font-bold text-black sm:hidden">
              {breadcrumbs[breadcrumbs.length - 1]?.label ?? 'FirstGear'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {showSchoolSearch && <GlobalQuickSearch />}

            {isDevManualToken && (
              <Badge tone="warning" className="hidden sm:inline-flex">
                DEV JWT
              </Badge>
            )}

            <Link
              to="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 items-center justify-center rounded-md text-zinc-900 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="inline-flex min-h-11 sm:min-h-9 items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-black hover:bg-slate-50 cursor-pointer"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white uppercase">
                    {displayName.slice(0, 1)}
                  </span>
                  <span className="hidden max-w-32 truncate sm:inline">{displayName}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <div className="truncate font-bold text-black">{displayName}</div>
                  <div className="truncate text-[11px] font-normal text-slate-600">{user?.email}</div>
                  <div className="mt-1">
                    <Badge tone="primary">{roleLabel}</Badge>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 h-px bg-slate-200" />
                <DropdownMenuItem onSelect={() => navigate('/notifications')}>
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  Notifications
                  {unreadCount > 0 && (
                    <Badge tone="danger" className="ml-auto">
                      {unreadCount}
                    </Badge>
                  )}
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-1 h-px bg-slate-200" />
                <DropdownMenuItem destructive onSelect={() => void handleLogout()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main route content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-3 pb-24 sm:px-5 sm:py-4 lg:pb-6">
          <Outlet />
        </main>

        {/* Mobile bottom navigation bar (360px friendly) */}
        {mobileNav.length > 0 && (
          <nav
            aria-label="Mobile quick navigation"
            className="no-print fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-slate-200 bg-white px-1 py-1 lg:hidden"
          >
            {mobileNav.map((item) => (
              <NavLink
                key={item.id}
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 min-w-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-[10px] font-medium transition-colors',
                    isActive ? 'text-indigo-700 bg-indigo-50/70' : 'text-slate-700 hover:bg-slate-100',
                  )
                }
              >
                <NavIcon name={item.icon} className="h-4 w-4" />
                <span className="truncate max-w-16">{item.label.split(' ')[0]}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
