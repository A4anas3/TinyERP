import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Baby } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/field';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { DateTime } from '@/components/erp/DateTime';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { parentApi } from '../api';
import type { ChildLessonResponse } from '../types';
import { ChildSelectorBar, useSelectedChild } from '../useSelectedChild';

export function ParentLessonsPage() {
  const { childrenQuery, children, selectedChild, selectChild } = useSelectedChild();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const learnerId = selectedChild?.learnerId;

  const lessonsQuery = useQuery({
    queryKey: ['me', 'children', learnerId ?? 'none', 'lessons', { page, pageSize }],
    queryFn: ({ signal }) =>
      parentApi.getChildLessons(
        learnerId!,
        { page, size: pageSize, sort: 'fromAt,desc' },
        signal,
      ),
    enabled: Boolean(learnerId),
  });

  if (childrenQuery.isLoading) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Child Lessons" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="space-y-4">
        <ModuleHeader title="Child Lessons" />
        <EmptyState
          title="No linked child with consent"
          icon={<Baby className="h-5 w-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  const columns: DataTableColumn<ChildLessonResponse>[] = [
    {
      key: 'lessonNo',
      header: 'Lesson',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-black">{r.lessonNo}</p>
          <p className="text-[11px] text-slate-600">
            {r.kind}
            {r.packageLessonNo ? ` #${r.packageLessonNo}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'when',
      header: 'Date & Time (IST)',
      render: (r) => <DateTime value={r.fromAt} mode="datetime" showTz />,
    },
    {
      key: 'course',
      header: 'Course & Vehicle',
      render: (r) => (
        <div>
          <p className="font-medium text-black">{r.courseName ?? '—'}</p>
          <p className="text-[11px] text-slate-600">
            {r.vehicleType} · {r.lessonMinutes} min
          </p>
        </div>
      ),
    },
    {
      key: 'instructor',
      header: 'Instructor',
      render: (r) => r.instructorName ?? 'TBA',
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          tone={
            r.status === 'COMPLETED'
              ? 'success'
              : r.status === 'BOOKED' || r.status === 'IN_PROGRESS'
                ? 'primary'
                : r.status === 'NEEDS_REASSIGNMENT'
                  ? 'warning'
                  : 'danger'
          }
        >
          {r.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Child Lessons"
        count={lessonsQuery.data?.totalItems}
        subtitle="Read-only schedule of upcoming and completed lessons."
      />

      <ChildSelectorBar
        childrenList={children}
        selectedChild={selectedChild}
        onSelect={(id) => {
          setPage(0);
          selectChild(id);
        }}
      />

      <div className="flex justify-end gap-2 text-xs">
        <label htmlFor="parent-lessons-size" className="self-center text-slate-700">
          Rows per page
        </label>
        <Select
          id="parent-lessons-size"
          value={String(pageSize)}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            setPage(0);
          }}
          className="w-20"
        >
          <option value="5">5</option>
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
        </Select>
      </div>

      {lessonsQuery.isError ? (
        <ErrorState error={lessonsQuery.error} onRetry={() => void lessonsQuery.refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={lessonsQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          loading={lessonsQuery.isLoading}
          pageInfo={lessonsQuery.data}
          onPageChange={setPage}
          emptyTitle="No lessons scheduled yet"
        />
      )}
    </div>
  );
}
