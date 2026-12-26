import type { UUID } from './api';

export interface LessonSummaryResponse {
  id: UUID;
  lessonNo: string;
  kind: 'PACKAGE' | 'EXTRA' | 'TRIAL' | 'TEST_DAY' | string;
  status:
    | 'BOOKED'
    | 'NEEDS_REASSIGNMENT'
    | 'IN_PROGRESS'
    | 'COMPLETED'
    | 'CANCELLED'
    | 'LATE_CANCELLED'
    | 'NO_SHOW'
    | string;
  packageId: UUID | null;
  learnerId: UUID | null;
  learnerName: string | null;
  learnerPhone: string | null;
  courseCode: string | null;
  vehicleType: string;
  instructorId: UUID | null;
  instructorName: string | null;
  vehicleId: UUID | null;
  vehicleCode: string | null;
  registrationNo: string | null;
  lessonOn: string;
  fromAt: string;
  toAt: string;
  busyFromAt: string;
  busyToAt: string;
  lessonMinutes: number;
  pickupRequired: boolean;
  pickupAddress: string | null;
  bookedVia: string | null;
  chargeAmount: string | null;
  confirmationStatus: string | null;
  confirmedAt: string | null;
  confirmedVia: string | null;
  callAttempts: number;
  lastCallAt: string | null;
  lastCallOutcome: string | null;
  packageLessonNo: number | null;
  attentionReason: string | null;
  attentionRef: string | null;
  reassignTries: number;
  version: number;
}

export interface TimetableResponse {
  date: string;
  lessons: LessonSummaryResponse[];
  holds: Array<{
    id: UUID;
    personType: string;
    personId: UUID;
    fromAt: string;
    toAt: string;
    sourceRef: string | null;
    reason: string | null;
  }>;
  leaves: Array<{
    id: UUID;
    instructorId: UUID;
    instructorName: string;
    leaveType: string;
    fromAt: string;
    toAt: string;
    note: string | null;
  }>;
  vehicleBlocks: Array<{
    id: UUID;
    vehicleId: UUID;
    vehicleCode: string;
    sourceRef: string | null;
    reason: string | null;
    fromAt: string;
    untilAt: string | null;
  }>;
}

export interface SkillProgressItem {
  skillCode: string;
  skillName: string;
  sortOrder: number;
  latestRating: number | null;
  previousRating: number | null;
  timesPractised: number;
  lastPractisedOn: string | null;
  lastInstructorName: string | null;
}

export interface ReadinessResponse {
  learnerId: UUID;
  learnerName: string | null;
  learnerPhone: string | null;
  vehicleType: string;
  mockReady: boolean;
  lastScorePercent: number | null;
  goodInARow: number;
  testsTaken: number;
  lastTestAt: string | null;
}

export interface ClassAttendanceSummary {
  theoryAttended: number;
  roadSignsAttended: number;
  simulatorAttended: number;
  simulatorBooked: number;
  simulatorMissed: number;
  simulatorTotal: number;
}

export interface ProgressNoteItem {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  lessonOn: string;
  packageLessonNo: number | null;
  vehicleType: string;
  instructorName: string | null;
  status: string;
  practised: string | null;
  overallRating: number | null;
  nextFocus: string | null;
  staffNote?: string | null;
  skills: Array<{
    skillCode: string;
    skillName?: string | null;
    rating: number;
  }>;
  writtenAt: string | null;
}

export interface ProgressPresentationData {
  learnerId: UUID;
  vehicleType: string;
  progressPercent: number;
  skills: SkillProgressItem[];
  needsWork: SkillProgressItem[];
  lastNotes: ProgressNoteItem[];
  nextFocus: string | null;
  classAttendance: ClassAttendanceSummary | null;
  readiness: ReadinessResponse | null;
}
