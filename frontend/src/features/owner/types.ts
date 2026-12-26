export type UUID = string;

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/* ===========================
 * Dashboard & Reports
 * =========================== */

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

export interface PeriodMetrics {
  billedNet: string;
  gstBilled: string;
  governmentFeesBilled: string;
  receivedCash: string;
  receivedCard: string;
  receivedUpi: string;
  receivedTotal: string;
  refunds: string;
  netReceived: string;
  expenses: string;
  enquiries: number;
  enquiriesConverted: number;
  enrolments: number;
  lessonsCompleted: number;
  lessonsLateCancelled: number;
  lessonsNoShow: number;
  breakdowns: number;
  firstTestsTaken: number;
  firstTestsPassed: number;
}

export interface CourseIncomeRow {
  courseCode: string;
  courseName: string;
  enrolments: number;
  billedNet: string;
}

export interface TypeIncomeRow {
  incomeType: string;
  billedNet: string;
}

export interface VehicleCostRow {
  vehicleCode: string;
  totalCost: string;
}

export interface InstructorHoursRow {
  instructorId: UUID;
  instructorName: string;
  lessonsCount: number;
  totalMinutes: number;
  totalHours: string;
  totalAmount: string;
}

export interface DashboardResponse {
  from: string;
  to: string;
  selectedPeriod: PeriodMetrics;
  today: PeriodMetrics;
  thisWeek: PeriodMetrics;
  thisMonth: PeriodMetrics;
  incomeByCourse: CourseIncomeRow[];
  incomeByType: TypeIncomeRow[];
  totalDue: string;
  overdueAmount: string;
  topDues: DueResponse[];
  conversionRatePercent: string | null;
  firstTryPassRatePercent: string | null;
  costByVehicle: VehicleCostRow[];
  instructorHours: InstructorHoursRow[];
}

export type ReportType =
  | 'SUMMARY'
  | 'INCOME_BY_COURSE'
  | 'INCOME_BY_TYPE'
  | 'GST'
  | 'EXPENSES'
  | 'VEHICLE_COST'
  | 'PAYROLL'
  | 'DUES';

export type ReportFormat = 'json' | 'pdf' | 'xlsx' | 'csv';

export interface ReportResponse {
  reportType: string;
  title: string;
  periodFrom: string;
  periodTo: string;
  generatedAt: string;
  summary: Record<string, unknown>;
  columns: string[];
  rows: string[][];
}

export interface ReconcileResult {
  days: number;
  correctedDays: number;
}

export interface ReportShareSummaryResponse {
  id: UUID;
  title: string | null;
  reportType: string;
  periodFrom: string;
  periodTo: string;
  expiresAt: string;
  revokedAt: string | null;
  viewCount: number;
  createdByEmail: string | null;
  createdAt: string;
}

export interface CreateReportShareRequest {
  title?: string;
  reportType: ReportType;
  periodFrom: string;
  periodTo: string;
  daysValid?: number;
}

export interface ReportShareCreatedResponse {
  id: UUID;
  title: string | null;
  reportType: string;
  periodFrom: string;
  periodTo: string;
  token: string;
  shareUrl: string;
  expiresAt: string;
}

/* ===========================
 * Finance: Invoices, Payments, Credit Notes, Expenses
 * =========================== */

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PART_PAID' | 'PAID' | 'CANCELLED';
export type PaymentEntryType = 'RECEIPT' | 'REFUND';
export type PaymentMode = 'CASH' | 'CARD' | 'UPI';
export type ExpenseCategory =
  | 'FUEL'
  | 'SERVICE'
  | 'VEHICLE_PAPER'
  | 'FINE'
  | 'SALARY'
  | 'RENT'
  | 'OTHER';
export type ExpenseMode = 'CASH' | 'CARD' | 'UPI' | 'BANK';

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

export interface InvoiceLineResponse {
  id: UUID;
  incomeType: string;
  description: string;
  taxCode: string | null;
  quantity: number | null;
  unitPrice: string | null;
  taxableAmount: string | null;
  gstRatePercent: string | null;
  gstAmount: string | null;
  cgstAmount: string | null;
  sgstAmount: string | null;
  lineTotal: string;
  lessonId: UUID | null;
}

