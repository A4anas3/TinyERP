import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { getRoleHomePath } from '@/permissions/permissions';
import { Button } from '@/components/ui/Button';

export function MissingSchoolRolePage() {
  const { authProfile, sessionNotice, status, recheckIdentity, logout } = useAuth();
  const navigate = useNavigate();

  const handleRecheck = async () => {
    const identity = await recheckIdentity();
    if (identity?.role) {
      navigate(getRoleHomePath(identity.role), { replace: true });
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout>
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-black">
          {status === 'identity_error' ? 'Unable to verify access' : 'School access not assigned'}
        </h1>
        <p className="mt-1.5 text-xs text-slate-700 sm:text-sm">
          {sessionNotice ||
            'Your login succeeded, but your account does not yet have a FirstGear role (OWNER, STAFF, INSTRUCTOR, LEARNER, or PARENT).'}
        </p>
        {authProfile?.email && (
          <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-black">
            Signed in as: {authProfile.email}
          </p>
        )}
        <div className="mt-5 flex w-full flex-col gap-2">
          <Button type="button" variant="primary" size="md" onClick={() => void handleRecheck()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Recheck access
          </Button>
          <Button type="button" variant="secondary" size="md" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}
