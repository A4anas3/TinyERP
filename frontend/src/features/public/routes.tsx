import type { RouteObject } from 'react-router-dom';
import { EnrolmentSigningPage } from './pages/EnrolmentSigningPage';
import { PublicEnquiryPage } from './pages/PublicEnquiryPage';
import { SharedReportPage } from './pages/SharedReportPage';

/**
 * WP10 (public pages) route table.
 * Mounted inside PublicLayout with NO authentication or private shell.
 */
export const publicRoutes: RouteObject[] = [
  {
    path: 'enrolment-forms/:token',
    element: <EnrolmentSigningPage />,
  },
  {
    path: 'shared-reports/:token',
    element: <SharedReportPage />,
  },
  {
    path: 'enquiry',
    element: <PublicEnquiryPage />,
  },
];
