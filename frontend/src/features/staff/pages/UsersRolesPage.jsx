import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { UserRoleManager } from '@/features/owner/components/UserRoleManager';

export function UsersRolesPage() {
  return (
    <>
      <ModuleHeader title="User Management" compact />
      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-xs">
        <UserRoleManager />
      </div>
    </>
  );
}
