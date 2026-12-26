import { downloadProtectedFile, schoolApi } from '@/services/api';
import type { PageResponse, UUID } from '@/types/api';
import type { InvoiceDetailResponse, ReceiptResponse } from '@/types/finance';
import type {
  AddDocumentRequest,
  BookMyLessonRequest,
  BookingResultResponse,
  CancelMyLessonRequest,
  ClassSessionType,
  CourseResponse,
  CreditNoteResponse,
  DocumentResponse,
  FeedbackResponse,
  GiveFeedbackRequest,
  InvoiceSummaryResponse,
  MockTestPaperResponse,
  MockTestResultResponse,
  MockTestStatus,
  MockTestSummaryResponse,
  MoveMyLessonRequest,
  MyAccountResponse,
  MyClassResponse,
  MyFreeSlotResponse,
  MyLearnerResponse,
  MyLessonResponse,
  MyPackageResponse,
  MyProgressResponse,
  PaymentResponse,
  ProgressVehicleType,
  ReviewResponse,
  SubmitMockTestRequest,
  SubmitReviewRequest,
  TrainingVehicleType,
  UpdatePreferencesRequest,
} from './types';

export const learnerApi = {
  getMyLearner: (signal?: AbortSignal) =>
    schoolApi.get<MyLearnerResponse>('/api/v1/me/learner', undefined, signal),

  listCourses: (activeOnly = true, signal?: AbortSignal) =>
    schoolApi.get<CourseResponse[]>('/api/v1/courses', { activeOnly }, signal),

  getMyPackages: (signal?: AbortSignal) =>
    schoolApi.get<MyPackageResponse[]>('/api/v1/me/packages', undefined, signal),

  updatePreferences: (packageId: UUID, body: UpdatePreferencesRequest) =>
    schoolApi.patch<MyPackageResponse>(
      `/api/v1/me/packages/${encodeURIComponent(packageId)}/preferences`,
      body,
    ),

  getMySlots: (
    params: {
      vehicleType?: TrainingVehicleType;
      from: string;
      to: string;
      instructorId?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<MyFreeSlotResponse[]>('/api/v1/me/slots', params, signal),

  getMyLessons: (params: { page: number; size: number; sort?: string }, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<MyLessonResponse>>('/api/v1/me/lessons', params, signal),

  bookLesson: (body: BookMyLessonRequest) =>
    schoolApi.post<BookingResultResponse<MyLessonResponse>>('/api/v1/me/lessons', body),

  moveLesson: (lessonId: UUID, body: MoveMyLessonRequest) =>
    schoolApi.post<BookingResultResponse<MyLessonResponse>>(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/move`,
      body,
    ),

  cancelLesson: (lessonId: UUID, body: CancelMyLessonRequest) =>
    schoolApi.post<MyLessonResponse>(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/cancel`,
      body,
    ),

  confirmLesson: (lessonId: UUID) =>
    schoolApi.post<MyLessonResponse>(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/confirm`,
    ),

  getMyClasses: (
    params: {
      sessionType?: ClassSessionType;
      from?: string;
      to?: string;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<MyClassResponse>>('/api/v1/me/classes', params, signal),

  bookClass: (classId: UUID, vehicleType?: ProgressVehicleType) =>
    schoolApi.post<MyClassResponse>(
      `/api/v1/me/classes/${encodeURIComponent(classId)}/bookings`,
      vehicleType ? { vehicleType } : undefined,
    ),

  cancelClassBooking: (bookingId: UUID) =>
    schoolApi.post<MyClassResponse>(
      `/api/v1/me/class-bookings/${encodeURIComponent(bookingId)}/cancel`,
    ),

  getMyProgress: (vehicleType?: ProgressVehicleType, signal?: AbortSignal) =>
    schoolApi.get<MyProgressResponse>(
      '/api/v1/me/progress',
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  giveFeedback: (lessonId: UUID, body: GiveFeedbackRequest) =>
    schoolApi.post<FeedbackResponse>(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/feedback`,
      body,
    ),

  startMockTest: (vehicleType: ProgressVehicleType) =>
    schoolApi.post<MockTestPaperResponse>('/api/v1/me/mock-tests', { vehicleType }),

  listMockTests: (
    params: {
      vehicleType?: ProgressVehicleType;
      status?: MockTestStatus;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<MockTestSummaryResponse>>('/api/v1/me/mock-tests', params, signal),

  getMockTest: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<MockTestPaperResponse | MockTestResultResponse | MockTestSummaryResponse>(
      `/api/v1/me/mock-tests/${encodeURIComponent(id)}`,
      undefined,
      signal,
    ),

  submitMockTest: (id: UUID, body: SubmitMockTestRequest) =>
    schoolApi.post<MockTestResultResponse>(
      `/api/v1/me/mock-tests/${encodeURIComponent(id)}/submit`,
      body,
    ),

  listDocuments: (learnerId: UUID, signal?: AbortSignal) =>
    schoolApi.get<DocumentResponse[]>(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/documents`,
      undefined,
      signal,
    ),

  addDocument: (learnerId: UUID, body: AddDocumentRequest) =>
    schoolApi.post<DocumentResponse>(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/documents`,
      body,
    ),

  submitReview: (reviewId: UUID, body: SubmitReviewRequest) =>
    schoolApi.post<ReviewResponse>(
      `/api/v1/me/reviews/${encodeURIComponent(reviewId)}`,
      body,
    ),

  getMyAccount: (signal?: AbortSignal) =>
    schoolApi.get<MyAccountResponse>('/api/v1/me/account', undefined, signal),

  listInvoices: (
    params: {
      learnerId: UUID;
      status?: string;
      q?: string;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<InvoiceSummaryResponse>>('/api/v1/invoices', params, signal),

  getInvoice: (id: UUID, signal?: AbortSignal) =>
    schoolApi.get<InvoiceDetailResponse>(`/api/v1/invoices/${encodeURIComponent(id)}`, undefined, signal),

  downloadInvoicePdf: (id: UUID) =>
    downloadProtectedFile(`/api/v1/invoices/${encodeURIComponent(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    }),

  listPayments: (
    params: {
      learnerId: UUID;
      mode?: string;
      entryType?: string;
      page: number;
      size: number;
      sort?: string;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<PaymentResponse>>('/api/v1/payments', params, signal),

  getReceipt: (paymentId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ReceiptResponse>(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'json' },
      signal,
    ),

  downloadReceiptPdf: (paymentId: UUID) =>
    downloadProtectedFile(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    ),

  listCreditNotes: (learnerId: UUID, signal?: AbortSignal) =>
    schoolApi.get<CreditNoteResponse[]>(
      `/api/v1/accounts/${encodeURIComponent(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),
};
