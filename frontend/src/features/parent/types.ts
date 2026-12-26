import type { UUID } from '@/types/api';
import type {
  InstalmentResponse,
  InvoiceStatus,
  PaymentEntryType,
  PaymentMode,
} from '@/types/finance';
import type {
  ClassAttendanceSummary,
  ProgressNoteItem,
  ReadinessResponse,
  SkillProgressItem,
} from '@/types/training';

export type ProgressVehicleType = 'CAR' | 'SCOOTER';

/**
 * Parent-safe child summary. Never includes ID documents, phone numbers, or internal notes.
 */
export interface ChildSummaryResponse {
  learnerId: UUID;
  learnerNo: string;
  fullName: string;
  status: string;
  currentCourseName: string | null;
  lessonsTotal: number;
  lessonsUsed: number;
  lessonsRemaining: number;
  feeDue: string | number;
  licenceStage: string | null;
  llExpiresOn: string | null;
  nextTestAt: string | null;
  nextTestType: string | null;
  mockReady: boolean | null;
  mockLastScore: number | null;
}

/**
 * Parent-safe lesson view. No phone numbers, pickup address, or notes.
 */
export interface ChildLessonResponse {
  id: UUID;
  lessonNo: string;
  kind: string;
  status: string;
  courseName: string | null;
  vehicleType: string;
  instructorName: string | null;
  lessonOn: string;
  fromAt: string;
  toAt: string;
  lessonMinutes: number;
  packageLessonNo: number | null;
}

export interface ChildProgressResponse {
  learnerId: UUID;
  vehicleType: ProgressVehicleType;
  progressPercent: number;
  skills: SkillProgressItem[];
  needsWork: SkillProgressItem[];
  lastNotes: Omit<ProgressNoteItem, 'staffNote'>[];
  nextFocus: string | null;
  classAttendance: ClassAttendanceSummary | null;
  readiness: ReadinessResponse | null;
}

export interface ParentInvoiceSummaryResponse {
  id: UUID;
  invoiceNo: string;
  learnerId: UUID;
  learnerName: string;
  courseCode: string | null;
  courseName: string | null;
  issuedOn: string;
  schoolFeeTotal: string;
  governmentFeeTotal: string;
  grandTotal: string;
  paidAmount: string;
  dueAmount: string;
  status: InvoiceStatus;
  version: number;
}

export interface ParentPaymentResponse {
  id: UUID;
  receiptNo: string;
  invoiceId: UUID;
  invoiceNo: string;
  learnerId: UUID;
  learnerName: string;
  courseCode: string | null;
  entryType: PaymentEntryType;
  amount: string;
  mode: PaymentMode;
  referenceNo: string | null;
  paidAt: string;
  receivedByEmail: string | null;
  reversesPaymentId: UUID | null;
  note: string | null;
  version: number;
}

export interface ParentAccountResponse {
  learnerId: UUID;
  learnerName: string;
  courseName: string | null;
  totalBilled: string;
  totalPaid: string;
  totalDue: string;
  overdueAmount: string;
  nextDueOn: string | null;
  lastPaymentAt: string | null;
  needsSettlement: boolean;
  invoices: ParentInvoiceSummaryResponse[];
  openInstalments: InstalmentResponse[];
  recentPayments: ParentPaymentResponse[];
}

export interface ParentCreditNoteResponse {
  id: UUID;
  creditNoteNo: string;
  learnerId: UUID;
  invoiceId: UUID;
  invoiceNo: string;
  issuedOn: string;
  amount: string;
  reason: string | null;
}
