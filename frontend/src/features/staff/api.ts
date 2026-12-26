import { downloadProtectedFile, schoolApi, triggerBlobDownload } from '@/services/api';
import type { PageResponse, QueryParams, UUID } from '@/types/api';
import type { SearchResultResponse } from '@/types/shared';
import type {
  AddDocumentRequest,
  AddFineRequest,
  AddFollowUpRequest,
  AddFuelRequest,
  AddGovernmentFeeRequest,
  AddLeaveRequest,
  AddUsageRequest,
  AddVehicleDocumentRequest,
  BookableVehicleResponse,
  BookingResultResponse,
  BookLessonRequest,
  BookPlanRequest,
  BookRtoTestRequest,
  BreakdownResponse,
  CallLogResponse,
  CallResultResponse,
  CallTaskCountsResponse,
  CallTaskDetailResponse,
  CallTaskSummaryResponse,
  CancelLessonRequest,
  ClassBookingResponse,
  ClassSummaryResponse,
  CompleteServiceRequest,
  ConfirmDriverRequest,
  ConfirmLessonRequest,
  ConvertEnquiryRequest,
  CourseResponse,
  CreateCallTaskRequest,
  CreateClassRequest,
  CreateEnquiryRequest,
  CreateEnrolmentRequest,
  CreateExpenseRequest,
  CreateInstructorRequest,
  CreateQuestionRequest,
  CreditNoteResponse,
  DocumentResponse,
  DueResponse,
  EnquiryDetailResponse,
  EnquirySummaryResponse,
  EnrolmentFormLinkResponse,
  EnrolmentResponse,
  ExpenseResponse,
  FeedbackResponse,
  FineResponse,
  FleetDashboardResponse,
  FleetReminderResponse,
  FollowUpResponse,
  FreeSlotResponse,
  FuelResponse,
  GovernmentFeeResponse,
  GovernmentFeeSubmittedResponse,
  InstructorDetailResponse,
  InstructorSummaryResponse,
  InvoiceDetailResponse,
  InvoiceSummaryResponse,
  LearnerDetailResponse,
  LearnerHistoryResponse,
  LearnerSummaryResponse,
  LeaveResponse,
  LessonDetailResponse,
  LessonNoteResponse,
  LessonPlanResponse,
  LessonSummaryResponse,
  LicenceCaseResponse,
  MoveLessonRequest,
  PackageDetailResponse,
  PackageSummaryResponse,
  PayFineRequest,
  PaymentResponse,
  PlanLessonsRequest,
  PlanServiceRequest,
  ProgressPresentationData,
  QuestionResponse,
  ReadinessResponse,
  ReassignLessonRequest,
  ReceiptResponse,
  RecordCallRequest,
  RecordPaymentRequest,
  RecordTestResultRequest,
  RegisterVehicleRequest,
  ReportBreakdownRequest,
  ResolveBreakdownRequest,
  RtoTestResponse,
  ServiceResponse,
  SetInstalmentsRequest,
  ShiftItem,
  SkillResponse,
  StaffTodayResponse,
  TimetableResponse,
  UpdateBreakdownRepairCostRequest,
  UpdateClassRequest,
  UpdateEnquiryRequest,
  UpdateExpenseRequest,
  UpdateFuelRequest,
  UpdateInstructorRequest,
  UpdateLearnerRequest,
  UpdateLicenceCaseRequest,
  UpdateQuestionRequest,
  UpdateVehicleDocumentRequest,
  UpdateVehicleRequest,
  UsageResponse,
  VehicleDetailResponse,
  VehicleDocumentResponse,
  VehicleOptionResponse,
  VehicleSummaryResponse,
} from './types';

function enc(id: string): string {
  return encodeURIComponent(id);
}

/**
 * Staff API adapter — every call matches exact backend method, path, and query params.
 * Never calls owner-only endpoints from a staff session.
 */
