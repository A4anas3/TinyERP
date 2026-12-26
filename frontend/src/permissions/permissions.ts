import { ROLE_PRIORITY, type AppRole, type CurrentUser } from '@/types/auth';
import type { MenuItemConfig, MenuKey, NavGroupKey } from '@/types/navigation';

/**
 * Resolves the primary workspace role using strict priority:
 * OWNER > STAFF > INSTRUCTOR > LEARNER > PARENT.
 * Never translates ADMIN or USER on the client.
 */
export function resolvePrimaryRole(roles: readonly string[] | null | undefined): AppRole | null {
  if (!roles || roles.length === 0) return null;
  for (const candidate of ROLE_PRIORITY) {
    if (roles.includes(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getRoleHomePath(role: AppRole): string {
  switch (role) {
    case 'OWNER':
      return '/owner/dashboard';
    case 'STAFF':
      return '/staff/today';
    case 'INSTRUCTOR':
      return '/instructor/timetable';
    case 'LEARNER':
      return '/learner';
    case 'PARENT':
      return '/parent';
  }
}

export function getRoleLabel(role: AppRole): string {
  switch (role) {
    case 'OWNER':
      return 'Owner';
    case 'STAFF':
      return 'Staff';
    case 'INSTRUCTOR':
      return 'Instructor';
    case 'LEARNER':
      return 'Learner';
    case 'PARENT':
      return 'Parent';
  }
}

export const MENU_ACCESS: Record<MenuKey, readonly AppRole[]> = {
  dashboard: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
  enquiries: ['OWNER', 'STAFF'],
  learners: ['OWNER', 'STAFF', 'LEARNER', 'PARENT'],
  courses: ['OWNER', 'STAFF', 'LEARNER', 'PARENT'],
  scheduling: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
  calls: ['OWNER', 'STAFF'],
  instructors: ['OWNER', 'STAFF'],
  vehicles: ['OWNER', 'STAFF', 'INSTRUCTOR'],
  training: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
  licence: ['OWNER', 'STAFF', 'LEARNER', 'PARENT'],
  billing: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
  notifications: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
  reports: ['OWNER'],
  settings: ['OWNER'],
};

export const ACTION_ACCESS = {
  schoolWideSearch: ['OWNER', 'STAFF'] as readonly AppRole[],
  urgentNotificationStream: ['OWNER', 'STAFF'] as readonly AppRole[],
  manageCourses: ['OWNER'] as readonly AppRole[],
  viewInstructorRates: ['OWNER'] as readonly AppRole[],
  manageInstructorRates: ['OWNER'] as readonly AppRole[],
  backfillPackage: ['OWNER'] as readonly AppRole[],
  retireVehicle: ['OWNER'] as readonly AppRole[],
  correctOdometer: ['OWNER'] as readonly AppRole[],
  viewVehicleCosts: ['OWNER'] as readonly AppRole[],
  manageSkills: ['OWNER'] as readonly AppRole[],
  manageQuestions: ['OWNER', 'STAFF'] as readonly AppRole[],
  cancelOrReissueInvoice: ['OWNER'] as readonly AppRole[],
  refundPayment: ['OWNER'] as readonly AppRole[],
  settleAccount: ['OWNER'] as readonly AppRole[],
  managePayroll: ['OWNER'] as readonly AppRole[],
  viewSalaryExpenses: ['OWNER'] as readonly AppRole[],
  manageReports: ['OWNER'] as readonly AppRole[],
  manageSettings: ['OWNER'] as readonly AppRole[],
  overridePaidMinutes: ['OWNER', 'STAFF'] as readonly AppRole[],
  viewStaffNotes: ['OWNER', 'STAFF', 'INSTRUCTOR'] as readonly AppRole[],
  verifyDocuments: ['OWNER', 'STAFF'] as readonly AppRole[],
  manageEnquiries: ['OWNER', 'STAFF'] as readonly AppRole[],
  manageCalls: ['OWNER', 'STAFF'] as readonly AppRole[],
} as const;

export type ActionKey = keyof typeof ACTION_ACCESS;

export function hasRole(user: CurrentUser | null | undefined, allowed: readonly AppRole[]): boolean {
  if (!user) return false;
  return allowed.includes(user.role);
}

export function canAccessMenu(user: CurrentUser | null | undefined, menuKey: MenuKey): boolean {
  if (!user) return false;
  return MENU_ACCESS[menuKey].includes(user.role);
}

export function canPerformAction(
  user: CurrentUser | null | undefined,
  action: ActionKey,
): boolean {
  if (!user) return false;
  return ACTION_ACCESS[action].includes(user.role);
}

export const NAV_GROUP_LABELS: Record<NavGroupKey, string> = {
  overview: 'Overview',
  operations: 'Operations',
  training: 'Training',
  finance: 'Finance',
  system: 'System',
};

export const MENU_ITEMS: readonly MenuItemConfig[] = [
  // Overview / Dashboard
  {
    id: 'owner-dashboard',
    menuKey: 'dashboard',
    label: 'Dashboard',
    path: '/owner/dashboard',
    group: 'overview',
    order: 10,
    icon: 'layout-dashboard',
    allowedRoles: ['OWNER'],
    mobilePrimary: true,
  },
  {
    id: 'staff-today',
    menuKey: 'dashboard',
    label: 'Today',
    path: '/staff/today',
    group: 'overview',
    order: 10,
    icon: 'layout-dashboard',
    allowedRoles: ['STAFF'],
    mobilePrimary: true,
  },
  {
    id: 'owner-today',
    menuKey: 'dashboard',
    label: 'Today Queue',
    path: '/staff/today',
    group: 'overview',
    order: 15,
    icon: 'clock',
    allowedRoles: ['OWNER'],
  },

  // Operations (OWNER + STAFF)
  {
    id: 'enquiries',
    menuKey: 'enquiries',
    label: 'Enquiries',
    path: '/staff/enquiries',
    group: 'operations',
    order: 20,
    icon: 'phone-incoming',
    allowedRoles: ['OWNER', 'STAFF'],
    mobilePrimary: true,
  },
  {
    id: 'learners',
    menuKey: 'learners',
    label: 'Learners',
    path: '/staff/learners',
    group: 'operations',
    order: 30,
    icon: 'users',
    allowedRoles: ['OWNER', 'STAFF'],
  },
  {
    id: 'courses-owner',
    menuKey: 'courses',
    label: 'Courses',
    path: '/owner/courses',
    group: 'operations',
    order: 40,
    icon: 'book-open',
    allowedRoles: ['OWNER'],
  },
  {
    id: 'courses-staff',
    menuKey: 'courses',
    label: 'Courses',
    path: '/staff/courses',
    group: 'operations',
    order: 40,
    icon: 'book-open',
    allowedRoles: ['STAFF'],
  },
  {
    id: 'licence',
    menuKey: 'licence',
    label: 'Licence & RTO',
    path: '/staff/licence',
    group: 'operations',
    order: 50,
    icon: 'id-card',
    allowedRoles: ['OWNER', 'STAFF'],
  },

  // Training & Scheduling (OWNER + STAFF)
  {
    id: 'scheduling',
    menuKey: 'scheduling',
    label: 'Scheduling',
    path: '/staff/scheduling',
    group: 'training',
    order: 60,
    icon: 'calendar-clock',
    allowedRoles: ['OWNER', 'STAFF'],
    mobilePrimary: true,
  },
  {
    id: 'calls',
    menuKey: 'calls',
    label: 'Calls',
    path: '/staff/calls',
    group: 'training',
    order: 65,
    icon: 'phone-call',
    allowedRoles: ['OWNER', 'STAFF'],
    mobilePrimary: true,
  },
  {
    id: 'instructors',
    menuKey: 'instructors',
    label: 'Instructors',
    path: '/staff/instructors',
    group: 'training',
    order: 70,
    icon: 'user-check',
    allowedRoles: ['OWNER', 'STAFF'],
  },
  {
    id: 'vehicles',
    menuKey: 'vehicles',
    label: 'Vehicles',
    path: '/staff/vehicles',
    group: 'training',
    order: 80,
    icon: 'car',
    allowedRoles: ['OWNER', 'STAFF'],
  },
  {
    id: 'training',
    menuKey: 'training',
    label: 'Training Progress',
    path: '/staff/training',
    group: 'training',
    order: 90,
    icon: 'clipboard-check',
    allowedRoles: ['OWNER', 'STAFF'],
  },

  // Finance (OWNER + STAFF)
  {
    id: 'billing',
    menuKey: 'billing',
    label: 'Billing',
    path: '/staff/billing',
    group: 'finance',
    order: 100,
    icon: 'receipt',
    allowedRoles: ['OWNER', 'STAFF'],
    mobilePrimary: true,
  },
  {
    id: 'payroll',
    menuKey: 'billing',
    label: 'Payroll',
    path: '/owner/payroll',
    group: 'finance',
    order: 105,
    icon: 'wallet',
    allowedRoles: ['OWNER'],
  },

  // System (OWNER)
  {
    id: 'reports',
    menuKey: 'reports',
    label: 'Reports',
    path: '/owner/reports',
    group: 'system',
    order: 120,
    icon: 'bar-chart-3',
    allowedRoles: ['OWNER'],
  },
  {
    id: 'settings',
    menuKey: 'settings',
    label: 'Settings',
    path: '/owner/settings',
    group: 'system',
    order: 130,
    icon: 'settings',
    allowedRoles: ['OWNER'],
  },

  // INSTRUCTOR workspace
  {
    id: 'inst-timetable',
    menuKey: 'dashboard',
    label: 'My Timetable',
    path: '/instructor/timetable',
    group: 'overview',
    order: 10,
    icon: 'calendar-clock',
    allowedRoles: ['INSTRUCTOR'],
    mobilePrimary: true,
  },
  {
    id: 'inst-progress',
    menuKey: 'training',
    label: 'Notes & Progress',
    path: '/instructor/progress',
    group: 'training',
    order: 20,
    icon: 'clipboard-check',
    allowedRoles: ['INSTRUCTOR'],
    mobilePrimary: true,
  },
  {
    id: 'inst-fleet',
    menuKey: 'vehicles',
    label: 'Fuel & Breakdown',
    path: '/instructor/fleet',
    group: 'training',
    order: 30,
    icon: 'car',
    allowedRoles: ['INSTRUCTOR'],
    mobilePrimary: true,
  },
  {
    id: 'inst-earnings',
    menuKey: 'billing',
    label: 'My Earnings',
    path: '/instructor/earnings',
    group: 'finance',
    order: 40,
    icon: 'wallet',
    allowedRoles: ['INSTRUCTOR'],
    mobilePrimary: true,
  },

  // LEARNER workspace
  {
    id: 'learner-home',
    menuKey: 'dashboard',
    label: 'Home',
    path: '/learner',
    group: 'overview',
    order: 10,
    icon: 'layout-dashboard',
    allowedRoles: ['LEARNER'],
    mobilePrimary: true,
  },
  {
    id: 'learner-lessons',
    menuKey: 'scheduling',
    label: 'Lessons & Classes',
    path: '/learner/lessons',
    group: 'training',
    order: 20,
    icon: 'calendar-clock',
    allowedRoles: ['LEARNER'],
    mobilePrimary: true,
  },
  {
    id: 'learner-progress',
    menuKey: 'training',
    label: 'Progress & Mocks',
    path: '/learner/progress',
    group: 'training',
    order: 30,
    icon: 'graduation-cap',
    allowedRoles: ['LEARNER'],
    mobilePrimary: true,
  },
  {
    id: 'learner-course',
    menuKey: 'courses',
    label: 'My Course',
    path: '/learner/course',
    group: 'operations',
    order: 40,
    icon: 'book-open',
    allowedRoles: ['LEARNER'],
  },
  {
    id: 'learner-licence',
    menuKey: 'licence',
    label: 'My Licence',
    path: '/learner/licence',
    group: 'operations',
    order: 50,
    icon: 'id-card',
    allowedRoles: ['LEARNER'],
  },
  {
    id: 'learner-profile',
    menuKey: 'learners',
    label: 'Profile & Docs',
    path: '/learner/profile',
    group: 'operations',
    order: 55,
    icon: 'users',
    allowedRoles: ['LEARNER'],
  },
  {
    id: 'learner-account',
    menuKey: 'billing',
    label: 'My Account',
    path: '/learner/account',
    group: 'finance',
    order: 60,
    icon: 'receipt',
    allowedRoles: ['LEARNER'],
    mobilePrimary: true,
  },

  // PARENT workspace
  {
    id: 'parent-home',
    menuKey: 'dashboard',
    label: 'My Children',
    path: '/parent',
    group: 'overview',
    order: 10,
    icon: 'baby',
    allowedRoles: ['PARENT'],
    mobilePrimary: true,
  },
  {
    id: 'parent-lessons',
    menuKey: 'scheduling',
    label: 'Lessons',
    path: '/parent/lessons',
    group: 'training',
    order: 20,
    icon: 'calendar-clock',
    allowedRoles: ['PARENT'],
    mobilePrimary: true,
  },
  {
    id: 'parent-progress',
    menuKey: 'training',
    label: 'Progress',
    path: '/parent/progress',
    group: 'training',
    order: 30,
    icon: 'clipboard-check',
    allowedRoles: ['PARENT'],
    mobilePrimary: true,
  },
  {
    id: 'parent-licence',
    menuKey: 'licence',
    label: 'Licence Summary',
    path: '/parent/licence',
    group: 'operations',
    order: 40,
    icon: 'id-card',
    allowedRoles: ['PARENT'],
  },
  {
    id: 'parent-account',
    menuKey: 'billing',
    label: 'Account & Receipts',
    path: '/parent/account',
    group: 'finance',
    order: 50,
    icon: 'receipt',
    allowedRoles: ['PARENT'],
    mobilePrimary: true,
  },

  // Notifications (all authenticated roles)
  {
    id: 'notifications',
    menuKey: 'notifications',
    label: 'Notifications',
    path: '/notifications',
    group: 'system',
    order: 110,
    icon: 'bell',
    allowedRoles: ['OWNER', 'STAFF', 'INSTRUCTOR', 'LEARNER', 'PARENT'],
    badgeKey: 'notifications',
  },
] as const;

export function getMenuForRole(role: AppRole): MenuItemConfig[] {
  return MENU_ITEMS.filter((item) => item.allowedRoles.includes(role)).sort(
    (a, b) => a.order - b.order,
  );
}

export function getMobileNavForRole(role: AppRole): MenuItemConfig[] {
  return getMenuForRole(role)
    .filter((item) => item.mobilePrimary)
    .slice(0, 5);
}
