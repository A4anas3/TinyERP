import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, ReceiptIndianRupee } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { todayIst } from '@/lib/datetime';
import { generateRequestKey } from '@/lib/requestKey';
import { useToast } from '@/context/ToastContext';
import {
  DateTime,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Money,
  RecordForm,
  type PipelineStage,
} from '@/components/erp';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { staffApi } from '../api';
import { InfoItem, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription } from '../utils';
import type { LicenceStage, RtoTestType, UpdateLicenceCaseRequest } from '../types';

const STAGES: PipelineStage[] = [
  { key: 'DOCS_PENDING', label: 'Docs Pending' },
  { key: 'DOCS_COLLECTED', label: 'Docs Collected' },
  { key: 'LL_APPLIED', label: 'LL Applied' },
  { key: 'LL_TEST_BOOKED', label: 'LL Test Booked' },
  { key: 'LL_ISSUED', label: 'LL Issued' },
  { key: 'DL_TEST_BOOKED', label: 'DL Test Booked' },
  { key: 'PASSED', label: 'Passed', tone: 'success' },
  { key: 'DL_ISSUED', label: 'DL Issued', tone: 'success' },
  { key: 'RETEST_NEEDED', label: 'Retest Needed', tone: 'danger' },
  { key: 'LL_EXPIRED', label: 'LL Expired', tone: 'danger' },
  { key: 'CLOSED', label: 'Closed' },
];

