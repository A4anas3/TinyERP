import { ParentAccountPage } from './pages/ParentAccountPage';
import { ParentHomePage } from './pages/ParentHomePage';
import { ParentLessonsPage } from './pages/ParentLessonsPage';
import { ParentLicencePage } from './pages/ParentLicencePage';
import { ParentProgressPage } from './pages/ParentProgressPage';

/**
 * WP10 (parent) route table — strictly read-only.
 * Mounted under /parent inside AppShell + ProtectedRoute(['PARENT']).
 */
export const parentRoutes = [
  { index: true, element: <ParentHomePage /> },
  { path: 'lessons', element: <ParentLessonsPage /> },
  { path: 'progress', element: <ParentProgressPage /> },
  { path: 'licence', element: <ParentLicencePage /> },
  { path: 'account', element: <ParentAccountPage /> },
  {
    path: 'tinyai',
    lazy: async () => ({ Component: (await import('@/features/tinyai/TinyAIPage')).TinyAIPage }),
  },
];
