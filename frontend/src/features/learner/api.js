import { downloadProtectedFile, schoolApi } from '@/services/api';

export const learnerApi = {
  getMyLearner: (signal) =>
    schoolApi.get('/api/v1/me/learner', undefined, signal),

  listCourses: (activeOnly = true, signal) =>
    schoolApi.get('/api/v1/courses', { activeOnly }, signal),

  getMyPackages: (signal) =>
    schoolApi.get('/api/v1/me/packages', undefined, signal),

  updatePreferences: (packageId, body) =>
    schoolApi.patch(
      `/api/v1/me/packages/${encodeURIComponent(packageId)}/preferences`,
      body,
    ),

  getMySlots: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/me/slots', params, signal),

  getMyLessons: (params, signal) =>
    schoolApi.get('/api/v1/me/lessons', params, signal),

  bookLesson: (body) =>
    schoolApi.post('/api/v1/me/lessons', body),

  moveLesson: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/move`,
      body,
    ),

  cancelLesson: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/cancel`,
      body,
    ),

  confirmLesson: (lessonId) =>
    schoolApi.post(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/confirm`,
    ),

  getMyClasses: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/me/classes', params, signal),

  bookClass: (classId, vehicleType) =>
    schoolApi.post(
      `/api/v1/me/classes/${encodeURIComponent(classId)}/bookings`,
      vehicleType ? { vehicleType } : undefined,
    ),

  cancelClassBooking: (bookingId) =>
    schoolApi.post(
      `/api/v1/me/class-bookings/${encodeURIComponent(bookingId)}/cancel`,
    ),

  getMyProgress: (vehicleType, signal) =>
    schoolApi.get(
      '/api/v1/me/progress',
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  giveFeedback: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/me/lessons/${encodeURIComponent(lessonId)}/feedback`,
      body,
    ),

  startMockTest: (vehicleType) =>
    schoolApi.post('/api/v1/me/mock-tests', { vehicleType }),

  listMockTests: (
    params,
    signal,
  ) =>
    schoolApi.get('/api/v1/me/mock-tests', params, signal),

  getMockTest: (id, signal) =>
    schoolApi.get(
      `/api/v1/me/mock-tests/${encodeURIComponent(id)}`,
      undefined,
      signal,
    ),

  submitMockTest: (id, body) =>
    schoolApi.post(
      `/api/v1/me/mock-tests/${encodeURIComponent(id)}/submit`,
      body,
    ),

  listDocuments: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/documents`,
      undefined,
      signal,
    ),

  addDocument: (learnerId, body) =>
    schoolApi.post(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/documents`,
      body,
    ),

  submitReview: (reviewId, body) =>
    schoolApi.post(
      `/api/v1/me/reviews/${encodeURIComponent(reviewId)}`,
      body,
    ),

  getMyAccount: (signal) =>
    schoolApi.get('/api/v1/me/account', undefined, signal),

  listInvoices: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/invoices', params, signal),

  getInvoice: (id, signal) =>
    schoolApi.get(`/api/v1/invoices/${encodeURIComponent(id)}`, undefined, signal),

  downloadInvoicePdf: (id) =>
    downloadProtectedFile(`/api/v1/invoices/${encodeURIComponent(id)}/pdf`, undefined, {
      expectedMimePrefix: 'pdf',
    }),

  listPayments: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/payments', params, signal),

  getReceipt: (paymentId, signal) =>
    schoolApi.get(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'json' },
      signal,
    ),

  downloadReceiptPdf: (paymentId) =>
    downloadProtectedFile(
      `/api/v1/payments/${encodeURIComponent(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'pdf' },
    ),

  listCreditNotes: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/accounts/${encodeURIComponent(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),
};
