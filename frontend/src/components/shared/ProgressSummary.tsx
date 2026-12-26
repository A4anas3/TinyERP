import { CheckCircle2, Clock } from 'lucide-react';
import type { ProgressPresentationData } from '@/types/training';
import { Badge } from '@/components/ui/badge';
import { DateTime } from '@/components/erp/DateTime';

const RATING_LABELS: Record<number, { label: string; tone: 'danger' | 'warning' | 'info' | 'success' }> = {
  1: { label: '1 · Needs Help', tone: 'danger' },
  2: { label: '2 · Developing', tone: 'warning' },
  3: { label: '3 · Good', tone: 'info' },
  4: { label: '4 · Confident', tone: 'success' },
};

export interface ProgressSummaryProps {
  progress: ProgressPresentationData;
  /** Strictly false for LEARNER and PARENT views */
  showStaffNotes?: boolean;
}

export function ProgressSummary({ progress, showStaffNotes = false }: ProgressSummaryProps) {
  return (
    <div className="space-y-4">
      {/* Top summary row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-600">Overall Progress</p>
          <p className="mt-1 text-2xl font-bold text-black tabular-nums">
            {progress.progressPercent}%
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600"
              style={{ width: `${Math.min(100, Math.max(0, progress.progressPercent))}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-600">Mock Readiness</p>
          <div className="mt-1.5 flex items-center gap-2">
            {progress.readiness?.mockReady ? (
              <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                Mock Ready
              </Badge>
            ) : (
              <Badge tone="warning" icon={<Clock className="h-3 w-3" />}>
                Not Ready Yet
              </Badge>
            )}
          </div>
          {progress.readiness && (
            <p className="mt-1.5 text-xs text-slate-700">
              Last score: {progress.readiness.lastScorePercent ?? '—'}% ·{' '}
              {progress.readiness.goodInARow} good in a row
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-600">Next Focus</p>
          <p className="mt-1 text-xs font-medium text-black sm:text-sm">
            {progress.nextFocus || 'No focus recorded yet.'}
          </p>
        </div>
      </div>

      {/* Skill ratings */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-3.5 py-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-black">
            Skills ({progress.vehicleType})
          </h3>
        </div>
        {progress.skills.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-600">
            No skills practised yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {progress.skills.map((skill) => {
              const ratingMeta = skill.latestRating ? RATING_LABELS[skill.latestRating] : null;
              return (
                <div
                  key={skill.skillCode}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-black">{skill.skillName}</p>
                    <p className="text-[11px] text-slate-600">
                      Practised {skill.timesPractised}x
                      {skill.lastPractisedOn ? (
                        <>
                          {' '}· Last <DateTime value={skill.lastPractisedOn} mode="dateOnly" />
                        </>
                      ) : null}
                    </p>
                  </div>
                  {ratingMeta ? (
                    <Badge tone={ratingMeta.tone}>{ratingMeta.label}</Badge>
                  ) : (
                    <Badge tone="neutral">Not rated</Badge>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent lesson notes */}
      {progress.lastNotes.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-3.5 py-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-black">Recent Notes</h3>
          </div>
          <ul className="divide-y divide-slate-100">
            {progress.lastNotes.map((note) => (
              <li key={note.id} className="space-y-1 px-3.5 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-black">
                    {note.lessonNo} · <DateTime value={note.lessonOn} mode="dateOnly" />
                  </span>
                  {note.overallRating && RATING_LABELS[note.overallRating] && (
                    <Badge tone={RATING_LABELS[note.overallRating]!.tone}>
                      {RATING_LABELS[note.overallRating]!.label}
                    </Badge>
                  )}
                </div>
                {note.practised && <p className="text-zinc-900">{note.practised}</p>}
                {note.nextFocus && (
                  <p className="text-indigo-800">
                    <strong>Next:</strong> {note.nextFocus}
                  </p>
                )}
                {showStaffNotes && note.staffNote && (
                  <p
                    data-private-note="true"
                    className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-amber-950"
                  >
                    <strong>Internal staff note:</strong> {note.staffNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
