import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Gauge, RefreshCw } from 'lucide-react';
import { Chart } from '@/components/erp/Chart';
import { DataTable } from '@/components/erp/DataTable';
import { FilterBar } from '@/components/erp/FilterBar';
import { KpiCard } from '@/components/erp/KpiCard';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState, LoadingSkeleton } from '@/components/erp/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { useToast } from '@/context/ToastContext';
import { todayIst } from '@/lib/datetime';
import { addMoney, formatInr, toDecimal } from '@/lib/money';
import { queryKeys } from '@/lib/queryKeys';
import { AppError } from '@/types/api';
import { ownerApi } from '../api';
import { ConfirmReasonDialog } from '../components/ConfirmReasonDialog';
import { OwnerGuard } from '../components/OwnerGuard';
import { OwnerBackLink } from '../components/OwnerBackLink';
import { PageSizeBar } from '../components/PageSizeBar';
import { getMonthValue } from '../config/reportsConfig';
import { useDebounce } from '../hooks/useDebounce';

function FleetActionsContent({ vehicleId }) {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState(vehicleId ? 'actions' : 'costs');
  const [month, setMonth] = useState(getMonthValue(todayIst()));
  const debMonth = useDebounce(month, 300);

  // Vehicle list state for owner-only actions
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sortBy, setSortBy] = useState('code');
  const [sortDir, setSortDir] = useState('asc');

  const debSearch = useDebounce(search, 300);

  const [odoTarget, setOdoTarget] = useState(null);
  const [newOdo, setNewOdo] = useState('');
  const [retireTarget, setRetireTarget] = useState(null);

  const costsQuery = useQuery({
    queryKey: queryKeys.fleet.costs(debMonth),
    queryFn: ({ signal }) => ownerApi.getFleetCosts(debMonth || undefined, signal),
    enabled: activeTab === 'costs',
    placeholderData: (prev) => prev,
  });

  const vehicleQuery = useQuery({
    queryKey: queryKeys.fleet.vehicleDetail(vehicleId),
    queryFn: ({ signal }) => ownerApi.getVehicleDetail(vehicleId, signal),
    enabled: Boolean(vehicleId) && activeTab === 'actions',
  });

  const vehiclesQuery = useQuery({
    queryKey: queryKeys.fleet.vehicles({
      search: debSearch,
      vehicleType: typeFilter,
      status: statusFilter,
      page,
      size,
      sortBy,
      sortDir,
    }),
    queryFn: ({ signal }) =>
      ownerApi.listVehicles(
        {
          search: debSearch || undefined,
          vehicleType: (typeFilter || undefined),
          status: statusFilter || undefined,
          page,
          size,
          sortBy,
          sortDir,
        },
        signal,
      ),
    enabled: !vehicleId && activeTab === 'actions',
    placeholderData: (prev) => prev,
  });

  function refreshVehicle(updated) {
    qc.setQueryData(queryKeys.fleet.vehicleDetail(updated.id), updated);
    void qc.invalidateQueries({ queryKey: ['fleet', 'vehicles'] });
    void qc.invalidateQueries({ queryKey: ['fleet', 'costs'] });
    void qc.invalidateQueries({ queryKey: queryKeys.fleet.dashboard() });
    void qc.invalidateQueries({ queryKey: queryKeys.fleet.options() });
  }

  const odoMut = useMutation({
    mutationFn: ({ id, reason, version }) =>
      ownerApi.correctOdometer(id, {
        odometerKm: Number(newOdo),
        reason,
        version,
      }),
    onSuccess: (updated) => {
      pushToast({
        title: `Odometer corrected for ${updated.code} (${updated.odometerKm} km)`,
        tone: 'success',
      });
      setOdoTarget(null);
      refreshVehicle(updated);
    },
    onError: (err) => {
      pushToast({
        title: 'Odometer correction failed',
        description: err instanceof AppError ? err.message : 'Request failed.',
        tone: 'error',
      });
    },
  });

  const retireMut = useMutation({
    mutationFn: ({ id, reason, version }) =>
      ownerApi.retireVehicle(id, { reason: reason || undefined, version }),
    onSuccess: (updated) => {
      pushToast({ title: `Vehicle ${updated.code} retired`, tone: 'success' });
      setRetireTarget(null);
      refreshVehicle(updated);
    },
    onError: (err) => {
      pushToast({
        title: 'Could not retire vehicle',
        description: err instanceof AppError ? err.message : 'Check open breakdowns, services, or future lessons.',
        tone: 'error',
      });
    },
  });

  const costRows = useMemo(() => costsQuery.data ?? [], [costsQuery.data]);
  const breakdownRanking = costRows.filter(row => row.breakdownCount > 0)
    .sort((a, b) => b.breakdownCount - a.breakdownCount || b.downtimeMinutes - a.downtimeMinutes);
  const costTotals = useMemo(() => {
    let total = '0';
    let fuel = '0';
    let service = '0';
    let breakdowns = 0;
    for (const r of costRows) {
      total = addMoney(total, r.totalCost);
      fuel = addMoney(fuel, r.fuelCost);
      service = addMoney(service, r.serviceCost);
      breakdowns += r.breakdownCount;
    }
    return { total, fuel, service, breakdowns };
  }, [costRows]);

  const costColumns = [
    { key: 'code', header: 'Vehicle', render: (r) => <span className="font-mono text-xs font-semibold">{r.vehicleCode}</span> },
    { key: 'type', header: 'Type', render: (r) => <Badge tone="neutral">{r.vehicleType}</Badge> },
    { key: 'fuel', header: 'Fuel', align: 'right', render: (r) => <Money value={r.fuelCost} /> },
    { key: 'service', header: 'Service', align: 'right', render: (r) => <Money value={r.serviceCost} /> },
    { key: 'paper', header: 'Papers', align: 'right', render: (r) => <Money value={r.paperCost} /> },
    { key: 'fine', header: 'Fines', align: 'right', render: (r) => <Money value={r.fineCost} /> },
    { key: 'total', header: 'Total Cost', align: 'right', render: (r) => <Money value={r.totalCost} className="font-bold" /> },
    { key: 'km', header: 'Km Run', align: 'right', render: (r) => r.kmRun.toLocaleString('en-IN') },
    { key: 'lessons', header: 'Lessons', align: 'right', render: (r) => r.lessonsCount },
    {
      key: 'breakdowns',
      header: 'Breakdowns',
      align: 'right',
      render: (r) =>
        r.breakdownCount > 0 ? (
          <Badge tone="danger">{r.breakdownCount} ({r.downtimeMinutes}m)</Badge>
        ) : (
          '0'
        ),
    },
  ];

  const renderVehicleActions = (v) =>
    v.status === 'RETIRED' ? (
      <span className="text-xs text-slate-500">Retired</span>
    ) : (
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setOdoTarget(v);
            setNewOdo(String(v.odometerKm));
          }}
        >
          <Gauge className="h-3.5 w-3.5" />
          Correct Km
        </Button>
        <Button size="sm" variant="danger" onClick={() => setRetireTarget(v)}>
          <Ban className="h-3.5 w-3.5" />
          Retire
        </Button>
      </div>
    );

  const vehicleColumns = [
    { key: 'code', header: 'Code', sortField: 'code', render: (v) => <span className="font-mono text-xs font-semibold">{v.code}</span> },
    { key: 'reg', header: 'Registration', sortField: 'registrationNo', render: (v) => v.registrationNo },
    { key: 'type', header: 'Type', sortField: 'vehicleType', render: (v) => <Badge tone="neutral">{v.vehicleType}</Badge> },
    { key: 'odometerKm', header: 'Odometer', sortField: 'odometerKm', align: 'right', render: (v) => `${v.odometerKm.toLocaleString('en-IN')} km` },
    { key: 'breakdowns', header: 'Breakdowns', sortField: 'breakdownCount', align: 'right', render: (v) => v.breakdownCount },
    {
      key: 'status',
      header: 'Status',
      sortField: 'status',
      render: (v) => (
        <Badge tone={v.status === 'ACTIVE' ? 'success' : v.status === 'RETIRED' ? 'neutral' : 'warning'}>
          {v.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'OWNER Actions',
      render: renderVehicleActions,
    },
  ];

  return (
    <div className="space-y-3">
      {vehicleId ? (
        <OwnerBackLink to={`/staff/vehicles/${vehicleId}`}>Back to vehicle</OwnerBackLink>
      ) : (
        <OwnerBackLink to="/staff/vehicles">Back to Vehicles</OwnerBackLink>
      )}

      <ModuleHeader
        title={vehicleId ? 'Owner Actions' : 'Fleet Costs & Owner Actions'}
        subtitle={vehicleId ? undefined : 'Monthly per-vehicle running costs (OWNER only) plus odometer corrections and vehicle retirement.'}
      />

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(id) => setActiveTab(id === 'actions' ? 'actions' : 'costs')}
          items={[
            { id: 'costs', label: vehicleId ? 'Fleet costs' : 'Monthly Running Costs' },
            { id: 'actions', label: 'Odometer & Retire' },
          ]}
        />

        <div className="p-3 sm:p-4">
          {activeTab === 'costs' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-black">
                  Month
                  <Input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-auto"
                  />
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void costsQuery.refetch()}
                  disabled={costsQuery.isFetching}
                >
                  <RefreshCw className={costsQuery.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                  Refresh
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard label="Total Fleet Cost" value={<Money value={costTotals.total} />} tone="warning" />
                <KpiCard label="Fuel Cost" value={<Money value={costTotals.fuel} />} />
                <KpiCard label="Service Cost" value={<Money value={costTotals.service} />} />
                <KpiCard
                  label="Breakdowns"
                  value={costTotals.breakdowns}
                  tone={costTotals.breakdowns > 0 ? 'danger' : 'success'}
                />
              </div>

              {breakdownRanking.length > 0 && !costsQuery.isPlaceholderData && (
                <section className="rounded-lg border bg-white p-4">
                  <h3 className="font-semibold">Breakdowns by vehicle / {debMonth}</h3>
                  <ol className="mt-2 divide-y text-sm">
                    {breakdownRanking.map((row, index) => (
                      <li key={row.vehicleCode} className="flex flex-wrap justify-between gap-2 py-2">
                        <strong>{index + 1}. {row.vehicleCode}</strong>
                        <span>{row.breakdownCount} breakdowns / {row.downtimeMinutes} min downtime</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {costRows.length > 0 && (
                <Chart
                  title="Cost by Vehicle"
                  valueHeader="Total Cost"
                  data={costRows.map((r) => ({
                    key: r.vehicleId,
                    label: r.vehicleCode,
                    value: toDecimal(r.totalCost).toNumber(),
                    displayValue: formatInr(r.totalCost),
                    color: '#d97706',
                  }))}
                />
              )}

              {costsQuery.isError ? (
                <ErrorState error={costsQuery.error} onRetry={() => void costsQuery.refetch()} />
              ) : (
                <DataTable
                  columns={costColumns}
                  data={costRows}
                  rowKey={(r) => r.id}
                  loading={costsQuery.isLoading}
                  emptyTitle="No vehicle costs recorded for this month"
                />
              )}
            </div>
          ) : vehicleId ? (
            vehicleQuery.isError ? (
              <ErrorState error={vehicleQuery.error} onRetry={() => void vehicleQuery.refetch()} />
            ) : !vehicleQuery.data ? (
              <LoadingSkeleton rows={2} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-semibold">{vehicleQuery.data.code} · {vehicleQuery.data.registrationNo}</h2>
                  <p className="text-sm text-muted-foreground">
                    Odometer · {vehicleQuery.data.odometerKm.toLocaleString('en-IN')} km
                  </p>
                </div>
                {renderVehicleActions(vehicleQuery.data)}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <FilterBar
                search={search}
                onSearchChange={(q) => {
                  setSearch(q);
                  setPage(0);
                }}
                searchPlaceholder="Search vehicle code or registration…"
              >
                <Select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(0);
                  }}
                  aria-label="Vehicle type"
                  className="w-auto min-w-32"
                >
                  <option value="">All types</option>
                  <option value="CAR">CAR</option>
                  <option value="SCOOTER">SCOOTER</option>
                </Select>
                <Select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(0);
                  }}
                  aria-label="Vehicle status"
                  className="w-auto min-w-32"
                >
                  <option value="">All statuses</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="RETIRED">RETIRED</option>
                </Select>
              </FilterBar>

              <PageSizeBar
                pageSize={size}
                onPageSizeChange={(sz) => {
                  setSize(sz);
                  setPage(0);
                }}
                totalItems={vehiclesQuery.data?.totalItems}
                isFetching={vehiclesQuery.isFetching}
                onRefresh={() => void vehiclesQuery.refetch()}
              />

              {vehiclesQuery.isError ? (
                <ErrorState error={vehiclesQuery.error} onRetry={() => void vehiclesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={vehicleColumns}
                  data={vehiclesQuery.data?.items ?? []}
                  rowKey={(v) => v.id}
                  loading={vehiclesQuery.isLoading}
                  hasFilters={Boolean(search || typeFilter || statusFilter)}
                  onClearFilters={() => {
                    setSearch('');
                    setTypeFilter('');
                    setStatusFilter('');
                    setPage(0);
                  }}
                  sortField={sortBy}
                  sortDir={sortDir}
                  onSortChange={(field, dir) => {
                    setSortBy(field);
                    setSortDir(dir);
                    setPage(0);
                  }}
                  pageInfo={vehiclesQuery.data}
                  onPageChange={setPage}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Correct Odometer Dialog */}
      <ConfirmReasonDialog
        open={Boolean(odoTarget)}
        onOpenChange={(open) => {
          if (!open) setOdoTarget(null);
        }}
        title={`Correct Odometer · ${odoTarget?.code ?? ''}`}
        description={`Current reading: ${odoTarget?.odometerKm.toLocaleString('en-IN') ?? 0} km. Only OWNER can lower or overwrite odometer values.`}
        reasonRequired
        reasonPlaceholder="e.g. Typo entered during fuel entry"
        confirmLabel="Save Correction"
        confirmDisabled={!newOdo || !Number.isInteger(Number(newOdo)) || Number(newOdo) < 0}
        dismissLabel="Cancel"
        tone="warning"
        loading={odoMut.isPending}
        extraFields={
          <Field label="Corrected Odometer (km)" htmlFor="corrected-odometer" required>
            <Input
              id="corrected-odometer"
              type="number"
              min="0"
              value={newOdo}
              onChange={(e) => setNewOdo(e.target.value)}
              required
            />
          </Field>
        }
        onConfirm={(reason) =>
          odoMut.mutate({ id: odoTarget.id, reason, version: odoTarget.version })
        }
      />

      {/* Retire Vehicle Dialog */}
      <ConfirmReasonDialog
        open={Boolean(retireTarget)}
        onOpenChange={(open) => {
          if (!open) setRetireTarget(null);
        }}
        title={`Retire vehicle ${retireTarget?.code ?? ''}?`}
        description="Removes this vehicle permanently from scheduling and bookable options."
        consequences="The server will reject retirement with 409 if the vehicle has an open breakdown, an active garage service, or any future scheduled lesson."
        reasonLabel="Retirement Reason"
        confirmLabel="Retire Vehicle"
        dismissLabel="Keep Active"
        tone="danger"
        loading={retireMut.isPending}
        onConfirm={(reason) =>
          retireMut.mutate({ id: retireTarget.id, reason, version: retireTarget.version })
        }
      />
    </div>
  );
}

export function OwnerFleetActionsPage() {
  const { vehicleId } = useParams();
  return (
    <OwnerGuard>
      <FleetActionsContent key={vehicleId} vehicleId={vehicleId} />
    </OwnerGuard>
  );
}
