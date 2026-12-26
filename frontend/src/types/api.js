export class AppError extends Error {
  constructor(params) {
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

  get isConflict() {
    return this.status === 409;
  }

  get isValidation() {
    return this.status === 400 || this.status === 422;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isForbidden() {
    return this.status === 403;
  }

  get isNotFound() {
    return this.status === 404;
  }

  get isRateLimited() {
    return this.status === 429;
  }

  getFieldErrorMap() {
    const map = {};
    for (const item of this.fieldErrors) {
      map[item.field] = map[item.field] ? `${map[item.field]}; ${item.message}` : item.message;
    }
    return map;
  }
}
