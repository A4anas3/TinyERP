import type { UUID } from '@/types/api';
import type { CourseResponse, VehicleType } from '@/types/shared';
import type {
  InvoiceDetailResponse,
  InvoiceStatus,
  InstalmentStatus,
  PaymentEntryType,
  PaymentMode,
  ReceiptResponse,
} from '@/types/finance';
import type {
  LessonSummaryResponse,
  ProgressPresentationData,
  ReadinessResponse,
  TimetableResponse,
} from '@/types/training';

export type {
  CourseResponse,
  VehicleType,
  InvoiceDetailResponse,
  InvoiceStatus,
  InstalmentStatus,
  PaymentEntryType,
  PaymentMode,
  ReceiptResponse,
  LessonSummaryResponse,
  ProgressPresentationData,
  ReadinessResponse,
  TimetableResponse,
};

/* ============================================================
 * Learner & Enquiry Module
 * ============================================================ */

export type EnquirySource = 'CALL' | 'WALK_IN' | 'WHATSAPP' | 'WEBSITE' | 'REFERRAL';
export type EnquiryStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'TRIAL_BOOKED'
  | 'TRIAL_DONE'
  | 'CONVERTED'
  | 'LOST';
export type FollowUpChannel = 'CALL' | 'WHATSAPP' | 'WALK_IN' | 'EMAIL';
export type LearnerStatus = 'ACTIVE' | 'COMPLETED' | 'DROPPED';
export type DocumentType =
  | 'ID_PROOF'
  | 'ADDRESS_PROOF'
  | 'AGE_PROOF'
  | 'PHOTO'
  | 'LEARNER_LICENCE'
  | 'DRIVING_LICENCE'
  | 'OTHER';
export type DocumentStatus = 'UPLOADED' | 'VERIFIED' | 'REJECTED';
export type EnrolmentStatus =
  | 'DRAFT'
  | 'AWAITING_SIGNATURE'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED';
export type LicenceHandledBy = 'SCHOOL' | 'LEARNER';
export type LicenceStage =
  | 'DOCS_PENDING'
  | 'DOCS_COLLECTED'
  | 'LL_APPLIED'
  | 'LL_TEST_BOOKED'
  | 'LL_ISSUED'
  | 'DL_TEST_BOOKED'
  | 'PASSED'
  | 'DL_ISSUED'
  | 'RETEST_NEEDED'
  | 'LL_EXPIRED'
  | 'CLOSED';
export type RtoTestType = 'LEARNER_LICENCE' | 'DRIVING';
export type RtoTestStatus =
  | 'BOOKED'
  | 'PASSED'
  | 'FAILED'
  | 'ABSENT'
  | 'RESCHEDULED'
  | 'CANCELLED';
export type ReviewOfferStatus = 'OFFERED' | 'ACCEPTED' | 'DECLINED';

export interface FollowUpResponse {
  id: UUID;
  enquiryId: UUID;
  channel: FollowUpChannel;
  note: string;
  doneByEmail: string | null;
  doneAt: string;
  nextFollowUpAt: string | null;
}

export interface EnquirySummaryResponse {
  id: UUID;
  enquiryNo: string;
  fullName: string;
  phone: string;
  source: EnquirySource;
  vehicleType: VehicleType;
  courseCode: string | null;
  courseName: string | null;
  status: EnquiryStatus;
  nextFollowUpAt: string | null;
  lastNote: string | null;
  trialAt: string | null;
  trialStatus: string | null;
  assignedToEmail: string | null;
  learnerId: UUID | null;
  createdAt: string;
}

export interface EnquiryDetailResponse {
  id: UUID;
  enquiryNo: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  enquirerName: string | null;
  enquirerRelation: string | null;
  enquirerPhone: string | null;
  source: EnquirySource;
  vehicleType: VehicleType;
  courseCode: string | null;
  courseName: string | null;
  hasLearnerLicence: boolean;
  preferredDays: string[] | null;
  preferredTimeFrom: string | null;
  preferredTimeTo: string | null;
  pickupRequired: boolean;
  pickupAddress: string | null;
  pickupArea: string | null;
  pickupLat: string | null;
  pickupLng: string | null;
  wantsWomanInstructor: boolean;
  trialRequested: boolean;
  trialLessonId: UUID | null;
  trialAt: string | null;
  trialInstructorName: string | null;
  trialStatus: string | null;
  trialFeedback: string | null;
  status: EnquiryStatus;
  lostReason: string | null;
  nextFollowUpAt: string | null;
  lastNote: string | null;
  assignedToEmail: string | null;
  learnerId: UUID | null;
  convertedAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  followUps: FollowUpResponse[];
}

export interface CreateEnquiryRequest {
  fullName: string;
  phone: string;
  email?: string | null;
  dateOfBirth?: string | null;
  enquirerName?: string | null;
  enquirerRelation?: string | null;
  enquirerPhone?: string | null;
  source: EnquirySource;
  vehicleType: VehicleType;
  courseCode?: string | null;
  hasLearnerLicence: boolean;
  preferredDays?: string[] | null;
  preferredTimeFrom?: string | null;
  preferredTimeTo?: string | null;
  pickupRequired: boolean;
  pickupAddress?: string | null;
  pickupArea?: string | null;
  wantsWomanInstructor: boolean;
  trialRequested: boolean;
  nextFollowUpAt?: string | null;
  assignedToEmail?: string | null;
}

