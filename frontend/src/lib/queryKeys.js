/**
 * Centralized TanStack Query key factory.
 * Feature modules (WP8/9/10) should extend or consume these keys for consistent invalidation.
 */
export const queryKeys = {
  health: {
    me: () => ['health', 'me'],
  },
  notifications: {
    all: () => ['notifications'],
    list: (params) =>
      ['notifications', 'list', params],
    unreadCount: () => ['notifications', 'unreadCount'],
  },
  search: {
    query: (q) => ['search', q],
  },
  today: {
    staff: () => ['staff', 'today'],
  },
  enquiries: {
    all: () => ['enquiries'],
    list: (params) => ['enquiries', 'list', params],
    detail: (id) => ['enquiries', 'detail', id],
    learnerMatches: (id, version, email) => ['enquiries', 'learner-matches', id, version, email],
  },
  learners: {
    all: () => ['learners'],
    list: (params) => ['learners', 'list', params],
    detail: (id) => ['learners', 'detail', id],
    history: (id) => ['learners', 'history', id],
    documents: (id) => ['learners', 'documents', id],
    progress: (id, vehicleType) =>
      ['learners', 'progress', id, vehicleType ?? 'ALL'],
  },
  courses: {
    all: () => ['courses'],
    list: (activeOnly) => ['courses', 'list', activeOnly ?? false],
  },
  enrolments: {
    all: () => ['enrolments'],
    list: (params) => ['enrolments', 'list', params],
    detail: (id) => ['enrolments', 'detail', id],
  },
  licenceCases: {
    all: () => ['licence-cases'],
    list: (params) => ['licence-cases', 'list', params],
    detail: (id) => ['licence-cases', 'detail', id],
    fees: (id) => ['licence-cases', 'fees', id],
  },
  rtoTests: {
    all: () => ['rto-tests'],
    list: (params) => ['rto-tests', 'list', params],
  },
  instructors: {
    all: () => ['instructors'],
    list: (params) => ['instructors', 'list', params],
    detail: (id) => ['instructors', 'detail', id],
    leave: (id) => ['instructors', 'leave', id],
    rates: (id) => ['instructors', 'rates', id],
  },
  scheduling: {
    timetable: (date) => ['scheduling', 'timetable', date],
    lessons: (params) => ['scheduling', 'lessons', params],
    lessonDetail: (id) => ['scheduling', 'lesson', id],
    needsAttention: () => ['scheduling', 'needs-attention'],
    unconfirmed: (date) => ['scheduling', 'unconfirmed', date ?? ''],
    slots: (params) => ['scheduling', 'slots', params],
    packages: (params) => ['scheduling', 'packages', params],
    packageDetail: (id) => ['scheduling', 'package', id],
    bookableVehicles: (params) =>
      ['scheduling', 'bookable-vehicles', params],
  },
  calls: {
    all: () => ['call-tasks'],
    list: (params) => ['call-tasks', 'list', params],
    summary: (date) => ['call-tasks', 'summary', date ?? ''],
    detail: (id) => ['call-tasks', 'detail', id],
    logs: (params) => ['call-logs', 'list', params],
  },
  classes: {
    all: () => ['classes'],
    list: (params) => ['classes', 'list', params],
    detail: (id) => ['classes', 'detail', id],
    bookings: (id, page) => ['classes', 'bookings', id, page ?? 0],
  },
  fleet: {
    dashboard: () => ['fleet', 'dashboard'],
    vehicles: (params) => ['fleet', 'vehicles', params],
    options: () => ['fleet', 'options'],
    vehicleDetail: (id) => ['fleet', 'vehicle', id],
    breakdowns: (params) => ['fleet', 'breakdowns', params],
    fines: (params) => ['fleet', 'fines', params],
    reminders: () => ['fleet', 'reminders'],
    costs: (month) => ['fleet', 'costs', month ?? ''],
  },
  training: {
    skills: (params) => ['training', 'skills', params],
    questions: (params) => ['training', 'questions', params],
    readiness: (params) => ['training', 'readiness', params],
    feedback: (params) => ['training', 'feedback', params],
    lessonNote: (lessonId) => ['training', 'note', lessonId],
  },
  billing: {
    invoices: (params) => ['billing', 'invoices', params],
    invoiceDetail: (id) => ['billing', 'invoice', id],
    payments: (params) => ['billing', 'payments', params],
    dues: (params) => ['billing', 'dues', params],
    expenses: (params) => ['billing', 'expenses', params],
    payroll: (month) => ['billing', 'payroll', month ?? ''],
    payrollHistory: (params) => ['billing', 'payroll', 'history', params],
    creditNotes: (learnerId) => ['billing', 'credit-notes', learnerId],
  },
  owner: {
    dashboard: (from, to) => ['owner', 'dashboard', from, to],
    report: (type, from, to) => ['owner', 'report', type, from, to],
    reportShares: (page) => ['owner', 'report-shares', page],
    settings: () => ['owner', 'settings'],
  },
  me: {
    learner: () => ['me', 'learner'],
    account: () => ['me', 'account'],
    packages: () => ['me', 'packages'],
    lessons: (page) => ['me', 'lessons', page ?? 0],
    slots: (params) => ['me', 'slots', params],
    classes: (params) => ['me', 'classes', params],
    progress: (vehicleType) => ['me', 'progress', vehicleType ?? 'ALL'],
    mockTests: (params) => ['me', 'mock-tests', params],
    children: () => ['me', 'children'],
    childLessons: (learnerId, page) =>
      ['me', 'children', learnerId, 'lessons', page ?? 0],
    childProgress: (learnerId, vehicleType) =>
      ['me', 'children', learnerId, 'progress', vehicleType ?? 'ALL'],
    childAccount: (learnerId) => ['me', 'children', learnerId, 'account'],
    timetable: (from, to) => ['me', 'timetable', from, to],
    notesToWrite: (page) => ['me', 'notes-to-write', page ?? 0],
    earnings: (month) => ['me', 'earnings', month ?? ''],
  },
};
