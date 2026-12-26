import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/permissions/permissions';
import { LoadingSkeleton } from '@/components/erp/States';

export function RoleHomeRedirect() {
  const { status, user } = useAuth();
  if (status === 'loading') {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }
  if (status === 'missing_school_role' || status === 'identity_error') {
    return <Navigate to="/account-pending" replace />;
  }
  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getRoleHomePath(user.role)} replace />;
}
