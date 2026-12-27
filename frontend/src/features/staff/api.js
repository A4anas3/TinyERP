import { downloadProtectedFile, schoolApi, triggerBlobDownload } from '@/services/api';

function enc(id) {
  return encodeURIComponent(id);
}

/**
 * Staff API adapter — every call matches exact backend method, path, and query params.
 * Never calls owner-only endpoints from a staff session.
 */
export const staffApi = {
  /* Today & Quick Search */
  getToday: (signal) =>
    schoolApi.get('/api/v1/staff/today', undefined, signal),
  quickSearch: (q, signal) =>
    schoolApi.get('/api/v1/search', { q }, signal),

  /* Courses (read-only for staff) */
  listCourses: (activeOnly = false, signal) =>
    schoolApi.get('/api/v1/courses', { activeOnly }, signal),

  /* Enquiries */
  listEnquiries: (params, signal) =>
    schoolApi.get('/api/v1/enquiries', params, signal),
  getEnquiry: (id, signal) =>
    schoolApi.get(`/api/v1/enquiries/${enc(id)}`, undefined, signal),
  createEnquiry: (body) =>
    schoolApi.post('/api/v1/enquiries', body),
  updateEnquiry: (id, body) =>
    schoolApi.patch(`/api/v1/enquiries/${enc(id)}`, body),
  addFollowUp: (id, body) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/follow-ups`, body),
  bookTrial: (id, startsAt, instructorId, vehicleId) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/trial`, {
      startsAt,
      ...(instructorId ? { instructorId } : {}),
      ...(vehicleId ? { vehicleId } : {}),
    }),
  cancelTrial: (id, reason) =>
    schoolApi.post(
      `/api/v1/enquiries/${enc(id)}/trial/cancel`,
      reason ? { reason } : {},
    ),
  learnerMatches: (id, body, signal) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/learner-matches`, body, undefined, signal),
  convertEnquiry: (id, body) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/convert`, body),
  markEnquiryLost: (id, lostReason) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/lost`, { lostReason }),
  reopenEnquiry: (id, nextFollowUpAt) =>
    schoolApi.post(`/api/v1/enquiries/${enc(id)}/reopen`, { nextFollowUpAt }),

  /* Learners & Documents */
  listLearners: (params, signal) =>
    schoolApi.get('/api/v1/learners', params, signal),
  schedulingRequests: (id, signal) =>
    schoolApi.get(`/api/v1/learners/${enc(id)}/scheduling-requests`, undefined, signal),
  saveSchedulingRequest: (id, body) =>
    schoolApi.post(`/api/v1/learners/${enc(id)}/scheduling-requests`, body),
  getLearner: (id, signal) =>
    schoolApi.get(`/api/v1/learners/${enc(id)}`, undefined, signal),
  updateLearner: (id, body) =>
    schoolApi.patch(`/api/v1/learners/${enc(id)}`, body),
  getLearnerHistory: (id, signal) =>
    schoolApi.get(`/api/v1/learners/${enc(id)}/history`, undefined, signal),
  listLearnerDocuments: (id, signal) =>
    schoolApi.get(`/api/v1/learners/${enc(id)}/documents`, undefined, signal),
  addLearnerDocument: (id, body) =>
    schoolApi.post(`/api/v1/learners/${enc(id)}/documents`, body),
  verifyDocument: (docId) =>
    schoolApi.post(`/api/v1/documents/${enc(docId)}/verify`),
  rejectDocument: (docId, rejectReason) =>
    schoolApi.post(`/api/v1/documents/${enc(docId)}/reject`, { rejectReason }),

  /* Enrolments */
  listEnrolments: (params, signal) =>
    schoolApi.get('/api/v1/enrolments', params, signal),
  getEnrolment: (id, signal) =>
    schoolApi.get(`/api/v1/enrolments/${enc(id)}`, undefined, signal),
  createEnrolment: (body) =>
    schoolApi.post('/api/v1/enrolments', body),
  sendEnrolmentForm: (id) =>
    schoolApi.post(`/api/v1/enrolments/${enc(id)}/send-form`),
  activateEnrolment: (id) =>
    schoolApi.post(`/api/v1/enrolments/${enc(id)}/activate`),
  cancelEnrolment: (id, cancelReason) =>
    schoolApi.post(`/api/v1/enrolments/${enc(id)}/cancel`, { cancelReason }),

  /* Licence Cases & RTO Tests */
  listLicenceCases: (params, signal) =>
    schoolApi.get('/api/v1/licence-cases', params, signal),
  getLicenceCase: (id, signal) =>
    schoolApi.get(`/api/v1/licence-cases/${enc(id)}`, undefined, signal),
  updateLicenceCase: (id, body) =>
    schoolApi.patch(`/api/v1/licence-cases/${enc(id)}`, body),
  bookRtoTest: (caseId, body) =>
    schoolApi.post(`/api/v1/licence-cases/${enc(caseId)}/tests`, body),
  listGovernmentFees: (caseId, signal) =>
    schoolApi.get(
      `/api/v1/licence-cases/${enc(caseId)}/government-fees`,
      undefined,
      signal,
    ),
  addGovernmentFee: (caseId, body) =>
    schoolApi.post(
      `/api/v1/licence-cases/${enc(caseId)}/government-fees`,
      body,
    ),
  listRtoTests: (params, signal) =>
    schoolApi.get('/api/v1/rto-tests', params, signal),
  recordTestResult: (testId, body) =>
    schoolApi.post(`/api/v1/rto-tests/${enc(testId)}/result`, body),

  /* Scheduling: Timetable, Slots, Packages, Lessons, Plans */
  getTimetable: (date, signal) =>
    schoolApi.get('/api/v1/timetable', { date }, signal),
  findSlots: (params, signal) =>
    schoolApi.get('/api/v1/slots', params, signal),
  listBookableVehicles: (params, signal) =>
    schoolApi.get('/api/v1/bookable-vehicles', params, signal),
  listPackages: (params, signal) =>
    schoolApi.get('/api/v1/packages', params, signal),
  getPackage: (id, signal) =>
    schoolApi.get(`/api/v1/packages/${enc(id)}`, undefined, signal),
  updatePackagePreferences: (
    id,
    body,
  ) => schoolApi.patch(`/api/v1/packages/${enc(id)}/preferences`, body),

  listLessons: (params, signal) =>
    schoolApi.get('/api/v1/lessons', params, signal),
  getNeedsAttentionLessons: (signal) =>
    schoolApi.get('/api/v1/lessons/needs-attention', undefined, signal),
  getUnconfirmedLessons: (date, signal) =>
    schoolApi.get(
      '/api/v1/lessons/unconfirmed',
      date ? { date } : undefined,
      signal,
    ),
  getLesson: (id, signal) =>
    schoolApi.get(`/api/v1/lessons/${enc(id)}`, undefined, signal),
  bookLesson: (body) =>
    schoolApi.post('/api/v1/lessons', body),
  moveLesson: (id, body) =>
    schoolApi.post(
      `/api/v1/lessons/${enc(id)}/move`,
      body,
    ),
  cancelLesson: (id, body) =>
    schoolApi.post(`/api/v1/lessons/${enc(id)}/cancel`, body),
  reassignLesson: (id, body) =>
    schoolApi.post(`/api/v1/lessons/${enc(id)}/reassign`, body),
  giveBackLesson: (id, reason) =>
    schoolApi.post(`/api/v1/lessons/${enc(id)}/give-back`, { reason }),
  confirmLesson: (id, body) =>
    schoolApi.post(`/api/v1/lessons/${enc(id)}/confirm`, body),
  startLesson: (id, startKm) =>
    schoolApi.post(
      `/api/v1/lessons/${enc(id)}/start`,
      startKm !== undefined && startKm !== null ? { startKm } : {},
    ),
  closeLesson: (
    id,
    body,
  ) => schoolApi.post(`/api/v1/lessons/${enc(id)}/close`, body),
  markNoShow: (id, body) =>
    schoolApi.post(`/api/v1/lessons/${enc(id)}/no-show`, body),
  previewLessonPlan: (body) =>
    schoolApi.post('/api/v1/lesson-plans/preview', body),
  bookLessonPlan: (body) =>
    schoolApi.post('/api/v1/lesson-plans', body),

  /* Operator Call-Confirm List */
  listCallTasks: (params, signal) =>
    schoolApi.get('/api/v1/call-tasks', params, signal),
  getCallTaskSummary: (date, signal) =>
    schoolApi.get(
      '/api/v1/call-tasks/summary',
      date ? { date } : undefined,
      signal,
    ),
  claimNextCallTask: () =>
    schoolApi.post('/api/v1/call-tasks/next'),
  getCallTask: (id, signal) =>
    schoolApi.get(`/api/v1/call-tasks/${enc(id)}`, undefined, signal),
  claimCallTask: (id) =>
    schoolApi.post(`/api/v1/call-tasks/${enc(id)}/claim`),
  releaseCallTask: (id) =>
    schoolApi.post(`/api/v1/call-tasks/${enc(id)}/release`),
  recordCall: (id, body) =>
    schoolApi.post(`/api/v1/call-tasks/${enc(id)}/calls`, body),
  createCallTask: (body) =>
    schoolApi.post('/api/v1/call-tasks', body),
  closeCallTask: (id, reason) =>
    schoolApi.post(`/api/v1/call-tasks/${enc(id)}/close`, { reason }),
  listCallLogs: (params, signal) =>
    schoolApi.get('/api/v1/call-logs', params, signal),

  /* Instructors (NO rate endpoints called here — owner-only!) */
  listInstructors: (params, signal) =>
    schoolApi.get('/api/v1/instructors', params, signal),
  getInstructor: (id, signal) =>
    schoolApi.get(`/api/v1/instructors/${enc(id)}`, undefined, signal),
  createInstructor: (body) =>
    schoolApi.post('/api/v1/instructors', body),
  updateInstructor: (id, body) =>
    schoolApi.patch(`/api/v1/instructors/${enc(id)}`, body),
  setInstructorShifts: (id, shifts) =>
    schoolApi.put(`/api/v1/instructors/${enc(id)}/shifts`, {
      shifts: shifts.map(({ dayOfWeek, shiftName, fromTime, toTime, validFrom, validTo }) => ({
        dayOfWeek,
        shiftName,
        fromTime,
        toTime,
        validFrom,
        validTo: validTo || null,
      })),
    }),
  listInstructorLeave: (id, signal) =>
    schoolApi.get(`/api/v1/instructors/${enc(id)}/leave`, undefined, signal),
  addInstructorLeave: (id, body) =>
    schoolApi.post(`/api/v1/instructors/${enc(id)}/leave`, body),
  cancelLeave: (leaveId) =>
    schoolApi.delete(`/api/v1/leave/${enc(leaveId)}`),

  /* Fleet / Vehicles */
  getFleetDashboard: (signal) =>
    schoolApi.get('/api/v1/vehicles/dashboard', undefined, signal),
  getFleetReminders: (signal) =>
    schoolApi.get('/api/v1/fleet/reminders', undefined, signal),
  listVehicleOptions: (signal) =>
    schoolApi.get('/api/v1/vehicles/options', undefined, signal),
  listVehicles: (params, signal) =>
    schoolApi.get('/api/v1/vehicles', params, signal),
  getVehicle: (id, signal) =>
    schoolApi.get(`/api/v1/vehicles/${enc(id)}`, undefined, signal),
  registerVehicle: (body) =>
    schoolApi.post('/api/v1/vehicles', body),
  updateVehicle: (id, body) =>
    schoolApi.patch(`/api/v1/vehicles/${enc(id)}`, body),

  listVehicleDocuments: (vehicleId, params, signal) =>
    schoolApi.get(
      `/api/v1/vehicles/${enc(vehicleId)}/documents`,
      params,
      signal,
    ),
  addVehicleDocument: (vehicleId, body) =>
    schoolApi.post(`/api/v1/vehicles/${enc(vehicleId)}/documents`, body),
  updateVehicleDocument: (vehicleId, docId, body) =>
    schoolApi.patch(
      `/api/v1/vehicles/${enc(vehicleId)}/documents/${enc(docId)}`,
      body,
    ),
  deleteVehicleDocument: (vehicleId, docId) =>
    schoolApi.delete(`/api/v1/vehicles/${enc(vehicleId)}/documents/${enc(docId)}`),

  listVehicleServices: (vehicleId, params, signal) =>
    schoolApi.get(
      `/api/v1/vehicles/${enc(vehicleId)}/services`,
      params,
      signal,
    ),
  planVehicleService: (vehicleId, body) =>
    schoolApi.post(`/api/v1/vehicles/${enc(vehicleId)}/services`, body),
  updateService: (serviceId, body) =>
    schoolApi.patch(`/api/v1/services/${enc(serviceId)}`, body),
  deleteService: (serviceId) =>
    schoolApi.delete(`/api/v1/services/${enc(serviceId)}`),

  listVehicleFuel: (vehicleId, params, signal) =>
    schoolApi.get(
      `/api/v1/vehicles/${enc(vehicleId)}/fuel`,
      params,
      signal,
    ),
  addVehicleFuel: (vehicleId, body) =>
    schoolApi.post(`/api/v1/vehicles/${enc(vehicleId)}/fuel`, body),
  updateVehicleFuel: (vehicleId, fuelId, body) =>
    schoolApi.patch(`/api/v1/vehicles/${enc(vehicleId)}/fuel/${enc(fuelId)}`, body),
  deleteVehicleFuel: (vehicleId, fuelId) =>
    schoolApi.delete(`/api/v1/vehicles/${enc(vehicleId)}/fuel/${enc(fuelId)}`),

  listVehicleUsage: (vehicleId, params, signal) =>
    schoolApi.get(
      `/api/v1/vehicles/${enc(vehicleId)}/usage`,
      params,
      signal,
    ),
  addVehicleUsage: (vehicleId, body) =>
    schoolApi.post(`/api/v1/vehicles/${enc(vehicleId)}/usage`, body),

  listBreakdowns: (params, signal) =>
    schoolApi.get('/api/v1/breakdowns', params, signal),
  reportBreakdown: (body) =>
    schoolApi.post('/api/v1/breakdowns', body),
  acknowledgeBreakdown: (id) =>
    schoolApi.post(`/api/v1/breakdowns/${enc(id)}/acknowledge`),
  markBreakdownInRepair: (id) =>
    schoolApi.post(`/api/v1/breakdowns/${enc(id)}/in-repair`),
  resolveBreakdown: (id, body) =>
    schoolApi.post(`/api/v1/breakdowns/${enc(id)}/resolve`, body),
  updateBreakdownRepairCost: (id, body) =>
    schoolApi.patch(`/api/v1/breakdowns/${enc(id)}/repair-cost`, body),

  listFines: (params, signal) =>
    schoolApi.get('/api/v1/fines', params, signal),
  getFine: (id, signal) =>
    schoolApi.get(`/api/v1/fines/${enc(id)}`, undefined, signal),
  addFine: (body) =>
    schoolApi.post('/api/v1/fines', body),
  retraceFine: (id) =>
    schoolApi.post(`/api/v1/fines/${enc(id)}/retrace`),
  confirmFineDriver: (id, body) =>
    schoolApi.post(`/api/v1/fines/${enc(id)}/confirm-driver`, body),
  payFine: (id, body) =>
    schoolApi.post(`/api/v1/fines/${enc(id)}/pay`, body),
  deleteFine: (id) =>
    schoolApi.delete(`/api/v1/fines/${enc(id)}`),

  /* Classes, Progress, Notes, Feedback, Questions, Skills */
  listClasses: (params, signal) =>
    schoolApi.get('/api/v1/classes', params, signal),
  getClass: (id, signal) =>
    schoolApi.get(`/api/v1/classes/${enc(id)}`, undefined, signal),
  createClass: (body) =>
    schoolApi.post('/api/v1/classes', body),
  updateClass: (id, body) =>
    schoolApi.patch(`/api/v1/classes/${enc(id)}`, body),
  cancelClass: (id, reason) =>
    schoolApi.post(`/api/v1/classes/${enc(id)}/cancel`, { reason }),
  listClassBookings: (id, params, signal) =>
    schoolApi.get(
      `/api/v1/classes/${enc(id)}/bookings`,
      params,
      signal,
    ),
  bookClassPlace: (id, body) =>
    schoolApi.post(`/api/v1/classes/${enc(id)}/bookings`, body),
  cancelClassBooking: (bookingId) =>
    schoolApi.post(`/api/v1/class-bookings/${enc(bookingId)}/cancel`),
  markClassAttendance: (
    classId,
    items,
  ) => schoolApi.post(`/api/v1/classes/${enc(classId)}/attendance`, { items }),

  getLearnerProgress: (learnerId, vehicleType, signal) =>
    schoolApi.get(
      `/api/v1/learners/${enc(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),
  getLessonNote: (lessonId, signal) =>
    schoolApi.get(`/api/v1/lessons/${enc(lessonId)}/note`, undefined, signal),
  listMockReadiness: (params, signal) =>
    schoolApi.get('/api/v1/mock-readiness', params, signal),
  listLessonFeedback: (params, signal) =>
    schoolApi.get('/api/v1/lesson-feedback', params, signal),
  handleLessonFeedback: (id, note) =>
    schoolApi.post(`/api/v1/lesson-feedback/${enc(id)}/handled`, { note }),
  listQuestions: (params, signal) =>
    schoolApi.get('/api/v1/questions', params, signal),
  createQuestion: (body) =>
    schoolApi.post('/api/v1/questions', body),
  updateQuestion: (id, body) =>
    schoolApi.patch(`/api/v1/questions/${enc(id)}`, body),
  listSkills: (params, signal) =>
    schoolApi.get('/api/v1/skills', params, signal),

  /* Billing: Invoices, Payments, Dues, Credit Notes, Expenses */
  listInvoices: (params, signal) =>
    schoolApi.get('/api/v1/invoices', params, signal),
  getInvoice: (id, signal) =>
    schoolApi.get(`/api/v1/invoices/${enc(id)}`, undefined, signal),
  downloadInvoicePdf: async (id, invoiceNo) => {
    const file = await downloadProtectedFile(`/api/v1/invoices/${enc(id)}/pdf`, undefined, {
      expectedMimePrefix: 'application/pdf',
    });
    triggerBlobDownload(file.blob, file.fileName || `${invoiceNo.replace(/\//g, '-')}.pdf`);
  },
  setInstalments: (id, body) =>
    schoolApi.put(`/api/v1/invoices/${enc(id)}/instalments`, body),

  listPayments: (params, signal) =>
    schoolApi.get('/api/v1/payments', params, signal),
  recordPayment: (body) =>
    schoolApi.post('/api/v1/payments', body),
  getReceipt: (paymentId, signal) =>
    schoolApi.get(`/api/v1/payments/${enc(paymentId)}/receipt`, undefined, signal),
  downloadReceiptPdf: async (paymentId, receiptNo) => {
    const file = await downloadProtectedFile(
      `/api/v1/payments/${enc(paymentId)}/receipt`,
      { format: 'pdf' },
      { expectedMimePrefix: 'application/pdf' },
    );
    triggerBlobDownload(file.blob, file.fileName || `${receiptNo.replace(/\//g, '-')}.pdf`);
  },

  listDues: (params, signal) =>
    schoolApi.get('/api/v1/dues', params, signal),
  listCreditNotes: (learnerId, signal) =>
    schoolApi.get(
      `/api/v1/accounts/${enc(learnerId)}/credit-notes`,
      undefined,
      signal,
    ),

  listExpenses: (params, signal) =>
    schoolApi.get('/api/v1/expenses', params, signal),
  createExpense: (body) =>
    schoolApi.post('/api/v1/expenses', body),
  updateExpense: (id, body) =>
    schoolApi.patch(`/api/v1/expenses/${enc(id)}`, body),
};
