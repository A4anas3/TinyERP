import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Fuel } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Tabs } from '@/components/ui/tabs';
import { DataTable } from '@/components/erp/DataTable';
import { useAuth } from '@/context/AuthContext';
import { DateTime } from '@/components/erp/DateTime';
import { FileField } from '@/components/erp/FileField';
import { ModuleHeader } from '@/components/erp/ModuleHeader';
import { Money } from '@/components/erp/Money';
import { ErrorState } from '@/components/erp/States';
import { instructorApi } from '../api';

export function InstructorFleetPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') ?? 'breakdown';
  const paramLessonId = searchParams.get('lessonId') ?? '';

  const { user } = useAuth();
  const reportsKey = ['fleet', 'my-breakdowns', user?.email];
  const reports = useQuery({
    queryKey: reportsKey,
    queryFn: ({ signal }) => instructorApi.myBreakdowns(signal),
    enabled: activeTab === 'breakdown' && Boolean(user?.email),
    refetchInterval: 30000,
  });

  const optionsQuery = useQuery({
    queryKey: queryKeys.fleet.options(),
    queryFn: ({ signal }) => instructorApi.listVehicleOptions(signal),
  });

  // Breakdown form state
  const [bdVehicleId, setBdVehicleId] = useState('');
  const [bdProblem, setBdProblem] = useState('');
  const [bdLocation, setBdLocation] = useState('');
  const [bdLessonId, setBdLessonId] = useState(paramLessonId);
  const [bdPhotoPath, setBdPhotoPath] = useState(undefined);

  // Fuel form state
  const [fuelVehicleId, setFuelVehicleId] = useState('');
  const [fuelQty, setFuelQty] = useState('');
  const [fuelUnit, setFuelUnit] = useState('LITRE');
  const [fuelAmount, setFuelAmount] = useState('');
  const [fuelOdo, setFuelOdo] = useState('');
  const [fuelReceiptPath, setFuelReceiptPath] = useState(undefined);
  const [fuelPage, setFuelPage] = useState(0);
  const [fuelPageSize, setFuelPageSize] = useState(10);

  const selectedFuelVehicleId = fuelVehicleId || optionsQuery.data?.[0]?.id || '';

  const fuelListQuery = useQuery({
    queryKey: ['fleet', 'fuel', selectedFuelVehicleId, fuelPage, fuelPageSize],
    queryFn: ({ signal }) =>
      instructorApi.listVehicleFuel(
        selectedFuelVehicleId,
        { page: fuelPage, size: fuelPageSize },
        signal,
      ),
    enabled: activeTab === 'fuel' && Boolean(selectedFuelVehicleId),
  });

  const breakdownMutation = useMutation({
    mutationFn: () =>
      instructorApi.reportBreakdown({
        vehicleId: bdVehicleId || optionsQuery.data?.[0]?.id || '',
        lessonId: bdLessonId.trim() || undefined,
        problem: bdProblem.trim(),
        location: bdLocation.trim() || undefined,
        photoPath: bdPhotoPath,
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: reportsKey });
      setBdProblem('');
      setBdLocation('');
      setBdLessonId('');
      setBdPhotoPath(undefined);
      pushToast({
        title: `Breakdown ${res.breakdownNo} reported`,
        description:
          res.lessonsAffected !== null && res.lessonsAffected > 0
            ? `${res.lessonsMoved ?? 0} of ${res.lessonsAffected} lesson(s) auto-moved; staff notified.`
            : 'School office has been alerted immediately.',
        tone: 'success',
      });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not report breakdown',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const fuelMutation = useMutation({
    mutationFn: () =>
      instructorApi.addVehicleFuel(selectedFuelVehicleId, {
        filledAt: new Date().toISOString(),
        quantity: Number(fuelQty),
        quantityUnit: fuelUnit,
        amount: Number(fuelAmount),
        odometerKm: Number(fuelOdo),
        receiptPath: fuelReceiptPath,
      }),
    onSuccess: () => {
      setFuelQty('');
      setFuelAmount('');
      setFuelOdo('');
      setFuelReceiptPath(undefined);
      pushToast({ title: 'Fuel entry recorded', tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['fleet', 'fuel', selectedFuelVehicleId] });
    },
    onError: (err) => {
      pushToast({
        title: 'Could not save fuel entry',
        description: err instanceof Error ? err.message : undefined,
        tone: 'error',
      });
    },
  });

  const handleBreakdownSubmit = (e) => {
    e.preventDefault();
    if (!bdProblem.trim()) {
      pushToast({ title: 'Describe the problem before reporting', tone: 'warning' });
      return;
    }
    breakdownMutation.mutate();
  };

  const handleFuelSubmit = (e) => {
    e.preventDefault();
    if (!selectedFuelVehicleId || !fuelQty || !fuelAmount || !fuelOdo) {
      pushToast({ title: 'Fill quantity, amount, and odometer reading', tone: 'warning' });
      return;
    }
    fuelMutation.mutate();
  };

  const fuelColumns = [
    {
      key: 'date',
      header: 'Filled (IST)',
      render: (r) => <DateTime value={r.filledAt} mode="datetime" showTz />,
    },
    {
      key: 'qty',
      header: 'Qty',
      align: 'right',
      render: (r) => `${r.quantity} ${r.quantityUnit}`,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => <Money value={r.amount} />,
    },
    {
      key: 'odo',
      header: 'Odometer',
      align: 'right',
      render: (r) => `${r.odometerKm.toLocaleString('en-IN')} km`,
    },
  ];

  const vehicleOptions = optionsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <ModuleHeader
        title="Fuel & Breakdown"
        subtitle="Alert the office immediately if a vehicle breaks down, or log fuel fills."
      />

      <Tabs
        items={[
          { id: 'breakdown', label: 'Report Breakdown' },
          { id: 'fuel', label: 'Log Fuel' },
        ]}
        activeId={activeTab}
        onChange={(id) => setSearchParams({ tab: id })}
      />

      {optionsQuery.isError && (
        <ErrorState error={optionsQuery.error} onRetry={() => void optionsQuery.refetch()} />
      )}

      {activeTab === 'breakdown' && (
        <Card className="border-rose-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-rose-950">
              <AlertTriangle className="h-4 w-4 text-rose-600" aria-hidden="true" />
              Report Vehicle Breakdown
            </CardTitle>
            <CardDescription>
              This sends an urgent alert and helps reassign affected lessons right away.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBreakdownSubmit} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Vehicle" htmlFor="bd-vehicle" required>
                  <Select
                    id="bd-vehicle"
                    value={bdVehicleId || vehicleOptions[0]?.id || ''}
                    onChange={(e) => setBdVehicleId(e.target.value)}
                  >
                    {vehicleOptions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} — {v.registrationNo}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Lesson ID (optional)" htmlFor="bd-lesson">
                  <Input
                    id="bd-lesson"
                    value={bdLessonId}
                    onChange={(e) => setBdLessonId(e.target.value)}
                    placeholder="Auto-filled from timetable"
                  />
                </Field>
              </div>
              <Field label="Problem Description" htmlFor="bd-problem" required>
                <Textarea
                  id="bd-problem"
                  rows={3}
                  value={bdProblem}
                  onChange={(e) => setBdProblem(e.target.value)}
                  placeholder="E.g. Engine won't start, flat tyre, clutch cable snapped…"
                  maxLength={1000}
                />
              </Field>
              <Field label="Location" htmlFor="bd-location">
                <Input
                  id="bd-location"
                  value={bdLocation}
                  onChange={(e) => setBdLocation(e.target.value)}
                  placeholder="Landmark or area in Pune"
                />
              </Field>
              <FileField
                label="Photo (optional)"
                category="fleet-breakdowns"
                onUploaded={({ filePath }) => setBdPhotoPath(filePath)}
              />
              <Button
                type="submit"
                variant="danger"
                loading={breakdownMutation.isPending}
                disabled={vehicleOptions.length === 0}
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Report Breakdown Now
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {activeTab === 'breakdown' && (
        <section className="rounded-lg border bg-white p-4 text-sm">
          <h3 className="font-semibold">My recent breakdown reports</h3>
          {reports.isError ? <p>Could not load reports.</p> : reports.isLoading ? <p>Loading...</p> :
            !reports.data?.length ? <p>No reports yet.</p> : reports.data.map(r => (
              <div key={r.breakdownNo} className="flex flex-wrap items-center justify-between gap-2 border-b py-3">
                <strong>{r.vehicleCode} / {r.breakdownNo}</strong>
                <DateTime value={r.reportedAt} mode="datetime" />
                <span>{r.status.replaceAll('_', ' ')}</span>
                <span>{r.lessonsMoved} moved / {r.lessonsPending} pending</span>
              </div>
            ))}
        </section>
      )}

      {activeTab === 'fuel' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Fuel className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Record Fuel Fill
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleFuelSubmit} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Vehicle" htmlFor="fuel-vehicle" required>
                    <Select
                      id="fuel-vehicle"
                      value={selectedFuelVehicleId}
                      onChange={(e) => {
                        setFuelVehicleId(e.target.value);
                        setFuelPage(0);
                      }}
                    >
                      {vehicleOptions.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.code} — {v.registrationNo}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Odometer Reading (km)" htmlFor="fuel-odo" required>
                    <Input
                      id="fuel-odo"
                      type="number"
                      min={0}
                      value={fuelOdo}
                      onChange={(e) => setFuelOdo(e.target.value)}
                    />
                  </Field>
                  <Field label="Quantity" htmlFor="fuel-qty" required>
                    <div className="flex gap-2">
                      <Input
                        id="fuel-qty"
                        type="number"
                        step="0.01"
                        min={0.01}
                        value={fuelQty}
                        onChange={(e) => setFuelQty(e.target.value)}
                      />
                      <Select
                        aria-label="Fuel unit"
                        value={fuelUnit}
                        onChange={(e) => setFuelUnit(e.target.value)}
                        className="w-28"
                      >
                        <option value="LITRE">Litre</option>
                        <option value="KG">Kg</option>
                        <option value="KWH">kWh</option>
                      </Select>
                    </div>
                  </Field>
                  <Field label="Total Amount (₹)" htmlFor="fuel-amt" required>
                    <Input
                      id="fuel-amt"
                      type="number"
                      step="0.01"
                      min={0}
                      value={fuelAmount}
                      onChange={(e) => setFuelAmount(e.target.value)}
                    />
                  </Field>
                </div>
                <FileField
                  label="Fuel Receipt (optional)"
                  category="fleet-fuel"
                  onUploaded={({ filePath }) => setFuelReceiptPath(filePath)}
                />
                <Button
                  type="submit"
                  variant="primary"
                  loading={fuelMutation.isPending}
                  disabled={!selectedFuelVehicleId}
                >
                  Save Fuel Entry
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-2 text-xs">
            <label htmlFor="fuel-page-size" className="self-center text-slate-700">
              Rows
            </label>
            <Select
              id="fuel-page-size"
              value={String(fuelPageSize)}
              onChange={(e) => {
                setFuelPageSize(Number(e.target.value));
                setFuelPage(0);
              }}
              className="w-20"
            >
              <option value="10">10</option>
              <option value="20">20</option>
            </Select>
          </div>

          <DataTable
            columns={fuelColumns}
            data={fuelListQuery.data?.items ?? []}
            rowKey={(r) => r.id}
            loading={fuelListQuery.isLoading}
            pageInfo={fuelListQuery.data}
            onPageChange={setFuelPage}
            emptyTitle="No fuel entries for this vehicle"
          />
        </div>
      )}
    </div>
  );
}
