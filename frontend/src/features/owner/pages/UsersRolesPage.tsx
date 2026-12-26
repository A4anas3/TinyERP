import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Info, Minus, ShieldCheck } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/Badge';
import { queryKeys } from '@/lib/queryKeys';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import { useDebounce } from '../hooks/useDebounce';
import type { InstructorSummaryResponse } from '../types';

const ROLE_MATRIX: Array<{
  area: string;
  OWNER: boolean;
  STAFF: boolean;
  INSTRUCTOR: boolean;
  LEARNER: boolean;
  PARENT: boolean;
}> = [
  { area: 'Business Dashboard & KPIs', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Today Queue & Enquiries', OWNER: true, STAFF: true, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Learners & Verification', OWNER: true, STAFF: true, INSTRUCTOR: false, LEARNER: true, PARENT: true },
  { area: 'Courses (Manage Prices)', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Scheduling & Operator Calls', OWNER: true, STAFF: true, INSTRUCTOR: true, LEARNER: true, PARENT: true },
  { area: 'Instructor Rates & Payroll', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Vehicles Costs / Retire / Km Fix', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Training Skills Catalogue', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Invoice Cancel / Refunds / Settle', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'SALARY Expenses', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'Reports, Exports & Shares', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
  { area: 'School Settings', OWNER: true, STAFF: false, INSTRUCTOR: false, LEARNER: false, PARENT: false },
];

function CellMark({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700" aria-label="Allowed">
      <Check className="h-3.5 w-3.5" />
    </span>
  ) : (
    <span className="inline-flex h-6 w-6 items-center justify-center text-slate-400" aria-label="Not allowed">
      <Minus className="h-3.5 w-3.5" />
    </span>
  );
}

function UsersRolesContent() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const debSearch = useDebounce(search, 300);

  const instructorsQuery = useQuery({
    queryKey: queryKeys.instructors.list({ q: debSearch, page, size, scope: 'roles-view' }),
    queryFn: ({ signal }) => ownerApi.listInstructors({ q: debSearch || undefined, page, size }, signal),
    placeholderData: (prev) => prev,
  });

  const columns: DataTableColumn<InstructorSummaryResponse>[] = [
    { key: 'code', header: 'Code', render: (i) => <span className="font-mono text-xs font-semibold">{i.code}</span> },
    { key: 'name', header: 'Full Name', render: (i) => <span className="font-semibold text-black">{i.fullName}</span> },
    { key: 'email', header: 'Login Email', render: (i) => i.email ?? <Badge tone="warning">No email linked</Badge> },
    { key: 'phone', header: 'Phone', render: (i) => i.phone },
    { key: 'role', header: 'School Role', render: () => <Badge tone="info">INSTRUCTOR</Badge> },
    {
      key: 'active',
      header: 'Status',
      render: (i) => (i.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>),
    },
  ];

  return (
    <div className="space-y-4">
      <OwnerSubNav />

      <ModuleHeader
        title="Roles & Access Overview"
        subtitle="Driving school role matrix across OWNER, STAFF, INSTRUCTOR, LEARNER, and PARENT."
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-sky-300 bg-sky-50 p-3 text-xs text-sky-950">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <div>
          <p className="font-semibold">Separate auth-service administration</p>
          <p className="mt-0.5">
            School <code>OWNER</code> does <strong>not</strong> grant <code>auth-service</code> <code>ADMIN</code> privileges.
            Creating auth accounts, granting roles, deactivating logins, or hard-deleting users must be done with an{' '}
            <code>ADMIN</code> token against <code>auth-service</code> (<code>/admin/users/**</code>).
          </p>
        </div>
      </div>

      {/* Role Matrix */}
      <section className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-black">FirstGear Permission Matrix</h2>
        </div>
        <div className="erp-scroll overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-3 py-2 font-semibold text-black">Module / Capability</th>
                <th className="px-3 py-2 text-center font-semibold text-indigo-800">OWNER</th>
                <th className="px-3 py-2 text-center font-semibold text-black">STAFF</th>
                <th className="px-3 py-2 text-center font-semibold text-black">INSTRUCTOR</th>
                <th className="px-3 py-2 text-center font-semibold text-black">LEARNER</th>
                <th className="px-3 py-2 text-center font-semibold text-black">PARENT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_MATRIX.map((row) => (
                <tr key={row.area}>
                  <td className="px-3 py-2 font-medium text-black">{row.area}</td>
                  <td className="px-3 py-2 text-center"><CellMark allowed={row.OWNER} /></td>
                  <td className="px-3 py-2 text-center"><CellMark allowed={row.STAFF} /></td>
                  <td className="px-3 py-2 text-center"><CellMark allowed={row.INSTRUCTOR} /></td>
                  <td className="px-3 py-2 text-center"><CellMark allowed={row.LEARNER} /></td>
                  <td className="px-3 py-2 text-center"><CellMark allowed={row.PARENT} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Instructor directory */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold text-black">School Instructor Accounts</h2>
        <FilterBar
          search={search}
          onSearchChange={(q) => {
            setSearch(q);
            setPage(0);
          }}
          searchPlaceholder="Search instructor name, code, or email…"
        />
        <PageSizeBar
          pageSize={size}
          onPageSizeChange={(sz) => {
            setSize(sz);
            setPage(0);
          }}
          totalItems={instructorsQuery.data?.totalItems}
          isFetching={instructorsQuery.isFetching}
          onRefresh={() => void instructorsQuery.refetch()}
        />
        {instructorsQuery.isError ? (
          <ErrorState error={instructorsQuery.error} onRetry={() => void instructorsQuery.refetch()} />
        ) : (
          <DataTable
            columns={columns}
            data={instructorsQuery.data?.items ?? []}
            rowKey={(i) => i.id}
            loading={instructorsQuery.isLoading}
            pageInfo={instructorsQuery.data}
            onPageChange={setPage}
          />
        )}
      </section>
    </div>
  );
}

export function UsersRolesPage() {
  return (
    <OwnerGuard>
      <UsersRolesContent />
    </OwnerGuard>
  );
}