export interface UpdateEnquiryRequest extends Partial<CreateEnquiryRequest> {
  version: number;
}

export interface AddFollowUpRequest {
  channel: FollowUpChannel;
  note: string;
  nextFollowUpAt?: string | null;
}

export interface ConvertEnquiryRequest {
  dateOfBirth?: string | null;
  email?: string | null;
  gender?: string | null;
  address?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  parentCanView?: boolean | null;
}

export interface LearnerSummaryResponse {
  id: UUID;
  learnerNo: string;
  fullName: string;
  phone: string;
  email: string | null;
  status: LearnerStatus;
  currentCourseCode: string | null;
  currentCourseName: string | null;
  lessonsTotal: number | null;
  lessonsUsed: number | null;
  lessonsRemaining: number | null;
  feeDue: string | null;
  licenceStage: string | null;
  llExpiresOn: string | null;
  documentsComplete: boolean | null;
  canLogin: boolean;
}

export interface LearnerDetailResponse {
  id: UUID;
  learnerNo: string;
  enquiryId: UUID | null;
  fullName: string;
  phone: string;
  email: string | null;
  canLogin: boolean;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  pickupRequired: boolean | null;
  pickupAddress: string | null;
  pickupArea: string | null;
  pickupLat: string | null;
  pickupLng: string | null;
  wantsWomanInstructor: boolean | null;
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
  parentCanView: boolean | null;
  photoDownloadUrl: string | null;
  status: LearnerStatus;
  currentEnrolmentId: UUID | null;
  currentCourseCode: string | null;
  currentCourseName: string | null;
  lessonsTotal: number | null;
  lessonsUsed: number | null;
  lessonsRemaining: number | null;
  feeDue: string | null;
  licenceStage: string | null;
  llExpiresOn: string | null;
  documentsComplete: boolean | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface UpdateLearnerRequest {
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  pickupRequired?: boolean | null;
  pickupAddress?: string | null;
  pickupArea?: string | null;
  wantsWomanInstructor?: boolean | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
  parentCanView?: boolean | null;
  version: number;
}

export interface DocumentResponse {
  id: UUID;
  learnerId: UUID;
  learnerName: string | null;
  docType: DocumentType;
  idLastFour: string | null;
  fileName: string;
  mimeType: string;
  downloadUrl: string | null;
  downloadUrlExpiresAt: string | null;
  status: DocumentStatus;
  rejectReason: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface AddDocumentRequest {
  docType: DocumentType;
  idLastFour?: string | null;
  filePath: string;
  fileName: string;
  mimeType: string;
}

export interface EnrolmentResponse {
  id: UUID;
  enrolmentNo: string;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  courseCode: string;
  courseName: string;
  vehicleType: VehicleType;
  lessonsCount: number | null;
  lessonMinutes: number | null;
  simulatorSessions: number | null;
  includesLicenceHelp: boolean | null;
  includesTestCar: boolean | null;
  licenceServiceAmount: string | null;
  extraLessonPrice: string | null;
  listPrice: string;
  discountAmount: string;
  agreedPrice: string;
  formVersion: string | null;
  formPdfDownloadUrl: string | null;
  signedByName: string | null;
  signedAt: string | null;
  status: EnrolmentStatus;
  activatedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  version: number;
}

export interface CreateEnrolmentRequest {
  learnerId: UUID;
  courseCode: string;
  vehicleType: VehicleType;
  lessonsCount?: number | null;
  discountAmount?: string | null;
}

export interface EnrolmentFormLinkResponse {
  enrolmentId: UUID;
  formPath: string;
  expiresAt: string;
}

export interface LicenceCaseResponse {
  id: UUID;
  learnerId: UUID;
  enrolmentId: UUID | null;
  learnerName: string;
  learnerPhone: string | null;
  learnerEmail: string | null;
  courseName: string | null;
  vehicleType: VehicleType;
  handledBy: LicenceHandledBy;
  stage: LicenceStage;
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

export interface UpdateLicenceCaseRequest {
  handledBy?: LicenceHandledBy | null;
  stage?: LicenceStage | null;
  llApplicationNo?: string | null;
  llNumber?: string | null;
  llIssuedOn?: string | null;
  llExpiresOn?: string | null;
  dlNumber?: string | null;
  dlIssuedOn?: string | null;
  note?: string | null;
  version: number;
}

export interface LicenceStageLogResponse {
  id: UUID;
  licenceCaseId: UUID;
  fromStage: string | null;
  toStage: string;
  note: string | null;
  changedByEmail: string | null;
  createdAt: string;
}

export interface RtoTestResponse {
  id: UUID;
  licenceCaseId: UUID;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  testType: RtoTestType;
  attemptNo: number;
  rtoOffice: string | null;
  bookingRef: string | null;
  slotAt: string;
  status: RtoTestStatus;
  vehicleId: UUID | null;
  vehicleCode: string | null;
  testLessonId: UUID | null;
  resultNote: string | null;
  resultByEmail: string | null;
  resultAt: string | null;
  warning: string | null;
  suggestedRetestDate: string | null;
  extraLessonsPath: string | null;
}

export interface BookRtoTestRequest {
  testType: RtoTestType;
  slotAt: string;
  rtoOffice?: string | null;
  bookingRef?: string | null;
}

export interface RecordTestResultRequest {
  status: RtoTestStatus;
  resultNote?: string | null;
  llNumber?: string | null;
  llIssuedOn?: string | null;
}

export interface GovernmentFeeResponse {
  id: UUID;
  licenceCaseId: UUID;
  learnerId: UUID;
  description: string;
  amount: string;
  paidOn: string;
  requestKey: string;
  sourceRef: string | null;
  createdByEmail: string | null;
  createdAt: string;
}

export interface AddGovernmentFeeRequest {
  description: string;
  amount: string;
  paidOn: string;
  requestKey: string;
}

export interface GovernmentFeeSubmittedResponse {
  feeId: UUID;
  licenceCaseId: UUID;
  learnerId: UUID;
  description: string;
  amount: string;
  paidOn: string;
  sourceRef: string | null;
}

export interface ReviewResponse {
  id: UUID;
  learnerId: UUID;
  learnerName: string | null;
  courseName: string | null;
  requestedAt: string | null;
  rating: number | null;
  comment: string | null;
  submittedAt: string | null;
  offeredCourseCode: string | null;
  offeredCourseName: string | null;
  offerStatus: ReviewOfferStatus | null;
}

export interface LearnerHistoryResponse {
  learner: LearnerDetailResponse;
  enrolments: EnrolmentResponse[];
  licenceCases: LicenceCaseResponse[];
  stageLogs: LicenceStageLogResponse[];
  rtoTests: RtoTestResponse[];
  reviews: ReviewResponse[];
}

export interface StaffTodayResponse {
  followUpsDue: EnquirySummaryResponse[];
  upcomingTestsIn7Days: RtoTestResponse[];
  testsWithoutCar: RtoTestResponse[];
  licencesExpiringIn30Days: LicenceCaseResponse[];
  documentsToVerifyCount: number;
  documentsToVerify: DocumentResponse[];
}

/* ============================================================
 * Fleet / Vehicles Module
 * ============================================================ */

export type FleetVehicleType = 'CAR' | 'SCOOTER';
export type FuelType = 'PETROL' | 'DIESEL' | 'CNG' | 'ELECTRIC';
export type FuelUnit = 'LITRE' | 'KG' | 'KWH';
export type TransmissionType = 'MANUAL' | 'AUTOMATIC';
export type VehicleStatus = 'AVAILABLE' | 'IN_SERVICE' | 'BREAKDOWN' | 'RETIRED';
export type VehicleDocType =
  | 'RC'
  | 'INSURANCE'
  | 'PUC'
  | 'FITNESS'
  | 'PERMIT'
  | 'ROAD_TAX'
  | 'OTHER';
export type ServiceType = 'SCHEDULED' | 'REPAIR';
export type ServiceStatus = 'PLANNED' | 'IN_GARAGE' | 'DONE' | 'CANCELLED';
export type BreakdownStatus = 'REPORTED' | 'ACKNOWLEDGED' | 'IN_REPAIR' | 'RESOLVED';
export type UsagePurpose = 'LESSON' | 'TEST_DAY' | 'GARAGE' | 'OTHER';
export type FineTraceStatus = 'MATCHED' | 'NOT_FOUND' | 'CONFIRMED';
export type FinePaymentStatus = 'UNPAID' | 'PAID' | 'CONTESTED';

export interface FleetReminderResponse {
  vehicleId: UUID;
  vehicleCode: string;
  registrationNo: string;
  category: string;
  referenceType: string | null;
  documentId: UUID | null;
  severity: string;
  dueOn: string | null;
  dueKm: number | null;
  currentOdometerKm: number | null;
  daysRemaining: number | null;
  kmRemaining: number | null;
  message: string;
}

export interface FleetDashboardResponse {
  totalVehicles: number;
  totalCars: number;
  totalScooters: number;
  availableCount: number;
  insuranceExpiredCount: number;
  inServiceCount: number;
  breakdownCount: number;
  retiredCount: number;
  openBreakdowns: number;
  expiredPapersCount: number;
  papersExpiringIn30DaysCount: number;
  servicesDueSoonCount: number;
  unpaidFinesCount: number;
  urgentReminders: FleetReminderResponse[];
}

export interface VehicleOptionResponse {
  id: UUID;
  code: string;
  registrationNo: string;
}

export interface VehicleSummaryResponse {
  id: UUID;
  code: string;
  registrationNo: string;
  vehicleType: FleetVehicleType;
  make: string | null;
  model: string | null;
  manufactureYear: number | null;
  fuelType: FuelType;
  transmission: TransmissionType | null;
  dualControl: boolean;
  odometerKm: number;
  status: VehicleStatus;
  statusNote: string | null;
  nextPaperExpiryOn: string | null;
  nextServiceOn: string | null;
  nextServiceKm: number | null;
  breakdownCount: number;
  blockedReason: string | null;
  version: number;
}

export interface VehicleDetailResponse {
  id: UUID;
  code: string;
  registrationNo: string;
  vehicleType: FleetVehicleType;
  make: string | null;
  model: string | null;
  manufactureYear: number | null;
  fuelType: FuelType;
  transmission: TransmissionType | null;
  dualControl: boolean;
  chassisNo: string | null;
  engineNo: string | null;
  registeredOn: string | null;
  odometerKm: number;
  status: VehicleStatus;
  statusNote: string | null;
  insuranceExpiresOn: string | null;
  pucExpiresOn: string | null;
  fitnessExpiresOn: string | null;
  nextPaperExpiryOn: string | null;
  nextServiceOn: string | null;
  nextServiceKm: number | null;
  lastServiceOn: string | null;
  breakdownCount: number;
  photoUrl: string | null;
  photoUrlExpiresAt: string | null;
  blocked: boolean;
  activeBlockReasons: string[];
  createdAt: string;
  updatedAt: string;
  createdByEmail: string | null;
  version: number;
}

export interface RegisterVehicleRequest {
  code: string;
  registrationNo: string;
  vehicleType: FleetVehicleType;
  make?: string | null;
  model?: string | null;
  manufactureYear?: number | null;
  fuelType: FuelType;
  transmission?: TransmissionType | null;
  dualControl: boolean;
  chassisNo?: string | null;
  engineNo?: string | null;
  registeredOn?: string | null;
  odometerKm: number;
  nextServiceOn?: string | null;
  nextServiceKm?: number | null;
  photoPath?: string | null;
}

export interface UpdateVehicleRequest {
  make?: string | null;
  model?: string | null;
  manufactureYear?: number | null;
  fuelType: FuelType;
  transmission?: TransmissionType | null;
  dualControl: boolean;
  chassisNo?: string | null;
  engineNo?: string | null;
  registeredOn?: string | null;
  nextServiceOn?: string | null;
  nextServiceKm?: number | null;
  photoPath?: string | null;
  version: number;
}

export interface VehicleDocumentResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  registrationNo: string;
  docType: VehicleDocType;
  documentNo: string | null;
  issuer: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  cost: string | null;
  fileUrl: string | null;
  fileUrlExpiresAt: string | null;
  isCurrent: boolean;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AddVehicleDocumentRequest {
  docType: VehicleDocType;
  documentNo?: string | null;
  issuer?: string | null;
  issuedOn?: string | null;
  expiresOn?: string | null;
  cost?: string | null;
  filePath?: string | null;
}

export interface UpdateVehicleDocumentRequest extends Omit<AddVehicleDocumentRequest, 'docType'> {
  version: number;
}

export interface ServiceResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  serviceType: ServiceType;
  breakdownId: UUID | null;
  status: ServiceStatus;
  garageName: string | null;
  garagePhone: string | null;
  plannedFrom: string;
  plannedTo: string;
  actualInAt: string | null;
  actualOutAt: string | null;
  odometerKm: number | null;
  workDone: string | null;
  cost: string | null;
  billUrl: string | null;
  billUrlExpiresAt: string | null;
  nextServiceOn: string | null;
  nextServiceKm: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface PlanServiceRequest {
  serviceType: ServiceType;
  breakdownId?: UUID | null;
  garageName?: string | null;
  garagePhone?: string | null;
  plannedFrom: string;
  plannedTo: string;
  odometerKm?: number | null;
}

export interface CompleteServiceRequest {
  status?: ServiceStatus | null;
  plannedFrom?: string | null;
  plannedTo?: string | null;
  actualInAt?: string | null;
  actualOutAt?: string | null;
  odometerKm?: number | null;
  workDone?: string | null;
  cost?: string | null;
  billPath?: string | null;
  nextServiceOn?: string | null;
  nextServiceKm?: number | null;
  version: number;
}

export interface FuelResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  filledAt: string;
  quantity: string;
  quantityUnit: FuelUnit;
  amount: string;
  odometerKm: number;
  kmSinceLast: number | null;
  filledByName: string | null;
  filledByEmail: string | null;
  receiptUrl: string | null;
  receiptUrlExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AddFuelRequest {
  filledAt: string;
  quantity: string;
  quantityUnit: FuelUnit;
  amount: string;
  odometerKm: number;
  filledByName?: string | null;
  receiptPath?: string | null;
}

export interface UpdateFuelRequest extends AddFuelRequest {
  version: number;
}

export interface BreakdownResponse {
  id: UUID;
  breakdownNo: string;
  vehicleId: UUID;
  vehicleCode: string;
  lessonId: UUID | null;
  reportedAt: string;
  reportedByName: string | null;
  reportedByPhone: string | null;
  reportedByEmail: string | null;
  location: string | null;
  problem: string;
  photoUrl: string | null;
  photoUrlExpiresAt: string | null;
  blockedUntil: string | null;
  status: BreakdownStatus;
  acknowledgedByEmail: string | null;
  acknowledgedAt: string | null;
  lessonsAffected: number | null;
  lessonsMoved: number | null;
  lessonsPending: number | null;
  resolvedAt: string | null;
  downtimeMinutes: number | null;
  repairCost: string | null;
  resolveNote: string | null;
  hasRemainingBlock: boolean;
  remainingBlockReason: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface ReportBreakdownRequest {
  vehicleId: UUID;
  lessonId?: UUID | null;
  problem: string;
  location?: string | null;
  photoPath?: string | null;
  reportedByName?: string | null;
  reportedByPhone?: string | null;
  blockedUntil?: string | null;
}

export interface ResolveBreakdownRequest {
  resolvedAt?: string | null;
  repairCost?: string | null;
  note?: string | null;
  version: number;
}

export interface UpdateBreakdownRepairCostRequest {
  repairCost?: string | null;
  note?: string | null;
  version: number;
}

export interface UsageResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  registrationNo: string;
  purpose: UsagePurpose;
  fromAt: string;
  toAt: string | null;
  lessonId: UUID | null;
  lessonNo: string | null;
  instructorId: UUID | null;
  instructorName: string | null;
  learnerId: UUID | null;
  learnerName: string | null;
  otherDriverName: string | null;
  startKm: number | null;
  endKm: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AddUsageRequest {
  purpose: UsagePurpose;
  fromAt: string;
  toAt?: string | null;
  otherDriverName?: string | null;
  startKm?: number | null;
  endKm?: number | null;
}

export interface NearbyTripResponse {
  usageLogId: UUID;
  purpose: UsagePurpose;
  fromAt: string;
  toAt: string | null;
  lessonNo: string | null;
  instructorName: string | null;
  learnerName: string | null;
  otherDriverName: string | null;
  relation: string | null;
}

export interface FineResponse {
  id: UUID;
  challanNo: string;
  vehicleId: UUID;
  vehicleCode: string;
  registrationNo: string;
  offence: string;
  offenceAt: string;
  location: string | null;
  amount: string;
  dueOn: string | null;
  traceStatus: FineTraceStatus;
  usageLogId: UUID | null;
  lessonNo: string | null;
  instructorId: UUID | null;
  instructorName: string | null;
  learnerId: UUID | null;
  learnerName: string | null;
  suggestedPerson: string | null;
  driverName: string | null;
  confirmedByEmail: string | null;
  confirmNote: string | null;
  paymentStatus: FinePaymentStatus;
  paidOn: string | null;
  fileUrl: string | null;
  fileUrlExpiresAt: string | null;
  nearbyTrips: NearbyTripResponse[];
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface AddFineRequest {
  challanNo: string;
  registrationNo: string;
  offence: string;
  offenceAt: string;
  location?: string | null;
  amount: string;
  dueOn?: string | null;
  filePath?: string | null;
}

export interface ConfirmDriverRequest {
  driverName: string;
  note?: string | null;
  version: number;
}

export interface PayFineRequest {
  paidOn?: string | null;
  paymentStatus?: FinePaymentStatus | null;
  note?: string | null;
  version: number;
}

/* ============================================================
 * Training Schedule & Operator Calls Module
 * ============================================================ */

export type InstructorGender = 'FEMALE' | 'MALE' | 'OTHER';
export type ShiftName = 'MORNING' | 'EVENING' | 'OTHER';
export type LeaveType = 'LEAVE' | 'SICK' | 'OTHER';
export type TrainingVehicleType = 'CAR' | 'SCOOTER';
export type PackageStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type LessonKind = 'PACKAGE' | 'EXTRA' | 'TRIAL' | 'TEST_DAY';
export type LessonStatus =
  | 'BOOKED'
  | 'NEEDS_REASSIGNMENT'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'LATE_CANCELLED'
  | 'NO_SHOW';
export type ConfirmationStatus = 'PENDING' | 'CONFIRMED' | 'NOT_REACHED';
export type ConfirmationVia = 'CALL' | 'APP' | 'WHATSAPP' | 'IN_PERSON' | 'BOOKING';
export type CancelledBy = 'LEARNER' | 'SCHOOL';
export type CallTaskType =
  | 'BOOKING_CONFIRM'
  | 'NEXT_DAY_CONFIRM'
  | 'CHANGE_NOTICE'
  | 'NEW_TIME_NEEDED'
  | 'MANUAL';
export type CallTaskStatus =
  | 'PENDING'
  | 'NO_ANSWER'
  | 'CALLBACK'
  | 'CALLED'
  | 'CONFIRMED'
  | 'RESCHEDULED'
  | 'CANCELLED'
  | 'CLOSED';
export type CallSpokeTo = 'LEARNER' | 'PARENT' | 'OTHER' | 'NOBODY';
export type CallOutcome =
  | 'CONFIRMED'
  | 'NO_ANSWER'
  | 'BUSY'
  | 'SWITCHED_OFF'
  | 'WRONG_NUMBER'
  | 'CALLBACK'
  | 'UNDECIDED'
  | 'RESCHEDULED'
  | 'CANCELLED';

export interface InstructorSummaryResponse {
  id: UUID;
  code: string;
  fullName: string;
  phone: string;
  email: string;
  gender: InstructorGender;
  canTeachCar: boolean;
  canTeachScooter: boolean;
  maxMinutesPerDay: number;
  hasRate: boolean;
  joinedOn: string | null;
  active: boolean;
  version: number;
}

export interface ShiftItem {
  id?: UUID;
  dayOfWeek: number;
  shiftName: ShiftName;
  fromTime: string;
  toTime: string;
  validFrom: string;
  validTo?: string | null;
}

export interface InstructorDetailResponse extends InstructorSummaryResponse {
  shifts: ShiftItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateInstructorRequest {
  code: string;
  fullName: string;
  phone: string;
  email: string;
  gender: InstructorGender;
  canTeachCar: boolean;
  canTeachScooter: boolean;
  maxMinutesPerDay?: number | null;
  joinedOn?: string | null;
}

export interface UpdateInstructorRequest {
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  gender?: InstructorGender | null;
  canTeachCar?: boolean | null;
  canTeachScooter?: boolean | null;
  maxMinutesPerDay?: number | null;
  joinedOn?: string | null;
  active?: boolean | null;
  version: number;
}

export interface LeaveResponse {
  id: UUID;
  instructorId: UUID;
  instructorName: string;
  leaveType: LeaveType;
  fromAt: string;
  toAt: string;
  note: string | null;
  lessonsAffected: number;
  lessonsMoved: number;
  lessonsPending: number;
  cancelledAt: string | null;
  cancelledByEmail: string | null;
  affectedClasses: Array<{
    sourceRef: string;
    fromAt: string;
    toAt: string;
    reason: string | null;
  }>;
  version: number;
}

export interface AddLeaveRequest {
  leaveType: LeaveType;
  fromAt: string;
  toAt: string;
  note?: string | null;
}

export interface BookableVehicleResponse {
  vehicleId: UUID;
  code: string;
  registrationNo: string;
  vehicleType: TrainingVehicleType;
  make: string | null;
  model: string | null;
  transmission: string | null;
  dualControl: boolean;
  status: string;
  bookable: boolean;
  blocked: boolean;
  blockReason: string | null;
  blockedUntil: string | null;
}

export interface PackageSummaryResponse {
  id: UUID;
  enrolmentId: UUID;
  enrolmentNo: string | null;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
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
  pickupRequired: boolean;
  wantsWomanInstructor: boolean;
  hasLearnerLicence: boolean;
  llExpiresOn: string | null;
  usualInstructorName: string | null;
  usualVehicleCode: string | null;
  lastLessonOn: string | null;
  extraLessonPrice: string | null;
  status: PackageStatus;
  version: number;
}

export interface PackageDetailResponse extends PackageSummaryResponse {
  learnerEmail: string | null;
  parentName: string | null;
  parentPhone: string | null;
  parentEmail: string | null;
  parentCanView: boolean;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesTestCar: boolean;
  pickupAddress: string | null;
  pickupArea: string | null;
  wantsWomanInstructor: boolean;
  preferredDays: string[] | null;
  preferredTimeFrom: string | null;
  preferredTimeTo: string | null;
  llNumber: string | null;
  hasDrivingLicence: boolean;
  usualInstructorId: UUID | null;
  usualVehicleId: UUID | null;
  activatedAt: string | null;
}

export interface FreeSlotOption {
  instructorId: UUID;
  instructorCode: string;
  instructorName: string;
  woman: boolean;
  vehicleId: UUID;
  vehicleCode: string;
  registrationNo: string;
  score: number;
}

export interface FreeSlotResponse {
  fromAt: string;
  toAt: string;
  pickupAt: string | null;
  recommended: boolean;
  matchesPreference: boolean;
  options: FreeSlotOption[];
}

export interface BookingResultResponse<T> {
  lesson: T;
  warnings: string[];
}

export interface LessonDetailResponse extends LessonSummaryResponse {
  enrolmentId: UUID | null;
  enquiryId: UUID | null;
  rtoTestId: UUID | null;
  learnerEmail: string | null;
  courseName: string | null;
  instructorPhone: string | null;
  pickupArea: string | null;
  confirmedByEmail: string | null;
  startedAt: string | null;
  endedAt: string | null;
  taughtMinutes: number | null;
  startKm: number | null;
  endKm: number | null;
  trialFeedback: string | null;
  cancelledAt: string | null;
  cancelledBy: CancelledBy | null;
  cancelReason: string | null;
  lateWaived: boolean;
  waiveReason: string | null;
  closedAt: string | null;
  closedByEmail: string | null;
  changeLogs: Array<{
    id: UUID;
    action: string;
    oldValue: string | null;
    newValue: string | null;
    reason: string | null;
    sourceRef: string | null;
    doneByEmail: string | null;
    doneAt: string;
  }>;
  callLogs: CallLogResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface BookLessonRequest {
  packageId: UUID;
  fromAt: string;
  instructorId?: UUID | null;
  vehicleId?: UUID | null;
  acceptExtraCharge?: boolean;
  confirmedWithLearner?: boolean;
  overrideReason?: string | null;
}

export interface MoveLessonRequest {
  newFromAt: string;
  instructorId?: UUID | null;
  vehicleId?: UUID | null;
  acceptLateCount?: boolean;
  waiveLate?: boolean;
  reason?: string | null;
  confirmedWithLearner?: boolean;
  version: number;
}

export interface CancelLessonRequest {
  cancelledBy: CancelledBy;
  reason?: string | null;
  acceptLateCount?: boolean;
  waiveLate?: boolean;
  version: number;
}

export interface ReassignLessonRequest {
  instructorId?: UUID | null;
  vehicleId?: UUID | null;
  allowOffShift?: boolean;
  reason?: string | null;
  version: number;
}

export interface ConfirmLessonRequest {
  via: ConfirmationVia;
  note?: string | null;
}

export interface PlanLessonsRequest {
  packageId: UUID;
  startOn: string;
  daysOfWeek: number[];
  preferredTime: string;
  count: number;
  instructorId?: UUID | null;
}

export interface LessonPlanResponse {
  packageId: UUID;
  days: Array<{
    date: string;
    available: boolean;
    fromAt: string | null;
    toAt: string | null;
    instructorId: UUID | null;
    instructorName: string | null;
    vehicleId: UUID | null;
    vehicleCode: string | null;
    reason: string | null;
    bookedLessonId: UUID | null;
    bookedLessonNo: string | null;
  }>;
}

export interface BookPlanRequest {
  packageId: UUID;
  confirmedWithLearner: boolean;
  acceptExtraCharge: boolean;
  slots: Array<{
    fromAt: string;
    instructorId?: UUID | null;
    vehicleId?: UUID | null;
  }>;
}

export interface CallTaskCountsResponse {
  pending: number;
  noAnswer: number;
  callback: number;
  called: number;
  confirmed: number;
  rescheduled: number;
  cancelled: number;
  closed: number;
  overdue: number;
}

export interface CallLogResponse {
  id: UUID;
  callTaskId: UUID | null;
  lessonId: UUID | null;
  lessonNo: string | null;
  contactName: string | null;
  phoneCalled: string | null;
  attemptNo: number;
  calledByEmail: string | null;
  calledAt: string;
  spokeTo: CallSpokeTo;
  outcome: CallOutcome;
  note: string | null;
  callbackAt: string | null;
  oldFromAt: string | null;
  newFromAt: string | null;
  countedAsUsed: boolean;
}

export interface CallTaskSummaryResponse {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  lessonKind: string;
  lessonOn: string;
  lessonFromAt: string;
  contactName: string;
  contactPhone: string;
  otherContactName: string | null;
  otherContactPhone: string | null;
  instructorName: string | null;
  vehicleCode: string | null;
  pickupAddress: string | null;
  taskType: CallTaskType;
  reasonText: string | null;
  priority: number;
  status: CallTaskStatus;
  dueAt: string;
  nextCallAt: string | null;
  overdue: boolean;
  attempts: number;
  wrongNumber: boolean;
  claimedByEmail: string | null;
  claimedUntil: string | null;
  lastCalledAt: string | null;
  lastOutcome: string | null;
  lastNote: string | null;
  version: number;
}

export interface CallTaskDetailResponse extends CallTaskSummaryResponse {
  lessonToAt: string | null;
  learnerId: UUID | null;
  enquiryId: UUID | null;
  closedAt: string | null;
  closedByEmail: string | null;
  closedReason: string | null;
  lessonsLeftToBook: number | null;
  licenceWarning: string | null;
  countsIfCancelled: boolean;
  lessonVersion: number;
  earlierCalls: CallLogResponse[];
  otherOpenTasksForPhone: CallTaskSummaryResponse[];
  alternativeMoveSlots: FreeSlotResponse[];
}

export interface RecordCallRequest {
  outcome: CallOutcome;
  spokeTo: CallSpokeTo;
  note?: string | null;
  callbackAt?: string | null;
  newFromAt?: string | null;
  instructorId?: UUID | null;
  cancelReason?: string | null;
  waiveLate?: boolean;
  waiveReason?: string | null;
  acceptExtraCharge?: boolean;
  acceptLateCount?: boolean;
  lessonVersion?: number | null;
  requestKey: string;
}

export interface CallResultResponse {
  task: CallTaskSummaryResponse;
  lesson: LessonSummaryResponse | null;
  callLog: CallLogResponse;
  otherOpenTasksForPhone: CallTaskSummaryResponse[];
}

export interface CreateCallTaskRequest {
  lessonId: UUID;
  reasonText: string;
  dueAt?: string | null;
}

/* ============================================================
 * Training Progress & Classes Module
 * ============================================================ */

export type ClassSessionType = 'THEORY' | 'ROAD_SIGNS' | 'SIMULATOR';
export type ClassSessionStatus = 'SCHEDULED' | 'DONE' | 'CANCELLED';
export type ClassBookingStatus = 'BOOKED' | 'ATTENDED' | 'MISSED' | 'CANCELLED';
export type ProgressVehicleType = 'CAR' | 'SCOOTER';
export type QuestionVehicleType = 'ANY' | 'CAR' | 'SCOOTER';
export type QuestionTopic = 'ROAD_SIGN' | 'TRAFFIC_RULE' | 'SAFETY' | 'LICENCE_RULE';

export interface ClassSummaryResponse {
  id: UUID;
  sessionType: ClassSessionType;
  title: string;
  room: string;
  vehicleType: ProgressVehicleType | null;
  startsAt: string;
  endsAt: string;
  teacherInstructorId: UUID | null;
  teacherName: string;
  capacity: number;
  bookedCount: number;
  placesLeft: number;
  status: ClassSessionStatus;
  cancelReason: string | null;
  version: number;
}

export interface CreateClassRequest {
  sessionType: ClassSessionType;
  title: string;
  room: string;
  vehicleType?: ProgressVehicleType | null;
  startsAt: string;
  endsAt: string;
  teacherInstructorId?: UUID | null;
  teacherName: string;
  capacity: number;
  repeatDays?: number[] | null;
  repeatUntil?: string | null;
}

export interface UpdateClassRequest {
  title?: string | null;
  room?: string | null;
  vehicleType?: ProgressVehicleType | null;
  startsAt?: string | null;
  endsAt?: string | null;
  teacherInstructorId?: UUID | null;
  teacherName?: string | null;
  capacity?: number | null;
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

export interface LessonNoteResponse {
  id: UUID;
  lessonId: UUID;
  lessonNo: string;
  lessonOn: string;
  packageLessonNo: number | null;
  learnerId: UUID;
  learnerName: string;
  vehicleType: ProgressVehicleType;
  instructorId: UUID;
  instructorName: string;
  status: 'PENDING' | 'WRITTEN';
  practised: string | null;
  overallRating: number | null;
  nextFocus: string | null;
  staffNote: string | null;
  skills: Array<{ skillCode: string; skillName: string; rating: number }>;
  writtenAt: string | null;
  writtenByEmail: string | null;
  version: number;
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
  handledByEmail: string | null;
  handledNote: string | null;
  handledAt: string | null;
  createdAt: string;
}

export interface QuestionResponse {
  id: UUID;
  code: string;
  vehicleType: QuestionVehicleType;
  topic: QuestionTopic;
  questionText: string;
  picturePath: string | null;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  correctOption: number;
  explanation: string | null;
  active: boolean;
  version: number;
}

export interface CreateQuestionRequest {
  code: string;
  vehicleType: QuestionVehicleType;
  topic: QuestionTopic;
  questionText: string;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  correctOption: number;
  explanation?: string | null;
}

export interface UpdateQuestionRequest {
  vehicleType?: QuestionVehicleType | null;
  topic?: QuestionTopic | null;
  questionText?: string | null;
  option1?: string | null;
  option2?: string | null;
  option3?: string | null;
  option4?: string | null;
  correctOption?: number | null;
  explanation?: string | null;
  active?: boolean | null;
  version: number;
}

export interface SkillResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: ProgressVehicleType;
  sortOrder: number;
  active: boolean;
  version: number;
}

/* ============================================================
 * Billing / Finance Module (Staff-safe — NO SALARY allowed)
 * ============================================================ */

export type NonSalaryExpenseCategory =
  | 'FUEL'
  | 'SERVICE'
  | 'VEHICLE_PAPER'
  | 'FINE'
  | 'RENT'
  | 'OTHER';
export type ExpenseCategory = NonSalaryExpenseCategory | 'SALARY';
export type ExpenseMode = 'CASH' | 'CARD' | 'UPI' | 'BANK';

export const NON_SALARY_EXPENSE_CATEGORIES: readonly NonSalaryExpenseCategory[] = [
  'FUEL',
  'SERVICE',
  'VEHICLE_PAPER',
  'FINE',
  'RENT',
  'OTHER',
] as const;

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

export interface RecordPaymentRequest {
  invoiceId: UUID;
  amount: string;
  mode: 'CASH' | 'CARD' | 'UPI';
  referenceNo?: string | null;
  paidAt?: string | null;
  requestKey: string;
  note?: string | null;
}

export interface SetInstalmentsRequest {
  version: number;
  instalments: Array<{
    label: string;
    amount: string;
    dueOn?: string | null;
    dueBeforeTest: boolean;
  }>;
}

export interface DueResponse {
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  courseName: string | null;
  totalBilled: string;
  totalPaid: string;
  totalDue: string;
  overdueAmount: string;
  nextDueOn: string | null;
  lastPaymentAt: string | null;
  needsSettlement: boolean | null;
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

export interface ExpenseResponse {
  id: UUID;
  expenseOn: string;
  category: ExpenseCategory;
  description: string | null;
  amount: string;
  vehicleId: UUID | null;
  vehicleCode: string | null;
  mode: ExpenseMode | null;
  sourceRef: string | null;
  billPath: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateExpenseRequest {
  expenseOn: string;
  category: ExpenseCategory;
  amount: string;
  description?: string | null;
  vehicleId?: UUID | null;
  vehicleCode?: string | null;
  mode?: ExpenseMode | null;
  billPath?: string | null;
}

export interface UpdateExpenseRequest {
  version: number;
  expenseOn?: string | null;
  category?: ExpenseCategory | null;
  amount?: string | null;
  description?: string | null;
  vehicleId?: UUID | null;
  vehicleCode?: string | null;
  mode?: ExpenseMode | null;
  billPath?: string | null;
}
