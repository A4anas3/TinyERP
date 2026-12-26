import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, RotateCcw, UserPlus, XCircle } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import {
  ActivityPanel,
  DateTime,
  ErrorState,
  LoadingSkeleton,
  RecordForm,
  type ActivityEntry,
  type PipelineStage,
} from '@/components/erp';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/Field';
import { staffApi } from '../api';
import { InfoItem, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, isoToIstDatetimeLocal } from '../utils';
import type {
  ConvertEnquiryRequest,
  EnquirySource,
  FollowUpChannel,
  UpdateEnquiryRequest,
  VehicleType,
} from '../types';

const PIPELINE_STAGES: PipelineStage[] = [
  { key: 'NEW', label: 'New' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'TRIAL_BOOKED', label: 'Trial Booked' },
  { key: 'TRIAL_DONE', label: 'Trial Done' },
  { key: 'CONVERTED', label: 'Converted', tone: 'success' },
  { key: 'LOST', label: 'Lost', tone: 'danger' },
];

export function EnquiryDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<UpdateEnquiryRequest | null>(null);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpChannel, setFollowUpChannel] = useState<FollowUpChannel>('CALL');
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpNext, setFollowUpNext] = useState('');
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialAt, setTrialAt] = useState('');
  const [cancelTrialOpen, setCancelTrialOpen] = useState(false);
  const [loseOpen, setLoseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenNext, setReopenNext] = useState('');
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertForm, setConvertForm] = useState<ConvertEnquiryRequest>({});

  const enquiryQuery = useQuery({
    queryKey: queryKeys.enquiries.detail(id),
    queryFn: ({ signal }) => staffApi.getEnquiry(id, signal),
    enabled: Boolean(id),
  });

  const coursesQuery = useQuery({
    queryKey: queryKeys.courses.list(true),
    queryFn: ({ signal }) => staffApi.listCourses(true, signal),
  });

  const enq = enquiryQuery.data;

  const initDraftFromServer = () => {
    if (!enq) return;
    setDraft({
      fullName: enq.fullName,
      phone: enq.phone,
      email: enq.email ?? '',
      dateOfBirth: enq.dateOfBirth ?? '',
      enquirerName: enq.enquirerName ?? '',
      enquirerRelation: enq.enquirerRelation ?? '',
      enquirerPhone: enq.enquirerPhone ?? '',
      source: enq.source,
      vehicleType: enq.vehicleType,
      courseCode: enq.courseCode ?? '',
      hasLearnerLicence: enq.hasLearnerLicence,
      pickupRequired: enq.pickupRequired,
      pickupAddress: enq.pickupAddress ?? '',
      pickupArea: enq.pickupArea ?? '',
      wantsWomanInstructor: enq.wantsWomanInstructor,
      trialRequested: enq.trialRequested,
      assignedToEmail: enq.assignedToEmail ?? '',
      version: enq.version,
    });
  };

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.enquiries.detail(id) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.enquiries.all() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.today.staff() });
  };

  const updateMutation = useMutation({
    mutationFn: (body: UpdateEnquiryRequest) => staffApi.updateEnquiry(id, body),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enquiry updated' });
      setIsEditing(false);
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Update failed', description: errorDescription(err) }),
  });

  const followUpMutation = useMutation({
    mutationFn: () =>
      staffApi.addFollowUp(id, {
        channel: followUpChannel,
        note: followUpNote.trim(),
        nextFollowUpAt: followUpNext ? datetimeLocalToIstIso(followUpNext) : null,
      }),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Follow-up logged' });
      setFollowUpOpen(false);
      setFollowUpNote('');
      setFollowUpNext('');
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not log follow-up', description: errorDescription(err) }),
  });

  const trialMutation = useMutation({
    mutationFn: () => staffApi.bookTrial(id, datetimeLocalToIstIso(trialAt)),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Trial lesson booked' });
      setTrialOpen(false);
      setTrialAt('');
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Could not book trial', description: errorDescription(err) }),
  });

  const cancelTrialMutation = useMutation({
    mutationFn: (reason: string) => staffApi.cancelTrial(id, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Trial cancelled' });
      setCancelTrialOpen(false);
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Cancel trial failed', description: errorDescription(err) }),
  });

  const loseMutation = useMutation({
    mutationFn: (reason: string) => staffApi.markEnquiryLost(id, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enquiry marked lost' });
      setLoseOpen(false);
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Failed to mark lost', description: errorDescription(err) }),
  });

  const reopenMutation = useMutation({
    mutationFn: () => staffApi.reopenEnquiry(id, datetimeLocalToIstIso(reopenNext)),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Enquiry reopened' });
      setReopenOpen(false);
      setReopenNext('');
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Reopen failed', description: errorDescription(err) }),
  });

  const convertMutation = useMutation({
    mutationFn: () => staffApi.convertEnquiry(id, convertForm),
    onSuccess: (learner) => {
      pushToast({ tone: 'success', title: 'Converted to learner', description: `${learner.learnerNo} ready for enrolment.` });
      void queryClient.invalidateQueries({ queryKey: queryKeys.learners.all() });
      invalidate();
      navigate(`/staff/learners/${learner.id}`);
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Conversion failed', description: errorDescription(err) }),
  });

  if (enquiryQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (enquiryQuery.isError || !enq) {
    return (
      <div className="space-y-3">
        <Link to="/staff/enquiries" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to enquiries
        </Link>
        <ErrorState error={enquiryQuery.error} onRetry={() => void enquiryQuery.refetch()} />
      </div>
    );
  }

  const isClosed = enq.status === 'CONVERTED' || enq.status === 'LOST';
  const activityItems: ActivityEntry[] = enq.followUps.map((fu) => ({
    id: fu.id,
    type: 'follow_up',
    title: `${enumLabel(fu.channel)} Follow-up`,
    body: fu.note,
    author: fu.doneByEmail,
    occurredAt: fu.doneAt,
    nextActivityAt: fu.nextFollowUpAt,
  }));

  const openConvert = () => {
    setConvertForm({
      dateOfBirth: enq.dateOfBirth ?? '',
      email: enq.email ?? '',
      gender: '',
      address: enq.pickupAddress ?? '',
      parentName: '',
      parentPhone: '',
      parentEmail: '',
      parentCanView: false,
    });
    setConvertOpen(true);
  };

  return (
    <div className="space-y-3">
      <Link to="/staff/enquiries" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to enquiries
      </Link>

      <RecordForm
        title={enq.fullName}
        subtitle={`${enq.enquiryNo} · ${enumLabel(enq.source)}`}
        stages={PIPELINE_STAGES}
        currentStage={enq.status}
        canEdit={!isClosed}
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
            courseCode: draft.courseCode || null,
            enquirerName: draft.enquirerName || null,
            enquirerRelation: draft.enquirerRelation || null,
            enquirerPhone: draft.enquirerPhone || null,
            pickupAddress: draft.pickupAddress || null,
            pickupArea: draft.pickupArea || null,
            assignedToEmail: draft.assignedToEmail || null,
          });
        }}
        onDiscard={() => setIsEditing(false)}
        headerActions={
          <>
            {enq.learnerId && (
              <Button asChild variant="primary" size="sm">
                <Link to={`/staff/learners/${enq.learnerId}`}>Open Learner</Link>
              </Button>
            )}
            {!isClosed && enq.status !== 'TRIAL_BOOKED' && (
              <Button type="button" variant="secondary" size="sm" onClick={() => setTrialOpen(true)}>
                <CalendarPlus className="h-3.5 w-3.5" /> Book Trial
              </Button>
            )}
            {enq.status === 'TRIAL_BOOKED' && (
              <Button type="button" variant="warning" size="sm" onClick={() => setCancelTrialOpen(true)}>
                <XCircle className="h-3.5 w-3.5" /> Cancel Trial
              </Button>
            )}
            {!isClosed && (
              <Button type="button" variant="success" size="sm" onClick={openConvert}>
                <UserPlus className="h-3.5 w-3.5" /> Convert
              </Button>
            )}
            {!isClosed && (
              <Button type="button" variant="danger" size="sm" onClick={() => setLoseOpen(true)}>
                Mark Lost
              </Button>
            )}
            {enq.status === 'LOST' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setReopenNext(isoToIstDatetimeLocal(new Date(Date.now() + 86_400_000).toISOString()));
                  setReopenOpen(true);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reopen
              </Button>
            )}
          </>
        }
        chatter={
          <ActivityPanel
            title="Follow-ups"
            items={activityItems}
            onAddFollowUp={!isClosed ? () => setFollowUpOpen(true) : undefined}
            emptyText="No follow-ups recorded yet."
          />
        }
      >
        {isEditing && draft ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Full Name" required>
              <Input value={draft.fullName ?? ''} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} />
            </Field>
            <Field label="Phone" required>
              <Input value={draft.phone ?? ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={draft.email ?? ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            </Field>
            <Field label="Date of Birth">
              <Input type="date" value={draft.dateOfBirth ?? ''} onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Source">
              <Select value={draft.source ?? 'CALL'} onChange={(e) => setDraft({ ...draft, source: e.target.value as EnquirySource })}>
                {(['CALL', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL'] as EnquirySource[]).map((s) => (
                  <option key={s} value={s}>{enumLabel(s)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Vehicle Type">
              <Select value={draft.vehicleType ?? 'CAR'} onChange={(e) => setDraft({ ...draft, vehicleType: e.target.value as VehicleType })}>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
                <option value="ANY">Any</option>
              </Select>
            </Field>
            <Field label="Course">
              <Select value={draft.courseCode ?? ''} onChange={(e) => setDraft({ ...draft, courseCode: e.target.value })}>
                <option value="">Select course…</option>
                {(coursesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.code}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Assigned To (Email)">
              <Input value={draft.assignedToEmail ?? ''} onChange={(e) => setDraft({ ...draft, assignedToEmail: e.target.value })} />
            </Field>
            <CheckboxField
              label="Has Learner's Licence"
              checked={Boolean(draft.hasLearnerLicence)}
              onChange={(e) => setDraft({ ...draft, hasLearnerLicence: e.target.checked })}
            />
            <CheckboxField
              label="Prefers woman instructor"
              checked={Boolean(draft.wantsWomanInstructor)}
              onChange={(e) => setDraft({ ...draft, wantsWomanInstructor: e.target.checked })}
            />
            <CheckboxField
              label="Home pickup required"
              checked={Boolean(draft.pickupRequired)}
              onChange={(e) => setDraft({ ...draft, pickupRequired: e.target.checked })}
            />
            <Field label="Pickup Address">
              <Input value={draft.pickupAddress ?? ''} onChange={(e) => setDraft({ ...draft, pickupAddress: e.target.value })} />
            </Field>
            <Field label="Pickup Area">
              <Input value={draft.pickupArea ?? ''} onChange={(e) => setDraft({ ...draft, pickupArea: e.target.value })} />
            </Field>
          </div>
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <InfoItem label="Learner Phone">{enq.phone}</InfoItem>
            <InfoItem label="Email">{enq.email || '—'}</InfoItem>
            <InfoItem label="Date of Birth"><DateTime value={enq.dateOfBirth} mode="dateOnly" /></InfoItem>
            <InfoItem label="Course">{enq.courseName || 'Not selected'}</InfoItem>
            <InfoItem label="Vehicle Type"><StatusBadge status={enq.vehicleType} /></InfoItem>
            <InfoItem label="Has Learner Licence">{enq.hasLearnerLicence ? 'Yes' : 'No'}</InfoItem>
            <InfoItem label="Woman Instructor">{enq.wantsWomanInstructor ? 'Requested' : 'No preference'}</InfoItem>
            <InfoItem label="Home Pickup">
              {enq.pickupRequired ? `${enq.pickupAddress || 'Yes'} (${enq.pickupArea || '—'})` : 'No'}
            </InfoItem>
            <InfoItem label="Next Follow-up">
              <DateTime value={enq.nextFollowUpAt} mode="datetime" highlightOverdue />
            </InfoItem>
            <InfoItem label="Caller">{enq.enquirerName ? `${enq.enquirerName} (${enq.enquirerRelation || 'Caller'})` : 'Self'}</InfoItem>
            <InfoItem label="Caller Phone">{enq.enquirerPhone || '—'}</InfoItem>
            <InfoItem label="Trial">{enq.trialAt ? <><DateTime value={enq.trialAt} mode="datetime" /> · {enq.trialInstructorName || ''}</> : 'Not booked'}</InfoItem>
            {enq.trialFeedback && <InfoItem label="Trial Feedback">{enq.trialFeedback}</InfoItem>}
            {enq.lostReason && <InfoItem label="Lost Reason"><span className="text-rose-700">{enq.lostReason}</span></InfoItem>}
          </dl>
        )}
      </RecordForm>

      {/* Add Follow-up */}
      <Dialog open={followUpOpen} onOpenChange={setFollowUpOpen}>
        <DialogContent title="Add Follow-up" size="sm">
          <div className="space-y-3">
            <Field label="Channel" required>
              <Select value={followUpChannel} onChange={(e) => setFollowUpChannel(e.target.value as FollowUpChannel)}>
                {(['CALL', 'WHATSAPP', 'WALK_IN', 'EMAIL'] as FollowUpChannel[]).map((ch) => (
                  <option key={ch} value={ch}>{enumLabel(ch)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Note" required>
              <Textarea value={followUpNote} onChange={(e) => setFollowUpNote(e.target.value)} placeholder="Summary of conversation…" />
            </Field>
            <Field label="Next Follow-up (IST)" required={!isClosed}>
              <Input type="datetime-local" value={followUpNext} onChange={(e) => setFollowUpNext(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFollowUpOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                loading={followUpMutation.isPending}
                disabled={!followUpNote.trim()}
                onClick={() => followUpMutation.mutate()}
              >
                Save Follow-up
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Book Trial */}
      <Dialog open={trialOpen} onOpenChange={setTrialOpen}>
        <DialogContent title="Book Trial Lesson" size="sm">
          <div className="space-y-3">
            <Field label="Trial Date & Time (IST)" required>
              <Input type="datetime-local" value={trialAt} onChange={(e) => setTrialAt(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setTrialOpen(false)}>Cancel</Button>
              <Button variant="primary" loading={trialMutation.isPending} disabled={!trialAt} onClick={() => trialMutation.mutate()}>
                Book Trial
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Trial */}
      <ReasonConfirmDialog
        open={cancelTrialOpen}
        onOpenChange={setCancelTrialOpen}
        title="Cancel Trial Lesson?"
        description="This releases the instructor and vehicle reserved for the trial."
        reasonLabel="Cancellation reason"
        required={false}
        confirmLabel="Cancel Trial"
        tone="warning"
        loading={cancelTrialMutation.isPending}
        onConfirm={(reason) => cancelTrialMutation.mutate(reason)}
      />

      {/* Mark Lost */}
      <ReasonConfirmDialog
        open={loseOpen}
        onOpenChange={setLoseOpen}
        title="Mark Enquiry as Lost?"
        description="Any booked trial lesson will be cancelled. You can reopen this enquiry later."
        reasonLabel="Lost reason"
        confirmLabel="Mark Lost"
        tone="danger"
        loading={loseMutation.isPending}
        onConfirm={(reason) => loseMutation.mutate(reason)}
      />

      {/* Reopen */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent title="Reopen Enquiry" size="sm">
          <div className="space-y-3">
            <Field label="Next Follow-up (IST)" required>
              <Input
                type="datetime-local"
                value={reopenNext}
                onChange={(e) => setReopenNext(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReopenOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                loading={reopenMutation.isPending}
                disabled={!reopenNext}
                onClick={() => reopenMutation.mutate()}
              >
                Reopen Enquiry
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Convert to Learner */}
      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent
          title="Convert Enquiry to Learner"
          description="Existing contact and preference values are preserved. Fill in only missing details."
          size="md"
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Date of Birth">
                <Input
                  type="date"
                  value={convertForm.dateOfBirth ?? ''}
                  onChange={(e) => setConvertForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                />
              </Field>
              <Field label="Email (for learner login)" hint="Learners without email cannot sign in.">
                <Input
                  type="email"
                  value={convertForm.email ?? ''}
                  onChange={(e) => setConvertForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <Field label="Gender">
                <Select
                  value={convertForm.gender ?? ''}
                  onChange={(e) => setConvertForm((f) => ({ ...f, gender: e.target.value }))}
                >
                  <option value="">Select…</option>
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </Select>
              </Field>
              <Field label="Address">
                <Input
                  value={convertForm.address ?? ''}
                  onChange={(e) => setConvertForm((f) => ({ ...f, address: e.target.value }))}
                />
              </Field>
            </div>
            <div className="border-t border-slate-200 pt-3">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-600">Parent / Guardian (optional)</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Parent Name">
                  <Input
                    value={convertForm.parentName ?? ''}
                    onChange={(e) => setConvertForm((f) => ({ ...f, parentName: e.target.value }))}
                  />
                </Field>
                <Field label="Parent Phone">
                  <Input
                    value={convertForm.parentPhone ?? ''}
                    onChange={(e) => setConvertForm((f) => ({ ...f, parentPhone: e.target.value }))}
                  />
                </Field>
                <Field label="Parent Email" className="sm:col-span-2">
                  <Input
                    type="email"
                    value={convertForm.parentEmail ?? ''}
                    onChange={(e) => setConvertForm((f) => ({ ...f, parentEmail: e.target.value }))}
                  />
                </Field>
              </div>
              <CheckboxField
                className="mt-2"
                label="Parent has consent to view progress, licence & billing"
                checked={Boolean(convertForm.parentCanView)}
                onChange={(e) => setConvertForm((f) => ({ ...f, parentCanView: e.target.checked }))}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button variant="secondary" onClick={() => setConvertOpen(false)}>Cancel</Button>
              <Button variant="success" loading={convertMutation.isPending} onClick={() => convertMutation.mutate()}>
                Convert to Learner
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
