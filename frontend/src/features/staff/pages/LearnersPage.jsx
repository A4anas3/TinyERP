import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import {
  DataTable,
  DateTime,
  ErrorState,
  FilterBar,
  ModuleHeader,
  Money,
  StaleBanner,
} from '@/components/erp';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { DetailToggle, ListSummary, PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { enumLabel } from '../utils';

const LICENCE_STAGES = [
  'DOCS_PENDING',
  'DOCS_COLLECTED',
  'LL_APPLIED',
  'LL_TEST_BOOKED',
  'LL_ISSUED',
  'DL_TEST_BOOKED',
  'PASSED',
  'DL_ISSUED',
  'RETEST_NEEDED',
  'LL_EXPIRED',
  'CLOSED',
];

export function LearnersPage() {
  const navigate = useNavigate();
  const list = useListParams('learners', { size: 10, sortField: 'createdAt', sortDir: 'desc' });
  const detailed = list.getParam('details') === 'all';
  const detailToggle = <DetailToggle expanded={detailed} onChange={show => list.updateParams({ details: show ? 'all' : null })} />;
  const statusFilter = list.getParam('status');
  const licenceStageFilter = list.getParam('licenceStage');
  const [groupBy, setGroupBy] = useState('');

  const debouncedQ = useDebounce(list.q, 300);

  const queryParams = useMemo(
    () => ({
      status: statusFilter || undefined,
      licenceStage: licenceStageFilter || undefined,
      q: debouncedQ || undefined,
      page: list.page,
      size: list.size,
      sort: list.sortParam,
    }),
    [statusFilter, licenceStageFilter, debouncedQ, list.page, list.size, list.sortParam],
  );

  const learnersQuery = useQuery({
    queryKey: queryKeys.learners.list(queryParams),
    queryFn: ({ signal }) => staffApi.listLearners(queryParams, signal),
    placeholderData: (prev) => prev,
  });

  const chips = [];
  if (statusFilter) {
    chips.push({
      key: 'status',
      label: 'Status',
      value: enumLabel(statusFilter),
      onRemove: () => list.updateParams({ status: null }, true),
    });
  }
  if (licenceStageFilter) {
    chips.push({
      key: 'licenceStage',
      label: 'Licence',
      value: enumLabel(licenceStageFilter),
      onRemove: () => list.updateParams({ licenceStage: null }, true),
    });
  }

  const columns = [
    {
      key: 'learnerNo',
      header: 'Learner #',
      sortField: 'learnerNo',
      render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.learnerNo}</span>,
    },
    {
      key: 'fullName',
      header: 'Name',
      sortField: 'fullName',
      render: (r) => (
        <div>
          <p className="font-semibold text-black">{r.fullName}</p>
          <p className="text-xs text-slate-600">{r.phone}</p>
          {detailed && !r.canLogin && (
            <Badge tone="warning" icon={<AlertCircle className="h-3 w-3" />} className="mt-0.5">
              No login email
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      className: 'max-w-52 whitespace-normal',
      render: (r) => r.currentCourseName || 'Not enrolled',
    },
    {
      key: 'lessons',
      header: 'Lessons',
      align: 'center',
      render: (r) =>
        r.lessonsTotal != null ? (
          <span className="tabular-nums text-xs font-medium">
            {detailed ? <>{r.lessonsUsed ?? 0}/{r.lessonsTotal} ({r.lessonsRemaining ?? 0} left)</> : <>{r.lessonsRemaining ?? 0} left</>}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'documentsComplete',
      header: 'Docs',
      render: (r) =>
        r.documentsComplete ? (
          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
            Complete
          </Badge>
        ) : (
          <Badge tone="warning">Pending</Badge>
        ),
    },
    {
      key: 'licenceStage',
      header: 'Licence Stage',
      sortField: 'licenceStage',
      render: (r) => <StatusBadge status={r.licenceStage} />,
    },
    {
      key: 'llExpiresOn',
      header: 'LL Expiry',
      sortField: 'llExpiresOn',
      render: (r) => <DateTime value={r.llExpiresOn} mode="dateOnly" />,
    },
    {
      key: 'feeDue',
      header: 'Fee Due',
      sortField: 'feeDue',
      align: 'right',
      render: (r) => (
        <Money
          value={r.feeDue ?? 0}
          className={Number(r.feeDue ?? 0) > 0 ? 'font-semibold text-rose-700' : 'text-emerald-700'}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortField: 'status',
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <div>
      <ModuleHeader compact
        title="Learners"
        count={learnersQuery.data?.totalItems}
        actions={
          <Button asChild variant="secondary" size="sm">
            <Link to="/staff/enquiries">Convert from Enquiries</Link>
          </Button>
        }
      />

      {learnersQuery.isError && learnersQuery.data && (
        <div className="mb-3">
          <StaleBanner onRefresh={() => void learnersQuery.refetch()} refreshing={learnersQuery.isFetching} />
        </div>
      )}

      <FilterBar compact
        search={list.q}
        onSearchChange={list.setQuery}
        searchPlaceholder="Search learner name, phone, email, #"
        chips={chips}
        onClearAll={() => list.updateParams({ status: null, licenceStage: null, q: null }, true)}
        groupByOptions={[
          { value: 'status', label: 'Status' },
          { value: 'licenceStage', label: 'Licence Stage' },
        ]}
        groupBy={groupBy}
        onGroupByChange={setGroupBy}
        localGroupingNote
      >
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => list.updateParams({ status: e.target.value || null }, true)}
          className="w-auto min-w-32"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
          <option value="DROPPED">Dropped</option>
        </Select>
        <Select
          aria-label="Filter by licence stage"
          value={licenceStageFilter}
          onChange={(e) => list.updateParams({ licenceStage: e.target.value || null }, true)}
          className="w-auto min-w-40"
        >
          <option value="">All licence stages</option>
          {LICENCE_STAGES.map((st) => (
            <option key={st} value={st}>
              {enumLabel(st)}
            </option>
          ))}
        </Select>
        {detailToggle}
        <PageSizeSelector size={list.size} onChange={list.setSize} />
      </FilterBar>

      {learnersQuery.isError && !learnersQuery.data ? (
        <ErrorState error={learnersQuery.error} onRetry={() => void learnersQuery.refetch()} />
      ) : (
        <DataTable
          compact
          columns={detailed ? columns : columns.filter(col => ['fullName', 'course', 'lessons', 'feeDue', 'status'].includes(col.key))}
          mobileCardRender={detailed ? undefined : r => (
            <ListSummary title={r.fullName} subtitle={r.phone} status={r.status}>
              <span className="w-full">{r.currentCourseName || 'Not enrolled'}</span>
              {r.lessonsTotal != null && <span>{r.lessonsRemaining ?? 0} lessons left</span>}
              <span>Due <Money value={r.feeDue ?? 0} className={Number(r.feeDue) > 0 ? 'font-semibold text-rose-700' : ''} /></span>
            </ListSummary>
          )}
          data={learnersQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          loading={learnersQuery.isLoading || learnersQuery.isFetching}
          hasFilters={Boolean(statusFilter || licenceStageFilter || list.q)}
          onClearFilters={() => list.updateParams({ status: null, licenceStage: null, q: null }, true)}
          onRowClick={(r) => navigate(`/staff/learners/${r.id}`)}
          sortField={list.sortField}
          sortDir={list.sortDir}
          onSortChange={list.setSort}
          pageInfo={learnersQuery.data}
          onPageChange={list.setPage}
          groupBy={
            groupBy
              ? (row) => String((row)[groupBy] ?? 'Unspecified')
              : undefined
          }
          groupByLabel="This page"
        />
      )}
    </div>
  );
}
