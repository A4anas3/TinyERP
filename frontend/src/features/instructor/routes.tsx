import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP10 (instructor) route table — replaced by WP10 team.
 * Mounted under /instructor inside AppShell + ProtectedRoute(['INSTRUCTOR']).
 */
export const instructorRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <FeatureStubPage
        title="My Timetable"
        packageName="WP10"
        description="Daily assigned lessons with Start, Close, and No-show actions plus quick navigation to lesson notes."
        endpoints={['GET /api/v1/me/timetable', 'POST /api/v1/lessons/{id}/start', 'POST /api/v1/lessons/{id}/close']}
      />
    ),
  },
  {
    path: 'timetable',
    element: (
      <FeatureStubPage
        title="My Timetable"
        packageName="WP10"
        description="Daily assigned lessons with Start, Close, and No-show actions plus quick navigation to lesson notes."
        endpoints={['GET /api/v1/me/timetable', 'POST /api/v1/lessons/{id}/start', 'POST /api/v1/lessons/{id}/close']}
      />
    ),
  },
  {
    path: 'progress/*',
    element: (
      <FeatureStubPage
        title="Notes & Progress"
        packageName="WP10"
        description="Pending lesson notes queue, 1-4 skill ratings, assigned learner progress, and mock readiness."
        endpoints={['GET /api/v1/me/notes-to-write', 'PUT /api/v1/lessons/{id}/note', 'GET /api/v1/learners/{learnerId}/progress']}
      />
    ),
  },
  {
    path: 'fleet',
    element: (
      <FeatureStubPage
        title="Fuel & Breakdown"
        packageName="WP10"
        description="Vehicle options selector for logging fuel fills and reporting breakdowns immediately."
        endpoints={['GET /api/v1/vehicles/options', 'POST /api/v1/vehicles/{vehicleId}/fuel', 'POST /api/v1/breakdowns']}
      />
    ),
  },
  {
    path: 'earnings',
    element: (
      <FeatureStubPage
        title="My Earnings"
        packageName="WP10"
        description="Monthly teaching hours and personal earnings summary."
        endpoints={['GET /api/v1/me/earnings?month=']}
      />
    ),
  },
];
