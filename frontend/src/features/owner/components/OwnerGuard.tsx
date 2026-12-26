import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { NoAccessState } from '@/components/erp/States';

/**
 * Defense-in-depth OWNER check for all WP9 pages.
 * Ensures unauthorized roles cannot trigger owner API queries or see owner controls.
 */
export function OwnerGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user || user.role !== 'OWNER') {
    return (
      <NoAccessState
        title="Owner access required"
        message="This section is restricted to the school OWNER role."
        homePath="/"
      />
    );
  }
  return <>{children}</>;
}
