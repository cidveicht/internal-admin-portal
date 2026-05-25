/**
 * Stable error codes the UI can switch on. Whenever a new code is added, the web
 * package's `errorMessages` map should grow a matching entry.
 */
export type ErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'conflict'
  | 'internal_error';

export class HttpError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static unauthenticated(message = 'Authentication required'): HttpError {
    return new HttpError(401, 'unauthenticated', message);
  }
  static forbidden(message = 'You do not have permission to do that'): HttpError {
    return new HttpError(403, 'forbidden', message);
  }
  static notFound(message = 'Not found'): HttpError {
    return new HttpError(404, 'not_found', message);
  }
  static invalid(message: string, details?: unknown): HttpError {
    return new HttpError(400, 'invalid_input', message, details);
  }
  static conflict(message: string): HttpError {
    return new HttpError(409, 'conflict', message);
  }
}
