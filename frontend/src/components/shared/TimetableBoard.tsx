import type { LessonSummaryResponse, TimetableResponse } from '@/types/training';
import { Calendar, type CalendarEvent } from '@/components/erp/Calendar';

function lessonTone(status: string): CalendarEvent['tone'] {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'IN_PROGRESS':
      return 'primary';
    case 'NEEDS_REASSIGNMENT':
      return 'danger';
    case 'CANCELLED':
    case 'LATE_CANCELLED':
    case 'NO_SHOW':
      return 'warning';
    default:
      return 'info';
  }
}

export interface TimetableBoardProps {
  timetable: TimetableResponse;
  groupBy?: 'instructor' | 'vehicle';
  view?: 'day' | 'agenda';
  onDateChange: (nextDate: string) => void;
  onSelectLesson?: (lesson: LessonSummaryResponse) => void;
}

export function TimetableBoard({
  timetable,
  groupBy = 'instructor',
  view = 'day',
  onDateChange,
  onSelectLesson,
}: TimetableBoardProps) {
  const events: CalendarEvent[] = [];

  for (const lesson of timetable.lessons) {
    const lane =
      groupBy === 'vehicle'
        ? lesson.vehicleCode || 'Unassigned vehicle'
        : lesson.instructorName || 'Unassigned instructor';
    events.push({
      id: `lesson-${lesson.id}`,
      lane,
      kind: 'lesson',
      fromAt: lesson.fromAt,
      toAt: lesson.toAt,
      title: lesson.learnerName || lesson.kind,
      subtitle: `${lesson.lessonNo} · ${groupBy === 'vehicle' ? lesson.instructorName || 'No instructor' : lesson.vehicleCode || 'No vehicle'}`,
      statusLabel: lesson.status.replace(/_/g, ' '),
      confirmationLabel: lesson.confirmationStatus
        ? lesson.confirmationStatus.replace(/_/g, ' ')
        : undefined,
      tone: lessonTone(lesson.status),
      onClick: onSelectLesson ? () => onSelectLesson(lesson) : undefined,
    });
  }

  for (const leave of timetable.leaves) {
    if (groupBy !== 'instructor') continue;
    events.push({
      id: `leave-${leave.id}`,
      lane: leave.instructorName,
      kind: 'leave',
      fromAt: leave.fromAt,
      toAt: leave.toAt,
      title: `Leave: ${leave.leaveType}`,
      subtitle: leave.note ?? undefined,
      statusLabel: 'LEAVE',
      tone: 'warning',
    });
  }

  for (const block of timetable.vehicleBlocks) {
    if (groupBy !== 'vehicle') continue;
    events.push({
      id: `block-${block.id}`,
      lane: block.vehicleCode,
      kind: 'block',
      fromAt: block.fromAt,
      toAt: block.untilAt,
      title: `Blocked: ${block.reason || 'Unavailable'}`,
      statusLabel: 'BLOCKED',
      tone: 'danger',
    });
  }

  for (const hold of timetable.holds) {
    events.push({
      id: `hold-${hold.id}`,
      lane: hold.personType === 'VEHICLE' ? 'Vehicle Holds' : 'Holds',
      kind: 'hold',
      fromAt: hold.fromAt,
      toAt: hold.toAt,
      title: hold.reason || 'Reserved hold',
      statusLabel: 'HOLD',
      tone: 'info',
    });
  }

  return (
    <Calendar
      date={timetable.date}
      onDateChange={onDateChange}
      events={events}
      view={view}
      laneLabel={groupBy === 'vehicle' ? 'Vehicle' : 'Instructor'}
    />
  );
}
