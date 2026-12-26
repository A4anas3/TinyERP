import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { useAuth } from '@/context/AuthContext';
import { canPerformAction } from '@/permissions/permissions';
import { useToast } from '@/context/ToastContext';
import {
  DateTime,
  EmptyState,
  ErrorState,
  FileField,
  LoadingSkeleton,
  Money,
  RecordForm,
} from '@/components/erp';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { InfoItem, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription } from '../utils';
import type { FuelUnit, ServiceResponse, ServiceStatus, ServiceType, UsagePurpose, VehicleDocType } from '../types';

export function VehicleDetailPage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const canRetire = canPerformAction(user, 'retireVehicle');

  const activeTab = searchParams.get('tab') ?? 'details';
  const setActiveTab = (tab: string) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    }, { replace: true });

  // Paper form
  const [paperOpen, setPaperOpen] = useState(false);
  const [docType, setDocType] = useState<VehicleDocType>('INSURANCE');
  const [docNo, setDocNo] = useState('');
  const [docExpires, setDocExpires] = useState('');
  const [docCost, setDocCost] = useState('');
  const [docPath, setDocPath] = useState<string | null>(null);

  // Service form (cost edit keeps old status!)
  const [svcOpen, setSvcOpen] = useState(false);
  const [svcType, setSvcType] = useState<ServiceType>('SCHEDULED');
  const [svcGarage, setSvcGarage] = useState('');
  const [svcFrom, setSvcFrom] = useState('');
  const [svcTo, setSvcTo] = useState('');
  const [editSvc, setEditSvc] = useState<ServiceResponse | null>(null);
  const [svcStatus, setSvcStatus] = useState<ServiceStatus | ''>('');
  const [svcCost, setSvcCost] = useState('');
  const [svcWork, setSvcWork] = useState('');

  // Fuel form
  const [fuelOpen, setFuelOpen] = useState(false);
  const [fuelQty, setFuelQty] = useState('');
  const [fuelUnit, setFuelUnit] = useState<FuelUnit>('LITRE');
  const [fuelAmt, setFuelAmt] = useState('');
  const [fuelOdo, setFuelOdo] = useState('');

  // Usage form
  const [usageOpen, setUsageOpen] = useState(false);
  const [usagePurpose, setUsagePurpose] = useState<UsagePurpose>('GARAGE');
  const [usageFrom, setUsageFrom] = useState('');
  const [usageTo, setUsageTo] = useState('');
  const [usageDriver, setUsageDriver] = useState('');

  const detailQuery = useQuery({
    queryKey: queryKeys.fleet.vehicleDetail(id),
    queryFn: ({ signal }) => staffApi.getVehicle(id, signal),
    enabled: Boolean(id),
  });

  const docsQuery = useQuery({
    queryKey: ['fleet', 'vehicle', id, 'docs'],
    queryFn: ({ signal }) => staffApi.listVehicleDocuments(id, { page: 0, size: 50 }, signal),
    enabled: Boolean(id) && activeTab === 'papers',
  });

  const servicesQuery = useQuery({
    queryKey: ['fleet', 'vehicle', id, 'services'],
    queryFn: ({ signal }) => staffApi.listVehicleServices(id, { page: 0, size: 50 }, signal),
    enabled: Boolean(id) && activeTab === 'services',
  });

  const fuelQuery = useQuery({
    queryKey: ['fleet', 'vehicle', id, 'fuel'],
    queryFn: ({ signal }) => staffApi.listVehicleFuel(id, { page: 0, size: 50 }, signal),
    enabled: Boolean(id) && activeTab === 'fuel',
  });

  const usageQuery = useQuery({
    queryKey: ['fleet', 'vehicle', id, 'usage'],
    queryFn: ({ signal }) => staffApi.listVehicleUsage(id, { page: 0, size: 50 }, signal),
    enabled: Boolean(id) && activeTab === 'usage',
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.fleet.vehicleDetail(id) });
    void queryClient.invalidateQueries({ queryKey: ['fleet', 'vehicle', id] });
  };

  const addPaperMutation = useMutation({
    mutationFn: () =>
      staffApi.addVehicleDocument(id, {
        docType,
        documentNo: docNo.trim() || null,
        expiresOn: docExpires || null,
        cost: docCost || null,
        filePath: docPath,
      }),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Paper saved' }); setPaperOpen(false); setDocPath(null); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Save failed', description: errorDescription(err) }),
  });

  const deletePaperMutation = useMutation({
    mutationFn: (docId: string) => staffApi.deleteVehicleDocument(id, docId),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Paper deleted' }); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Delete failed', description: errorDescription(err) }),
  });

  const planSvcMutation = useMutation({
    mutationFn: () =>
      staffApi.planVehicleService(id, {
        serviceType: svcType,
        garageName: svcGarage.trim() || null,
        plannedFrom: datetimeLocalToIstIso(svcFrom),
        plannedTo: datetimeLocalToIstIso(svcTo),
      }),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Service planned' }); setSvcOpen(false); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Plan failed', description: errorDescription(err) }),
  });

  const updateSvcMutation = useMutation({
    mutationFn: () =>
      staffApi.updateService(editSvc!.id, {
        status: svcStatus ? (svcStatus as ServiceStatus) : undefined,
        cost: svcCost || null,
        workDone: svcWork.trim() || null,
        version: editSvc!.version,
      }),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Service updated' }); setEditSvc(null); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const addFuelMutation = useMutation({
    mutationFn: () =>
      staffApi.addVehicleFuel(id, {
        filledAt: `${todayIst()}T12:00:00+05:30`,
        quantity: fuelQty,
        quantityUnit: fuelUnit,
        amount: fuelAmt,
        odometerKm: Number(fuelOdo),
      }),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Fuel log added' }); setFuelOpen(false); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Add fuel failed', description: errorDescription(err) }),
  });

  const deleteFuelMutation = useMutation({
    mutationFn: (fuelId: string) => staffApi.deleteVehicleFuel(id, fuelId),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Fuel log deleted' }); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Delete failed', description: errorDescription(err) }),
  });

  const addUsageMutation = useMutation({
    mutationFn: () =>
      staffApi.addVehicleUsage(id, {
        purpose: usagePurpose,
        fromAt: datetimeLocalToIstIso(usageFrom),
        toAt: usageTo ? datetimeLocalToIstIso(usageTo) : null,
        otherDriverName: usageDriver.trim() || null,
      }),
    onSuccess: () => { pushToast({ tone: 'success', title: 'Usage trip recorded' }); setUsageOpen(false); refresh(); },
    onError: (err) => pushToast({ tone: 'error', title: 'Add usage failed', description: errorDescription(err) }),
  });

  if (detailQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (detailQuery.isError || !detailQuery.data) {
    return <ErrorState error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />;
  }

  const v = detailQuery.data;

  return (
    <div className="space-y-3">
      <Link to="/staff/vehicles" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to vehicles
      </Link>

      <RecordForm
        title={`${v.code} — ${v.registrationNo}`}
        subtitle={`${enumLabel(v.vehicleType)} · ${v.make || ''} ${v.model || ''}`}
        headerActions={
          canRetire ? (
            <Button asChild size="sm" variant="secondary">
              <Link to={`/owner/vehicles/${v.id}`}>Owner Actions (Odometer / Retire)</Link>
            </Button>
          ) : undefined
        }
        summary={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge status={v.status} />
            {v.blocked && <Badge tone="danger">Blocked: {v.activeBlockReasons.join(', ')}</Badge>}
            <Badge tone="neutral">{v.odometerKm.toLocaleString('en-IN')} km</Badge>
          </div>
        }
        tabs={[
          { id: 'details', label: 'Details' },
          { id: 'papers', label: 'Papers' },
          { id: 'services', label: 'Services' },
          { id: 'fuel', label: 'Fuel' },
          { id: 'usage', label: 'Usage' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      >
        {activeTab === 'details' && (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfoItem label="Fuel Type">{enumLabel(v.fuelType)}</InfoItem>
            <InfoItem label="Transmission">{enumLabel(v.transmission)}</InfoItem>
            <InfoItem label="Dual Control">{v.dualControl ? 'Yes' : 'No'}</InfoItem>
            <InfoItem label="Insurance Expiry"><DateTime value={v.insuranceExpiresOn} mode="dateOnly" /></InfoItem>
            <InfoItem label="PUC Expiry"><DateTime value={v.pucExpiresOn} mode="dateOnly" /></InfoItem>
            <InfoItem label="Fitness Expiry"><DateTime value={v.fitnessExpiresOn} mode="dateOnly" /></InfoItem>
            <InfoItem label="Next Service"><DateTime value={v.nextServiceOn} mode="dateOnly" /> {v.nextServiceKm ? `(${v.nextServiceKm} km)` : ''}</InfoItem>
            <InfoItem label="Chassis No">{v.chassisNo || '—'}</InfoItem>
            <InfoItem label="Engine No">{v.engineNo || '—'}</InfoItem>
          </dl>
        )}

        {activeTab === 'papers' && (
          <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" variant="primary" onClick={() => setPaperOpen(true)}><Plus className="h-3.5 w-3.5" /> Add / Renew Paper</Button></div>
            {docsQuery.isLoading ? <LoadingSkeleton rows={3} /> : !docsQuery.data?.items.length ? <EmptyState title="No papers" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {docsQuery.data.items.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-semibold text-black">{enumLabel(doc.docType)} {doc.documentNo ? `· ${doc.documentNo}` : ''}</p>
                      <p className="text-slate-700">Expires <DateTime value={doc.expiresOn} mode="dateOnly" /> {doc.cost ? <>· <Money value={doc.cost} /></> : null}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {doc.isCurrent && <Badge tone="success">Current</Badge>}
                      {doc.fileUrl && <Button asChild size="sm" variant="secondary"><a href={doc.fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5" /> File</a></Button>}
                      <Button size="sm" variant="danger" onClick={() => deletePaperMutation.mutate(doc.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'services' && (
          <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" variant="primary" onClick={() => setSvcOpen(true)}><Plus className="h-3.5 w-3.5" /> Plan Service</Button></div>
            {servicesQuery.isLoading ? <LoadingSkeleton rows={3} /> : !servicesQuery.data?.items.length ? <EmptyState title="No services recorded" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {servicesQuery.data.items.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-semibold text-black">{enumLabel(s.serviceType)} · {s.garageName || 'Garage'}</p>
                      <p className="text-slate-700"><DateTime value={s.plannedFrom} mode="datetime" /> → <DateTime value={s.plannedTo} mode="datetime" /> {s.cost ? <>· <Money value={s.cost} /></> : null}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status} />
                      <Button size="sm" variant="secondary" onClick={() => { setEditSvc(s); setSvcStatus(''); setSvcCost(s.cost ?? ''); setSvcWork(s.workDone ?? ''); }}>Update / Cost</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'fuel' && (
          <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" variant="primary" onClick={() => { setFuelOdo(String(v.odometerKm)); setFuelOpen(true); }}><Plus className="h-3.5 w-3.5" /> Add Fuel</Button></div>
            {fuelQuery.isLoading ? <LoadingSkeleton rows={3} /> : !fuelQuery.data?.items.length ? <EmptyState title="No fuel logs" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {fuelQuery.data.items.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-semibold text-black">{f.quantity} {f.quantityUnit} · <Money value={f.amount} /></p>
                      <p className="text-slate-700"><DateTime value={f.filledAt} mode="datetime" /> · Odo {f.odometerKm} km</p>
                    </div>
                    <Button size="sm" variant="danger" onClick={() => deleteFuelMutation.mutate(f.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'usage' && (
          <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" variant="primary" onClick={() => setUsageOpen(true)}><Plus className="h-3.5 w-3.5" /> Log Manual Trip</Button></div>
            {usageQuery.isLoading ? <LoadingSkeleton rows={3} /> : !usageQuery.data?.items.length ? <EmptyState title="No usage logs" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {usageQuery.data.items.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-semibold text-black">{enumLabel(u.purpose)} {u.lessonNo ? `· ${u.lessonNo}` : ''}</p>
                      <p className="text-slate-700"><DateTime value={u.fromAt} mode="datetime" /> {u.instructorName || u.otherDriverName || ''}</p>
                    </div>
                    <span className="text-slate-600">{u.startKm ?? '—'} → {u.endKm ?? '—'} km</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </RecordForm>

      {/* Add Paper */}
      <Dialog open={paperOpen} onOpenChange={setPaperOpen}>
        <DialogContent title="Add / Renew Vehicle Paper" size="sm">
          <div className="space-y-3">
            <Field label="Type"><Select value={docType} onChange={(e) => setDocType(e.target.value as VehicleDocType)}>{(['INSURANCE', 'PUC', 'FITNESS', 'RC', 'PERMIT', 'ROAD_TAX', 'OTHER'] as VehicleDocType[]).map((d) => <option key={d} value={d}>{enumLabel(d)}</option>)}</Select></Field>
            <Field label="Document No"><Input value={docNo} onChange={(e) => setDocNo(e.target.value)} /></Field>
            <Field label="Expires On"><Input type="date" value={docExpires} onChange={(e) => setDocExpires(e.target.value)} /></Field>
            <Field label="Cost (₹)"><Input type="number" step="0.01" value={docCost} onChange={(e) => setDocCost(e.target.value)} /></Field>
            <FileField label="Document Copy" category="vehicle-docs" onUploaded={({ filePath }) => setDocPath(filePath)} />
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPaperOpen(false)}>Cancel</Button><Button variant="primary" loading={addPaperMutation.isPending} onClick={() => addPaperMutation.mutate()}>Save</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Plan Service */}
      <Dialog open={svcOpen} onOpenChange={setSvcOpen}>
        <DialogContent title="Plan Garage Service" size="sm">
          <div className="space-y-3">
            <Field label="Type"><Select value={svcType} onChange={(e) => setSvcType(e.target.value as ServiceType)}><option value="SCHEDULED">Scheduled</option><option value="REPAIR">Repair</option></Select></Field>
            <Field label="Garage Name"><Input value={svcGarage} onChange={(e) => setSvcGarage(e.target.value)} /></Field>
            <Field label="Planned From (IST)" required><Input type="datetime-local" value={svcFrom} onChange={(e) => setSvcFrom(e.target.value)} /></Field>
            <Field label="Planned To (IST)" required><Input type="datetime-local" value={svcTo} onChange={(e) => setSvcTo(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setSvcOpen(false)}>Cancel</Button><Button variant="primary" loading={planSvcMutation.isPending} onClick={() => planSvcMutation.mutate()}>Plan</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Update Service / Cost Correction */}
      <Dialog open={Boolean(editSvc)} onOpenChange={(o) => !o && setEditSvc(null)}>
        <DialogContent title="Update Service" description="Leave Status blank to keep the current status while updating cost." size="sm">
          <div className="space-y-3">
            <Field label="Status (optional)">
              <Select value={svcStatus} onChange={(e) => setSvcStatus(e.target.value as ServiceStatus | '')}>
                <option value="">Keep current ({editSvc?.status})</option>
                <option value="IN_GARAGE">In Garage</option>
                <option value="DONE">Done</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </Field>
            <Field label="Cost (₹)"><Input type="number" step="0.01" value={svcCost} onChange={(e) => setSvcCost(e.target.value)} /></Field>
            <Field label="Work Done"><Input value={svcWork} onChange={(e) => setSvcWork(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditSvc(null)}>Cancel</Button><Button variant="primary" loading={updateSvcMutation.isPending} onClick={() => updateSvcMutation.mutate()}>Save</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Fuel */}
      <Dialog open={fuelOpen} onOpenChange={setFuelOpen}>
        <DialogContent title="Add Fuel Log" size="sm">
          <div className="space-y-3">
            <Field label="Quantity" required><Input type="number" step="0.01" value={fuelQty} onChange={(e) => setFuelQty(e.target.value)} /></Field>
            <Field label="Unit"><Select value={fuelUnit} onChange={(e) => setFuelUnit(e.target.value as FuelUnit)}><option value="LITRE">Litre</option><option value="KG">KG</option><option value="KWH">kWh</option></Select></Field>
            <Field label="Amount (₹)" required><Input type="number" step="0.01" value={fuelAmt} onChange={(e) => setFuelAmt(e.target.value)} /></Field>
            <Field label="Odometer (km)" required><Input type="number" value={fuelOdo} onChange={(e) => setFuelOdo(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setFuelOpen(false)}>Cancel</Button><Button variant="primary" loading={addFuelMutation.isPending} onClick={() => addFuelMutation.mutate()}>Save</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Manual Usage */}
      <Dialog open={usageOpen} onOpenChange={setUsageOpen}>
        <DialogContent title="Log Manual Trip" size="sm">
          <div className="space-y-3">
            <Field label="Purpose"><Select value={usagePurpose} onChange={(e) => setUsagePurpose(e.target.value as UsagePurpose)}><option value="GARAGE">Garage</option><option value="OTHER">Other</option></Select></Field>
            <Field label="From (IST)" required><Input type="datetime-local" value={usageFrom} onChange={(e) => setUsageFrom(e.target.value)} /></Field>
            <Field label="To (IST)"><Input type="datetime-local" value={usageTo} onChange={(e) => setUsageTo(e.target.value)} /></Field>
            <Field label="Driver Name"><Input value={usageDriver} onChange={(e) => setUsageDriver(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setUsageOpen(false)}>Cancel</Button><Button variant="primary" loading={addUsageMutation.isPending} onClick={() => addUsageMutation.mutate()}>Save</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
