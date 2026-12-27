import { TodayPage } from './pages/TodayPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { EnquiryDetailPage } from './pages/EnquiryDetailPage';
import { LearnersPage } from './pages/LearnersPage';
import { LearnerDetailPage } from './pages/LearnerDetailPage';
import { CoursesPage } from './pages/CoursesPage';
import { SchedulingPage } from './pages/SchedulingPage';
import { CallsPage } from './pages/CallsPage';
import { InstructorsPage } from './pages/InstructorsPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { VehicleDetailPage } from './pages/VehicleDetailPage';
import { TrainingPage } from './pages/TrainingPage';
import { LicencePage } from './pages/LicencePage';
import { LicenceCaseDetailPage } from './pages/LicenceCaseDetailPage';
import { BillingPage } from './pages/BillingPage';
import { UsersRolesPage } from './pages/UsersRolesPage';

/**
 * WP8 (staff) route table — reused for both STAFF and OWNER roles.
 * Mounted under /staff inside AppShell + ProtectedRoute(['OWNER', 'STAFF']).
 */
export const staffRoutes = [
  { index: true, element: <TodayPage /> },
  { path: 'today', element: <TodayPage /> },
  {
    // Loaded on demand: only this page needs the chat library.
    path: 'tinyai',
    lazy: async () => ({ Component: (await import('@/features/tinyai/TinyAIPage')).TinyAIPage }),
  },
  { path: 'enquiries', element: <EnquiriesPage /> },
  { path: 'enquiries/:id', element: <EnquiryDetailPage /> },
  { path: 'learners', element: <LearnersPage /> },
  { path: 'learners/:id', element: <LearnerDetailPage /> },
  { path: 'courses', element: <CoursesPage /> },
  { path: 'scheduling', element: <SchedulingPage /> },
  { path: 'calls', element: <CallsPage /> },
  { path: 'instructors', element: <InstructorsPage /> },
  { path: 'vehicles', element: <VehiclesPage /> },
  { path: 'vehicles/:id', element: <VehicleDetailPage /> },
  { path: 'training', element: <TrainingPage /> },
  { path: 'licence', element: <LicencePage /> },
  { path: 'licence/:id', element: <LicenceCaseDetailPage /> },
  { path: 'billing', element: <BillingPage /> },
  { path: 'users', element: <UsersRolesPage /> },
];
