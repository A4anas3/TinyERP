import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, IndianRupee, Plus, XCircle } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/context/ToastContext';
import { formatDateOnly, formatIstDateTime, todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerSubNav } from '../components/OwnerSubNav';
import { PageSizeBar } from '../components/PageSizeBar';
import { useDebounce } from '../hooks/useDebounce';
import type { InstructorSummaryResponse } from '../types';

function RatesContent() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [selected, setSelected] = useState<InstructorSummaryResponse | null>(null);
  const [hourlyRate, setHourlyRate] = useState('');
  const [fromDate, setFromDate] = useState(todayIst());

  const debSearch = useDebounce(search, 300);

  const instructorsQuery = useQuery({
    queryKey: queryKeys.instructors.list({ q: debSearch, active: activeFilter, page, size }),
    queryFn: ({ signal }) =>
      ownerApi.listInstructors(
        {
          q: debSearch || undefined,
          active: activeFilter === '' ? undefined : activeFilter === 'true',
          page,
          size,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  });

  const ratesQuery = useQuery({
    queryKey: queryKeys.instructors.rates(selected?.id ?? ''),
    queryFn: ({ signal }) => ownerApi.listInstructorRates(selected!.id, signal),
    enabled: Boolean(selected),
  });

  const setRateMut = useMutation({
    mutationFn: () =>
      ownerApi.setInstructorRate(selected!.id, {
        hourlyRate: Number(hourlyRate),
        fromDate,
      }),
    onSuccess: () => {
      pushToast({ title: `Hourly rate updated for ${selected!.fullName}`, tone: 'success' });
      setHourlyRate('');
      void qc.invalidateQueries({ queryKey: queryKeys.instructors.rates(selected!.id) });
      void qc.invalidateQueries({ queryKey: ['instructors', 'list'] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not set rate',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const columns: DataTableColumn<InstructorSummaryResponse>[] = [
    { key: 'code', header: 'Code', render: (i) => <span className="font-mono text-xs font-semibold">{i.code}</span> },
    {
      key: 'name',
      header: 'Instructor',
      render: (i) => (
        <div>
          <p className="font-semibold text-black">{i.fullName}</p>
          <p className="text-xs text-slate-600">{i.email ?? i.phone}</p>
        </div>
      ),
    },
    {
      key: 'teaches',
      header: 'Capabilities',
      render: (i) => (
        <div className="flex flex-wrap gap-1">
          {i.canTeachCar && <Badge tone="info">Car</Badge>}
          {i.canTeachScooter && <Badge tone="info">Scooter</Badge>}
        </div>
      ),
    },
    {
      key: 'hasRate',
      header: 'Rate Set',
      render: (i) =>
        i.hasRate ? (
          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Configured</Badge>
        ) : (
          <Badge tone="warning" icon={<XCircle className="h-3 w-3" />}>Missing</Badge>
        ),
    },
    {
      key: 'active',
      header: 'Status',
      render: (i) => (i.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (i) => (
        <Button size="sm" variant="primary" onClick={() => setSelected(i)}>
          <IndianRupee className="h-3.5 w-3.5" />
          Manage Rates
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <OwnerSubNav />

      <ModuleHeader
        title="Instructor Hourly Rates (OWNER Only)"
        subtitle="Confidential pay rate history and effective-date changes. Rate changes never rewrite past closed lessons."
        count={instructorsQuery.data?.totalItems}
        countLabel="instructors"
      />

      <FilterBar
        search={search}
        onSearchChange={(q) => {
          setSearch(q);
          setPage(0);
        }}
        searchPlaceholder="Search instructor name, code, email…"
      >
        <Select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(0);
          }}
          aria-label="Instructor status"
          className="w-auto min-w-32"
        >
          <option value="">All statuses</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </Select>
      </FilterBar>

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
          hasFilters={Boolean(search || activeFilter)}
          onClearFilters={() => {
            setSearch('');
            setActiveFilter('');
            setPage(0);
          }}
          pageInfo={instructorsQuery.data}
          onPageChange={setPage}
        />
      )}

      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          title={selected ? `Pay Rate History · ${selected.fullName}` : 'Pay Rates'}
          description="Only OWNER can view or update hourly rates. STAFF see only the hasRate flag."
          size="lg"
        >
          <div className="space-y-4">
            <form
              className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3 sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                if (!hourlyRate || Number(hourlyRate) <= 0) return;
                setRateMut.mutate();
              }}
            >
              <Field label="New Hourly Rate (INR)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  placeholder="200.00"
                  required
                />
              </Field>
              <Field label="Effective From" required>
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  required
                />
              </Field>
              <Button type="submit" variant="success" loading={setRateMut.isPending}>
                <Plus className="h-3.5 w-3.5" />
                Add Rate
              </Button>
            </form>

            {ratesQuery.isLoading ? (
              <p className="text-xs text-slate-600">Loading rate history…</p>
            ) : ratesQuery.isError ? (
              <ErrorState error={ratesQuery.error} onRetry={() => void ratesQuery.refetch()} />
            ) : (ratesQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-600">No hourly rate configured yet.</p>
            ) : (
              <div className="erp-scroll overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-3 py-2 text-left font-semibold">Effective From</th>
                      <th className="px-3 py-2 text-right font-semibold">Hourly Rate</th>
                      <th className="px-3 py-2 text-left font-semibold">Recorded At (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ratesQuery.data!.map((rate) => (
                      <tr key={rate.id}>
                        <td className="px-3 py-2 font-medium">{formatDateOnly(rate.fromDate)}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums">
                          <Money value={rate.hourlyRate} /> / hr
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-700">
                          {formatIstDateTime(rate.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function InstructorRatesPage() {
  return (
    <OwnerGuard>
      <RatesContent />
    </OwnerGuard>
  );
}
