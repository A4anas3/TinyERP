import { InstructorEarningsPage } from './pages/InstructorEarningsPage';
import { InstructorFleetPage } from './pages/InstructorFleetPage';
import { InstructorProgressPage } from './pages/InstructorProgressPage';
import { InstructorTimetablePage } from './pages/InstructorTimetablePage';

/**
 * WP10 (instructor) route table.
 * Mounted under /instructor inside AppShell + ProtectedRoute(['INSTRUCTOR']).
 */
export const instructorRoutes = [
  { index: true, element: <InstructorTimetablePage /> },
  { path: 'timetable', element: <InstructorTimetablePage /> },
  { path: 'progress/*', element: <InstructorProgressPage /> },
  { path: 'fleet', element: <InstructorFleetPage /> },
  { path: 'earnings', element: <InstructorEarningsPage /> },
  {
    path: 'tinyai',
    lazy: async () => ({ Component: (await import('@/features/tinyai/TinyAIPage')).TinyAIPage }),
  },
];
