import { useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, FileText, Upload } from 'lucide-react';
import { fileService, validateUploadFile } from '@/services/files';
import type { SignedUrlResponse } from '@/types/shared';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';

export interface FileFieldProps {
  label: string;
  category: string;
  required?: boolean;
  hint?: string;
  error?: string;
  /** Temporary preview URL if already attached (never display raw filePath) */
  existingFileName?: string | null;
  existingPreviewUrl?: string | null;
  onUploaded: (result: { filePath: string; fileName: string; mimeType: string; sizeBytes: number; signed: SignedUrlResponse }) => void;
  disabled?: boolean;
}

/**
 * Signed upload field accepting JPEG, PNG, or PDF up to 10 MiB.
 * Never displays raw backend storage paths.
 */
export function FileField({
  label,
  category,
  required,
  hint = 'JPEG, PNG, or PDF up to 10 MiB',
  error: externalError,
  existingFileName,
  existingPreviewUrl,
  onUploaded,
  disabled = false,
}: FileFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validationError = validateUploadFile(file);
    if (validationError) {
      setLocalError(validationError);
      event.target.value = '';
      return;
    }

    setLocalError(null);
    setUploading(true);
    try {
      const signed = await fileService.uploadFile(category, file);
      setUploadedName(file.name);
      onUploaded({
        filePath: signed.filePath,
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        signed,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const displayName = uploadedName ?? existingFileName;
  const shownError = localError ?? externalError;

  return (
    <Field label={label} required={required} hint={hint} error={shownError}>
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 p-2.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          className="hidden"
          disabled={disabled || uploading}
          onChange={(e) => void handleFileChange(e)}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={uploading}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {displayName ? 'Replace file' : 'Choose file'}
        </Button>

        {displayName && (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="truncate">{displayName}</span>
          </span>
        )}

        {existingPreviewUrl && !uploadedName && (
          <a
            href={existingPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Preview
          </a>
        )}
      </div>
    </Field>
  );
}