export const staffApi = {
  /* Today & Quick Search */
  getToday: (signal?: AbortSignal) =>
    schoolApi.get<StaffTodayResponse>('/api/v1/staff/today', undefined, signal),
  quickSearch: (q: string, signal?: AbortSignal) =>
    schoolApi.get<SearchResultResponse[]>('/api/v1/search', { q }, signal),

  /* Courses (read-only for staff) */
  listCourses: (activeOnly = false, signal?: AbortSignal) =>
    schoolApi.get<CourseResponse[]>('/api/v1/courses', { activeOnly }, signal),

  /* Enquiries */
  listEnquiries: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<EnquirySummaryResponse>>('/api/v1/enquiries', params, signal),
  getEnquiry: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<EnquiryDetailResponse>(`/api/v1/enquiries/${enc(id)}`, undefined, signal),
  createEnquiry: (body: CreateEnquiryRequest) =>
    schoolApi.post<EnquiryDetailResponse>('/api/v1/enquiries', body),
  updateEnquiry: (id: UUID, body: UpdateEnquiryRequest) =>
    schoolApi.patch<EnquiryDetailResponse>(`/api/v1/enquiries/${enc(id)}`, body),
  addFollowUp: (id: UUID, body: AddFollowUpRequest) =>
    schoolApi.post<FollowUpResponse>(`/api/v1/enquiries/${enc(id)}/follow-ups`, body),
  bookTrial: (id: UUID, startsAt: string) =>
    schoolApi.post<EnquiryDetailResponse>(`/api/v1/enquiries/${enc(id)}/trial`, { startsAt }),
  cancelTrial: (id: UUID, reason?: string) =>
    schoolApi.post<EnquiryDetailResponse>(
      `/api/v1/enquiries/${enc(id)}/trial/cancel`,
      reason ? { reason } : {},
    ),
  convertEnquiry: (id: UUID, body: ConvertEnquiryRequest) =>
    schoolApi.post<LearnerDetailResponse>(`/api/v1/enquiries/${enc(id)}/convert`, body),
  markEnquiryLost: (id: UUID, lostReason: string) =>
    schoolApi.post<EnquiryDetailResponse>(`/api/v1/enquiries/${enc(id)}/lost`, { lostReason }),
  reopenEnquiry: (id: UUID, nextFollowUpAt: string) =>
    schoolApi.post<EnquiryDetailResponse>(`/api/v1/enquiries/${enc(id)}/reopen`, { nextFollowUpAt }),

  /* Learners & Documents */
  listLearners: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<LearnerSummaryResponse>>('/api/v1/learners', params, signal),
  getLearner: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<LearnerDetailResponse>(`/api/v1/learners/${enc(id)}`, undefined, signal),
  updateLearner: (id: UUID, body: UpdateLearnerRequest) =>
    schoolApi.patch<LearnerDetailResponse>(`/api/v1/learners/${enc(id)}`, body),
  getLearnerHistory: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<LearnerHistoryResponse>(`/api/v1/learners/${enc(id)}/history`, undefined, signal),
  listLearnerDocuments: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<DocumentResponse[]>(`/api/v1/learners/${enc(id)}/documents`, undefined, signal),
  addLearnerDocument: (id: UUID, body: AddDocumentRequest) =>
    schoolApi.post<DocumentResponse>(`/api/v1/learners/${enc(id)}/documents`, body),
  verifyDocument: (docId: UUID) =>
    schoolApi.post<DocumentResponse>(`/api/v1/documents/${enc(docId)}/verify`),
  rejectDocument: (docId: UUID, rejectReason: string) =>
    schoolApi.post<DocumentResponse>(`/api/v1/documents/${enc(docId)}/reject`, { rejectReason }),

  /* Enrolments */
  listEnrolments: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<EnrolmentResponse>>('/api/v1/enrolments', params, signal),
  getEnrolment: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<EnrolmentResponse>(`/api/v1/enrolments/${enc(id)}`, undefined, signal),
  createEnrolment: (body: CreateEnrolmentRequest) =>
    schoolApi.post<EnrolmentResponse>('/api/v1/enrolments', body),
  sendEnrolmentForm: (id: UUID) =>
    schoolApi.post<EnrolmentFormLinkResponse>(`/api/v1/enrolments/${enc(id)}/send-form`),
  activateEnrolment: (id: UUID) =>
    schoolApi.post<EnrolmentResponse>(`/api/v1/enrolments/${enc(id)}/activate`),
  cancelEnrolment: (id: UUID, cancelReason: string) =>
    schoolApi.post<EnrolmentResponse>(`/api/v1/enrolments/${enc(id)}/cancel`, { cancelReason }),

  /* Licence Cases & RTO Tests */
  listLicenceCases: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<LicenceCaseResponse>>('/api/v1/licence-cases', params, signal),
  getLicenceCase: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<LicenceCaseResponse>(`/api/v1/licence-cases/${enc(id)}`, undefined, signal),
  updateLicenceCase: (id: UUID, body: UpdateLicenceCaseRequest) =>
    schoolApi.patch<LicenceCaseResponse>(`/api/v1/licence-cases/${enc(id)}`, body),
  bookRtoTest: (caseId: UUID, body: BookRtoTestRequest) =>
    schoolApi.post<RtoTestResponse>(`/api/v1/licence-cases/${enc(caseId)}/tests`, body),
  listGovernmentFees: (caseId: UUID, signal?: AbortSignal) =>
    schoolApi.get<GovernmentFeeResponse[]>(
      `/api/v1/licence-cases/${enc(caseId)}/government-fees`,
      undefined,
      signal,
    ),
  addGovernmentFee: (caseId: UUID, body: AddGovernmentFeeRequest) =>
    schoolApi.post<GovernmentFeeSubmittedResponse>(
      `/api/v1/licence-cases/${enc(caseId)}/government-fees`,
      body,
    ),
  listRtoTests: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<RtoTestResponse>>('/api/v1/rto-tests', params, signal),
  recordTestResult: (testId: UUID, body: RecordTestResultRequest) =>
    schoolApi.post<RtoTestResponse>(`/api/v1/rto-tests/${enc(testId)}/result`, body),

  /* Scheduling: Timetable, Slots, Packages, Lessons, Plans */
  getTimetable: (date: string, signal?: AbortSignal) =>
    schoolApi.get<TimetableResponse>('/api/v1/timetable', { date }, signal),
  findSlots: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<FreeSlotResponse[]>('/api/v1/slots', params, signal),
  listBookableVehicles: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<BookableVehicleResponse[]>('/api/v1/bookable-vehicles', params, signal),
  listPackages: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<PackageSummaryResponse>>('/api/v1/packages', params, signal),
  getPackage: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<PackageDetailResponse>(`/api/v1/packages/${enc(id)}`, undefined, signal),
  updatePackagePreferences: (
    id: UUID,
    body: {
      preferredDays?: string[] | null;
      preferredTimeFrom?: string | null;
      preferredTimeTo?: string | null;
      version: number;
    },
  ) => schoolApi.patch<PackageDetailResponse>(`/api/v1/packages/${enc(id)}/preferences`, body),

  listLessons: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<LessonSummaryResponse>>('/api/v1/lessons', params, signal),
  getNeedsAttentionLessons: (signal?: AbortSignal) =>
    schoolApi.get<LessonSummaryResponse[]>('/api/v1/lessons/needs-attention', undefined, signal),
  getUnconfirmedLessons: (date?: string, signal?: AbortSignal) =>
    schoolApi.get<LessonSummaryResponse[]>(
      '/api/v1/lessons/unconfirmed',
      date ? { date } : undefined,
      signal,
    ),
  getLesson: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<LessonDetailResponse>(`/api/v1/lessons/${enc(id)}`, undefined, signal),
  bookLesson: (body: BookLessonRequest) =>
    schoolApi.post<BookingResultResponse<LessonSummaryResponse>>('/api/v1/lessons', body),
  moveLesson: (id: UUID, body: MoveLessonRequest) =>
    schoolApi.post<BookingResultResponse<LessonSummaryResponse>>(
      `/api/v1/lessons/${enc(id)}/move`,
      body,
    ),
  cancelLesson: (id: UUID, body: CancelLessonRequest) =>
    schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/cancel`, body),
  reassignLesson: (id: UUID, body: ReassignLessonRequest) =>
    schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/reassign`, body),
  giveBackLesson: (id: UUID, reason: string) =>
    schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/give-back`, { reason }),
  confirmLesson: (id: UUID, body: ConfirmLessonRequest) =>
    schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/confirm`, body),
  startLesson: (id: UUID, startKm?: number | null) =>
    schoolApi.post<LessonSummaryResponse>(
      `/api/v1/lessons/${enc(id)}/start`,
      startKm !== undefined && startKm !== null ? { startKm } : {},
    ),
  closeLesson: (
    id: UUID,
    body: {
      endedAt?: string | null;
      endKm?: number | null;
      closeAs?: 'COMPLETED' | 'STOPPED';
      stopReason?: string | null;
      trialFeedback?: string | null;
      paidMinutes?: number | null;
      paidMinutesReason?: string | null;
    },
  ) => schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/close`, body),
  markNoShow: (id: UUID, body: { note?: string | null; endKm?: number | null }) =>
    schoolApi.post<LessonSummaryResponse>(`/api/v1/lessons/${enc(id)}/no-show`, body),
  previewLessonPlan: (body: PlanLessonsRequest) =>
    schoolApi.post<LessonPlanResponse>('/api/v1/lesson-plans/preview', body),
  bookLessonPlan: (body: BookPlanRequest) =>
    schoolApi.post<LessonPlanResponse>('/api/v1/lesson-plans', body),

  /* Operator Call-Confirm List */
  listCallTasks: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<CallTaskSummaryResponse>>('/api/v1/call-tasks', params, signal),
  getCallTaskSummary: (date?: string, signal?: AbortSignal) =>
    schoolApi.get<CallTaskCountsResponse>(
      '/api/v1/call-tasks/summary',
      date ? { date } : undefined,
      signal,
    ),
  claimNextCallTask: () =>
    schoolApi.post<CallTaskDetailResponse | undefined>('/api/v1/call-tasks/next'),
  getCallTask: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<CallTaskDetailResponse>(`/api/v1/call-tasks/${enc(id)}`, undefined, signal),
  claimCallTask: (id: UUID) =>
    schoolApi.post<CallTaskDetailResponse>(`/api/v1/call-tasks/${enc(id)}/claim`),
  releaseCallTask: (id: UUID) =>
    schoolApi.post<CallTaskSummaryResponse>(`/api/v1/call-tasks/${enc(id)}/release`),
  recordCall: (id: UUID, body: RecordCallRequest) =>
    schoolApi.post<CallResultResponse>(`/api/v1/call-tasks/${enc(id)}/calls`, body),
  createCallTask: (body: CreateCallTaskRequest) =>
    schoolApi.post<CallTaskSummaryResponse>('/api/v1/call-tasks', body),
  closeCallTask: (id: UUID, reason: string) =>
    schoolApi.post<CallTaskSummaryResponse>(`/api/v1/call-tasks/${enc(id)}/close`, { reason }),
  listCallLogs: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<CallLogResponse>>('/api/v1/call-logs', params, signal),

  /* Instructors (NO rate endpoints called here — owner-only!) */
  listInstructors: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<InstructorSummaryResponse>>('/api/v1/instructors', params, signal),
  getInstructor: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<InstructorDetailResponse>(`/api/v1/instructors/${enc(id)}`, undefined, signal),
  createInstructor: (body: CreateInstructorRequest) =>
    schoolApi.post<InstructorDetailResponse>('/api/v1/instructors', body),
  updateInstructor: (id: UUID, body: UpdateInstructorRequest) =>
    schoolApi.patch<InstructorDetailResponse>(`/api/v1/instructors/${enc(id)}`, body),
  setInstructorShifts: (id: UUID, shifts: ShiftItem[]) =>
    schoolApi.put<InstructorDetailResponse>(`/api/v1/instructors/${enc(id)}/shifts`, {
      shifts: shifts.map(({ dayOfWeek, shiftName, fromTime, toTime, validFrom, validTo }) => ({
        dayOfWeek,
        shiftName,
        fromTime,
        toTime,
        validFrom,
        validTo: validTo || null,
      })),
    }),
  listInstructorLeave: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<LeaveResponse[]>(`/api/v1/instructors/${enc(id)}/leave`, undefined, signal),
  addInstructorLeave: (id: UUID, body: AddLeaveRequest) =>
    schoolApi.post<LeaveResponse>(`/api/v1/instructors/${enc(id)}/leave`, body),
  cancelLeave: (leaveId: UUID) =>
    schoolApi.delete<LeaveResponse>(`/api/v1/leave/${enc(leaveId)}`),

  /* Fleet / Vehicles */
  getFleetDashboard: (signal?: AbortSignal) =>
    schoolApi.get<FleetDashboardResponse>('/api/v1/vehicles/dashboard', undefined, signal),
  getFleetReminders: (signal?: AbortSignal) =>
    schoolApi.get<FleetReminderResponse[]>('/api/v1/fleet/reminders', undefined, signal),
  listVehicleOptions: (signal?: AbortSignal) =>
    schoolApi.get<VehicleOptionResponse[]>('/api/v1/vehicles/options', undefined, signal),
  listVehicles: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<VehicleSummaryResponse>>('/api/v1/vehicles', params, signal),
  getVehicle: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<VehicleDetailResponse>(`/api/v1/vehicles/${enc(id)}`, undefined, signal),
  registerVehicle: (body: RegisterVehicleRequest) =>
    schoolApi.post<VehicleDetailResponse>('/api/v1/vehicles', body),
  updateVehicle: (id: UUID, body: UpdateVehicleRequest) =>
    schoolApi.patch<VehicleDetailResponse>(`/api/v1/vehicles/${enc(id)}`, body),

  listVehicleDocuments: (vehicleId: UUID, params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<VehicleDocumentResponse>>(
      `/api/v1/vehicles/${enc(vehicleId)}/documents`,
      params,
      signal,
    ),
  addVehicleDocument: (vehicleId: UUID, body: AddVehicleDocumentRequest) =>
    schoolApi.post<VehicleDocumentResponse>(`/api/v1/vehicles/${enc(vehicleId)}/documents`, body),
  updateVehicleDocument: (vehicleId: UUID, docId: UUID, body: UpdateVehicleDocumentRequest) =>
    schoolApi.patch<VehicleDocumentResponse>(
      `/api/v1/vehicles/${enc(vehicleId)}/documents/${enc(docId)}`,
      body,
    ),
  deleteVehicleDocument: (vehicleId: UUID, docId: UUID) =>
    schoolApi.delete<void>(`/api/v1/vehicles/${enc(vehicleId)}/documents/${enc(docId)}`),

  listVehicleServices: (vehicleId: UUID, params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ServiceResponse>>(
      `/api/v1/vehicles/${enc(vehicleId)}/services`,
      params,
      signal,
    ),
  planVehicleService: (vehicleId: UUID, body: PlanServiceRequest) =>
    schoolApi.post<ServiceResponse>(`/api/v1/vehicles/${enc(vehicleId)}/services`, body),
  updateService: (serviceId: UUID, body: CompleteServiceRequest) =>
    schoolApi.patch<ServiceResponse>(`/api/v1/services/${enc(serviceId)}`, body),
  deleteService: (serviceId: UUID) =>
    schoolApi.delete<void>(`/api/v1/services/${enc(serviceId)}`),

  listVehicleFuel: (vehicleId: UUID, params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<FuelResponse>>(
      `/api/v1/vehicles/${enc(vehicleId)}/fuel`,
      params,
      signal,
    ),
  addVehicleFuel: (vehicleId: UUID, body: AddFuelRequest) =>
    schoolApi.post<FuelResponse>(`/api/v1/vehicles/${enc(vehicleId)}/fuel`, body),
  updateVehicleFuel: (vehicleId: UUID, fuelId: UUID, body: UpdateFuelRequest) =>
    schoolApi.patch<FuelResponse>(`/api/v1/vehicles/${enc(vehicleId)}/fuel/${enc(fuelId)}`, body),
  deleteVehicleFuel: (vehicleId: UUID, fuelId: UUID) =>
    schoolApi.delete<void>(`/api/v1/vehicles/${enc(vehicleId)}/fuel/${enc(fuelId)}`),

  listVehicleUsage: (vehicleId: UUID, params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<UsageResponse>>(
      `/api/v1/vehicles/${enc(vehicleId)}/usage`,
      params,
      signal,
    ),
  addVehicleUsage: (vehicleId: UUID, body: AddUsageRequest) =>
    schoolApi.post<UsageResponse>(`/api/v1/vehicles/${enc(vehicleId)}/usage`, body),

  listBreakdowns: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<BreakdownResponse>>('/api/v1/breakdowns', params, signal),
  reportBreakdown: (body: ReportBreakdownRequest) =>
    schoolApi.post<BreakdownResponse>('/api/v1/breakdowns', body),
  acknowledgeBreakdown: (id: UUID) =>
    schoolApi.post<BreakdownResponse>(`/api/v1/breakdowns/${enc(id)}/acknowledge`),
  markBreakdownInRepair: (id: UUID) =>
    schoolApi.post<BreakdownResponse>(`/api/v1/breakdowns/${enc(id)}/in-repair`),
  resolveBreakdown: (id: UUID, body: ResolveBreakdownRequest) =>
    schoolApi.post<BreakdownResponse>(`/api/v1/breakdowns/${enc(id)}/resolve`, body),
  updateBreakdownRepairCost: (id: UUID, body: UpdateBreakdownRepairCostRequest) =>
    schoolApi.patch<BreakdownResponse>(`/api/v1/breakdowns/${enc(id)}/repair-cost`, body),

  listFines: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<FineResponse>>('/api/v1/fines', params, signal),
  getFine: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<FineResponse>(`/api/v1/fines/${enc(id)}`, undefined, signal),
  addFine: (body: AddFineRequest) =>
    schoolApi.post<FineResponse>('/api/v1/fines', body),
  retraceFine: (id: UUID) =>
    schoolApi.post<FineResponse>(`/api/v1/fines/${enc(id)}/retrace`),
  confirmFineDriver: (id: UUID, body: ConfirmDriverRequest) =>
    schoolApi.post<FineResponse>(`/api/v1/fines/${enc(id)}/confirm-driver`, body),
  payFine: (id: UUID, body: PayFineRequest) =>
    schoolApi.post<FineResponse>(`/api/v1/fines/${enc(id)}/pay`, body),
  deleteFine: (id: UUID) =>
    schoolApi.delete<void>(`/api/v1/fines/${enc(id)}`),

  /* Classes, Progress, Notes, Feedback, Questions, Skills */
  listClasses: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ClassSummaryResponse>>('/api/v1/classes', params, signal),
  getClass: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<ClassSummaryResponse>(`/api/v1/classes/${enc(id)}`, undefined, signal),
  createClass: (body: CreateClassRequest) =>
    schoolApi.post<ClassSummaryResponse[]>('/api/v1/classes', body),
  updateClass: (id: UUID, body: UpdateClassRequest) =>
    schoolApi.patch<ClassSummaryResponse>(`/api/v1/classes/${enc(id)}`, body),
  cancelClass: (id: UUID, reason: string) =>
    schoolApi.post<ClassSummaryResponse>(`/api/v1/classes/${enc(id)}/cancel`, { reason }),
  listClassBookings: (id: UUID, params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ClassBookingResponse>>(
      `/api/v1/classes/${enc(id)}/bookings`,
      params,
      signal,
    ),
  bookClassPlace: (id: UUID, body: { learnerId: UUID; vehicleType?: 'CAR' | 'SCOOTER' | null }) =>
    schoolApi.post<ClassBookingResponse>(`/api/v1/classes/${enc(id)}/bookings`, body),
  cancelClassBooking: (bookingId: UUID) =>
    schoolApi.post<ClassBookingResponse>(`/api/v1/class-bookings/${enc(bookingId)}/cancel`),
  markClassAttendance: (
    classId: UUID,
    items: Array<{ bookingId: UUID; status: 'BOOKED' | 'ATTENDED' | 'MISSED' | 'CANCELLED' }>,
  ) => schoolApi.post<ClassBookingResponse[]>(`/api/v1/classes/${enc(classId)}/attendance`, { items }),

  getLearnerProgress: (learnerId: UUID, vehicleType?: 'CAR' | 'SCOOTER', signal?: AbortSignal) =>
    schoolApi.get<ProgressPresentationData>(
      `/api/v1/learners/${enc(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),
  getLessonNote: (lessonId: UUID, signal?: AbortSignal) =>
    schoolApi.get<LessonNoteResponse>(`/api/v1/lessons/${enc(lessonId)}/note`, undefined, signal),
  listMockReadiness: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ReadinessResponse>>('/api/v1/mock-readiness', params, signal),
  listLessonFeedback: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<FeedbackResponse>>('/api/v1/lesson-feedback', params, signal),
  handleLessonFeedback: (id: UUID, note: string) =>
    schoolApi.post<FeedbackResponse>(`/api/v1/lesson-feedback/${enc(id)}/handled`, { note }),
  listQuestions: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<QuestionResponse>>('/api/v1/questions', params, signal),
  createQuestion: (body: CreateQuestionRequest) =>
    schoolApi.post<QuestionResponse>('/api/v1/questions', body),
  updateQuestion: (id: UUID, body: UpdateQuestionRequest) =>
    schoolApi.patch<QuestionResponse>(`/api/v1/questions/${enc(id)}`, body),
  listSkills: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<SkillResponse>>('/api/v1/skills', params, signal),

  /* Billing: Invoices, Payments, Dues, Credit Notes, Expenses */
  listInvoices: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<InvoiceSummaryResponse>>('/api/v1/invoices', params, signal),
  getInvoice: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<InvoiceDetailResponse>(`/api/v1/invoices/${enc(id)}`, undefined, signal),
  downloadInvoicePdf: async (id: UUID, invoiceNo: string) => {
    const file = await downloadProtectedFile(`/api/v1/invoices/${enc(id)}/pdf`, undefined, {
      expectedMimePrefix: 'application/pdf',
    });
    triggerBlobDownload(file.blob, file.fileName || `${invoiceNo.replace(/\//g, '-')}.pdf`);
  },
  setInstalments: (id: UUID, body: SetInstalmentsRequest) =>
    schoolApi.put<InvoiceDetailResponse>(`/api/v1/invoices/${enc(id)}/instalments`, body),

  listPayments: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<PaymentResponse>>('/api/v1/payments', params, signal),
  recordPayment: (body: RecordPaymentRequest) =>
    schoolApi.post<PaymentResponse>('/api/v1/payments', body),
  getReceipt: (paymentId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ReceiptResponse>(`/api/v1/payments/${enc(paymentId)}/receipt`, undefined, signal),
  downloadReceiptPdf: async (paymentId: UUID, receiptNo: string) => {
    const file = await downloadProtectedFile(
      `/api/v1/payments/${enc(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'application/pdf' },
    );
    triggerBlobDownload(file.blob, file.fileName || `${receiptNo.replace(/\//g, '-')}.pdf`);
  },

  listDues: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<DueResponse>>('/api/v1/dues', params, signal),
  listCreditNotes: (learnerId: UUID, signal?: AbortSignal) =>
    schoolApi.get<CreditNoteResponse[]>(
      `/api/v1/accounts/${enc(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),

  listExpenses: (params: QueryParams, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ExpenseResponse>>('/api/v1/expenses', params, signal),
  createExpense: (body: CreateExpenseRequest) =>
    schoolApi.post<ExpenseResponse>('/api/v1/expenses', body),
  updateExpense: (id: UUID, body: UpdateExpenseRequest) =>
    schoolApi.patch<ExpenseResponse>(`/api/v1/expenses/${enc(id)}`, body),
};
