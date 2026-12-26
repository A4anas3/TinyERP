import type { UUID } from './api';

export type NotificationChannel = 'IN_APP' | 'SMS' | 'WHATSAPP' | 'EMAIL';
export type NotificationPriority = 'NORMAL' | 'URGENT';
export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED';

export interface NotificationResponse {
  id: UUID;
  channel: NotificationChannel;
  recipientRole: string | null;
  templateCode: string | null;
  title: string;
  body: string;
  priority: NotificationPriority;
  refType: string | null;
  refId: UUID | null;
  scheduledFor: string | null;
  status: NotificationStatus;
  sentAt: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface SignedUploadRequest {
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface SignedUrlResponse {
  url: string;
  filePath: string;
  expiresAt: string;
  method: string;
}

export interface SearchResultResponse {
  type: string;
  id: UUID;
  name: string;
  phone: string | null;
  status: string | null;
}

export interface SettingResponse {
  id: UUID;
  settingKey: string;
  settingValue: string;
  description: string | null;
  version: number;
  updatedAt?: string;
}

export type VehicleType = 'CAR' | 'SCOOTER' | 'ANY';
export type PricingType = 'FIXED' | 'PER_LESSON';

export interface CourseResponse {
  id: UUID;
  code: string;
  name: string;
  vehicleType: VehicleType;
  pricingType: PricingType;
  price: string;
  drivingLessons: number | null;
  lessonMinutes: number | null;
  simulatorSessions: number | null;
  includesTheory: boolean | null;
  includesRoadSigns: boolean | null;
  includesPickup: boolean | null;
  includesLicenceHelp: boolean | null;
  includesTestCar: boolean | null;
  licenceServiceAmount: string | null;
  extraLessonPrice: string | null;
  minAge: number | null;
  nextCourseCode: string | null;
  active: boolean | null;
  updatedAt: string | null;
  version: number | null;
}
