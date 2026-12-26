import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP10 (public token pages) route table — replaced by WP10 team.
 * Mounted inside PublicLayout with NO authentication or private shell.
 */
export const publicRoutes: RouteObject[] = [
  {
    path: 'enrolment-forms/:token',
    element: (
      <FeatureStubPage
        title="Enrolment Form Signing"
        packageName="WP10"
        description="Public phone-friendly signing page with terms, acceptance checkbox, and finger/mouse signature pad."
        endpoints={['GET /api/v1/enrolment-forms/{token}', 'POST /api/v1/enrolment-forms/{token}']}
      />
    ),
  },
  {
    path: 'shared-reports/:token',
    element: (
      <FeatureStubPage
        title="Shared Report Snapshot"
        packageName="WP10"
        description="Public read-only snapshot report viewer handling expired, revoked, and summary-only states."
        endpoints={['GET /api/v1/shared-reports/{token}']}
      />
    ),
  },
];
