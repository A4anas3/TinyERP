import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Baby } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { parentApi } from './api';
import type { ChildSummaryResponse } from './types';

// eslint-disable-next-line react-refresh/only-export-components
export function useDebounce<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Selects only a child returned by GET /api/v1/me/children.
 * Never trusts an arbitrary URL learnerId and clears cached child data on switch.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useSelectedChild() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = searchParams.get('learnerId') ?? '';

  const childrenQuery = useQuery({
    queryKey: queryKeys.me.children(),
    queryFn: ({ signal }) => parentApi.getChildren(signal),
  });

  const children = childrenQuery.data ?? [];
  const selectedChild: ChildSummaryResponse | null =
    children.find((c) => c.learnerId === requestedId) ?? children[0] ?? null;

  const selectChild = useCallback(
    (nextLearnerId: string) => {
      const previousId = selectedChild?.learnerId;
      if (previousId && previousId !== nextLearnerId) {
        queryClient.removeQueries({ queryKey: ['me', 'children', previousId] });
        queryClient.removeQueries({ queryKey: ['billing'] });
      }
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('learnerId', nextLearnerId);
        return next;
      });
    },
    [queryClient, selectedChild?.learnerId, setSearchParams],
  );

  return {
    childrenQuery,
    children,
    selectedChild,
    selectChild,
    revokedUrlChild:
      Boolean(requestedId) &&
      !childrenQuery.isLoading &&
      !children.some((c) => c.learnerId === requestedId),
  };
}

export function ChildSelectorBar({
  childrenList,
  selectedChild,
  onSelect,
}: {
  childrenList: ChildSummaryResponse[];
  selectedChild: ChildSummaryResponse | null;
  onSelect: (learnerId: string) => void;
}) {
  if (childrenList.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-xs">
      <div className="flex items-center gap-2">
        <Baby className="h-4 w-4 text-indigo-600" aria-hidden="true" />
        <label htmlFor="parent-child-select" className="text-xs font-semibold text-black">
          Viewing Child
        </label>
        <Select
          id="parent-child-select"
          value={selectedChild?.learnerId ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className="w-auto min-w-48"
        >
          {childrenList.map((child) => (
            <option key={child.learnerId} value={child.learnerId}>
              {child.fullName} ({child.learnerNo})
            </option>
          ))}
        </Select>
      </div>
      <Badge tone="info">Read-Only Parent View</Badge>
    </div>
  );
}
