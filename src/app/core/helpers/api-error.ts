import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorBody } from '../models/auth.model';

/**
 * Extract a user-facing error message from an HttpErrorResponse.
 * The server sends { success: false, message, errors? } for every failure.
 */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong, please try again.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Cannot reach the API server. Make sure it is running on port 3000.';
    }

    const body = error.error as Partial<ApiErrorBody> | null;

    // Validation errors (422) include per-field details; show those messages instead.
    if (body?.errors && body.errors.length > 0) {
      const details = body.errors
        .map((item) => item.message)
        .filter((message): message is string => typeof message === 'string' && message.trim().length > 0);
      if (details.length > 0) return details.join(' ');
    }

    if (body && typeof body.message === 'string' && body.message.trim().length > 0) {
      return body.message;
    }

    return `Request failed (HTTP ${error.status}).`;
  }

  return fallback;
}

/** True when the error comes from an HTTP 401 response. */
export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 401;
}
