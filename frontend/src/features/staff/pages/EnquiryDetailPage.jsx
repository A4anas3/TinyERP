import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus, MessageSquarePlus, Phone, RotateCcw, UserPlus, XCircle } from 'lucide-react';
import { queryKeys } from '@/lib/queryKeys';
import { useToast } from '@/context/ToastContext';
import {
  ActivityPanel,
  DateTime,
  ErrorState,
  LoadingSkeleton,
  RecordForm,
} from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { staffApi } from '../api';
import { BookTrialDialog } from '../components/BookTrialDialog';
import { ConvertEnquiryDialog } from '../components/ConvertEnquiryDialog';
import { InfoItem, ReasonConfirmDialog, StatusBadge } from '../components/StaffShared';
import { datetimeLocalToIstIso, enumLabel, errorDescription, isoToIstDatetimeLocal } from '../utils';

const PIPELINE_STAGES = [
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
  const { state } = useLocation();
  const backToList = { pathname: '/staff/enquiries', search: state?.enquirySearch || '' };
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpChannel, setFollowUpChannel] = useState('CALL');
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpNext, setFollowUpNext] = useState('');
  const [trialOpen, setTrialOpen] = useState(false);
  const [cancelTrialOpen, setCancelTrialOpen] = useState(false);
  const [loseOpen, setLoseOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenNext, setReopenNext] = useState('');
  const [conversion, setConversion] = useState(null);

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
    mutationFn: (body) => staffApi.updateEnquiry(id, body),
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

  const cancelTrialMutation = useMutation({
    mutationFn: (reason) => staffApi.cancelTrial(id, reason),
    onSuccess: () => {
      pushToast({ tone: 'success', title: 'Trial cancelled' });
      setCancelTrialOpen(false);
      invalidate();
    },
    onError: (err) => pushToast({ tone: 'error', title: 'Cancel trial failed', description: errorDescription(err) }),
  });

  const loseMutation = useMutation({
    mutationFn: (reason) => staffApi.markEnquiryLost(id, reason),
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

  const onConverted = (learner) => {
    setConversion(null);
    pushToast({ tone: 'success', title: 'Enquiry linked', description: `${learner.learnerNo} · ${learner.fullName}` });
    void queryClient.invalidateQueries({ queryKey: queryKeys.learners.all() });
    invalidate();
    navigate(`/staff/learners/${learner.id}`);
  };

  if (enquiryQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (enquiryQuery.isError || !enq) {
    return (
      <div className="space-y-3">
        <Link to={backToList} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to enquiries
        </Link>
        <ErrorState error={enquiryQuery.error} onRetry={() => void enquiryQuery.refetch()} />
      </div>
    );
  }

  const isClosed = enq.status === 'CONVERTED' || enq.status === 'LOST';
  const guidance = {
    NEW: enq.trialRequested ? 'A trial was requested. Choose Book Trial to schedule it.' : 'Contact the learner, then record the conversation and set the next follow-up.',
    CONTACTED: enq.trialRequested ? 'A trial was requested. Choose Book Trial to schedule it.' : 'Follow up on the course or offer a trial. Convert when the learner is ready to join.',
    TRIAL_BOOKED: 'Confirm the trial time with the learner. Use Cancel Trial if their plans change.',
    TRIAL_DONE: 'Discuss the trial feedback and convert the enquiry if the learner wants to join.',
    CONVERTED: 'This enquiry is now a learner record. Open the learner to continue.',
    LOST: 'This enquiry is closed. Reopen it if the learner gets back in touch.',
  };
  const activityItems = enq.followUps.map((fu) => ({
    id: fu.id,
    type: 'follow_up',
    title: `${enumLabel(fu.channel)} Follow-up`,
    body: fu.note,
    author: fu.doneByEmail,
    occurredAt: fu.doneAt,
    nextActivityAt: fu.nextFollowUpAt,
  }));

  return (
    <div className="space-y-3">
      <Link to={backToList} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to enquiries
      </Link>

      <RecordForm
        title={enq.fullName}
        subtitle={`${enq.enquiryNo} · ${enumLabel(enq.source)}`}
        stages={PIPELINE_STAGES.map(stage => ({
          ...stage,
          completed: stage.key === 'NEW' || (stage.key === 'CONTACTED' && enq.followUps.length > 0) ||
            (stage.key === 'TRIAL_BOOKED' && Boolean(enq.trialAt)) ||
            (stage.key === 'TRIAL_DONE' && Boolean(enq.trialFeedback)),
        }))}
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
          if (draft.vehicleType === 'ANY') {
            document.getElementById('enquiry-vehicle-type')?.focus();
            return;
          }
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
              <Button type="button" variant="success" size="sm" onClick={() => setConversion(enq)}>
                <UserPlus className="h-3.5 w-3.5" /> Convert to learner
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
        summary={!isEditing && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="text-sm font-semibold">{isClosed ? 'Outcome' : 'Next step'}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{guidance[enq.status]}</p>
              {!isClosed && enq.nextFollowUpAt && (
                <p className="mt-1 text-xs">Follow up by <DateTime value={enq.nextFollowUpAt} highlightOverdue showTz /></p>
              )}
            </div>
            {!isClosed && <div className="flex flex-wrap gap-2">
              {enq.phone && <Button asChild variant="secondary" size="sm">
                <a href={`tel:${enq.phone}`}><Phone aria-hidden="true" />Call {enq.phone}</a>
              </Button>}
              <Button size="sm" onClick={() => setFollowUpOpen(true)}>
                <MessageSquarePlus aria-hidden="true" />Log follow-up
              </Button>
            </div>}
          </div>
        )}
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
            <Field label="Full Name" htmlFor="enquiry-full-name" required>
              <Input id="enquiry-full-name" value={draft.fullName ?? ''} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} />
            </Field>
            <Field label="Phone" htmlFor="enquiry-phone" required>
              <Input id="enquiry-phone" value={draft.phone ?? ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
            </Field>
            <Field label="Email" htmlFor="enquiry-email">
              <Input id="enquiry-email" type="email" value={draft.email ?? ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
            </Field>
            <Field label="Date of Birth" htmlFor="enquiry-date-of-birth">
              <Input id="enquiry-date-of-birth" type="date" value={draft.dateOfBirth ?? ''} onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Source" htmlFor="enquiry-source">
              <Select id="enquiry-source" value={draft.source ?? 'CALL'} onChange={(e) => setDraft({ ...draft, source: e.target.value })}>
                {(['CALL', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL']).map((s) => (
                  <option key={s} value={s}>{enumLabel(s)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Vehicle Type" htmlFor="enquiry-vehicle-type" error={draft.vehicleType === 'ANY' ? 'Choose Car or Scooter to save this enquiry.' : undefined}>
              <Select id="enquiry-vehicle-type" value={draft.vehicleType ?? 'CAR'} onChange={(e) => setDraft({ ...draft, vehicleType: e.target.value })}>
                <option value="CAR">Car</option>
                <option value="SCOOTER">Scooter</option>
                <option value="ANY">Any</option>
              </Select>
            </Field>
            <Field label="Course" htmlFor="enquiry-course">
              <Select id="enquiry-course" value={draft.courseCode ?? ''} onChange={(e) => setDraft({ ...draft, courseCode: e.target.value })}>
                <option value="">Select course…</option>
                {(coursesQuery.data ?? []).map((c) => (
                  <option key={c.id} value={c.code}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Assigned To (Email)" htmlFor="enquiry-assigned-to-email">
              <Input id="enquiry-assigned-to-email" value={draft.assignedToEmail ?? ''} onChange={(e) => setDraft({ ...draft, assignedToEmail: e.target.value })} />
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
            <Field label="Pickup Address" htmlFor="enquiry-pickup-address">
              <Input id="enquiry-pickup-address" value={draft.pickupAddress ?? ''} onChange={(e) => setDraft({ ...draft, pickupAddress: e.target.value })} />
            </Field>
            <Field label="Pickup Area" htmlFor="enquiry-pickup-area">
              <Input id="enquiry-pickup-area" value={draft.pickupArea ?? ''} onChange={(e) => setDraft({ ...draft, pickupArea: e.target.value })} />
            </Field>
          </div>
        ) : (
          <div className="space-y-5">
            <section>
              <h2 className="mb-3 text-sm font-semibold text-primary">Contact details</h2>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&_dd]:wrap-anywhere">
                <InfoItem label="Learner Phone">{enq.phone}</InfoItem>
                <InfoItem label="Email">{enq.email || '—'}</InfoItem>
                <InfoItem label="Date of Birth"><DateTime value={enq.dateOfBirth} mode="dateOnly" /></InfoItem>
                <InfoItem label="Caller">{enq.enquirerName ? `${enq.enquirerName} (${enq.enquirerRelation || 'Caller'})` : 'Self'}</InfoItem>
                <InfoItem label="Caller Phone">{enq.enquirerPhone || '—'}</InfoItem>
                <InfoItem label="Assigned to">{enq.assignedToEmail || 'Unassigned'}</InfoItem>
              </dl>
            </section>
            <section className="border-t pt-4">
              <h2 className="mb-3 text-sm font-semibold text-primary">Course and preferences</h2>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InfoItem label="Course">{enq.courseName || 'Not selected'}</InfoItem>
                <InfoItem label="Vehicle Type"><StatusBadge status={enq.vehicleType} /></InfoItem>
                <InfoItem label="Has Learner Licence">{enq.hasLearnerLicence ? 'Yes' : 'No'}</InfoItem>
                <InfoItem label="Woman Instructor">{enq.wantsWomanInstructor ? 'Requested' : 'No preference'}</InfoItem>
                <InfoItem label="Home Pickup">
                  {enq.pickupRequired ? `${enq.pickupAddress || 'Yes'} (${enq.pickupArea || '—'})` : 'No'}
                </InfoItem>
              </dl>
            </section>
            <section className="border-t pt-4">
              <h2 className="mb-3 text-sm font-semibold text-primary">Follow-up and trial</h2>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <InfoItem label="Next Follow-up">
                  <DateTime value={enq.nextFollowUpAt} mode="datetime" highlightOverdue={!isClosed} />
                </InfoItem>
                <InfoItem label="Trial">{enq.trialAt ? <><DateTime value={enq.trialAt} mode="datetime" /> · {enq.trialInstructorName || ''}</> : 'Not booked'}</InfoItem>
                {enq.trialFeedback && <InfoItem label="Trial Feedback">{enq.trialFeedback}</InfoItem>}
                {enq.lostReason && <InfoItem label="Lost Reason"><span className="text-rose-700">{enq.lostReason}</span></InfoItem>}
              </dl>
            </section>
          </div>
        )}
      </RecordForm>

      {/* Add Follow-up */}
      <Dialog open={followUpOpen} onOpenChange={setFollowUpOpen}>
        <DialogContent title="Add Follow-up" description={`Record your conversation with ${enq.fullName} and plan the next contact.`} size="sm">
          <div className="space-y-3">
            <Field label="Channel" htmlFor="enquiry-channel" required>
              <Select id="enquiry-channel" value={followUpChannel} onChange={(e) => setFollowUpChannel(e.target.value)}>
                {(['CALL', 'WHATSAPP', 'WALK_IN', 'EMAIL']).map((ch) => (
                  <option key={ch} value={ch}>{enumLabel(ch)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Note" htmlFor="enquiry-note" required>
              <Textarea id="enquiry-note" value={followUpNote} onChange={(e) => setFollowUpNote(e.target.value)} placeholder="Asked about weekend lessons. Call back after 5 pm." />
            </Field>
            <Field label="Next Follow-up (IST)" htmlFor="enquiry-next-follow-up-ist" required={!isClosed}>
              <Input id="enquiry-next-follow-up-ist" type="datetime-local" value={followUpNext} onChange={(e) => setFollowUpNext(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setFollowUpOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                loading={followUpMutation.isPending}
                disabled={!followUpNote.trim() || (!isClosed && !followUpNext)}
                onClick={() => followUpMutation.mutate()}
              >
                Save Follow-up
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Book Trial */}
      {trialOpen && (
        <BookTrialDialog
          enquiry={enq}
          onClose={() => setTrialOpen(false)}
          onBooked={(updated) => {
            pushToast({
              tone: 'success',
              title: 'Trial lesson booked',
              description: updated?.trialInstructorName ? `Instructor: ${updated.trialInstructorName}` : undefined,
            });
            setTrialOpen(false);
            invalidate();
          }}
        />
      )}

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
            <Field label="Next Follow-up (IST)" htmlFor="enquiry-reopen-time" required>
              <Input id="enquiry-reopen-time"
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

      {conversion && (
        <ConvertEnquiryDialog
          enquiry={conversion}
          onClose={() => setConversion(null)}
          onConverted={onConverted}
        />
      )}
    </div>
  );
}
