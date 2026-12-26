import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { UserRoleManager } from '@/features/owner/components/UserRoleManager';

export function UsersRolesPage() {
  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Roles & Access"
        subtitle="Verify new logins, filter pending signups, and assign school roles."
      />
      <UserRoleManager />
    </div>
  );
}
