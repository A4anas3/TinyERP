import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, UserRoundCheck, UserRoundPlus } from 'lucide-react';
import { DateTime } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { queryKeys } from '@/lib/queryKeys';
import { staffApi } from '../api';
import { useDebounce } from '../hooks/useDebounce';
import { errorDescription } from '../utils';

function NewLearnerFields({ form, update }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Field label="Date of birth" htmlFor="convert-dob" required>
        <Input id="convert-dob" type="date" required value={form.dateOfBirth} onChange={update('dateOfBirth')} />
      </Field>
      <Field label="Gender" htmlFor="convert-gender">
        <Select id="convert-gender" value={form.gender} onChange={update('gender')}>
          <option value="">Select…</option>
          <option value="FEMALE">Female</option>
          <option value="MALE">Male</option>
          <option value="OTHER">Other</option>
        </Select>
      </Field>
      <Field label="Address" htmlFor="convert-address" className="sm:col-span-2">
        <Input id="convert-address" value={form.address} onChange={update('address')} />
      </Field>
      <details className="border-t pt-3 sm:col-span-2">
        <summary className="cursor-pointer text-sm font-medium text-primary">Parent or guardian (optional)</summary>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Parent name" htmlFor="convert-parent-name">
            <Input id="convert-parent-name" value={form.parentName} onChange={update('parentName')} />
          </Field>
          <Field label="Parent phone" htmlFor="convert-parent-phone">
            <Input id="convert-parent-phone" type="tel" value={form.parentPhone} onChange={update('parentPhone')} />
          </Field>
          <Field label="Parent email" htmlFor="convert-parent-email" className="sm:col-span-2">
            <Input id="convert-parent-email" type="email" value={form.parentEmail} onChange={update('parentEmail')} />
          </Field>
          <CheckboxField className="sm:col-span-2" label="Parent has consent to view progress, licence & billing"
            checked={form.parentCanView} onChange={update('parentCanView')} />
        </div>
      </details>
    </div>
  );
}

function ProfileChoices({ matches, choice, choose, emailOwner }) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold">Who is this enquiry for?</legend>
      {matches.map((person) => (
        <label key={person.id} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5 has-disabled:cursor-default has-disabled:opacity-60">
          <input type="radio" name="profile" className="mt-1 size-4 shrink-0 accent-primary"
            checked={choice === person.id} disabled={Boolean(emailOwner && !person.emailMatch)}
            onChange={() => choose(person.id)} />
          <span className="min-w-0 flex-1 space-y-1 text-xs text-muted-foreground">
            <span className="flex flex-wrap items-center justify-between gap-1">
              <strong className="break-words text-sm text-foreground">{person.fullName}</strong>
              <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-secondary-foreground">
                {person.emailMatch ? 'Same email' : 'Same phone'}
              </span>
            </span>
            <span className="block">{person.learnerNo} · Born <DateTime value={person.dateOfBirth} mode="dateOnly" /></span>
            <span className="block break-words">{person.phone} · {person.email || 'No email'}</span>
          </span>
        </label>
      ))}
      {emailOwner ? (
        <p className="text-xs text-amber-800">This email belongs to {emailOwner.learnerNo}. For another person, enter a different email above.</p>
      ) : (
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5">
          <input type="radio" name="profile" className="size-4 shrink-0 accent-primary"
            checked={choice === 'new'} onChange={() => choose('new')} />
          <span className="text-sm font-medium">Different person · Create a separate profile</span>
        </label>
      )}
    </fieldset>
  );
}

