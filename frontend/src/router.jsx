import { createBrowserRouter } from 'react-router-dom';
import { AppShell } from '@/layouts/AppShell';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleHomeRedirect } from '@/routes/RoleHomeRedirect';
import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { VerifyEmailPage } from '@/features/auth/VerifyEmailPage';
import { ResendVerificationPage } from '@/features/auth/ResendVerificationPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { MissingSchoolRolePage } from '@/features/auth/MissingSchoolRolePage';
import { NoAccessPage } from '@/features/auth/NoAccessPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { staffRoutes } from '@/features/staff/routes';
import { ownerRoutes } from '@/features/owner/routes';
import { learnerRoutes } from '@/features/learner/routes';
import { parentRoutes } from '@/features/parent/routes';
import { instructorRoutes } from '@/features/instructor/routes';
import { publicRoutes } from '@/features/public/routes';

export const router = createBrowserRouter([
  // Public authentication pages (outside ERP shell)
  { path: '/login', element: <LoginPage /> },
  { path: '/signup', element: <SignupPage /> },
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/resend-verification', element: <ResendVerificationPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/account-pending', element: <MissingSchoolRolePage /> },

  // Public token pages (no auth, no private shell)
  {
    element: <PublicLayout />,
    children: publicRoutes,
  },

  // Authenticated Odoo-style ERP shell
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <RoleHomeRedirect /> },
      { path: 'no-access', element: <NoAccessPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      {
        path: 'staff',
        element: <ProtectedRoute allowedRoles={['OWNER', 'STAFF']} />,
        children: staffRoutes,
      },
      {
        path: 'owner',
        element: <ProtectedRoute allowedRoles={['OWNER']} />,
        children: ownerRoutes,
      },
      {
        path: 'learner',
        element: <ProtectedRoute allowedRoles={['LEARNER']} />,
        children: learnerRoutes,
      },
      {
        path: 'parent',
        element: <ProtectedRoute allowedRoles={['PARENT']} />,
        children: parentRoutes,
      },
      {
        path: 'instructor',
        element: <ProtectedRoute allowedRoles={['INSTRUCTOR']} />,
        children: instructorRoutes,
      },
    ],
  },

  // Fallback
  { path: '*', element: <RoleHomeRedirect /> },
]);
