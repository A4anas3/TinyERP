import { resolveApiUrl } from '@/config/env';
import { AppError } from '@/types/api';
import type { SignedUploadRequest, SignedUrlResponse } from '@/types/shared';
import { rawUpload, schoolApi } from './api';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB
export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export function validateUploadFile(file: File): string | null {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return 'Only JPEG, PNG, and PDF files are allowed.';
  }
  if (file.size <= 0) {
    return 'The selected file is empty.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'File size must not exceed 10 MiB.';
  }
  return null;
}

export const fileService = {
  createUploadUrl: (body: SignedUploadRequest) =>
    schoolApi.post<SignedUrlResponse>('/api/v1/files/upload-url', body),

  getDownloadUrl: (filePath: string) =>
    schoolApi.get<SignedUrlResponse>('/api/v1/files/download-url', { filePath }),

  async uploadFile(category: string, file: File, signal?: AbortSignal): Promise<SignedUrlResponse> {
    const validationError = validateUploadFile(file);
    if (validationError) {
      throw new AppError({
        status: 400,
        code: 'INVALID_FILE',
        message: validationError,
        source: 'client',
      });
    }
    const signed = await fileService.createUploadUrl({
      category,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });
    await rawUpload(signed.url, file, file.type, signal);
    return {
      ...signed,
      url: resolveApiUrl(signed.url, 'school'),
    };
  },
};
