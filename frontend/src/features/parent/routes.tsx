import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP10 (parent) route table — replaced by WP10 team.
 * Mounted under /parent inside AppShell + ProtectedRoute(['PARENT']).
 */
export const parentRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <FeatureStubPage
        title="My Children"
        packageName="WP10"
        description="Consented child selector and read-only overview of lessons, progress, licence, and billing."
        endpoints={['GET /api/v1/me/children']}
      />
    ),
  },
  {
    path: 'lessons',
    element: (
      <FeatureStubPage
        title="Child Lessons"
        packageName="WP10"
        description="Read-only upcoming and completed driving lessons for the selected child."
        endpoints={['GET /api/v1/me/children/{learnerId}/lessons']}
      />
    ),
  },
  {
    path: 'progress',
    element: (
      <FeatureStubPage
        title="Child Progress"
        packageName="WP10"
        description="Read-only skill ratings, notes (without staff notes), and mock readiness."
        endpoints={['GET /api/v1/me/children/{learnerId}/progress']}
      />
    ),
  },
  {
    path: 'licence',
    element: (
      <FeatureStubPage
        title="Licence Summary"
        packageName="WP10"
        description="Read-only learner licence stage and upcoming test date."
        endpoints={['GET /api/v1/me/children']}
      />
    ),
  },
  {
    path: 'account',
    element: (
      <FeatureStubPage
        title="Account & Receipts"
        packageName="WP10"
        description="Read-only invoices, payments, receipts, and balance scoped by selected child."
        endpoints={['GET /api/v1/me/children/{learnerId}/account', 'GET /api/v1/invoices', 'GET /api/v1/payments']}
      />
    ),
  },
];
