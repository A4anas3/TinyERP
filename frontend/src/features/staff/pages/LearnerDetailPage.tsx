import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, Copy, ExternalLink, FileCheck2, Send } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import {
  ActivityPanel,
  DateTime,
  EmptyState,
  ErrorState,
  FileField,
  LoadingSkeleton,
  Money,
  RecordForm,
  type ActivityEntry,
} from '@/components/erp';
import { ProgressSummary } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { staffApi } from '../api';
import { InfoItem, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { enumLabel, errorDescription } from '../utils';
import type {
  DocumentType,
  EnrolmentFormLinkResponse,
  UpdateLearnerRequest,
  VehicleType,
} from '../types';

export function LearnerDetailPage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const activeTab = searchParams.get('tab') ?? 'profile';
  const setActiveTab = (tab: string) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', tab);
      return next;
    }, { replace: true });

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<UpdateLearnerRequest | null>(null);

  // Document upload / reject state
  const [docOpen, setDocOpen] = useState(false);
  const [docType, setDocType] = useState<DocumentType>('ID_PROOF');
  const [docLastFour, setDocLastFour] = useState('');
  const [uploadedDoc, setUploadedDoc] = useState<{ filePath: string; fileName: string; mimeType: string } | null>(null);
  const [rejectDocId, setRejectDocId] = useState<string | null>(null);

  // Enrolment state
  const [enrolOpen, setEnrolOpen] = useState(false);
  const [enrolCourse, setEnrolCourse] = useState('');
  const [enrolVehicle, setEnrolVehicle] = useState<VehicleType>('CAR');
  const [enrolLessons, setEnrolLessons] = useState('');
  const [enrolDiscount, setEnrolDiscount] = useState('0');
  const [formLink, setFormLink] = useState<EnrolmentFormLinkResponse | null>(null);
  const [cancelEnrolId, setCancelEnrolId] = useState<string | null>(null);

  // Progress vehicle switch
  const [progressType, setProgressType] = useState<'CAR' | 'SCOOTER'>('CAR');

  const learnerQuery = useQuery({
    queryKey: queryKeys.learners.detail(id),
    queryFn: ({ signal }) => staffApi.getLearner(id, signal),
    enabled: Boolean(id),
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.learners.history(id),
    queryFn: ({ signal }) => staffApi.getLearnerHistory(id, signal),
    enabled: Boolean(id) && ['enrolments', 'licence', 'history'].includes(activeTab),
  });

  const docsQuery = useQuery({
    queryKey: queryKeys.learners.documents(id),
    queryFn: ({ signal }) => staffApi.listLearnerDocuments(id, signal),
    enabled: Boolean(id) && activeTab === 'documents',
  });

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(true),
    queryFn: ({ signal }) => staffApi.listCourses(true, signal),
    enabled: enrolOpen,
  });

  const packagesQuery = useQuery({
    queryKey: queryKeys.scheduling.packages({ learnerId: id }),
    queryFn: ({ signal }) => staffApi.listPackages({ learnerId: id, page: 0, size: 20 }, signal),
    enabled: Boolean(id) && activeTab === 'packages',
  });

  const lessonsQuery = useQuery({
    queryKey: queryKeys.scheduling.lessons({ learnerId: id }),
    queryFn: ({ signal }) => staffApi.listLessons({ learnerId: id, page: 0, size: 50 }, signal),
    enabled: Boolean(id) && activeTab === 'lessons',
  });

  const progressQuery = useQuery({
    queryKey: queryKeys.learners.progress(id, progressType),
    queryFn: ({ signal }) => staffApi.getLearnerProgress(id, progressType, signal),
    enabled: Boolean(id) && activeTab === 'progress',
  });

  const invoicesQuery = useQuery({
    queryKey: queryKeys.billing.invoices({ learnerId: id }),
    queryFn: ({ signal }) => staffApi.listInvoices({ learnerId: id, page: 0, size: 20 }, signal),
    enabled: Boolean(id) && activeTab === 'billing',
  });

  const creditNotesQuery = useQuery({
    queryKey: queryKeys.billing.creditNotes(id),
    queryFn: ({ signal }) => staffApi.listCreditNotes(id, signal),
    enabled: Boolean(id) && activeTab === 'billing',
  });

  const learner = learnerQuery.data;

  const initDraftFromServer = () => {
    if (!learner) return;
    setDraft({
      fullName: learner.fullName,
      phone: learner.phone,
      email: learner.email ?? '',
      dateOfBirth: learner.dateOfBirth ?? '',
      gender: learner.gender ?? '',
      address: learner.address ?? '',
      pickupRequired: Boolean(learner.pickupRequired),
      pickupAddress: learner.pickupAddress ?? '',
      pickupArea: learner.pickupArea ?? '',
      wantsWomanInstructor: Boolean(learner.wantsWomanInstructor),
      parentName: learner.parentName ?? '',
      parentPhone: learner.parentPhone ?? '',
      parentEmail: learner.parentEmail ?? '',
      parentCanView: Boolean(learner.parentCanView),
      version: learner.version,
    });
  };

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.detail(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.history(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.documents(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
  };

  const updateMutation = useMutation({
    mutationFn: (body: UpdateLearnerRequest) => staffApi.updateLearner(id, body),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Learner updated' });
      setIsEditing(false);
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const addDocMutation = useMutation({
    mutationFn: () => {
      if (!uploadedDoc) throw new Error('Please upload a file first.');
      return staffApi.addLearnerDocument(id, {
        docType,
        idLastFour: docLastFour.trim() || null,
        ...uploadedDoc,
      });
    },
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document saved' });
      setDocOpen(false);
      setUploadedDoc(null);
      setDocLastFour('');
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Document save failed', description: errorDescription(err) }),
  });

  const verifyDocMutation = useMutation({
    mutationFn: (docId: string) => staffApi.verifyDocument(docId),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document verified' });
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Verify failed', description: errorDescription(err) }),
  });

  const rejectDocMutation = useMutation({
    mutationFn: ({ docId, reason }: { docId: string; reason: string }) =>
      staffApi.rejectDocument(docId, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Document rejected' });
      setRejectDocId(null);
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Reject failed', description: errorDescription(err) }),
  });

  const createEnrolMutation = useMutation({
    mutationFn: () =>
      staffApi.createEnrolment({
        learnerId: id,
        courseCode: enrolCourse,
        vehicleType: enrolVehicle,
        lessonsCount: enrolLessons ? Number(enrolLessons) : null,
        discountAmount: enrolDiscount || '0',
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enrolment draft created' });
      setEnrolOpen(false);
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Enrolment failed', description: errorDescription(err) }),
  });

  const sendFormMutation = useMutation({
    mutationFn: (enrolId: string) => staffApi.sendEnrolmentForm(enrolId),
    onSuccess: (res) => {
      setFormLink(res);
      pushToast({ tone: 'success', title: 'Signature link ready' });
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not send form', description: errorDescription(err) }),
  });

  const activateEnrolMutation = useMutation({
    mutationFn: (enrolId: string) => staffApi.activateEnrolment(enrolId),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enrolment activated', description: 'Invoice & training package created.' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.scheduling.packages({ learnerId: id }) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.billing.invoices({ learnerId: id }) });
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Activation failed', description: errorDescription(err) }),
  });

  const cancelEnrolMutation = useMutation({
    mutationFn: ({ enrolId, reason }: { enrolId: string; reason: string }) =>
      staffApi.cancelEnrolment(enrolId, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enrolment cancelled' });
      setCancelEnrolId(null);
      invalidateAll();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Cancel failed', description: errorDescription(err) }),
  });

  if (learnerQuery.isLoading) return <LoadingSkeleton rows={7} />;
  if (learnerQuery.isError || !learner) {
    return (
      <div className="space-y-3">
        <Link to="/staff/learners" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to learners
        </Link>
        <ErrorState error={learnerQuery.error} onRetry={() => void learnerQuery.refetch()} />
      </div>
    );
  }

  const history = historyQuery.data;
  const activityItems: ActivityEntry[] = [];
  if (history) {
    for (const log of history.stageLogs) {
      activityItems.push({
        id: `log-${log.id}`,
        type: 'history',
        title: `Licence stage: ${log.fromStage ? `${enumLabel(log.fromStage)} → ` : ''}${enumLabel(log.toStage)}`,
        body: log.note ?? undefined,
        author: log.changedByEmail,
        occurredAt: log.createdAt,
      });
    }
    for (const test of history.rtoTests) {
      activityItems.push({
        id: `test-${test.id}`,
        type: 'event',
        title: `${enumLabel(test.testType)} Test #${test.attemptNo} — ${enumLabel(test.status)}`,
        body: test.resultNote ?? undefined,
        author: test.resultByEmail,
        occurredAt: test.resultAt ?? test.slotAt,
      });
    }
    activityItems.sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  }

  const fullSigningUrl = formLink
    ? formLink.formPath.startsWith('http')
      ? formLink.formPath
      : `${window.location.origin}${formLink.formPath}`
    : '';

  return (
    <div className="space-y-3">
      <Link to="/staff/learners" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to learners
      </Link>

      <RecordForm
        title={learner.fullName}
        subtitle={`${learner.learnerNo} · ${learner.phone}`}
        canEdit={activeTab === 'profile'}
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
            email: draft.email || null,
            dateOfBirth: draft.dateOfBirth || null,
            gender: draft.gender || null,
            address: draft.address || null,
            pickupAddress: draft.pickupAddress || null,
            pickupArea: draft.pickupArea || null,
            parentName: draft.parentName || null,
            parentPhone: draft.parentPhone || null,
            parentEmail: draft.parentEmail || null,
          });
        }}
        onDiscard={() => setIsEditing(false)}
        smartStats={[
          { label: 'Lessons Left', count: learner.lessonsRemaining ?? 0, onClick: () => setActiveTab('packages') },
          { label: 'Fee Due', count: `₹${Number(learner.feeDue ?? 0).toFixed(0)}`, onClick: () => setActiveTab('billing') },
          { label: 'Docs', count: learner.documentsComplete ? 'Complete' : 'Pending', onClick: () => setActiveTab('documents') },
          { label: 'Licence', count: enumLabel(learner.licenceStage), onClick: () => setActiveTab('licence') },
        ]}
        summary={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge status={learner.status} />
            {learner.currentCourseName && <Badge tone="primary">{learner.currentCourseName}</Badge>}
            {!learner.canLogin && (
              <Badge tone="warning" icon={<AlertCircle className="h-3 w-3" />}>
                No login email set — learner cannot sign in
              </Badge>
            )}
            {learner.parentCanView && <Badge tone="info">Parent access enabled</Badge>}
          </div>
        }
        tabs={[
          { id: 'profile', label: 'Contact & Pickup' },
          { id: 'documents', label: 'Documents' },
          { id: 'enrolments', label: 'Enrolments' },
          { id: 'licence', label: 'Licence' },
          { id: 'packages', label: 'Packages' },
          { id: 'lessons', label: 'Lessons' },
          { id: 'progress', label: 'Progress' },
          { id: 'billing', label: 'Billing' },
          { id: 'history', label: 'History' },
        ]}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setIsEditing(false);
          setActiveTab(tab);
        }}
      >
        {activeTab === 'profile' && (
          isEditing && draft ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Full Name" required>
                <Input value={draft.fullName ?? ''} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} />
              </Field>
              <Field label="Phone" required>
                <Input value={draft.phone ?? ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
              </Field>
              <Field label="Email (for learner login)">
                <Input type="email" value={draft.email ?? ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
              </Field>
              <Field label="Date of Birth">
                <Input type="date" value={draft.dateOfBirth ?? ''} onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value })} />
              </Field>
              <Field label="Gender">
                <Select value={draft.gender ?? ''} onChange={(e) => setDraft({ ...draft, gender: e.target.value })}>
                  <option value="">Select…</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </Select>
              </Field>
              <Field label="Address">
                <Input value={draft.address ?? ''} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
              </Field>
              <CheckboxField
                label="Home pickup required"
                checked={Boolean(draft.pickupRequired)}
                onChange={(e) => setDraft({ ...draft, pickupRequired: e.target.checked })}
              />
              <CheckboxField
                label="Prefers woman instructor"
                checked={Boolean(draft.wantsWomanInstructor)}
                onChange={(e) => setDraft({ ...draft, wantsWomanInstructor: e.target.checked })}
              />
              <Field label="Pickup Address">
                <Input value={draft.pickupAddress ?? ''} onChange={(e) => setDraft({ ...draft, pickupAddress: e.target.value })} />
              </Field>
              <Field label="Pickup Area">
                <Input value={draft.pickupArea ?? ''} onChange={(e) => setDraft({ ...draft, pickupArea: e.target.value })} />
              </Field>
              <div className="sm:col-span-2 border-t border-slate-200 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase text-slate-600">Parent / Guardian Access</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="Parent Name">
                    <Input value={draft.parentName ?? ''} onChange={(e) => setDraft({ ...draft, parentName: e.target.value })} />
                  </Field>
                  <Field label="Parent Phone">
                    <Input value={draft.parentPhone ?? ''} onChange={(e) => setDraft({ ...draft, parentPhone: e.target.value })} />
                  </Field>
                  <Field label="Parent Email">
                    <Input type="email" value={draft.parentEmail ?? ''} onChange={(e) => setDraft({ ...draft, parentEmail: e.target.value })} />
                  </Field>
                </div>
                <CheckboxField
                  className="mt-2"
                  label="Parent has consent to view child progress, licence & billing"
                  checked={Boolean(draft.parentCanView)}
                  onChange={(e) => setDraft({ ...draft, parentCanView: e.target.checked })}
                />
              </div>
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <InfoItem label="Phone">{learner.phone}</InfoItem>
              <InfoItem label="Email">{learner.email || 'Not set'}</InfoItem>
              <InfoItem label="Date of Birth"><DateTime value={learner.dateOfBirth} mode="dateOnly" /></InfoItem>
              <InfoItem label="Gender">{learner.gender || '—'}</InfoItem>
              <InfoItem label="Address">{learner.address || '—'}</InfoItem>
              <InfoItem label="Pickup">{learner.pickupRequired ? `${learner.pickupAddress || 'Yes'} (${learner.pickupArea || '—'})` : 'No'}</InfoItem>
              <InfoItem label="Woman Instructor">{learner.wantsWomanInstructor ? 'Yes' : 'No'}</InfoItem>
              <InfoItem label="Parent">{learner.parentName ? `${learner.parentName} (${learner.parentPhone || '—'})` : '—'}</InfoItem>
              <InfoItem label="Parent Email">{learner.parentEmail || '—'}</InfoItem>
              <InfoItem label="Parent Consent">{learner.parentCanView ? 'Granted' : 'Not granted'}</InfoItem>
            </dl>
          )
        )}

        {activeTab === 'documents' && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setDocOpen(true)}>
                <FileCheck2 className="h-3.5 w-3.5" /> Upload Document
              </Button>
            </div>
            {docsQuery.isLoading ? (
              <LoadingSkeleton rows={3} />
            ) : docsQuery.isError ? (
              <ErrorState error={docsQuery.error} onRetry={() => void docsQuery.refetch()} />
            ) : !docsQuery.data?.length ? (
              <EmptyState title="No documents uploaded" description="Upload ID, address proof, age proof, and photo to complete verification." />
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {docsQuery.data.map((doc) => (
                  <div key={doc.id} className="flex flex-col gap-2 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-semibold text-black">
                        {enumLabel(doc.docType)}
                        {doc.idLastFour ? ` · •••• ${doc.idLastFour}` : ''}
                      </p>
                      <p className="truncate text-slate-700">{doc.fileName}</p>
                      {doc.rejectReason && <p className="text-rose-700">Rejected: {doc.rejectReason}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={doc.status} />
                      {doc.downloadUrl && (
                        <Button asChild variant="secondary" size="sm">
                          <a href={doc.downloadUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" /> Preview
                          </a>
                        </Button>
                      )}
                      {doc.status !== 'VERIFIED' && (
                        <Button
                          variant="success"
                          size="sm"
                          loading={verifyDocMutation.isPending}
                          onClick={() => verifyDocMutation.mutate(doc.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                        </Button>
                      )}
                      {doc.status !== 'REJECTED' && (
                        <Button variant="danger" size="sm" onClick={() => setRejectDocId(doc.id)}>
                          Reject
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'enrolments' && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setEnrolOpen(true)}>
                New Enrolment
              </Button>
            </div>
            {formLink && (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
                <p className="font-semibold">Signing link ready (expires <DateTime value={formLink.expiresAt} mode="datetime" />):</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code className="rounded bg-white px-2 py-1 text-[11px] break-all border border-emerald-200">{fullSigningUrl}</code>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard?.writeText(fullSigningUrl);
                      pushToast({ tone: 'success', title: 'Link copied' });
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </Button>
                </div>
              </div>
            )}
            {historyQuery.isLoading ? (
              <LoadingSkeleton rows={3} />
            ) : !history?.enrolments.length ? (
              <EmptyState title="No enrolments yet" description="Create an enrolment and send the signing link to the learner." />
            ) : (
              <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {history.enrolments.map((enrol) => (
                  <div key={enrol.id} className="flex flex-col gap-2 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-black">
                        {enrol.enrolmentNo} · {enrol.courseName} ({enumLabel(enrol.vehicleType)})
                      </p>
                      <p className="text-slate-700">
                        {enrol.lessonsCount ?? 0} lessons · Agreed <Money value={enrol.agreedPrice} />
                        {Number(enrol.discountAmount) > 0 && <> (disc. <Money value={enrol.discountAmount} />)</>}
                      </p>
                      {enrol.signedAt && (
                        <p className="text-emerald-800">
                          Signed by {enrol.signedByName} on <DateTime value={enrol.signedAt} mode="datetime" />
                        </p>
                      )}
                      {enrol.cancelReason && <p className="text-rose-700">Cancelled: {enrol.cancelReason}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={enrol.status} />
                      {enrol.formPdfDownloadUrl && (
                        <Button asChild size="sm" variant="secondary">
                          <a href={enrol.formPdfDownloadUrl} target="_blank" rel="noopener noreferrer">Signed PDF</a>
                        </Button>
                      )}
                      {(enrol.status === 'DRAFT' || enrol.status === 'AWAITING_SIGNATURE') && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={sendFormMutation.isPending}
                          onClick={() => sendFormMutation.mutate(enrol.id)}
                        >
                          <Send className="h-3.5 w-3.5" /> Send Form
                        </Button>
                      )}
                      {enrol.status === 'AWAITING_SIGNATURE' && (
                        <Button
                          size="sm"
                          variant="success"
                          loading={activateEnrolMutation.isPending}
                          onClick={() => activateEnrolMutation.mutate(enrol.id)}
                        >
                          Activate
                        </Button>
                      )}
                      {(enrol.status === 'DRAFT' || enrol.status === 'AWAITING_SIGNATURE' || enrol.status === 'ACTIVE') && (
                        <Button size="sm" variant="danger" onClick={() => setCancelEnrolId(enrol.id)}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'licence' && (
          historyQuery.isLoading ? <LoadingSkeleton rows={2} /> :
          !history?.licenceCases.length ? (
            <EmptyState title="No licence cases" description="Licence cases are created automatically for non-refresher courses." />
          ) : (
            <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {history.licenceCases.map((lc) => (
                <Link key={lc.id} to={`/staff/licence/${lc.id}`} className="flex items-center justify-between gap-2 p-3 text-xs hover:bg-indigo-50/40">
                  <div>
                    <p className="font-semibold text-black">{enumLabel(lc.vehicleType)} · {lc.courseName || 'Licence Case'}</p>
                    <p className="text-slate-700">LL: {lc.llNumber || 'Pending'} · Expires <DateTime value={lc.llExpiresOn} mode="dateOnly" /></p>
                  </div>
                  <StatusBadge status={lc.stage} />
                </Link>
              ))}
            </div>
          )
        )}

        {activeTab === 'packages' && (
          packagesQuery.isLoading ? <LoadingSkeleton rows={2} /> :
          !packagesQuery.data?.items.length ? (
            <EmptyState title="No lesson packages" description="Packages are created when an enrolment is activated." />
          ) : (
            <div className="space-y-2">
              {packagesQuery.data.items.map((pkg) => (
                <div key={pkg.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 p-3 text-xs">
                  <div>
                    <p className="font-semibold text-black">{pkg.courseName} ({enumLabel(pkg.vehicleType)})</p>
                    <p className="text-slate-700">
                      Total {pkg.lessonsTotal} · Used {pkg.lessonsUsed} · Booked {pkg.lessonsBooked} ·{' '}
                      <strong>Left {pkg.lessonsLeftToBook}</strong>
                    </p>
                    <p className="text-slate-600">
                      Usual: {pkg.usualInstructorName || 'Any'} · {pkg.usualVehicleCode || 'Any vehicle'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={pkg.status} />
                    <Button asChild size="sm" variant="primary">
                      <Link to={`/staff/scheduling?tab=slots&packageId=${pkg.id}`}>Find Slots</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'lessons' && (
          lessonsQuery.isLoading ? <LoadingSkeleton rows={3} /> :
          !lessonsQuery.data?.items.length ? (
            <EmptyState title="No lessons scheduled" />
          ) : (
            <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {lessonsQuery.data.items.map((ls) => (
                <div key={ls.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <div>
                    <p className="font-semibold text-black">{ls.lessonNo} · {enumLabel(ls.kind)}</p>
                    <p className="text-slate-700">
                      <DateTime value={ls.fromAt} mode="datetime" /> · {ls.instructorName || 'No instructor'} · {ls.vehicleCode || 'No vehicle'}
                    </p>
                  </div>
                  <StatusBadge status={ls.status} />
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'progress' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Button size="sm" variant={progressType === 'CAR' ? 'primary' : 'secondary'} onClick={() => setProgressType('CAR')}>Car</Button>
              <Button size="sm" variant={progressType === 'SCOOTER' ? 'primary' : 'secondary'} onClick={() => setProgressType('SCOOTER')}>Scooter</Button>
            </div>
            {progressQuery.isLoading ? (
              <LoadingSkeleton rows={4} />
            ) : progressQuery.isError ? (
              <ErrorState error={progressQuery.error} onRetry={() => void progressQuery.refetch()} />
            ) : progressQuery.data ? (
              <ProgressSummary progress={progressQuery.data} showStaffNotes />
            ) : (
              <EmptyState title="No progress recorded yet" />
            )}
          </div>
        )}

        {activeTab === 'billing' && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-black">Invoices</h3>
              {invoicesQuery.isLoading ? (
                <LoadingSkeleton rows={2} />
              ) : !invoicesQuery.data?.items.length ? (
                <EmptyState title="No invoices yet" />
              ) : (
                <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                  {invoicesQuery.data.items.map((inv) => (
                    <Link key={inv.id} to={`/staff/billing?tab=invoices&invoiceId=${inv.id}`} className="flex items-center justify-between gap-2 p-3 text-xs hover:bg-indigo-50/40">
                      <div>
                        <p className="font-mono font-semibold text-indigo-800">{inv.invoiceNo}</p>
                        <p className="text-slate-700"><DateTime value={inv.issuedOn} mode="dateOnly" /> · Total <Money value={inv.grandTotal} /></p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-rose-700">Due <Money value={inv.dueAmount} /></span>
                        <StatusBadge status={inv.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {(creditNotesQuery.data?.length ?? 0) > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase text-black">Credit Notes</h3>
                <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                  {creditNotesQuery.data?.map((cn) => (
                    <div key={cn.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                      <div>
                        <p className="font-mono font-semibold text-black">{cn.creditNoteNo}</p>
                        <p className="text-slate-700">{cn.reason || cn.invoiceNo}</p>
                      </div>
                      <Money value={cn.amount} className="font-semibold text-emerald-700" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <ActivityPanel title="Learner History" items={activityItems} emptyText="No history events recorded yet." />
        )}
      </RecordForm>

      {/* Upload Document Dialog */}
      <Dialog open={docOpen} onOpenChange={setDocOpen}>
        <DialogContent title="Upload Learner Document" size="sm">
          <div className="space-y-3">
            <Field label="Document Type" required>
              <Select value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)}>
                {(['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER'] as DocumentType[]).map((t) => (
                  <option key={t} value={t}>{enumLabel(t)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Last 4 digits of ID (optional)" hint="Never store full ID numbers.">
              <Input maxLength={4} value={docLastFour} onChange={(e) => setDocLastFour(e.target.value)} />
            </Field>
            <FileField
              label="Document File"
              category="learner-docs"
              required
              existingFileName={uploadedDoc?.fileName}
              onUploaded={({ filePath, fileName, mimeType }) =>
                setUploadedDoc({ filePath, fileName, mimeType })
              }
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDocOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={!uploadedDoc} loading={addDocMutation.isPending} onClick={() => addDocMutation.mutate()}>
                Save Document
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={Boolean(rejectDocId)}
        onOpenChange={(o) => !o && setRejectDocId(null)}
        title="Reject Document?"
        description="Provide a clear reason so the learner can upload a replacement."
        reasonLabel="Rejection reason"
        confirmLabel="Reject Document"
        loading={rejectDocMutation.isPending}
        onConfirm={(reason) => { if (rejectDocId) rejectDocMutation.mutate({ docId: rejectDocId, reason }); }}
      />

      {/* New Enrolment Dialog */}
      <Dialog open={enrolOpen} onOpenChange={setEnrolOpen}>
        <DialogContent title="Create Enrolment" size="sm">
          <div className="space-y-3">
            <Field label="Course" required>
              <Select value={enrolCourse} onChange={(e) => setEnrolCourse(e.target.value)}>
                <option value="">Select active course…</option>
                {(coursesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.code}>{c.name} (₹{c.price})</option>
                ))}
              </Select>
            </Field>
            <Field label="Vehicle Type" required>
              <Select value={enrolVehicle} onChange={(e) => setEnrolVehicle(e.target.value as VehicleType)}>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
                <option value="ANY">Any</option>
              </Select>
            </Field>
            <Field label="Lessons Count (Refresher only)">
              <Input type="number" min={1} value={enrolLessons} onChange={(e) => setEnrolLessons(e.target.value)} />
            </Field>
            <Field label="Discount Amount (₹)">
              <Input type="number" min={0} step="0.01" value={enrolDiscount} onChange={(e) => setEnrolDiscount(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEnrolOpen(false)}>Cancel</Button>
              <Button variant="primary" disabled={!enrolCourse} loading={createEnrolMutation.isPending} onClick={() => createEnrolMutation.mutate()}>
                Create Draft
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={Boolean(cancelEnrolId)}
        onOpenChange={(o) => !o && setCancelEnrolId(null)}
        title="Cancel Enrolment?"
        description="Cancelling closes the open licence case, cancels booked tests, and cancels future lessons for active enrolments."
        consequences="Any paid amount on an active enrolment may require owner settlement or refund."
        reasonLabel="Cancellation reason"
        confirmLabel="Cancel Enrolment"
        loading={cancelEnrolMutation.isPending}
        onConfirm={(reason) => { if (cancelEnrolId) cancelEnrolMutation.mutate({ enrolId: cancelEnrolId, reason }); }}
      />
    </div>
  );
}
