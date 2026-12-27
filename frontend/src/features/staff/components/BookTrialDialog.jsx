import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorState, LoadingSkeleton } from '@/components/erp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { formatIstDateTime, formatIstTime, todayIst } from '@/lib/datetime';
import { queryKeys } from '@/lib/queryKeys';
import { staffApi } from '../api';
import { errorDescription } from '../utils';

const MAX_TRIAL_SLOTS = 4;
const MAX_INSTRUCTORS_PER_SLOT = 3;

function pickTrialSlots(slots, max = MAX_TRIAL_SLOTS) {
  const available = (slots ?? []).filter((slot) => slot.options?.length > 0);
  if (available.length <= max) return available;
  const recommended = available.filter((slot) => slot.recommended);
  const pool = recommended.length >= 3 ? recommended : available;
  if (pool.length <= max) return pool;
  const picked = [];
  const seen = new Set();
  for (let i = 0; i < max; i += 1) {
    const idx = Math.round((i * (pool.length - 1)) / (max - 1));
    if (!seen.has(idx)) {
      seen.add(idx);
      picked.push(pool[idx]);
    }
  }
  return picked;
}

export function BookTrialDialog({ enquiry, onClose, onBooked }) {
  const minDate = todayIst();
  const [trialDate, setTrialDate] = useState(minDate);
  const [selected, setSelected] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const vehicleType = enquiry.vehicleType === 'SCOOTER' ? 'SCOOTER' : 'CAR';
  const params = {
    vehicleType,
    from: trialDate,
    to: trialDate,
    womanOnly: enquiry.wantsWomanInstructor || undefined,
    pickup: enquiry.pickupRequired || undefined,
  };

  const slotsQuery = useQuery({
    queryKey: queryKeys.scheduling.slots({ enquiryId: enquiry.id, ...params }),
    queryFn: async ({ signal }) => {
      const data = await staffApi.findSlots(params, signal);
      const now = Date.now();
      return (data ?? []).filter(
        (slot) => slot.options?.length > 0 && new Date(slot.fromAt).getTime() > now,
      );
    },
    enabled: Boolean(trialDate),
    staleTime: 0,
    refetchOnWindowFocus: 'always',
  });

  const bookMutation = useMutation({
    mutationFn: (choice) =>
      staffApi.bookTrial(enquiry.id, choice.fromAt, choice.instructorId, choice.vehicleId),
    onSuccess: (updated) => onBooked(updated),
    onError: (err) => {
      setErrorMessage(errorDescription(err));
      if (err?.code === 'SLOT_TAKEN') {
        setSelected(null);
        void slotsQuery.refetch();
      }
    },
  });

  const allSlots = slotsQuery.data ?? [];
  const visibleSlots = pickTrialSlots(allSlots, MAX_TRIAL_SLOTS);
  const preferenceTags = [
    vehicleType === 'SCOOTER' ? 'Scooter' : 'Car',
    enquiry.wantsWomanInstructor ? 'Woman instructor' : null,
    enquiry.pickupRequired ? 'Home pickup' : null,
  ].filter(Boolean);

  return (
    <Dialog open onOpenChange={(next) => { if (!next && !bookMutation.isPending) onClose(); }}>
      <DialogContent
        title="Book Trial Lesson"
        description={`Pick a recommended time and instructor for ${enquiry.fullName}.`}
        size="md"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Date (IST)" htmlFor="enquiry-trial-date" required className="min-w-44">
              <Input
                id="enquiry-trial-date"
                type="date"
                min={minDate}
                value={trialDate}
                onChange={(e) => {
                  setTrialDate(e.target.value);
                  setSelected(null);
                  setErrorMessage('');
                }}
              />
            </Field>
            <p className="pb-2 text-xs text-muted-foreground">{preferenceTags.join(' · ')}</p>
          </div>

          {!trialDate ? (
            <p className="text-xs text-muted-foreground">Choose a date to see available instructors.</p>
          ) : slotsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : slotsQuery.isError ? (
            <ErrorState error={slotsQuery.error} onRetry={() => void slotsQuery.refetch()} />
          ) : visibleSlots.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border bg-muted/40 px-3 py-4 text-center text-xs text-muted-foreground">
              No free trial slots on this date. Try another date.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Recommended free slots (click an instructor)</span>
                {allSlots.length > visibleSlots.length && (
                  <span>Showing {visibleSlots.length} of {allSlots.length}</span>
                )}
              </div>
              <ul className="space-y-2" role="list" aria-label="Recommended trial slots">
                {visibleSlots.map((slot) => (
                  <li
                    key={slot.fromAt}
                    className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="shrink-0">
                      <p className="text-sm font-semibold tabular-nums text-foreground">
                        {formatIstTime(slot.fromAt)}
                        <span className="font-normal text-muted-foreground"> – {formatIstTime(slot.toAt)}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 sm:justify-end">
                      {slot.options.slice(0, MAX_INSTRUCTORS_PER_SLOT).map((opt) => {
                        const isSelected =
                          selected?.fromAt === slot.fromAt &&
                          selected?.instructorId === opt.instructorId;
                        return (
                          <button
                            key={`${slot.fromAt}:${opt.instructorId}`}
                            type="button"
                            aria-pressed={isSelected}
                            disabled={bookMutation.isPending}
                            onClick={() => {
                              setSelected({
                                fromAt: slot.fromAt,
                                instructorId: opt.instructorId,
                                instructorName: opt.instructorName,
                                vehicleId: opt.vehicleId,
                                vehicleCode: opt.vehicleCode,
                              });
                              setErrorMessage('');
                            }}
                            className="cursor-pointer rounded-md border border-border bg-card px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary hover:bg-accent disabled:cursor-default disabled:opacity-60 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-xs"
                          >
                            <span className="font-medium">{opt.instructorName}</span>
                            <span className="opacity-75"> · {opt.vehicleCode}</span>
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selected && (
            <p className="rounded-md border border-primary/25 bg-accent/60 px-3 py-2 text-xs text-foreground">
              <strong>Selected:</strong> {formatIstDateTime(selected.fromAt)} · {selected.instructorName} ({selected.vehicleCode})
            </p>
          )}

          {errorMessage && (
            <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={bookMutation.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={bookMutation.isPending}
              disabled={!selected}
              onClick={() => selected && bookMutation.mutate(selected)}
            >
              Book Trial
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
