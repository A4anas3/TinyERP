import {
  CalendarOff, CarFront, CircleCheck, CircleDashed, CirclePause, CircleX, Clock3,
  LayoutGrid, List, Motorbike, PhoneMissed, PlayCircle, UserRound, UsersRound, Wrench,
} from 'lucide-react';
import { Calendar } from '@/components/erp/Calendar';
import { Button } from '@/components/ui/button';

const groupOptions = [
  { value: 'instructor', label: 'Instructor', icon: UsersRound },
  { value: 'vehicle', label: 'Vehicle', icon: CarFront },
];
const viewOptions = [
  { value: 'day', label: 'Day', icon: LayoutGrid },
  { value: 'agenda', label: 'Agenda', icon: List },
];

function Switcher({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-1 rounded-lg bg-muted p-0.5 sm:flex-none">
      {options.map(({ value: option, label, icon: Icon }) => (
        <Button key={option} type="button" variant="ghost" size="sm" aria-pressed={option === value}
          className="flex-1 gap-1 px-1.5 text-muted-foreground aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-primary aria-pressed:shadow-sm sm:gap-1.5 sm:px-3"
          onClick={() => onChange(option)}>
          <Icon aria-hidden="true" className="hidden size-3.5 @md:inline" />{label}
        </Button>
      ))}
    </div>
  );
}

const lessonStatuses = {
  BOOKED: { statusLabel: 'Booked', tone: 'info', statusIcon: CircleDashed },
  COMPLETED: { statusLabel: 'Completed', tone: 'success', statusIcon: CircleCheck },
  IN_PROGRESS: { statusLabel: 'In progress', tone: 'info', statusIcon: PlayCircle },
  NEEDS_REASSIGNMENT: { statusLabel: 'Needs reassignment', tone: 'danger', statusIcon: UsersRound, needsAction: true },
  CANCELLED: { statusLabel: 'Cancelled', tone: 'muted', statusIcon: CircleX, cancelled: true },
  LATE_CANCELLED: { statusLabel: 'Late cancellation', tone: 'muted', statusIcon: CircleX, cancelled: true },
  NO_SHOW: { statusLabel: 'No show', tone: 'danger', statusIcon: CircleX },
};

const confirmations = {
  CONFIRMED: { confirmationLabel: 'Confirmed', tone: 'success', statusIcon: CircleCheck },
  PENDING: { confirmationLabel: 'Pending', tone: 'warning', statusIcon: Clock3, needsAction: true },
  NOT_REACHED: { confirmationLabel: 'Not reached', tone: 'warning', statusIcon: PhoneMissed, needsAction: true },
};

function timetableEvents(timetable, byVehicle, onSelectLesson) {
  if (!timetable) return [];
  const events = timetable.lessons.map(lesson => {
    const vehicleIcon = lesson.vehicleType === 'SCOOTER' ? Motorbike : CarFront;
    const instructor = lesson.instructorName || 'Unassigned instructor';
    const vehicle = lesson.vehicleCode || 'Unassigned vehicle';
    return {
      id: `lesson-${lesson.id}`,
      laneId: byVehicle ? lesson.vehicleId : lesson.instructorId,
      lane: byVehicle ? vehicle : instructor,
      laneIcon: byVehicle ? vehicleIcon : undefined,
      kind: 'lesson',
      fromAt: lesson.fromAt,
      toAt: lesson.toAt,
      title: lesson.learnerName || lesson.kind?.replaceAll('_', ' ') || 'Lesson',
      subtitle: byVehicle ? instructor : vehicle,
      detailIcon: byVehicle ? UserRound : vehicleIcon,
      reference: lesson.lessonNo,
      ...lessonStatuses[lesson.status],
      // A cancelled or finished lesson can still carry its old call outcome.
      ...(lesson.status === 'BOOKED' && confirmations[lesson.confirmationStatus]),
      onClick: onSelectLesson ? () => onSelectLesson(lesson) : undefined,
    };
  });

  if (byVehicle) {
    for (const block of timetable.vehicleBlocks) {
      events.push({
        id: `block-${block.id}`,
        laneId: block.vehicleId,
        lane: block.vehicleCode || 'Unassigned vehicle',
        laneIcon: CarFront,
        kind: 'block',
        fromAt: block.fromAt,
        toAt: block.untilAt,
        title: block.reason,
        statusLabel: 'Blocked',
        statusIcon: Wrench,
        tone: 'danger',
      });
    }
  } else {
    for (const leave of timetable.leaves) {
      events.push({
        id: `leave-${leave.id}`,
        laneId: leave.instructorId,
        lane: leave.instructorName || 'Unassigned instructor',
        kind: 'leave',
        fromAt: leave.fromAt,
        toAt: leave.toAt,
        title: leave.note,
        statusLabel: leave.leaveType === 'SICK' ? 'Sick leave' : 'On leave',
        statusIcon: CalendarOff,
        tone: 'primary',
      });
    }
  }

  for (const hold of timetable.holds) {
    events.push({
      id: `hold-${hold.id}`,
      lane: { INSTRUCTOR: 'Instructor holds', LEARNER: 'Learner holds', VEHICLE: 'Vehicle holds' }[hold.personType] || 'Holds',
      laneIcon: CirclePause,
      kind: 'hold',
      fromAt: hold.fromAt,
      toAt: hold.toAt,
      title: hold.reason,
      statusLabel: 'On hold',
      statusIcon: CirclePause,
      tone: 'info',
    });
  }
  return events;
}

export function TimetableBoard({
  timetable,
  groupBy = 'instructor',
  onGroupChange,
  view = 'day',
  onViewChange,
  onSelectLesson,
  ...calendarProps
}) {
  const byVehicle = groupBy === 'vehicle';
  return (
    <Calendar
      date={timetable?.date}
      {...calendarProps}
      events={timetableEvents(timetable, byVehicle, onSelectLesson)}
      view={view}
      laneLabel={byVehicle ? 'Vehicle' : 'Instructor'}
      controls={
        <>
          {onGroupChange && <Switcher label="Group by" options={groupOptions} value={groupBy} onChange={onGroupChange} />}
          {onViewChange && <Switcher label="Calendar view" options={viewOptions} value={view} onChange={onViewChange} />}
        </>
      }
    />
  );
}
