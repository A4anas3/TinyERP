import { schoolApi } from '@/services/api';
import type { PageResponse, UUID } from '@/types/api';
import type { ReadinessResponse } from '@/types/training';
import type {
  AddFuelRequest,
  BreakdownResponse,
  ClassBookingResponse,
  ClassSummaryResponse,
  FuelResponse,
  InstructorCloseLessonRequest,
  InstructorLessonResponse,
  InstructorProgressResponse,
  LessonNoteResponse,
  LessonSummaryResult,
  MarkAttendanceRequest,
  MyEarningsResponse,
  NoShowRequest,
  ReportBreakdownRequest,
  SkillResponse,
  StartLessonRequest,
  TrainingVehicleType,
  VehicleOptionResponse,
  WriteLessonNoteRequest,
} from './types';

/**
 * INSTRUCTOR-safe endpoints. Never calls staff lesson list (GET /api/v1/lessons).
 */
export const instructorApi = {
  getMyTimetable: (params: { from: string; to: string }, signal?: AbortSignal) =>
    schoolApi.get<InstructorLessonResponse[]>('/api/v1/me/timetable', params, signal),

  startLesson: (lessonId: UUID, body?: StartLessonRequest) =>
    schoolApi.post<LessonSummaryResult>(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/start`,
      body,
    ),

  closeLesson: (lessonId: UUID, body: InstructorCloseLessonRequest) =>
    schoolApi.post<LessonSummaryResult>(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/close`,
      body,
    ),

  markNoShow: (lessonId: UUID, body?: NoShowRequest) =>
    schoolApi.post<LessonSummaryResult>(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/no-show`,
      body,
    ),

  getNotesToWrite: (params: { page: number; size: number; sort?: string }, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<LessonNoteResponse>>('/api/v1/me/notes-to-write', params, signal),

  getLessonNote: (lessonId: UUID, signal?: AbortSignal) =>
    schoolApi.get<LessonNoteResponse>(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/note`,
      undefined,
      signal,
    ),

  writeLessonNote: (lessonId: UUID, body: WriteLessonNoteRequest) =>
    schoolApi.put<LessonNoteResponse>(
      `/api/v1/lessons/${encodeURIComponent(lessonId)}/note`,
      body,
    ),

  listSkills: (vehicleType: TrainingVehicleType, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<SkillResponse>>(
      '/api/v1/skills',
      { vehicleType, active: true, page: 0, size: 50 },
      signal,
    ),

  getLearnerProgress: (
    learnerId: UUID,
    vehicleType?: TrainingVehicleType,
    signal?: AbortSignal,
  ) =>
    schoolApi.get<InstructorProgressResponse>(
      `/api/v1/learners/${encodeURIComponent(learnerId)}/progress`,
      vehicleType ? { vehicleType } : undefined,
      signal,
    ),

  listMockReadiness: (
    params: {
      vehicleType?: TrainingVehicleType;
      ready?: boolean;
      page: number;
      size: number;
    },
    signal?: AbortSignal,
  ) => schoolApi.get<PageResponse<ReadinessResponse>>('/api/v1/mock-readiness', params, signal),

  getClassDetail: (classId: UUID, signal?: AbortSignal) =>
    schoolApi.get<ClassSummaryResponse>(
      `/api/v1/classes/${encodeURIComponent(classId)}`,
      undefined,
      signal,
    ),

  listClassBookings: (classId: UUID, params: { page: number; size: number }, signal?: AbortSignal) =>
    schoolApi.get<PageResponse<ClassBookingResponse>>(
      `/api/v1/classes/${encodeURIComponent(classId)}/bookings`,
      params,
      signal,
    ),

  markClassAttendance: (classId: UUID, body: MarkAttendanceRequest) =>
    schoolApi.post<ClassBookingResponse[]>(
      `/api/v1/classes/${encodeURIComponent(classId)}/attendance`,
      body,
    ),

  listVehicleOptions: (signal?: AbortSignal) =>
    schoolApi.get<VehicleOptionResponse[]>('/api/v1/vehicles/options', undefined, signal),

  reportBreakdown: (body: ReportBreakdownRequest) =>
    schoolApi.post<BreakdownResponse>('/api/v1/breakdowns', body),

  listVehicleFuel: (
    vehicleId: UUID,
    params: { from?: string; to?: string; page: number; size: number },
    signal?: AbortSignal,
  ) =>
    schoolApi.get<PageResponse<FuelResponse>>(
      `/api/v1/vehicles/${encodeURIComponent(vehicleId)}/fuel`,
      params,
      signal,
    ),

  addVehicleFuel: (vehicleId: UUID, body: AddFuelRequest) =>
    schoolApi.post<FuelResponse>(
      `/api/v1/vehicles/${encodeURIComponent(vehicleId)}/fuel`,
      body,
    ),

  getMyEarnings: (month: string, signal?: AbortSignal) =>
    schoolApi.get<MyEarningsResponse>('/api/v1/me/earnings', { month }, signal),
};
