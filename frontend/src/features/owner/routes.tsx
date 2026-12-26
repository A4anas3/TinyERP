import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP9 (owner) route table — replaced by WP9 team.
 * Mounted under /owner inside AppShell + ProtectedRoute(['OWNER']).
 */
export const ownerRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <FeatureStubPage
        title="Owner Dashboard"
        packageName="WP9"
        description="Business KPIs separating billed income vs cash received, course income, payment mix, vehicle costs, instructor hours, and top dues."
        endpoints={['GET /api/v1/dashboard?from=&to=']}
      />
    ),
  },
  {
    path: 'dashboard',
    element: (
      <FeatureStubPage
        title="Owner Dashboard"
        packageName="WP9"
        description="Business KPIs separating billed income vs cash received, course income, payment mix, vehicle costs, instructor hours, and top dues."
        endpoints={['GET /api/v1/dashboard?from=&to=']}
      />
    ),
  },
  {
    path: 'courses',
    element: (
      <FeatureStubPage
        title="Course Administration"
        packageName="WP9"
        description="Manage course prices, inclusions, minimum age, pricing models, and active status."
        endpoints={['GET /api/v1/courses', 'POST /api/v1/courses', 'PATCH /api/v1/courses/{id}']}
      />
    ),
  },
  {
    path: 'payroll/*',
    element: (
      <FeatureStubPage
        title="Payroll"
        packageName="WP9"
        description="Monthly payroll generation, adjustments, approval, and salary payment tracking."
        endpoints={['GET /api/v1/payroll', 'POST /api/v1/payroll/generate', 'POST /api/v1/payroll/{id}/approve']}
      />
    ),
  },
  {
    path: 'reports/*',
    element: (
      <FeatureStubPage
        title="Reports & Shares"
        packageName="WP9"
        description="8 owner reports in JSON, PDF, XLSX, and CSV plus reconciliation and revocable shared snapshot links."
        endpoints={['GET /api/v1/reports/{type}', 'POST /api/v1/reports/reconcile', 'GET /api/v1/report-shares']}
      />
    ),
  },
  {
    path: 'settings',
    element: (
      <FeatureStubPage
        title="School Settings"
        packageName="WP9"
        description="Manage school profile, hours, booking rules, fees, GST, licence windows, mock test settings, and alerts."
        endpoints={['GET /api/v1/settings', 'PATCH /api/v1/settings/{key}']}
      />
    ),
  },
];
