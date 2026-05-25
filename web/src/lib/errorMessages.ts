import { ApiError } from './api';

/**
 * Maps server error codes to user-facing messages. Anything not listed here
 * falls back to the message the server sent. Having a map means we can
 * override copy without a server deploy.
 */
const FRIENDLY: Record<string, string> = {
  unauthenticated: 'Your session has ended. Please sign in again.',
  forbidden: 'You don\u2019t have permission to do that.',
  not_found: 'That record could not be found.',
  conflict: 'That action conflicts with the current state of the record.',
  internal_error: 'Something went wrong on our side. Please try again.',
};

export function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    return FRIENDLY[err.code] ?? err.message;
  }
  if (err instanceof Error) return err.message;
  return 'Unknown error';
}
