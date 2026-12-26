import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/permissions/permissions';
import { NoAccessState } from '@/components/erp/States';

export function NoAccessPage() {
  const { user } = useAuth();
  return (
    <div className="py-6">
      <NoAccessState
        title="No access"
        message="You do not have permission to open this page."
        homePath={user ? getRoleHomePath(user.role) : '/login'}
      />
    </div>
  );
}
