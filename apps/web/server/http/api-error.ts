import type { ErrorCode } from "@wafferli/shared";

/** Throw anywhere below a route to answer with this error. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
    readonly headers?: Record<string, string>,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

/** A rule that Zod cannot check, reported in the same shape as a Zod error. */
export const invalidField = (field: string, message: string) =>
  new ApiError("VALIDATION_ERROR", { fields: { [field]: [message] } });
