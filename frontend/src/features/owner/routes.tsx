import type { RouteObject } from 'react-router-dom';
import { CoursesPage } from './pages/CoursesPage';
import { InstructorRatesPage } from './pages/InstructorRatesPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { OwnerFinancePage } from './pages/OwnerFinancePage';
import { OwnerFleetActionsPage } from './pages/OwnerFleetActionsPage';
import { PackageBackfillPage } from './pages/PackageBackfillPage';
import { PayrollPage } from './pages/PayrollPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SkillsPage } from './pages/SkillsPage';
import { UsersRolesPage } from './pages/UsersRolesPage';

/**
 * WP9 (owner) route table.
 * Mounted under /owner inside AppShell + ProtectedRoute(['OWNER']).
 */
export const ownerRoutes: RouteObject[] = [
  { index: true, element: <OwnerDashboardPage /> },
  { path: 'dashboard', element: <OwnerDashboardPage /> },
  { path: 'finance', element: <OwnerFinancePage /> },
  { path: 'payroll/*', element: <PayrollPage /> },
  { path: 'reports/*', element: <ReportsPage /> },
  { path: 'courses', element: <CoursesPage /> },
  { path: 'skills', element: <SkillsPage /> },
  { path: 'rates', element: <InstructorRatesPage /> },
  { path: 'fleet', element: <OwnerFleetActionsPage /> },
  { path: 'packages', element: <PackageBackfillPage /> },
  { path: 'settings', element: <SettingsPage /> },
  { path: 'users', element: <UsersRolesPage /> },
];
