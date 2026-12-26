/**
 * Centralized TanStack Query key factory.
 * Feature modules (WP8/9/10) should extend or consume these keys for consistent invalidation.
 */
export const queryKeys = {
  health: {
    me: () => ['health', 'me'] as const,
  },
  notifications: {
    all: () => ['notifications'] as const,
    list: (params: { unreadOnly?: boolean; page?: number; size?: number }) =>
      ['notifications', 'list', params] as const,
    unreadCount: () => ['notifications', 'unreadCount'] as const,
  },
  search: {
    query: (q: string) => ['search', q] as const,
  },
  today: {
    staff: () => ['staff', 'today'] as const,
  },
  enquiries: {
    all: () => ['enquiries'] as const,
    list: (params: Record<string, unknown>) => ['enquiries', 'list', params] as const,
    detail: (id: string) => ['enquiries', 'detail', id] as const,
  },
  learners: {
    all: () => ['learners'] as const,
    list: (params: Record<string, unknown>) => ['learners', 'list', params] as const,
    detail: (id: string) => ['learners', 'detail', id] as const,
    history: (id: string) => ['learners', 'history', id] as const,
    documents: (id: string) => ['learners', 'documents', id] as const,
    progress: (id: string, vehicleType?: string) =>
      ['learners', 'progress', id, vehicleType ?? 'ALL'] as const,
  },
  courses: {
    all: () => ['courses'] as const,
    list: (activeOnly?: boolean) => ['courses', 'list', activeOnly ?? false] as const,
  },
  enrolments: {
    all: () => ['enrolments'] as const,
    list: (params: Record<string, unknown>) => ['enrolments', 'list', params] as const,
    detail: (id: string) => ['enrolments', 'detail', id] as const,
  },
  licenceCases: {
    all: () => ['licence-cases'] as const,
    list: (params: Record<string, unknown>) => ['licence-cases', 'list', params] as const,
    detail: (id: string) => ['licence-cases', 'detail', id] as const,
    fees: (id: string) => ['licence-cases', 'fees', id] as const,
  },
  rtoTests: {
    all: () => ['rto-tests'] as const,
    list: (params: Record<string, unknown>) => ['rto-tests', 'list', params] as const,
  },
  instructors: {
    all: () => ['instructors'] as const,
    list: (params: Record<string, unknown>) => ['instructors', 'list', params] as const,
    detail: (id: string) => ['instructors', 'detail', id] as const,
    leave: (id: string) => ['instructors', 'leave', id] as const,
    rates: (id: string) => ['instructors', 'rates', id] as const,
  },
  scheduling: {
    timetable: (date: string) => ['scheduling', 'timetable', date] as const,
    lessons: (params: Record<string, unknown>) => ['scheduling', 'lessons', params] as const,
    lessonDetail: (id: string) => ['scheduling', 'lesson', id] as const,
    needsAttention: () => ['scheduling', 'needs-attention'] as const,
    unconfirmed: (date?: string) => ['scheduling', 'unconfirmed', date ?? ''] as const,
    slots: (params: Record<string, unknown>) => ['scheduling', 'slots', params] as const,
    packages: (params: Record<string, unknown>) => ['scheduling', 'packages', params] as const,
    packageDetail: (id: string) => ['scheduling', 'package', id] as const,
    bookableVehicles: (params: Record<string, unknown>) =>
      ['scheduling', 'bookable-vehicles', params] as const,
  },
  calls: {
    all: () => ['call-tasks'] as const,
    list: (params: Record<string, unknown>) => ['call-tasks', 'list', params] as const,
    summary: (date?: string) => ['call-tasks', 'summary', date ?? ''] as const,
    detail: (id: string) => ['call-tasks', 'detail', id] as const,
    logs: (params: Record<string, unknown>) => ['call-logs', 'list', params] as const,
  },
  classes: {
    all: () => ['classes'] as const,
    list: (params: Record<string, unknown>) => ['classes', 'list', params] as const,
    detail: (id: string) => ['classes', 'detail', id] as const,
    bookings: (id: string, page?: number) => ['classes', 'bookings', id, page ?? 0] as const,
  },
  fleet: {
    dashboard: () => ['fleet', 'dashboard'] as const,
    vehicles: (params: Record<string, unknown>) => ['fleet', 'vehicles', params] as const,
    options: () => ['fleet', 'options'] as const,
    vehicleDetail: (id: string) => ['fleet', 'vehicle', id] as const,
    breakdowns: (params: Record<string, unknown>) => ['fleet', 'breakdowns', params] as const,
    fines: (params: Record<string, unknown>) => ['fleet', 'fines', params] as const,
    reminders: () => ['fleet', 'reminders'] as const,
    costs: (month?: string) => ['fleet', 'costs', month ?? ''] as const,
  },
  training: {
    skills: (params: Record<string, unknown>) => ['training', 'skills', params] as const,
    questions: (params: Record<string, unknown>) => ['training', 'questions', params] as const,
    readiness: (params: Record<string, unknown>) => ['training', 'readiness', params] as const,
    feedback: (params: Record<string, unknown>) => ['training', 'feedback', params] as const,
    lessonNote: (lessonId: string) => ['training', 'note', lessonId] as const,
  },
  billing: {
    invoices: (params: Record<string, unknown>) => ['billing', 'invoices', params] as const,
    invoiceDetail: (id: string) => ['billing', 'invoice', id] as const,
    payments: (params: Record<string, unknown>) => ['billing', 'payments', params] as const,
    dues: (params: Record<string, unknown>) => ['billing', 'dues', params] as const,
    expenses: (params: Record<string, unknown>) => ['billing', 'expenses', params] as const,
    payroll: (month?: string) => ['billing', 'payroll', month ?? ''] as const,
    creditNotes: (learnerId: string) => ['billing', 'credit-notes', learnerId] as const,
  },
  owner: {
    dashboard: (from: string, to: string) => ['owner', 'dashboard', from, to] as const,
    report: (type: string, from: string, to: string) => ['owner', 'report', type, from, to] as const,
    reportShares: (page: number) => ['owner', 'report-shares', page] as const,
    settings: () => ['owner', 'settings'] as const,
  },
  me: {
    learner: () => ['me', 'learner'] as const,
    account: () => ['me', 'account'] as const,
    packages: () => ['me', 'packages'] as const,
    lessons: (page?: number) => ['me', 'lessons', page ?? 0] as const,
    slots: (params: Record<string, unknown>) => ['me', 'slots', params] as const,
    classes: (params: Record<string, unknown>) => ['me', 'classes', params] as const,
    progress: (vehicleType?: string) => ['me', 'progress', vehicleType ?? 'ALL'] as const,
    mockTests: (params: Record<string, unknown>) => ['me', 'mock-tests', params] as const,
    children: () => ['me', 'children'] as const,
    childLessons: (learnerId: string, page?: number) =>
      ['me', 'children', learnerId, 'lessons', page ?? 0] as const,
    childProgress: (learnerId: string, vehicleType?: string) =>
      ['me', 'children', learnerId, 'progress', vehicleType ?? 'ALL'] as const,
    childAccount: (learnerId: string) => ['me', 'children', learnerId, 'account'] as const,
    timetable: (from: string, to: string) => ['me', 'timetable', from, to] as const,
    notesToWrite: (page?: number) => ['me', 'notes-to-write', page ?? 0] as const,
    earnings: (month?: string) => ['me', 'earnings', month ?? ''] as const,
  },
} as const;
