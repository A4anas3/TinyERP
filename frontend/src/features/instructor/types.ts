import type { UUID } from '@/types/api';
import type {
  ClassAttendanceSummary,
  LessonSummaryResponse,
  ProgressNoteItem,
  ReadinessResponse,
  SkillProgressItem,
} from '@/types/training';

export type TrainingVehicleType = 'CAR' | 'SCOOTER';
export type ClassBookingStatus = 'BOOKED' | 'ATTENDED' | 'MISSED' | 'CANCELLED';
export type FuelUnit = 'LITRE' | 'KWH' | 'KG';

/**
 * Instructor timetable view. Never includes hourly rate.
 */
export interface InstructorLessonResponse {
  id: UUID;
  lessonNo: string;
  kind: string;
  status: string;
  learnerId: UUID | null;
  learnerName: string | null;
  learnerPhone: string | null;
  courseName: string | null;
  vehicleType: TrainingVehicleType;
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
  confirmationStatus: string | null;
  packageLessonNo: number | null;
  packageLessonsTotal: number | null;
  startKm: number | null;
  endKm: number | null;
  startedAt: string | null;
  endedAt: string | null;
  version: number;
}

export interface StartLessonRequest {
  startKm?: number;
}

/**
 * Instructor-safe close payload: never includes paidMinutes override (staff/owner only).
 */
export interface InstructorCloseLessonRequest {
  endedAt?: string;
  endKm?: number;
  closeAs?: 'COMPLETED' | 'STOPPED';
  stopReason?: string;
  trialFeedback?: string;
}

export interface NoShowRequest {
  note?: string;
  endKm?: number;
}

export type LessonSummaryResult = LessonSummaryResponse;

export interface SkillResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: TrainingVehicleType;
  sortOrder: number;
  active: boolean;
  version: number;
}

export interface LessonNoteResponse {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  lessonOn: string;
  packageLessonNo: number | null;
  learnerId: UUID;
  learnerName: string | null;
  vehicleType: TrainingVehicleType;
  instructorId: UUID;
  instructorName: string | null;
  status: 'PENDING' | 'WRITTEN' | string;
  practised: string | null;
  overallRating: number | null;
  nextFocus: string | null;
  staffNote: string | null;
  skills: Array<{
    skillCode: string;
    skillName: string;
    rating: number;
  }>;
  writtenAt: string | null;
  writtenByEmail: string | null;
  version: number;
}

export interface WriteLessonNoteRequest {
  practised: string;
  overallRating: number;
  nextFocus?: string;
  staffNote?: string;
  skills: Array<{
    skillCode: string;
    rating: number;
  }>;
  version: number;
}

export interface InstructorProgressResponse {
  learnerId: UUID;
  vehicleType: TrainingVehicleType;
  progressPercent: number;
  skills: SkillProgressItem[];
  needsWork: SkillProgressItem[];
  lastNotes: ProgressNoteItem[];
  nextFocus: string | null;
  classAttendance: ClassAttendanceSummary | null;
  readiness: ReadinessResponse | null;
}

export interface ClassSummaryResponse {
  id: UUID;
  sessionType: string;
  title: string;
  room: string | null;
  vehicleType: string | null;
  startsAt: string;
  endsAt: string;
  teacherInstructorId: UUID | null;
  teacherName: string | null;
  capacity: number;
  bookedCount: number;
  placesLeft: number;
  status: string;
  cancelReason: string | null;
  version: number;
}

export interface ClassBookingResponse {
  id: UUID;
  sessionId: UUID;
  packageId: UUID | null;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  learnerEmail: string | null;
  status: ClassBookingStatus;
  bookedVia: string | null;
  markedByEmail: string | null;
  markedAt: string | null;
}

export interface MarkAttendanceRequest {
  items: Array<{
    bookingId: UUID;
    status: ClassBookingStatus;
  }>;
}

export interface VehicleOptionResponse {
  id: UUID;
  code: string;
  registrationNo: string;
}

export interface ReportBreakdownRequest {
  vehicleId: UUID;
  lessonId?: UUID;
  problem: string;
  location?: string;
  photoPath?: string;
  blockedUntil?: string;
}

export interface BreakdownResponse {
  id: UUID;
  breakdownNo: string;
  vehicleId: UUID;
  vehicleCode: string;
  status: string;
  problem: string;
  lessonsAffected: number | null;
  lessonsMoved: number | null;
  lessonsPending: number | null;
  reportedAt: string;
}

export interface AddFuelRequest {
  filledAt: string;
  quantity: number;
  quantityUnit: FuelUnit;
  amount: number;
  odometerKm: number;
  receiptPath?: string;
}

export interface FuelResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  filledAt: string;
  quantity: string | number;
  quantityUnit: FuelUnit;
  amount: string | number;
  odometerKm: number;
  kmSinceLast: number | null;
  filledByName: string | null;
  receiptUrl: string | null;
}

export interface TeachingEntryResponse {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  taughtOn: string;
  minutes: number;
  hourlyRate: string | number;
  amount: string | number;
  paid: boolean;
}

export interface MyEarningsResponse {
  instructorId: UUID;
  instructorName: string;
  month: string;
  lessonsCount: number;
  totalMinutes: number;
  totalHours: string | number;
  grossAmount: string | number;
  additionAmount: string | number;
  deductionAmount: string | number;
  netAmount: string | number;
  payrollStatus: string | null;
  paidOn: string | null;
  entries: TeachingEntryResponse[];
}
