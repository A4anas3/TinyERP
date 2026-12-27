import { LearnerAccountPage } from './pages/LearnerAccountPage';
import { LearnerCoursePage } from './pages/LearnerCoursePage';
import { LearnerHomePage } from './pages/LearnerHomePage';
import { LearnerLessonsPage } from './pages/LearnerLessonsPage';
import { LearnerLicencePage } from './pages/LearnerLicencePage';
import { LearnerProfilePage } from './pages/LearnerProfilePage';
import { LearnerProgressPage } from './pages/LearnerProgressPage';

/**
 * WP10 (learner) route table.
 * Mounted under /learner inside AppShell + ProtectedRoute(['LEARNER']).
 */
export const learnerRoutes = [
  { index: true, element: <LearnerHomePage /> },
  { path: 'lessons/*', element: <LearnerLessonsPage /> },
  { path: 'progress/*', element: <LearnerProgressPage /> },
  { path: 'course', element: <LearnerCoursePage /> },
  { path: 'licence', element: <LearnerLicencePage /> },
  { path: 'profile', element: <LearnerProfilePage /> },
  { path: 'account/*', element: <LearnerAccountPage /> },
  {
    path: 'tinyai',
    lazy: async () => ({ Component: (await import('@/features/tinyai/TinyAIPage')).TinyAIPage }),
  },
];
