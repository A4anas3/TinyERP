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

export type TrainingVehicleType = 'CAR' | 'SCOOTER';
export type ProgressVehicleType = 'CAR' | 'SCOOTER';
export type ClassSessionType = 'THEORY' | 'ROAD_SIGNS' | 'SIMULATOR';
export type MockTestStatus = 'STARTED' | 'SUBMITTED' | 'EXPIRED';
export type ReviewOfferStatus = 'OFFERED' | 'ACCEPTED' | 'DECLINED' | string;

export interface EnrolmentResponse {
  id: UUID;
  enrolmentNo: string;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  courseCode: string;
  courseName: string;
  vehicleType: string;
  lessonsCount: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: string | number;
  extraLessonPrice: string | number;
  listPrice: string | number;
  discountAmount: string | number;
  agreedPrice: string | number;
  formVersion: string | null;
  formPdfDownloadUrl: string | null;
  signedByName: string | null;
  signedAt: string | null;
  status: string;
  activatedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  version: number;
}

export interface LicenceCaseResponse {
  id: UUID;
  learnerId: UUID;
  enrolmentId: UUID | null;
  learnerName: string;
  learnerPhone: string | null;
  learnerEmail: string | null;
  courseName: string | null;
  vehicleType: string;
  handledBy: string | null;
  stage: string;
  missingDocuments: string[];
  llApplicationNo: string | null;
  llTestAt: string | null;
  llNumber: string | null;
  llIssuedOn: string | null;
  dlEligibleOn: string | null;
  llExpiresOn: string | null;
  mockReady: boolean | null;
  mockLastScore: number | null;
  dlTestAt: string | null;
  dlAttempts: number | null;
  passedFirstTry: boolean | null;
  testVehicleId: UUID | null;
  testVehicleCode: string | null;
  dlNumber: string | null;
  dlIssuedOn: string | null;
  updatedAt: string;
  version: number;
}

export interface MyRtoTestResponse {
  id: UUID;
  testType: string;
  attemptNo: number;
  rtoOffice: string | null;
  bookingRef: string | null;
  slotAt: string;
  status: string;
  vehicleCode: string | null;
  resultAt: string | null;
}

export interface ReviewResponse {
  id: UUID;
  learnerId: UUID;
  learnerName: string;
  courseName: string | null;
  requestedAt: string;
  rating: number | null;
  comment: string | null;
  submittedAt: string | null;
  offeredCourseCode: string | null;
  offeredCourseName: string | null;
  offerStatus: ReviewOfferStatus | null;
}

export interface SubmitReviewRequest {
  rating: number;
  comment?: string;
  offerStatus?: ReviewOfferStatus;
}

export interface MyLearnerResponse {
  id: UUID;
  learnerNo: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  address: string | null;
  pickupRequired: boolean;
  pickupAddress: string | null;
  status: string;
  currentCourseCode: string | null;
  currentCourseName: string | null;
  lessonsTotal: number;
  lessonsUsed: number;
  lessonsRemaining: number;
  feeDue: string | number;
  licenceStage: string | null;
  llExpiresOn: string | null;
  documentsComplete: boolean;
  enrolments: EnrolmentResponse[];
  licenceCases: LicenceCaseResponse[];
  rtoTests: MyRtoTestResponse[];
  reviews: ReviewResponse[];
}

export type DocumentType =
  | 'ID_PROOF'
  | 'ADDRESS_PROOF'
  | 'PHOTO'
  | 'AGE_PROOF'
  | 'LEARNER_LICENCE'
  | 'DRIVING_LICENCE'
  | 'MEDICAL'
  | 'OTHER'
  | string;

export interface DocumentResponse {
  id: UUID;
  learnerId: UUID;
  learnerName: string;
  docType: DocumentType;
  idLastFour: string | null;
  fileName: string;
  mimeType: string;
  downloadUrl: string | null;
  downloadUrlExpiresAt: string | null;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | string;
  rejectReason: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface AddDocumentRequest {
  docType: DocumentType;
  idLastFour?: string;
  filePath: string;
  fileName: string;
  mimeType: string;
}

export interface CourseResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: string;
  pricingType: string;
  price: string | number;
  drivingLessons: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesPickup: boolean;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: string | number;
  extraLessonPrice: string | number;
  minAge: number | null;
  nextCourseCode: string | null;
  active: boolean;
  updatedAt: string;
  version: number;
}

export interface MyPackageResponse {
  id: UUID;
  courseCode: string;
  courseName: string;
  vehicleType: TrainingVehicleType;
  lessonMinutes: number;
  lessonsTotal: number;
  lessonsUsed: number;
  lessonsBooked: number;
  lessonsLeftToBook: number;
  lateCancelCount: number;
  noShowCount: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesTestCar: boolean;
  extraLessonPrice: string | number;
  pickupRequired: boolean;
  pickupAddress: string | null;
  wantsWomanInstructor: boolean;
  preferredDays: string[];
  preferredTimeFrom: string | null;
  preferredTimeTo: string | null;
  hasLearnerLicence: boolean;
  llExpiresOn: string | null;
  usualInstructorName: string | null;
  usualVehicleCode: string | null;
  status: string;
  version: number;
}