export interface InstalmentResponse {
  id: UUID;
  invoiceId: UUID;
  invoiceNo: string;
  instalmentNo: number;
  label: string;
  dueOn: string | null;
  dueBeforeTest: boolean | null;
  amount: string;
  paidAmount: string;
  remainingAmount: string;
  status: string;
}

export interface InvoiceDetailResponse {
  id: UUID;
  invoiceNo: string;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string | null;
  learnerEmail: string | null;
  learnerAddress: string | null;
  enrolmentId: UUID | null;
  courseCode: string | null;
  courseName: string | null;
  schoolName: string | null;
  schoolAddress: string | null;
  schoolGstin: string | null;
  issuedOn: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  schoolFeeTotal: string;
  governmentFeeTotal: string;
  grandTotal: string;
  paidAmount: string;
  dueAmount: string;
  status: InvoiceStatus;
  cancelReason: string | null;
  sourceRef: string | null;
  replacesInvoiceId: UUID | null;
  creditedAmount: string | null;
  pdfPath: string | null;
  lines: InvoiceLineResponse[];
  governmentFeeLines: InvoiceLineResponse[];
  instalments: InstalmentResponse[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CancelInvoiceRequest {
  reason: string;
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

export interface RefundPaymentRequest {
  amount: number;
  reason: string;
  requestKey: string;
  mode?: PaymentMode;
  referenceNo?: string;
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

export interface SettleAccountRequest {
  keepAmount?: number;
  reason?: string;
}

export interface SettlementResponse {
  learnerId: UUID;
  keptAmount: string;
  totalCredited: string;
  creditNotes: CreditNoteResponse[];
  totalDue: string;
  needsSettlement: boolean;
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
  amount: number;
  description?: string;
  vehicleId?: UUID;
  vehicleCode?: string;
  mode?: ExpenseMode;
  billPath?: string;
}

export interface UpdateExpenseRequest {
  version: number;
  expenseOn?: string;
  category?: ExpenseCategory;
  amount?: number;
  description?: string;
  vehicleId?: UUID;
  vehicleCode?: string;
  mode?: ExpenseMode;
  billPath?: string;
}

/* ===========================
 * Payroll
 * =========================== */

export type PayrollStatus = 'DRAFT' | 'APPROVED' | 'PAID';

export interface PayrollResponse {
  id: UUID;
  instructorId: UUID;
  instructorName: string;
  month: string;
  lessonsCount: number;
  totalMinutes: number;
  grossAmount: string;
  additionAmount: string;
  deductionAmount: string;
  adjustmentNote: string | null;
  netAmount: string;
  status: PayrollStatus;
  paidOn: string | null;
  paymentMode: ExpenseMode | null;
  paymentRef: string | null;
  version: number;
}

export interface AdjustPayrollRequest {
  version: number;
  additionAmount: number;
  deductionAmount: number;
  note?: string;
}

export interface PayPayrollRequest {
  version: number;
  paidOn: string;
  paymentMode: ExpenseMode;
  paymentRef?: string;
}

/* ===========================
 * Courses
 * =========================== */

export type CourseVehicleType = 'CAR' | 'SCOOTER' | 'ANY';
export type CoursePricingType = 'PACKAGE' | 'PER_LESSON';

export interface CourseResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: CourseVehicleType;
  pricingType: CoursePricingType;
  price: string;
  drivingLessons: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesPickup: boolean;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: string;
  extraLessonPrice: string | null;
  minAge: number;
  nextCourseCode: string | null;
  active: boolean;
  updatedAt: string | null;
  version: number;
}

export interface CreateCourseRequest {
  code: string;
  name: string;
  vehicleType: CourseVehicleType;
  pricingType: CoursePricingType;
  price: number;
  drivingLessons: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesPickup: boolean;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: number;
  extraLessonPrice?: number | null;
  minAge: number;
  nextCourseCode?: string | null;
  active: boolean;
}

export interface UpdateCourseRequest {
  name: string;
  vehicleType: CourseVehicleType;
  pricingType: CoursePricingType;
  price: number;
  drivingLessons: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesPickup: boolean;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  licenceServiceAmount: number;
  extraLessonPrice?: number | null;
  minAge: number;
  nextCourseCode?: string | null;
  active: boolean;
  version: number;
}

/* ===========================
 * Training Skills
 * =========================== */

export type TrainingVehicleType = 'CAR' | 'SCOOTER';

export interface SkillResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: TrainingVehicleType;
  sortOrder: number;
  active: boolean;
  version: number;
}

export interface CreateSkillRequest {
  code: string;
  name: string;
  vehicleType: TrainingVehicleType;
  sortOrder: number;
}

export interface UpdateSkillRequest {
  name?: string;
  sortOrder?: number;
  active?: boolean;
  version: number;
}

/* ===========================
 * Instructors & Rates (OWNER)
 * =========================== */

export interface InstructorSummaryResponse {
  id: UUID;
  code: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | string;
  canTeachCar: boolean;
  canTeachScooter: boolean;
  maxMinutesPerDay: number;
  hasRate: boolean;
  joinedOn: string | null;
  active: boolean;
  version: number;
}

export interface InstructorRateResponse {
  id: UUID;
  instructorId: UUID;
  instructorName: string;
  hourlyRate: string;
  fromDate: string;
  createdAt: string;
}

export interface SetRateRequest {
  hourlyRate: number;
  fromDate: string;
}

/* ===========================
 * Packages (OWNER Backfill)
 * =========================== */

export type PackageStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | string;

export interface PackageSummaryResponse {
  id: UUID;
  enrolmentId: UUID;
  enrolmentNo: string | null;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string;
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

export interface CreatePackageRequest {
  enrolmentId: UUID;
  enrolmentNo?: string;
  learnerId: UUID;
  learnerName: string;
  learnerPhone: string;
  learnerEmail?: string;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string;
  parentCanView: boolean;
  courseCode: string;
  courseName: string;
  vehicleType: TrainingVehicleType;
  lessonMinutes: number;
  lessonsTotal: number;
  simulatorSessions: number;
  includesTheory: boolean;
  includesRoadSigns: boolean;
  includesTestCar: boolean;
  extraLessonPrice?: number;
  pickupRequired: boolean;
  pickupAddress?: string;
  pickupArea?: string;
  wantsWomanInstructor: boolean;
  preferredDays?: string[];
  preferredTimeFrom?: string;
  preferredTimeTo?: string;
  hasLearnerLicence: boolean;
  llNumber?: string;
  llExpiresOn?: string;
  hasDrivingLicence: boolean;
  activatedAt?: string;
}

/* ===========================
 * Fleet (OWNER Costs & Actions)
 * =========================== */

export interface VehicleSummaryResponse {
  id: UUID;
  code: string;
  registrationNo: string;
  vehicleType: TrainingVehicleType;
  make: string | null;
  model: string | null;
  manufactureYear: number | null;
  fuelType: string | null;
  transmission: string | null;
  dualControl: boolean;
  odometerKm: number;
  status: string;
  nextPaperExpiryOn: string | null;
  nextServiceOn: string | null;
  nextServiceKm: number | null;
  breakdownCount: number;
  version: number;
}

export interface VehicleDetailResponse extends VehicleSummaryResponse {
  chassisNo: string | null;
  engineNo: string | null;
  registeredOn: string | null;
  statusNote: string | null;
  insuranceExpiresOn: string | null;
  pucExpiresOn: string | null;
  fitnessExpiresOn: string | null;
  lastServiceOn: string | null;
  blocked: boolean;
  activeBlockReasons: string[];
  createdAt: string;
  updatedAt: string;
  createdByEmail: string | null;
}

export interface VehicleCostResponse {
  id: UUID;
  vehicleId: UUID;
  vehicleCode: string;
  vehicleType: TrainingVehicleType;
  month: string;
  fuelCost: string;
  serviceCost: string;
  paperCost: string;
  fineCost: string;
  totalCost: string;
  kmRun: number;
  lessonsCount: number;
  breakdownCount: number;
  downtimeMinutes: number;
}

export interface CorrectOdometerRequest {
  odometerKm: number;
  reason: string;
  version: number;
}

export interface RetireVehicleRequest {
  reason?: string;
  version: number;
}

/* ===========================
 * Settings
 * =========================== */

export interface SettingResponse {
  id: UUID;
  settingKey: string;
  settingValue: string;
  description: string | null;
  updatedAt: string | null;
  version: number;
}

export interface UpdateSettingRequest {
  settingValue: string;
  version: number;
}
