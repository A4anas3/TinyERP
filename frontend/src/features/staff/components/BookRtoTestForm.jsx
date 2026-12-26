import { useState } from 'react';
import { addMinutes, differenceInCalendarDays, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { formatDateOnly } from '@/lib/datetime';
import { datetimeLocalToIstIso, isoToIstDatetimeLocal } from '../utils';

const bookingErrors = {
  DOCUMENTS_INCOMPLETE: 'Open Docs and verify the required documents before booking a learner’s licence test.',
  INVALID_STAGE_FOR_TEST: 'This test is unavailable at the current stage. Check the licence case before booking.',
  LL_REQUIRED: 'Enter the learner’s licence issue and expiry dates in the case before booking a driving test.',
  TEST_ALREADY_BOOKED: 'A test is already booked. Open RTO Tests to record the result or cancel the booking.',
};

const stageMessages = {
  DOCS_PENDING: bookingErrors.DOCUMENTS_INCOMPLETE,
  LL_TEST_BOOKED: bookingErrors.TEST_ALREADY_BOOKED,
  DL_TEST_BOOKED: bookingErrors.TEST_ALREADY_BOOKED,
  LL_EXPIRED: 'The learner’s licence has expired. Update the licence details before booking a driving test.',
  PASSED: 'The learner has already passed the driving test.',
  DL_ISSUED: 'The driving licence has already been issued.',
  CLOSED: 'This licence case is closed.',
};

function slotFeedback({ llIssuedOn, dlEligibleOn, llExpiresOn }, driving, slotAt, errorCode) {
  // The slot input uses IST wall time. The case dates are inclusive calendar dates.
  const nextMinute = isoToIstDatetimeLocal(addMinutes(new Date(), 1));
  const earliest = driving && dlEligibleOn ? `${dlEligibleOn}T00:00` : '';
  const min = earliest > nextMinute ? earliest : nextMinute;
  const max = driving && llExpiresOn ? `${llExpiresOn}T23:59` : undefined;
  const bounds = { min, max };

  if (driving && (!llIssuedOn || !dlEligibleOn || !llExpiresOn)) {
    return { error: bookingErrors.LL_REQUIRED };
  }
  if (max && max < min) {
    return { error: `No eligible slots remain. Check the learner’s licence expiry date (${formatDateOnly(llExpiresOn)}) in the case.` };
  }
  if (max && slotAt > max) {
    return { ...bounds, error: `Choose ${formatDateOnly(llExpiresOn)} or earlier. The learner’s licence expires on that date.` };
  }
  if (earliest >= nextMinute) {
    const days = differenceInCalendarDays(parseISO(dlEligibleOn), parseISO(llIssuedOn));
    const wait = `${days} ${days === 1 ? 'day' : 'days'} after the learner’s licence was issued`;
    const date = formatDateOnly(dlEligibleOn);
    if (slotAt && slotAt < earliest) {
      return {
        ...bounds,
        error: <><strong>Choose {date} or later.</strong> That’s {wait} on {formatDateOnly(llIssuedOn)}.</>,
      };
    }
    bounds.hint = <>The first eligible test date is <strong>{date}</strong>, {wait}.</>;
  } else if (driving) {
    bounds.hint = `The learner’s licence expires on ${formatDateOnly(llExpiresOn)}.`;
  }
  if ((slotAt && slotAt < nextMinute) || errorCode === 'TEST_SLOT_IN_PAST') {
    return { ...bounds, error: 'This slot has already passed. Choose a future date and time in IST.' };
  }
  if (errorCode === 'TEST_TOO_EARLY' || errorCode === 'LL_EXPIRED_FOR_TEST') {
    return { ...bounds, error: 'This slot is outside the eligible dates. Check the licence dates and choose another slot.' };
  }
  return bounds;
}

export function BookRtoTestForm({ licenceCase, booking, onCancel }) {
  const { stage, llIssuedOn } = licenceCase;
  const [retestType, setRetestType] = useState(llIssuedOn ? 'DRIVING' : 'LEARNER_LICENCE');
  const [slotAt, setSlotAt] = useState('');
  const [rtoOffice, setRtoOffice] = useState('MH-12 Pune');
  const [bookingRef, setBookingRef] = useState('');
  if (stageMessages[stage]) {
    return (
      <div className="space-y-4 text-sm">
        <p>{stageMessages[stage]}</p>
        <Button className="ml-auto block" variant="secondary" onClick={onCancel}>Close</Button>
      </div>
    );
  }

  const testType = stage === 'RETEST_NEEDED'
    ? retestType
    : stage === 'LL_ISSUED' ? 'DRIVING' : 'LEARNER_LICENCE';
  const code = booking.error?.code;
  const { min, max, error, hint } = slotFeedback(licenceCase, testType === 'DRIVING', slotAt, code);
  const canSubmit = Boolean(slotAt) && !error && !booking.isPending;

  function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    booking.mutate({
      testType,
      slotAt: datetimeLocalToIstIso(slotAt),
      rtoOffice: rtoOffice.trim() || null,
      bookingRef: bookingRef.trim() || null,
    });
  }

  return (
    <form onSubmit={submit} noValidate onChange={() => { if (booking.isError) booking.reset(); }}>
      <fieldset className="min-w-0 space-y-3" disabled={booking.isPending}>
        <Field label="Test Type" htmlFor="rto-type">
          <Select id="rto-type" value={testType} disabled={stage !== 'RETEST_NEEDED'} onChange={e => setRetestType(e.target.value)}>
            <option value="LEARNER_LICENCE">Learner Licence</option>
            <option value="DRIVING">Driving Test</option>
          </Select>
        </Field>
        <Field
          label="Slot (IST)"
          htmlFor="rto-slot"
          required
          error={error && <span id="rto-slot-message">{error}</span>}
          hint={hint && <span id="rto-slot-message">{hint}</span>}
        >
          <Input
            id="rto-slot"
            type="datetime-local"
            required
            min={min}
            max={max}
            value={slotAt}
            hasError={Boolean(error)}
            aria-describedby={error || hint ? 'rto-slot-message' : undefined}
            onChange={e => setSlotAt(e.target.value)}
          />
        </Field>
        <Field label="RTO Office" htmlFor="rto-office">
          <Input id="rto-office" value={rtoOffice} onChange={e => setRtoOffice(e.target.value)} />
        </Field>
        <Field label="Booking Ref" htmlFor="rto-ref">
          <Input id="rto-ref" value={bookingRef} onChange={e => setBookingRef(e.target.value)} />
        </Field>
        {booking.isError && !error && (
          <p role="alert" className="text-xs font-medium text-rose-700">{bookingErrors[code] || booking.error.message}</p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={!canSubmit} loading={booking.isPending}>Book Test</Button>
        </div>
      </fieldset>
    </form>
  );
}