export interface UpdatePreferencesRequest {
  preferredDays: string[];
  preferredTimeFrom: string | null;
  preferredTimeTo: string | null;
  version: number;
}

export interface MyLessonResponse {
  id: UUID;
  lessonNo: string;
  kind: string;
  status: string;
  courseName: string | null;
  vehicleType: TrainingVehicleType;
  instructorName: string | null;
  instructorPhone: string | null;
  vehicleCode: string | null;
  registrationNo: string | null;
  lessonOn: string;
  fromAt: string;
  toAt: string;
  pickupAt: string | null;
  pickupRequired: boolean;
  pickupAddress: string | null;
  lessonMinutes: number;
  chargeAmount: string | number | null;
  confirmationStatus: string | null;
  packageLessonNo: number | null;
  canConfirm: boolean;
  canCancelFree: boolean;
  countsIfCancelled: boolean;
  version: number;
}

export interface MyFreeSlotInstructorOption {
  instructorId: UUID;
  instructorName: string;
  woman: boolean;
}

export interface MyFreeSlotResponse {
  fromAt: string;
  toAt: string;
  pickupAt: string | null;
  recommended: boolean;
  matchesPreference: boolean;
  instructors: MyFreeSlotInstructorOption[];
}

export interface BookingResultResponse<T> {
  lesson: T;
  warnings: string[];
}

export interface BookMyLessonRequest {
  packageId: UUID;
  fromAt: string;
  instructorId?: UUID;
  acceptExtraCharge: boolean;
}

export interface MoveMyLessonRequest {
  newFromAt: string;
  instructorId?: UUID;
  acceptLateCount: boolean;
  version: number;
}

export interface CancelMyLessonRequest {
  reason?: string;
  acceptLateCount: boolean;
  version: number;
}

export interface MyClassResponse {
  id: UUID;
  sessionType: ClassSessionType;
  title: string;
  room: string | null;
  vehicleType: ProgressVehicleType | null;
  startsAt: string;
  endsAt: string;
  teacherName: string | null;
  capacity: number;
  placesLeft: number;
  status: string;
  myBookingId: UUID | null;
  myBookingStatus: string | null;
  canCancelFree: boolean;
}

/**
 * Learner-safe progress response. Never includes staffNote.
 */
export interface MyProgressResponse {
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

export interface GiveFeedbackRequest {
  rating: number;
  comment?: string;
}

export interface FeedbackResponse {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  lessonOn: string;
  learnerId: UUID;
  learnerName: string;
  instructorId: UUID;
  instructorName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

/**
 * Unsubmitted mock test paper. Intentionally has NO correctOption or explanation.
 */
export interface MockTestPaperQuestion {
  questionNo: number;
  questionText: string;
  picturePath: string | null;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
}

export interface MockTestPaperResponse {
  id: UUID;
  vehicleType: ProgressVehicleType;
  status: 'STARTED';
  startedAt: string;
  expiresAt: string;
  questionCount: number;
  passPercent: number;
  questions: MockTestPaperQuestion[];
}

export interface MockTestSummaryResponse {
  id: UUID;
  vehicleType: ProgressVehicleType;
  status: MockTestStatus;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  questionCount: number;
  correctCount: number | null;
  scorePercent: number | null;
  passPercent: number;
  passed: boolean | null;
}

export interface MockTestAnswerReview {
  questionNo: number;
  questionText: string;
  picturePath: string | null;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  chosenOption: number | null;
  correctOption: number;
  isCorrect: boolean | null;
  explanation: string | null;
}

export interface MockTestResultResponse {
  id: UUID;
  vehicleType: ProgressVehicleType;
  status: 'SUBMITTED';
  startedAt: string;
  expiresAt: string;
  submittedAt: string;
  questionCount: number;
  correctCount: number | null;
  scorePercent: number | null;
  passPercent: number;
  passed: boolean | null;
  mockReady: boolean;
  goodInARow: number;
  answers: MockTestAnswerReview[];
}

export interface SubmitMockTestRequest {
  answers: Array<{ questionNo: number; chosenOption: number | null }>;
}

export interface InvoiceSummaryResponse {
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

export interface PaymentResponse {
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

export interface MyAccountResponse {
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
  invoices: InvoiceSummaryResponse[];
  openInstalments: InstalmentResponse[];
  recentPayments: PaymentResponse[];
}

export interface CreditNoteResponse {
  id: UUID;
  creditNoteNo: string;
  learnerId: UUID;
  invoiceId: UUID;
  invoiceNo: string;
  issuedOn: string;
  amount: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  governmentFeeAmount: string;
  reason: string | null;
  createdAt: string;
}
