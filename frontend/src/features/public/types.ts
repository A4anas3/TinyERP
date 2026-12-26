export type PublicVehicleType = 'CAR' | 'SCOOTER' | 'ANY';

export interface EnrolmentFormResponse {
  enrolmentNo: string;
  schoolName: string;
  learnerName: string;
  learnerPhone: string | null;
  courseName: string;
  vehicleType: PublicVehicleType;
  lessonsCount: number;
  lessonMinutes: number;
  simulatorSessions: number;
  includesLicenceHelp: boolean;
  includesTestCar: boolean;
  listPrice: number | string;
  discountAmount: number | string;
  agreedPrice: number | string;
  formVersion: string;
  expiresAt: string;
  alreadySigned: boolean;
}

export interface SignFormRequest {
  signedByName: string;
  signatureImageBase64: string;
  accepted: boolean;
}

export interface SignedFormConfirmationResponse {
  enrolmentNo: string;
  learnerName: string;
  courseName: string;
  signedAt: string;
}

export interface SharedReportColumn {
  key?: string;
  label?: string;
  header?: string;
  align?: 'left' | 'right' | 'center';
}

export interface SharedReportResponse {
  title: string;
  reportType: string;
  periodFrom: string;
  periodTo: string;
  data: Record<string, unknown>;
  expiresAt: string;
  viewCount: number;
}
