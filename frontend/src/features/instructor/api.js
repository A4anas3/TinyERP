import { schoolApi } from '@/services/api';

/**
 * INSTRUCTOR-safe endpoints. Never calls staff lesson list (GET /api/v1/lessons).
 */
export const instructorApi = {
  getMyTimetable: (params, signal) =>
    schoolApi.get('/api/v1/me/timetable', params, signal),

  startLesson: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/start`,
      body,
    ),

  closeLesson: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/close`,
      body,
    ),

  markNoShow: (lessonId, body) =>
    schoolApi.post(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/no-show`,
      body,
    ),

  getNotesToWrite: (params, signal) =>
    schoolApi.get('/api/v1/me/notes-to-write', params, signal),

  getLessonNote: (lessonId, signal) =>
    schoolApi.get(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/note`,
      undefined,
      signal,
    ),

  writeLessonNote: (lessonId, body) =>
    schoolApi.put(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/note`,
      body,
    ),

  listSkills: (vehicleType, signal) =>
    schoolApi.get(
      '/api/v1/skills',
      { vehicleType, active: true, page: 0, size: 50 },
      signal,
    ),

  getLearnerProgress: (
    learnerId,
    vehicleType,
    signal,
  ) =>
    schoolApi.get(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  listMockReadiness: (
    params,
    signal,
  ) => schoolApi.get('/api/v1/mock-readiness', params, signal),

  getClassDetail: (classId, signal) =>
    schoolApi.get(
      `/api/v1/classes/${encodeURIComponent(classId)}`,
      undefined,
      signal,
    ),

  listClassBookings: (classId, params, signal) =>
    schoolApi.get(
      `/api/v1/classes/${encodeURIComponent(classId)}/bookings`,
      params,
      signal,
    ),

  markClassAttendance: (classId, body) =>
    schoolApi.post(
      `/api/v1/classes/${encodeURIComponent(classId)}/attendance`,
      body,
    ),

  listVehicleOptions: (signal) =>
    schoolApi.get('/api/v1/vehicles/options', undefined, signal),

  myBreakdowns: (signal) => schoolApi.get('/api/v1/breakdowns/mine', undefined, signal),
  reportBreakdown: (body) =>
    schoolApi.post('/api/v1/breakdowns', body),

  listVehicleFuel: (
    vehicleId,
    params,
    signal,
  ) =>
    schoolApi.get(
      `/api/v1/vehicles/${encodeURIComponent(vehicleId)}/fuel`,
      params,
      signal,
    ),

  addVehicleFuel: (vehicleId, body) =>
    schoolApi.post(
      `/api/v1/vehicles/${encodeURIComponent(vehicleId)}/fuel`,
      body,
    ),

  getMyEarnings: (month, signal) =>
    schoolApi.get('/api/v1/me/earnings', { month }, signal),
};
