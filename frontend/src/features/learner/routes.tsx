import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP10 (learner) route table — replaced by WP10 team.
 * Mounted under /learner inside AppShell + ProtectedRoute(['LEARNER']).
 */
export const learnerRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <FeatureStubPage
        title="Learner Home"
        packageName="WP10"
        description="My next lesson, remaining package balance, progress overview, licence status, and quick booking actions."
        endpoints={['GET /api/v1/me/learner', 'GET /api/v1/me/packages', 'GET /api/v1/me/lessons']}
      />
    ),
  },
  {
    path: 'lessons/*',
    element: (
      <FeatureStubPage
        title="Lessons & Classes"
        packageName="WP10"
        description="Browse free slots, book/confirm/move/cancel driving lessons, and manage theory/simulator class bookings."
        endpoints={['GET /api/v1/me/slots', 'GET /api/v1/me/lessons', 'GET /api/v1/me/classes']}
      />
    ),
  },
  {
    path: 'progress/*',
    element: (
      <FeatureStubPage
        title="Progress & Mock Tests"
        packageName="WP10"
        description="Personal skill progress, lesson notes (without internal staff notes), lesson feedback, and mock tests."
        endpoints={['GET /api/v1/me/progress', 'GET /api/v1/me/mock-tests', 'POST /api/v1/me/mock-tests']}
      />
    ),
  },
  {
    path: 'course',
    element: (
      <FeatureStubPage
        title="My Course"
        packageName="WP10"
        description="Enrolled course details, inclusions, and package preferences."
        endpoints={['GET /api/v1/me/packages', 'GET /api/v1/courses']}
      />
    ),
  },
  {
    path: 'licence',
    element: (
      <FeatureStubPage
        title="My Licence"
        packageName="WP10"
        description="Personal learner licence stage, eligibility dates, and RTO tests."
        endpoints={['GET /api/v1/me/learner']}
      />
    ),
  },
  {
    path: 'profile',
    element: (
      <FeatureStubPage
        title="Profile & Documents"
        packageName="WP10"
        description="View personal details, upload documents, and submit course reviews."
        endpoints={['GET /api/v1/me/learner', 'GET /api/v1/learners/{id}/documents', 'POST /api/v1/me/reviews/{id}']}
      />
    ),
  },
  {
    path: 'account/*',
    element: (
      <FeatureStubPage
        title="My Account"
        packageName="WP10"
        description="Invoices, instalments, payment receipts, PDF downloads, and credit notes."
        endpoints={['GET /api/v1/me/account', 'GET /api/v1/invoices', 'GET /api/v1/payments']}
      />
    ),
  },
];
