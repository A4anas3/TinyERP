import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath, hasRole } from '@/permissions/permissions';
import type { AppRole } from '@/types/auth';
import { LoadingSkeleton, NoAccessState } from '@/components/erp/States';

export interface ProtectedRouteProps {
  allowedRoles?: readonly AppRole[];
  children?: ReactNode;
}

/**
 * Enforces authentication, verified school identity, and role access policy before mounting routes.
 */
export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (status === 'missing_school_role' || status === 'identity_error') {
    return <Navigate to="/account-pending" replace state={{ from: location }} />;
  }

  if (status === 'anonymous' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (allowedRoles && !hasRole(user, allowedRoles)) {
    return (
      <NoAccessState
        title="No access"
        message={`This page requires ${allowedRoles.join(' or ')} access. You are signed in as ${user.role}.`}
        homePath={getRoleHomePath(user.role)}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
