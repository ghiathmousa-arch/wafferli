import type { ErrorCode } from "./errors";

/** The only two shapes /api/v1 ever returns. */
export interface ApiSuccess<T> {
  data: T;
  meta?: { nextCursor?: string | null };
}

export interface ApiFailure {
  error: {
    code: ErrorCode;
    /** Arabic, ready to show. */
    message: string;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