export function LicenceCaseDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<UpdateLicenceCaseRequest | null>(null);

  const [testOpen, setTestOpen] = useState(false);
  const [testType, setTestType] = useState<RtoTestType>('LEARNER_LICENCE');
  const [slotAt, setSlotAt] = useState('');
  const [rtoOffice, setRtoOffice] = useState('MH-12 Pune');
  const [bookingRef, setBookingRef] = useState('');

  const [feeOpen, setFeeOpen] = useState(false);
  const [feeKey, setFeeKey] = useState(() => generateRequestKey('govfee'));
  const [feeDesc, setFeeDesc] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDate, setFeeDate] = useState(todayIst());

  const caseQuery = useQuery({
    queryKey: queryKeys.licenceCases.detail(id),
    queryFn: ({ signal }) => staffApi.getLicenceCase(id, signal),
    enabled: Boolean(id),
  });

  const feesQuery = useQuery({
    queryKey: queryKeys.licenceCases.fees(id),
    queryFn: ({ signal }) => staffApi.listGovernmentFees(id, signal),
    enabled: Boolean(id),
  });

  const lc = caseQuery.data;

  const initDraftFromServer = () => {
    if (!lc) return;
    setDraft({
      handledBy: lc.handledBy,
      stage: lc.stage,
      llApplicationNo: lc.llApplicationNo ?? '',
      llNumber: lc.llNumber ?? '',
      llIssuedOn: lc.llIssuedOn ?? '',
      llExpiresOn: lc.llExpiresOn ?? '',
      dlNumber: lc.dlNumber ?? '',
      dlIssuedOn: lc.dlIssuedOn ?? '',
      note: '',
      version: lc.version,
    });
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.licenceCases.detail(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.licenceCases.fees(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.licenceCases.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.rtoTests.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
  };

  const updateMutation = useMutation({
    mutationFn: (body: UpdateLicenceCaseRequest) => staffApi.updateLicenceCase(id, body),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Licence case updated' });
      setIsEditing(false);
      refresh();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const bookTestMutation = useMutation({
    mutationFn: () =>
      staffApi.bookRtoTest(id, {
        testType,
        slotAt: datetimeLocalToIstIso(slotAt),
        rtoOffice: rtoOffice.trim() || null,
        bookingRef: bookingRef.trim() || null,
      }),
    onSuccess: (res) => {
      pushToast({
        tone: res.warning ? 'warning' : 'success',
        title: `${enumLabel(res.testType)} test booked`,
        description: res.warning || undefined,
      });
      setTestOpen(false);
      refresh();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Booking failed', description: errorDescription(err) }),
  });

  const addFeeMutation = useMutation({
    mutationFn: () =>
      staffApi.addGovernmentFee(id, {
        description: feeDesc.trim(),
        amount: feeAmount,
        paidOn: feeDate,
        requestKey: feeKey,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Government fee recorded' });
      setFeeOpen(false);
      setFeeDesc('');
      setFeeAmount('');
      setFeeKey(generateRequestKey('govfee'));
      void queryClient.invalidateQueries({ queryKey: ['billing'] });
      refresh();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Fee failed', description: errorDescription(err) }),
  });

  if (caseQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (caseQuery.isError || !lc) return <ErrorState error={caseQuery.error} onRetry={() => void caseQuery.refetch()} />;

  return (
    <div className="space-y-3">
      <Link to="/staff/licence" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to licence board
      </Link>

      <RecordForm
        title={`${lc.learnerName} — ${enumLabel(lc.vehicleType)} Licence`}
        subtitle={lc.courseName || 'Licence Case'}
        stages={STAGES}
        currentStage={lc.stage}
        canEdit
        isEditing={isEditing}
        onEditingChange={(next) => {
          if (next) initDraftFromServer();
          setIsEditing(next);
        }}
        isDirty={isEditing}
        saving={updateMutation.isPending}
        onSave={() => {
          if (!draft) return;
          updateMutation.mutate({
            ...draft,
            llApplicationNo: draft.llApplicationNo || null,
            llNumber: draft.llNumber || null,
            llIssuedOn: draft.llIssuedOn || null,
            llExpiresOn: draft.llExpiresOn || null,
            dlNumber: draft.dlNumber || null,
            dlIssuedOn: draft.dlIssuedOn || null,
            note: draft.note || null,
          });
        }}
        onDiscard={() => setIsEditing(false)}
        headerActions={
          <>
            <Button asChild size="sm" variant="secondary"><Link to={`/staff/learners/${lc.learnerId}`}>Open Learner</Link></Button>
            <Button size="sm" variant="primary" onClick={() => setTestOpen(true)}><CalendarPlus className="h-3.5 w-3.5" /> Book RTO Test</Button>
            <Button size="sm" variant="secondary" onClick={() => { setFeeKey(generateRequestKey('govfee')); setFeeOpen(true); }}><ReceiptIndianRupee className="h-3.5 w-3.5" /> Add Gov Fee</Button>
          </>
        }
      >
        <div className="space-y-5">
          {lc.missingDocuments.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              Missing verified documents: <strong>{lc.missingDocuments.join(', ')}</strong>
            </div>
          )}

          {isEditing && draft ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Stage">
                <Select value={draft.stage ?? lc.stage} onChange={(e) => setDraft({ ...draft, stage: e.target.value as LicenceStage })}>
                  {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </Select>
              </Field>
              <Field label="LL Application No"><Input value={draft.llApplicationNo ?? ''} onChange={(e) => setDraft({ ...draft, llApplicationNo: e.target.value })} /></Field>
              <Field label="LL Number"><Input value={draft.llNumber ?? ''} onChange={(e) => setDraft({ ...draft, llNumber: e.target.value })} /></Field>
              <Field label="LL Issued On"><Input type="date" value={draft.llIssuedOn ?? ''} onChange={(e) => setDraft({ ...draft, llIssuedOn: e.target.value })} /></Field>
              <Field label="LL Expires On"><Input type="date" value={draft.llExpiresOn ?? ''} onChange={(e) => setDraft({ ...draft, llExpiresOn: e.target.value })} /></Field>
              <Field label="DL Number"><Input value={draft.dlNumber ?? ''} onChange={(e) => setDraft({ ...draft, dlNumber: e.target.value })} /></Field>
              <Field label="DL Issued On"><Input type="date" value={draft.dlIssuedOn ?? ''} onChange={(e) => setDraft({ ...draft, dlIssuedOn: e.target.value })} /></Field>
              <Field label="Note" className="sm:col-span-2"><Input value={draft.note ?? ''} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></Field>
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <InfoItem label="Stage"><StatusBadge status={lc.stage} /></InfoItem>
              <InfoItem label="Handled By">{enumLabel(lc.handledBy)}</InfoItem>
              <InfoItem label="Mock Readiness"><Badge tone={lc.mockReady ? 'success' : 'warning'}>{lc.mockReady ? 'Ready' : 'Not Ready'}</Badge></InfoItem>
              <InfoItem label="LL Number">{lc.llNumber || '—'}</InfoItem>
              <InfoItem label="LL Issued"><DateTime value={lc.llIssuedOn} mode="dateOnly" /></InfoItem>
              <InfoItem label="DL Eligible (30d wait)"><DateTime value={lc.dlEligibleOn} mode="dateOnly" /></InfoItem>
              <InfoItem label="LL Expires (6m)"><DateTime value={lc.llExpiresOn} mode="dateOnly" /></InfoItem>
              <InfoItem label="Test Car">{lc.testVehicleCode || 'Not reserved'}</InfoItem>
              <InfoItem label="DL Number">{lc.dlNumber || '—'}</InfoItem>
            </dl>
          )}

          <div className="border-t border-slate-200 pt-4">
            <h3 className="mb-2 text-xs font-bold uppercase text-black">Government Fees (Non-GST)</h3>
            {feesQuery.isLoading ? <LoadingSkeleton rows={2} /> : !feesQuery.data?.length ? <EmptyState title="No government fees logged" /> : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
                {feesQuery.data.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2 p-2.5">
                    <div>
                      <p className="font-semibold text-black">{f.description}</p>
                      <p className="text-slate-600"><DateTime value={f.paidOn} mode="dateOnly" /></p>
                    </div>
                    <Money value={f.amount} className="font-semibold text-black" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </RecordForm>

      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent title="Book RTO Test" size="sm">
          <div className="space-y-3">
            <Field label="Test Type"><Select value={testType} onChange={(e) => setTestType(e.target.value as RtoTestType)}><option value="LEARNER_LICENCE">Learner Licence</option><option value="DRIVING">Driving Test</option></Select></Field>
            <Field label="Slot (IST)" required><Input type="datetime-local" value={slotAt} onChange={(e) => setSlotAt(e.target.value)} /></Field>
            <Field label="RTO Office"><Input value={rtoOffice} onChange={(e) => setRtoOffice(e.target.value)} /></Field>
            <Field label="Booking Ref"><Input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setTestOpen(false)}>Cancel</Button><Button variant="primary" disabled={!slotAt} loading={bookTestMutation.isPending} onClick={() => bookTestMutation.mutate()}>Book Test</Button></div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={feeOpen} onOpenChange={setFeeOpen}>
        <DialogContent title="Add Government Fee" description="Logged as a non-GST pass-through line item." size="sm">
          <div className="space-y-3">
            <Field label="Description" required><Input value={feeDesc} onChange={(e) => setFeeDesc(e.target.value)} placeholder="LL Form 2 Fee" /></Field>
            <Field label="Amount (₹)" required><Input type="number" step="0.01" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} /></Field>
            <Field label="Paid On" required><Input type="date" value={feeDate} onChange={(e) => setFeeDate(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setFeeOpen(false)}>Cancel</Button><Button variant="primary" disabled={!feeDesc.trim() || !feeAmount} loading={addFeeMutation.isPending} onClick={() => addFeeMutation.mutate()}>Record Fee</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
