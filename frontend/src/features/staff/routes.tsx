import type { RouteObject } from 'react-router-dom';
import { FeatureStubPage } from '@/components/erp/FeatureStubPage';

/**
 * WP8 (staff) route table — replaced by WP8 team.
 * Mounted under /staff inside AppShell + ProtectedRoute(['OWNER', 'STAFF']).
 */
export const staffRoutes: RouteObject[] = [
  {
    index: true,
    element: (
      <FeatureStubPage
        title="Today"
        packageName="WP8"
        description="Staff daily operations queue: follow-ups due, tests within 7 days, tests without cars, expiring licences, and documents awaiting verification."
        endpoints={['GET /api/v1/staff/today', 'GET /api/v1/call-tasks/summary', 'GET /api/v1/fleet/reminders']}
      />
    ),
  },
  {
    path: 'today',
    element: (
      <FeatureStubPage
        title="Today"
        packageName="WP8"
        description="Staff daily operations queue: follow-ups due, tests within 7 days, tests without cars, expiring licences, and documents awaiting verification."
        endpoints={['GET /api/v1/staff/today', 'GET /api/v1/call-tasks/summary', 'GET /api/v1/fleet/reminders']}
      />
    ),
  },
  {
    path: 'enquiries/*',
    element: (
      <FeatureStubPage
        title="Enquiries"
        packageName="WP8"
        description="Lead pipeline kanban (NEW, CONTACTED, TRIAL_BOOKED, TRIAL_DONE, CONVERTED, LOST), follow-ups, trials, reopen, and conversion."
        endpoints={['GET /api/v1/enquiries', 'POST /api/v1/enquiries', 'POST /api/v1/enquiries/{id}/convert']}
      />
    ),
  },
  {
    path: 'learners/*',
    element: (
      <FeatureStubPage
        title="Learners"
        packageName="WP8"
        description="Learner directory, profile, documents verification, enrolments, signature links, history, progress, and billing tabs."
        endpoints={['GET /api/v1/learners', 'GET /api/v1/enrolments', 'GET /api/v1/learners/{id}/documents']}
      />
    ),
  },
  {
    path: 'courses',
    element: (
      <FeatureStubPage
        title="Courses"
        packageName="WP8"
        description="Read-only active course catalogue for staff selection during enquiry and enrolment."
        endpoints={['GET /api/v1/courses']}
      />
    ),
  },
  {
    path: 'scheduling/*',
    element: (
      <FeatureStubPage
        title="Scheduling"
        packageName="WP8"
        description="IST day/week/agenda calendar by instructor or vehicle, slot finder, lesson booking/moving/cancelling, attention queue, and classes."
        endpoints={['GET /api/v1/timetable', 'GET /api/v1/lessons', 'GET /api/v1/slots', 'GET /api/v1/classes']}
      />
    ),
  },
  {
    path: 'calls/*',
    element: (
      <FeatureStubPage
        title="Operator Calls"
        packageName="WP8"
        description="Operator call-confirm queue with claim/release, 10-minute claim timer, outcomes, reschedule/cancel flows, and call logs."
        endpoints={['GET /api/v1/call-tasks', 'POST /api/v1/call-tasks/next', 'POST /api/v1/call-tasks/{id}/calls']}
      />
    ),
  },
  {
    path: 'instructors/*',
    element: (
      <FeatureStubPage
        title="Instructors"
        packageName="WP8"
        description="Instructor profiles, teaching capabilities, shifts, and leave management (rates strictly hidden from staff)."
        endpoints={['GET /api/v1/instructors', 'PUT /api/v1/instructors/{id}/shifts', 'POST /api/v1/instructors/{id}/leave']}
      />
    ),
  },
  {
    path: 'vehicles/*',
    element: (
      <FeatureStubPage
        title="Vehicles & Fleet"
        packageName="WP8"
        description="Fleet dashboard, vehicles, papers, services, fuel logs, usage logs, breakdowns board, and traffic fines."
        endpoints={['GET /api/v1/vehicles/dashboard', 'GET /api/v1/vehicles', 'GET /api/v1/breakdowns', 'GET /api/v1/fines']}
      />
    ),
  },
  {
    path: 'training/*',
    element: (
      <FeatureStubPage
        title="Training Progress"
        packageName="WP8"
        description="Learner progress, lesson notes, feedback queue, mock readiness, and question bank administration."
        endpoints={['GET /api/v1/mock-readiness', 'GET /api/v1/lesson-feedback', 'GET /api/v1/questions']}
      />
    ),
  },
  {
    path: 'licence/*',
    element: (
      <FeatureStubPage
        title="Licence & RTO"
        packageName="WP8"
        description="Licence case kanban board, LL/DL waiting periods, RTO test bookings, results, and government fee entries."
        endpoints={['GET /api/v1/licence-cases', 'GET /api/v1/rto-tests']}
      />
    ),
  },
  {
    path: 'billing/*',
    element: (
      <FeatureStubPage
        title="Billing"
        packageName="WP8"
        description="Invoices, instalments, payment collection, receipts, overdue dues, and non-salary expenses."
        endpoints={['GET /api/v1/invoices', 'POST /api/v1/payments', 'GET /api/v1/dues', 'GET /api/v1/expenses']}
      />
    ),
  },
];