export function ConvertEnquiryDialog({ enquiry, onClose, onConverted }) {
  const client = useQueryClient();
  const [form, setForm] = useState({
    email: enquiry.email ?? '', dateOfBirth: enquiry.dateOfBirth ?? '', gender: '',
    address: enquiry.pickupAddress ?? '', parentName: '', parentPhone: '', parentEmail: '', parentCanView: false,
  });
  const [choice, setChoice] = useState('');
  const [invalidEmail, setInvalidEmail] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const email = form.email.trim().toLowerCase();
  const checkedEmail = useDebounce(email, 300);
  const enquiryVersion = enquiry.version;
  const waiting = checkedEmail !== email;
  const lookup = useQuery({
    queryKey: queryKeys.enquiries.learnerMatches(enquiry.id, enquiryVersion, checkedEmail),
    queryFn: ({ signal }) => staffApi.learnerMatches(enquiry.id, { email: checkedEmail || null, enquiryVersion }, signal),
    enabled: !waiting && !invalidEmail,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const conversion = useMutation({
    mutationFn: (payload) => staffApi.convertEnquiry(enquiry.id, payload),
    onSuccess: onConverted,
    onError: (error) => {
      if (error.status === 409) {
        choose('');
        void lookup.refetch();
      }
    },
  });
  const matches = lookup.data ?? [];
  const emailOwner = matches.find((person) => person.emailMatch);
  const selected = matches.find((person) => person.id === choice && (!emailOwner || person.emailMatch));
  const creating = !matches.length || (choice === 'new' && !emailOwner);
  const dobDiffers = selected && enquiry.dateOfBirth && selected.dateOfBirth !== enquiry.dateOfBirth;
  const ready = !invalidEmail && !waiting && lookup.isSuccess && !lookup.isFetching;
  const canSubmit = ready && (creating ? Boolean(form.dateOfBirth) : selected && (!dobDiffers || confirmed));
  const stale = lookup.error?.code === 'ENQUIRY_CHANGED' || conversion.error?.code === 'ENQUIRY_CHANGED';

  function choose(id) {
    setChoice(id);
    setConfirmed(false);
  }

  function update(field) {
    return ({ target }) => {
      if (field === 'email') {
        choose('');
        setInvalidEmail(!target.validity.valid);
      }
      setForm({ ...form, [field]: target.type === 'checkbox' ? target.checked : target.value });
      if (conversion.isError) conversion.reset();
    };
  }

  function submit(event) {
    event.preventDefault();
    if (!canSubmit || conversion.isPending || stale) return;
    const contact = { email: email || null, enquiryVersion };
    conversion.mutate(creating
      ? { ...form, ...contact, reviewedLearnerIds: matches.map((person) => person.id) }
      : { ...contact, existingLearnerId: selected.id });
  }

  function close() {
    if (conversion.isPending) return;
    if (stale) void client.invalidateQueries({ queryKey: queryKeys.enquiries.detail(enquiry.id) });
    onClose();
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent title="Convert enquiry" size="md" showCloseButton={!conversion.isPending}
        description={<>{enquiry.fullName} · {enquiry.phone}{enquiry.dateOfBirth && <> · Born <DateTime value={enquiry.dateOfBirth} mode="dateOnly" /></>}</>}>
        <form onSubmit={submit} className="min-w-0 space-y-4">
          <fieldset disabled={conversion.isPending} className="min-w-0 space-y-4">
            <Field label="Learner email" htmlFor="convert-email" required={Boolean(enquiry.email)}
              hint={!enquiry.email && !email ? 'An email is needed for learner sign-in.' : undefined}
              error={invalidEmail ? 'Enter a valid learner email.' : undefined}>
              <Input id="convert-email" type="email" maxLength={150} required={Boolean(enquiry.email)}
                value={form.email} onChange={update('email')} />
            </Field>
            {stale ? (
              <p role="alert" className="text-sm text-amber-800">This enquiry changed. Close and reopen it to review the latest details.</p>
            ) : invalidEmail ? null : waiting || lookup.isPending || lookup.isFetching ? (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Checking for existing learners…
              </p>
            ) : lookup.isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 text-sm text-rose-700">
                Could not check for existing learners.
                <Button type="button" variant="secondary" onClick={() => lookup.refetch()}>Retry</Button>
              </div>
            ) : (
              <>
                {matches.length > 0 && <ProfileChoices matches={matches} choice={choice} choose={choose} emailOwner={emailOwner} />}
                {selected && (
                  <p className="rounded-md bg-secondary p-3 text-xs text-secondary-foreground">
                    This enquiry will open {selected.learnerNo}. The learner’s details, documents, courses and payments stay unchanged.
                  </p>
                )}
                {dobDiffers && (
                  <CheckboxField className="rounded-md bg-amber-50 p-3" checked={confirmed}
                    label="The birth dates differ. I verified this is the same person."
                    onChange={(e) => setConfirmed(e.target.checked)} />
                )}
                {creating && <NewLearnerFields form={form} update={update} />}
                {conversion.isError && <p role="alert" className="text-sm text-rose-700">{errorDescription(conversion.error)}</p>}
              </>
            )}
          </fieldset>
          <div className="flex flex-col-reverse gap-2 border-t pt-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={conversion.isPending} onClick={close}>{stale ? 'Close' : 'Cancel'}</Button>
            {ready && !stale && (
              <Button type="submit" loading={conversion.isPending} disabled={!canSubmit}>
                {creating ? <><UserRoundPlus /> Create New Learner</> : <><UserRoundCheck /> Use Existing Learner</>}
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
