import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, RefreshCw } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import {
  DataTable,
  DateTime,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingSkeleton,
  ModuleHeader,
  Money,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { staffApi } from '../api';
import { useDebounce, useListParams } from '../hooks/useDebounce';
import { DetailToggle, ListSummary, PageSizeSelector, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription } from '../utils';

const BREAKDOWN_STATUSES = ['REPORTED', 'ACKNOWLEDGED', 'IN_REPAIR', 'RESOLVED'];

function BreakdownLessons({ item }) {
  return (
    <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground tabular-nums sm:block">
      <p className="whitespace-nowrap">{item.lessonsAffected ?? 0} affected · {item.lessonsMoved ?? 0} moved</p>
      <p className={item.lessonsPending ? 'font-semibold text-rose-700' : undefined}>
        {item.lessonsPending ?? 0} pending
      </p>
    </div>
  );
}

export function VehiclesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canViewCosts = canPerformAction(user, 'viewVehicleCosts');

  const list = useListParams('vehicles', { size: 10, sortField: 'code', sortDir: 'asc' });
  const detailed = list.getParam('details') === 'all';
  const detailToggle = <DetailToggle expanded={detailed} onChange={show => list.updateParams({ details: show ? 'all' : null })} />;
  const activeTab = list.getParam('tab') || 'vehicles';
  const debouncedSearch = useDebounce(list.q, 300);

  // Register vehicle dialog
  const [addVehOpen, setAddVehOpen] = useState(false);
  const [vehCode, setVehCode] = useState('');
  const [vehReg, setVehReg] = useState('');
  const [vehType, setVehType] = useState('CAR');
  const [vehMake, setVehMake] = useState('');
  const [vehModel, setVehModel] = useState('');
  const [vehFuel, setVehFuel] = useState('PETROL');
  const [vehDualControl, setVehDualControl] = useState(true);
  const [vehOdo, setVehOdo] = useState('0');

  // Breakdown dialogs
  const [bdOpen, setBdOpen] = useState(false);
  const [bdVehicleId, setBdVehicleId] = useState('');
  const [bdProblem, setBdProblem] = useState('');
  const [blockedUntil, setBlockedUntil] = useState('');
  const [bdLocation, setBdLocation] = useState('');
  const [resolveBd, setResolveBd] = useState(null);
  const [resolveCost, setResolveCost] = useState('');
  const [resolveNote, setResolveNote] = useState('');
  const [costBd, setCostBd] = useState(null);
  const [fixCost, setFixCost] = useState('');

  // Fine dialogs
  const [fineOpen, setFineOpen] = useState(false);
  const [fineChallan, setFineChallan] = useState('');
  const [fineReg, setFineReg] = useState('');
  const [fineOffence, setFineOffence] = useState('');
  const [fineAt, setFineAt] = useState('');
  const [fineAmount, setFineAmount] = useState('');
  const [selectedFine, setSelectedFine] = useState(null);
  const [driverName, setDriverName] = useState('');
  const [driverNote, setDriverNote] = useState('');
  const [payStatus, setPayStatus] = useState('PAID');
  const [paidOn, setPaidOn] = useState(todayIst());

  const dashboardQuery = useQuery({
    queryKey: queryKeys.fleet.dashboard(),
    queryFn: ({ signal }) => staffApi.getFleetDashboard(signal),
  });

  const vehicleParams = useMemo(
    () => ({
      vehicleType: list.getParam('vehicleType') || undefined,
      status: list.getParam('status') || undefined,
      search: debouncedSearch || undefined,
      page: list.page,
      size: list.size,
      sortBy: list.sortField || 'code',
      sortDir: list.sortDir,
    }),
    [list, debouncedSearch],
  );

  const vehiclesQuery = useQuery({
    queryKey: queryKeys.fleet.vehicles(vehicleParams),
    queryFn: ({ signal }) => staffApi.listVehicles(vehicleParams, signal),
    enabled: activeTab === 'vehicles' || bdOpen,
    placeholderData: (prev) => prev,
  });

  const breakdownsQuery = useQuery({
    queryKey: queryKeys.fleet.breakdowns({ page: list.page, size: list.size, status: list.getParam('bdStatus') }),
    queryFn: ({ signal }) =>
      staffApi.listBreakdowns(
        { status: list.getParam('bdStatus') || undefined, page: list.page, size: list.size },
        signal,
      ),
    enabled: activeTab === 'breakdowns',
    refetchOnWindowFocus: 'always',
    refetchInterval: 15000,
    placeholderData: (prev) => prev,
  });

  const finesQuery = useQuery({
    queryKey: queryKeys.fleet.fines({ page: list.page, size: list.size, traceStatus: list.getParam('traceStatus'), paymentStatus: list.getParam('paymentStatus') }),
    queryFn: ({ signal }) =>
      staffApi.listFines(
        {
          traceStatus: list.getParam('traceStatus') || undefined,
          paymentStatus: list.getParam('paymentStatus') || undefined,
          page: list.page,
          size: list.size,
        },
        signal,
      ),
    enabled: activeTab === 'fines',
    placeholderData: (prev) => prev,
  });

  const remindersQuery = useQuery({
    queryKey: queryKeys.fleet.reminders(),
    queryFn: ({ signal }) => staffApi.getFleetReminders(signal),
    enabled: activeTab === 'reminders',
  });

  const refreshFleet = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.fleet.dashboard() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.fleet.reminders() });
    void queryClient.invalidateQueries({ queryKey: ['fleet'] });
  };

  const registerVehMutation = useMutation({
    mutationFn: () =>
      staffApi.registerVehicle({
        code: vehCode.trim(),
        registrationNo: vehReg.trim(),
        vehicleType: vehType,
        make: vehMake.trim() || null,
        model: vehModel.trim() || null,
        fuelType: vehFuel,
        dualControl: vehType === 'CAR' ? vehDualControl : false,
        odometerKm: Number(vehOdo) || 0,
      }),
    onSuccess: (v) => {
      pushToast({ tone: 'success', title: 'Vehicle registered', description: v.code });
      setAddVehOpen(false);
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Register failed', description: errorDescription(err) }),
  });

  const reportBdMutation = useMutation({
    mutationFn: () =>
      staffApi.reportBreakdown({
        vehicleId: bdVehicleId,
        problem: bdProblem.trim(),
        blockedUntil: blockedUntil ? datetimeLocalToIstIso(blockedUntil) : null,
        location: bdLocation.trim() || null,
      }),
    onSuccess: (bd) => {
      pushToast({
        tone: 'warning',
        title: `Breakdown reported: ${bd.breakdownNo}`,
        description: `Lessons affected: ${bd.lessonsAffected ?? 0}, moved: ${bd.lessonsMoved ?? 0}, pending: ${bd.lessonsPending ?? 0}`,
      });
      setBdOpen(false);
      setBdProblem('');
      setBdLocation('');
      setBlockedUntil('');
      void queryClient.invalidateQueries({ queryKey: ['scheduling'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.calls.all() });
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Breakdown report failed', description: errorDescription(err) }),
  });

  const ackBdMutation = useMutation({
    mutationFn: (id) => staffApi.acknowledgeBreakdown(id),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Breakdown acknowledged' }); refreshFleet(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Action failed', description: errorDescription(err) }),
  });

  const inRepairBdMutation = useMutation({
    mutationFn: (id) => staffApi.markBreakdownInRepair(id),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Marked in repair' }); refreshFleet(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Action failed', description: errorDescription(err) }),
  });

  const resolveBdMutation = useMutation({
    mutationFn: () =>
      staffApi.resolveBreakdown(resolveBd.id, {
        repairCost: resolveCost || null,
        note: resolveNote.trim() || null,
        version: resolveBd.version,
      }),
    onSuccess: (res) => {
      pushToast({
        tone: res.hasRemainingBlock ? 'warning' : 'success',
        title: 'Breakdown resolved',
        description: res.hasRemainingBlock ? `Vehicle still blocked: ${res.remainingBlockReason}` : 'Vehicle is available again.',
      });
      setResolveBd(null);
      setResolveCost('');
      setResolveNote('');
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Resolve failed', description: errorDescription(err) }),
  });

  const repairCostMutation = useMutation({
    mutationFn: () =>
      staffApi.updateBreakdownRepairCost(costBd.id, {
        repairCost: fixCost || null,
        version: costBd.version,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Repair cost corrected' });
      setCostBd(null);
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Correction failed', description: errorDescription(err) }),
  });

  const addFineMutation = useMutation({
    mutationFn: () =>
      staffApi.addFine({
        challanNo: fineChallan.trim(),
        registrationNo: fineReg.trim(),
        offence: fineOffence.trim(),
        offenceAt: datetimeLocalToIstIso(fineAt),
        amount: fineAmount,
      }),
    onSuccess: (res) => {
      pushToast({ tone: 'success', title: `Fine added (${enumLabel(res.traceStatus)})` });
      setFineOpen(false);
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Add fine failed', description: errorDescription(err) }),
  });

  const retraceMutation = useMutation({
    mutationFn: (id) => staffApi.retraceFine(id),
    onSuccess: (res) => {
      setSelectedFine(res);
      pushToast({ tone: 'success', title: `Retrace result: ${enumLabel(res.traceStatus)}` });
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Retrace failed', description: errorDescription(err) }),
  });

  const confirmDriverMutation = useMutation({
    mutationFn: () =>
      staffApi.confirmFineDriver(selectedFine.id, {
        driverName: driverName.trim(),
        note: driverNote.trim() || null,
        version: selectedFine.version,
      }),
    onSuccess: (res) => {
      setSelectedFine(res);
      pushToast({ tone: 'success', title: 'Driver confirmed' });
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Confirm failed', description: errorDescription(err) }),
  });

  const payFineMutation = useMutation({
    mutationFn: () =>
      staffApi.payFine(selectedFine.id, {
        paidOn: payStatus === 'PAID' ? paidOn : null,
        paymentStatus: payStatus,
        version: selectedFine.version,
      }),
    onSuccess: (res) => {
      setSelectedFine(res);
      pushToast({ tone: 'success', title: `Fine marked ${enumLabel(payStatus)}` });
      refreshFleet();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const dash = dashboardQuery.data;
  const vehicleColumns = [
    { key: 'code', header: 'Code', sortField: 'code', render: (r) => <span className="font-mono font-semibold text-indigo-800">{r.code}</span> },
    { key: 'registrationNo', header: 'Reg #', sortField: 'registrationNo', render: (r) => r.registrationNo },
    { key: 'type', header: 'Type', sortField: 'vehicleType', render: (r) => `${enumLabel(r.vehicleType)}${r.vehicleType === 'CAR' ? (r.dualControl ? ' · Dual' : ' · Single') : ''}` },
    { key: 'odometerKm', header: 'Odometer', sortField: 'odometerKm', align: 'right', render: (r) => `${r.odometerKm.toLocaleString('en-IN')} km` },
    { key: 'nextPaperExpiryOn', header: 'Next Paper Expiry', sortField: 'nextPaperExpiryOn', render: (r) => <DateTime value={r.nextPaperExpiryOn} mode="dateOnly" /> },
    { key: 'nextServiceOn', header: 'Next Service', sortField: 'nextServiceOn', render: (r) => <DateTime value={r.nextServiceOn} mode="dateOnly" /> },
    { key: 'breakdownCount', header: 'Breakdowns', sortField: 'breakdownCount', align: 'center', render: (r) => r.breakdownCount },
    { key: 'status', header: 'Status', sortField: 'status', render: (r) => <StatusBadge status={r.status} /> },
  ];

  const openBreakdown = (item) => {
    if (item.status === 'RESOLVED') {
      setCostBd(item);
      setFixCost(item.repairCost ?? '');
    } else {
      setResolveCost('');
      setResolveNote('');
      setResolveBd(item);
    }
  };

  const breakdownReference = (item) => (
    <button
      type="button"
      className="cursor-pointer text-left font-semibold whitespace-nowrap text-primary hover:underline"
      onClick={() => openBreakdown(item)}
    >
      {item.vehicleCode}
      <span className="ml-2 font-mono text-xs font-normal text-muted-foreground sm:ml-0 sm:block">
        {item.breakdownNo}
      </span>
    </button>
  );

  const breakdownActions = (item) => {
    const resolved = item.status === 'RESOLVED';
    const transition = item.status === 'REPORTED' ? ackBdMutation
      : item.status === 'ACKNOWLEDGED' ? inRepairBdMutation : null;
    const pending = transition?.isPending && transition.variables === item.id;
    return (
      <div className="flex justify-end gap-1.5">
        {transition && (
          <Button
            size="sm"
            variant="secondary"
            loading={pending}
            disabled={transition.isPending}
            onClick={() => transition.mutate(item.id)}
          >
            {item.status === 'REPORTED' ? 'Acknowledge' : 'In Repair'}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="text-primary" disabled={pending} onClick={() => openBreakdown(item)}>
          {resolved ? 'Edit cost' : 'Resolve'}
        </Button>
      </div>
    );
  };

  const breakdownColumns = [
    { key: 'vehicleCode', header: 'Vehicle', render: breakdownReference },
    {
      key: 'problem', header: 'Problem',
      render: (r) => (
        <div className="max-w-[24cqw] @max-[58rem]/list:max-w-[16cqw]">
          <p className="line-clamp-2 wrap-anywhere font-medium" title={r.problem}>{r.problem}</p>
          {r.location && <p className="truncate text-xs text-muted-foreground" title={r.location}>{r.location}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'blockedUntil', header: 'Blocked Until', render: (r) => <DateTime value={r.blockedUntil} className="@max-[58rem]/list:whitespace-normal" /> },
    { key: 'lessons', header: 'Lessons', render: (r) => <BreakdownLessons item={r} /> },
    { key: 'actions', header: 'Actions', align: 'right', render: breakdownActions },
  ];

  const fineColumns = [
    { key: 'challanNo', header: 'Challan #', render: (r) => <span className="font-mono font-semibold">{r.challanNo}</span> },
    { key: 'vehicle', header: 'Vehicle', render: (r) => `${r.vehicleCode} (${r.registrationNo})` },
    { key: 'offenceAt', header: 'Offence Time', render: (r) => <DateTime value={r.offenceAt} mode="datetime" /> },
    { key: 'amount', header: 'Amount', align: 'right', render: (r) => <Money value={r.amount} /> },
    { key: 'traceStatus', header: 'Trace', render: (r) => <StatusBadge status={r.traceStatus} /> },
    { key: 'driver', header: 'Driver', render: (r) => r.driverName || r.instructorName || 'Needs review' },
    { key: 'paymentStatus', header: 'Payment', render: (r) => <StatusBadge status={r.paymentStatus} /> },
  ];

  return (
    <div className="space-y-4">
      <ModuleHeader compact
        title="Vehicles & Fleet"
        actions={
          <div className="flex flex-wrap gap-2">
            {canViewCosts && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/owner/fleet" state={{ returnSearch: list.searchParams.toString() }}>Fleet Costs</Link>
              </Button>
            )}
            <Button variant="danger" size="sm" onClick={() => setBdOpen(true)}>
              <AlertTriangle className="h-3.5 w-3.5" /> Report Breakdown
            </Button>
            <Button variant="primary" size="sm" onClick={() => setAddVehOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Vehicle
            </Button>
          </div>
        }
      />

      {dash && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span><strong className="text-foreground">{dash.availableCount} of {dash.totalVehicles}</strong> available</span>
          {dash.openBreakdowns > 0 && <span className="font-medium text-rose-700">{dash.openBreakdowns} open breakdowns</span>}
          {dash.expiredPapersCount > 0 && <span className="font-medium text-rose-700">Expired papers ({dash.expiredPapersCount})</span>}
          {dash.papersExpiringIn30DaysCount > 0 && <span className="text-amber-800">Expiring within 30 days ({dash.papersExpiringIn30DaysCount})</span>}
          {detailed && activeTab === 'vehicles' && <span>{dash.totalCars} cars &middot; {dash.totalScooters} scooters &middot; {dash.unpaidFinesCount} unpaid fines</span>}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <Tabs
          activeId={activeTab}
          onChange={(tab) => list.updateParams({ tab, page: 0 })}
          items={[
            { id: 'vehicles', label: 'Vehicles', count: vehiclesQuery.data?.totalItems },
            { id: 'breakdowns', label: 'Breakdowns', count: dash?.openBreakdowns },
            { id: 'fines', label: 'Traffic Fines', count: dash?.unpaidFinesCount },
            { id: 'reminders', label: 'Reminders', count: remindersQuery.data?.length },
          ]}
        />

        <div className={activeTab === 'breakdowns' ? undefined : 'p-3'}>
          {activeTab === 'vehicles' && (
            <>
              <FilterBar compact search={list.q} onSearchChange={list.setQuery} searchPlaceholder="Search code, registration, make">
                <Select aria-label="Vehicle type" value={list.getParam('vehicleType')} onChange={(e) => list.updateParams({ vehicleType: e.target.value || null }, true)} className="w-auto min-w-32">
                  <option value="">All types</option>
                  <option value="CAR">Cars</option>
                  <option value="SCOOTER">Scooters</option>
                </Select>
                <Select aria-label="Vehicle status" value={list.getParam('status')} onChange={(e) => list.updateParams({ status: e.target.value || null }, true)} className="w-auto min-w-36">
                  <option value="">All statuses</option>
                  {(['AVAILABLE', 'IN_SERVICE', 'BREAKDOWN', 'RETIRED']).map((s) => (
                    <option key={s} value={s}>{enumLabel(s)}</option>
                  ))}
                </Select>
                {detailToggle}
                <PageSizeSelector size={list.size} onChange={list.setSize} />
              </FilterBar>
              {vehiclesQuery.isError && !vehiclesQuery.data ? (
                <ErrorState error={vehiclesQuery.error} onRetry={() => void vehiclesQuery.refetch()} />
              ) : (
                <DataTable
                  compact
                  columns={detailed ? vehicleColumns : vehicleColumns.filter(col => ['code', 'registrationNo', 'nextPaperExpiryOn', 'nextServiceOn', 'status'].includes(col.key))}
                  mobileCardRender={detailed ? undefined : r => (
                    <ListSummary title={r.code} subtitle={r.registrationNo} status={r.status}>
                      <span>Paper expiry <DateTime value={r.nextPaperExpiryOn} mode="dateOnly" /></span>
                      <span>Service <DateTime value={r.nextServiceOn} mode="dateOnly" /></span>
                    </ListSummary>
                  )}
                  data={vehiclesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={vehiclesQuery.isLoading || vehiclesQuery.isFetching}
                  onRowClick={(r) => navigate(`/staff/vehicles/${r.id}`)}
                  sortField={list.sortField}
                  sortDir={list.sortDir}
                  onSortChange={list.setSort}
                  pageInfo={vehiclesQuery.data}
                  onPageChange={list.setPage}
                />
              )}
            </>
          )}

          {activeTab === 'breakdowns' && (
            <>
              <FilterBar compact>
                <Select
                  aria-label="Breakdown status"
                  value={list.getParam('bdStatus')}
                  onChange={(e) => list.updateParams({ bdStatus: e.target.value || null }, true)}
                  className="w-auto"
                >
                  <option value="">All statuses</option>
                  {BREAKDOWN_STATUSES.map((status) => (
                    <option key={status} value={status}>{enumLabel(status)}</option>
                  ))}
                </Select>
              </FilterBar>
              {breakdownsQuery.isError ? (
                <ErrorState error={breakdownsQuery.error} onRetry={() => void breakdownsQuery.refetch()} />
              ) : (
                <DataTable
                  compact
                  columns={breakdownColumns}
                  data={breakdownsQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={breakdownsQuery.isLoading || breakdownsQuery.isFetching}
                  emptyTitle="No breakdowns reported"
                  hasFilters={Boolean(list.getParam('bdStatus'))}
                  onClearFilters={() => list.updateParams({ bdStatus: null }, true)}
                  pageInfo={breakdownsQuery.data}
                  pageSizeControl={<PageSizeSelector size={list.size} onChange={list.setSize} />}
                  onPageChange={list.setPage}
                  mobileCardRender={(r) => (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        {breakdownReference(r)}
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="wrap-anywhere font-medium">{r.problem}</p>
                      {r.location && <p className="wrap-anywhere text-muted-foreground">{r.location}</p>}
                      <p>Blocked until <DateTime value={r.blockedUntil} /></p>
                      <BreakdownLessons item={r} />
                      {breakdownActions(r)}
                    </div>
                  )}
                />
              )}
            </>
          )}

          {activeTab === 'fines' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <Button size="sm" variant="primary" onClick={() => setFineOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Add Fine / Challan
                </Button>
              </div>
              {finesQuery.isError && !finesQuery.data ? (
                <ErrorState error={finesQuery.error} onRetry={() => void finesQuery.refetch()} />
              ) : (
                <DataTable
                  columns={fineColumns}
                  data={finesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  loading={finesQuery.isLoading || finesQuery.isFetching}
                  onRowClick={(r) => { setSelectedFine(r); setDriverName(r.driverName || ''); }}
                  pageInfo={finesQuery.data}
                  onPageChange={list.setPage}
                />
              )}
            </div>
          )}

          {activeTab === 'reminders' && (
            remindersQuery.isLoading ? <LoadingSkeleton rows={4} /> :
            remindersQuery.isError ? <ErrorState error={remindersQuery.error} onRetry={() => void remindersQuery.refetch()} /> :
            !remindersQuery.data?.length ? <EmptyState title="All vehicles compliant" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {remindersQuery.data.map((rem, i) => (
                  <li key={`${rem.vehicleId}-${rem.category}-${i}`}>
                    <Link to={`/staff/vehicles/${rem.vehicleId}`} className="flex items-center justify-between gap-2 p-3 hover:bg-indigo-50/40">
                      <div>
                        <p className="font-semibold text-black">{rem.vehicleCode} ({rem.registrationNo}) · {enumLabel(rem.category)}</p>
                        <p className="text-slate-700">{rem.message}</p>
                      </div>
                      <StatusBadge status={rem.severity === 'EXPIRED' || rem.severity === 'CRITICAL' ? 'EXPIRED' : 'PENDING'} label={rem.severity} />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          )}
        </div>
      </div>

      {/* Register Vehicle */}
      <Dialog open={addVehOpen} onOpenChange={setAddVehOpen}>
        <DialogContent title="Register Vehicle" size="md">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Code" required><Input value={vehCode} onChange={(e) => setVehCode(e.target.value)} placeholder="CAR-13" /></Field>
              <Field label="Registration No" required><Input value={vehReg} onChange={(e) => setVehReg(e.target.value)} placeholder="MH12AB1234" /></Field>
              <Field label="Type"><Select value={vehType} onChange={(e) => setVehType(e.target.value)}><option value="CAR">Car</option><option value="SCOOTER">Scooter</option></Select></Field>
              <Field label="Fuel Type"><Select value={vehFuel} onChange={(e) => setVehFuel(e.target.value)}><option value="PETROL">Petrol</option><option value="DIESEL">Diesel</option><option value="CNG">CNG</option><option value="ELECTRIC">Electric</option></Select></Field>
              <Field label="Make"><Input value={vehMake} onChange={(e) => setVehMake(e.target.value)} /></Field>
              <Field label="Model"><Input value={vehModel} onChange={(e) => setVehModel(e.target.value)} /></Field>
              <Field label="Odometer (km)" required><Input type="number" value={vehOdo} onChange={(e) => setVehOdo(e.target.value)} /></Field>
            </div>
            {vehType === 'CAR' && <CheckboxField label="Dual control (required for training cars)" checked={vehDualControl} onChange={(e) => setVehDualControl(e.target.checked)} />}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAddVehOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={registerVehMutation.isPending} onClick={() => registerVehMutation.mutate()}>Register</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Report Breakdown */}
      <Dialog open={bdOpen} onOpenChange={setBdOpen}>
        <DialogContent title="Report Breakdown" description="Immediately blocks the vehicle and attempts to reassign lessons." size="sm">
          <div className="space-y-3">
            <Field label="Vehicle" required>
              <Select value={bdVehicleId} onChange={(e) => setBdVehicleId(e.target.value)}>
                <option value="">Select vehicle…</option>
                {(vehiclesQuery.data?.items ?? []).map((v) => <option key={v.id} value={v.id}>{v.code} — {v.registrationNo}</option>)}
              </Select>
            </Field>
            <Field label="Blocked until (IST, optional)">
              <Input type="datetime-local" value={blockedUntil} onChange={e => setBlockedUntil(e.target.value)} />
            </Field>
            <p className="text-xs text-slate-600">Only booked lessons overlapping the block are reassigned. Leave blank for closing time (next day for reports from 7 PM).</p>
            <Field label="Problem" required><Textarea value={bdProblem} onChange={(e) => setBdProblem(e.target.value)} rows={3} /></Field>
            <Field label="Location"><Input value={bdLocation} onChange={(e) => setBdLocation(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setBdOpen(false)}>Cancel</Button>
              <Button variant="danger" disabled={!bdVehicleId || !bdProblem.trim()} loading={reportBdMutation.isPending} onClick={() => {
                if (blockedUntil && Date.parse(datetimeLocalToIstIso(blockedUntil)) <= Date.now()) {
                  pushToast({ tone: 'error', title: 'Choose a future block end time or leave it blank.' });
                  return;
                }
                reportBdMutation.mutate();
              }}>Report</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Resolve Breakdown */}
      <Dialog open={Boolean(resolveBd)} onOpenChange={(o) => !o && setResolveBd(null)}>
        <DialogContent title={resolveBd ? `Resolve ${resolveBd.breakdownNo}` : 'Resolve Breakdown'} size="sm">
          <div className="space-y-3">
            <Field label="Repair Cost (₹)"><Input type="number" step="0.01" value={resolveCost} onChange={(e) => setResolveCost(e.target.value)} /></Field>
            <Field label="Resolution Note"><Textarea value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} rows={2} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResolveBd(null)}>Cancel</Button>
              <Button variant="success" loading={resolveBdMutation.isPending} onClick={() => resolveBdMutation.mutate()}>Resolve Breakdown</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Repair cost correction */}
      <Dialog open={Boolean(costBd)} onOpenChange={(o) => !o && setCostBd(null)}>
        <DialogContent title="Correct Breakdown Repair Cost" size="sm">
          <div className="space-y-3">
            <Field label="Repair Cost (₹)"><Input type="number" step="0.01" value={fixCost} onChange={(e) => setFixCost(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCostBd(null)}>Cancel</Button>
              <Button variant="primary" loading={repairCostMutation.isPending} onClick={() => repairCostMutation.mutate()}>Save Cost</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Fine */}
      <Dialog open={fineOpen} onOpenChange={setFineOpen}>
        <DialogContent title="Add Traffic Fine / Challan" size="sm">
          <div className="space-y-3">
            <Field label="Challan No" required><Input value={fineChallan} onChange={(e) => setFineChallan(e.target.value)} /></Field>
            <Field label="Registration No" required><Input value={fineReg} onChange={(e) => setFineReg(e.target.value)} /></Field>
            <Field label="Offence" required><Input value={fineOffence} onChange={(e) => setFineOffence(e.target.value)} /></Field>
            <Field label="Offence Time (IST)" required><Input type="datetime-local" value={fineAt} onChange={(e) => setFineAt(e.target.value)} /></Field>
            <Field label="Amount (₹)" required><Input type="number" step="0.01" value={fineAmount} onChange={(e) => setFineAmount(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFineOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={addFineMutation.isPending} onClick={() => addFineMutation.mutate()}>Save Fine</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Fine Trace & Payment Detail */}
      <Dialog open={Boolean(selectedFine)} onOpenChange={(o) => !o && setSelectedFine(null)}>
        <DialogContent title={selectedFine ? `Fine: ${selectedFine.challanNo}` : 'Fine'} size="lg">
          {selectedFine && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <StatusBadge status={selectedFine.traceStatus} />
                  <StatusBadge status={selectedFine.paymentStatus} />
                </div>
                <Button size="sm" variant="secondary" loading={retraceMutation.isPending} onClick={() => retraceMutation.mutate(selectedFine.id)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Retrace
                </Button>
              </div>
              <p><strong>Vehicle:</strong> {selectedFine.vehicleCode} · <strong>Offence:</strong> {selectedFine.offence} · <strong>Amount:</strong> <Money value={selectedFine.amount} /></p>

              {selectedFine.nearbyTrips.length > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3">
                  <p className="font-semibold text-amber-950">Possible matching / nearby trips (choose carefully — never auto-selected):</p>
                  <ul className="mt-1.5 space-y-1">
                    {selectedFine.nearbyTrips.map((trip) => (
                      <li key={trip.usageLogId} className="flex flex-wrap items-center justify-between gap-2">
                        <span>{trip.relation || enumLabel(trip.purpose)}: {trip.instructorName || trip.otherDriverName || 'Unknown'} · <DateTime value={trip.fromAt} mode="datetime" /></span>
                        <Button size="sm" variant="secondary" onClick={() => setDriverName(trip.instructorName || trip.otherDriverName || '')}>Select</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Field label="Confirm Driver Name"><Input value={driverName} onChange={(e) => setDriverName(e.target.value)} /></Field>
                  <Field label="Note"><Input value={driverNote} onChange={(e) => setDriverNote(e.target.value)} /></Field>
                  <Button size="sm" variant="primary" disabled={!driverName.trim()} loading={confirmDriverMutation.isPending} onClick={() => confirmDriverMutation.mutate()}>
                    Confirm Driver
                  </Button>
                </div>
                <div className="space-y-2">
                  <Field label="Payment Status"><Select value={payStatus} onChange={(e) => setPayStatus(e.target.value)}><option value="PAID">Paid</option><option value="CONTESTED">Contested</option></Select></Field>
                  {payStatus === 'PAID' && <Field label="Paid On"><Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></Field>}
                  <Button size="sm" variant="success" loading={payFineMutation.isPending} onClick={() => payFineMutation.mutate()}>
                    Update Payment
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
