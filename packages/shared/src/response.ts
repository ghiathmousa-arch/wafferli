import type { ErrorCode } from "./errors";

/** The only two shapes /api/v1 ever returns. */
export interface ApiSuccess<T> {
  data: T;
  /** `total` only where a screen shows the count, like "كل المحلات (7)". */
  meta?: { nextCursor?: string | null; total?: number };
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
