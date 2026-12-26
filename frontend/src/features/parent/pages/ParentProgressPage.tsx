import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Baby } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { Select } from '@/components/ui/field';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { ProgressSummary } from '@/components/shared/ProgressSummary';
import { parentApi } from '../api';
import type { ProgressVehicleType } from '../types';
import { ChildSelectorBar, useSelectedChild } from '../useSelectedChild';

export function ParentProgressPage() {
  const { childrenQuery, children, selectedChild, selectChild } = useSelectedChild();
  const [vehicleType, setVehicleType] = useState<ProgressVehicleType>('CAR');

  const learnerId = selectedChild?.learnerId;

  const progressQuery = useQuery({
    queryKey: learnerId
      ? queryKeys.me.childProgress(learnerId, vehicleType)
      : ['me', 'children', 'none', 'progress'],
    queryFn: ({ signal }) => parentApi.getChildProgress(learnerId!, vehicleType, signal),
    enabled: Boolean(learnerId),
  });

  if (childrenQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Child Progress" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Child Progress" />
        <EmptyState
          title="No linked child with consent"
          icon={<Baby className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Child Progress"
        subtitle="Read-only skill ratings, recent lesson feedback, and mock test readiness."
        actions={
          <Select
            aria-label="Vehicle type"
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value as ProgressVehicleType)}
            className="w-32"
          >
            <option value="CAR">Car</option>
            <option value="SCOOTER">Scooter</option>
          </Select>
        }
      />

      <ChildSelectorBar
        childrenList={children}
        selectedChild={selectedChild}
        onSelect={selectChild}
      />

      {progressQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : progressQuery.isError ? (
        <ErrorState error={progressQuery.error} onRetry={() => void progressQuery.refetch()} />
      ) : progressQuery.data ? (
        <ProgressSummary
          progress={{
            ...progressQuery.data,
            lastNotes: progressQuery.data.lastNotes.map((n) => ({
              ...n,
              staffNote: undefined,
            })),
          }}
          showStaffNotes={false}
        />
      ) : (
        <EmptyState title="No progress recorded yet" />
      )}
    </div>
  );
}
