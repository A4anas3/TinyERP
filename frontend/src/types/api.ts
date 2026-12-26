export type UUID = string;

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface SchoolFieldError {
  field: string;
  message: string;
}

export interface SchoolErrorBody {
  code?: string;
  message?: string;
  fieldErrors?: SchoolFieldError[];
  traceId?: string;
  alternativeSlots?: string[];
}

export interface AuthErrorBody {
  status?: number;
  error?: string;
  message?: string;
  timestamp?: string;
  fieldErrors?: Record<string, string>;
}

export type ErrorSource = 'school' | 'auth' | 'network' | 'client';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: SchoolFieldError[];
  readonly traceId?: string;
  readonly alternativeSlots: string[];
  readonly retryAfterSeconds?: number;
  readonly source: ErrorSource;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    fieldErrors?: SchoolFieldError[];
    traceId?: string;
    alternativeSlots?: string[];
    retryAfterSeconds?: number;
    source: ErrorSource;
  }) {
    super(params.message);
    this.name = 'AppError';
    this.status = params.status;
    this.code = params.code;
    this.fieldErrors = params.fieldErrors ?? [];
    this.traceId = params.traceId;
    this.alternativeSlots = params.alternativeSlots ?? [];
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.source = params.source;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isValidation(): boolean {
    return this.status === 400 || this.status === 422;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }

  getFieldErrorMap(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const item of this.fieldErrors) {
      map[item.field] = map[item.field] ? `${map[item.field]}; ${item.message}` : item.message;
    }
    return map;
  }
}

export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryParamValue>;
