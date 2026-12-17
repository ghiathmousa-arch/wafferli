import { ERRORS, isErrorCode, type ErrorCode } from "@wafferli/shared";

/** Codes that only exist in the browser, for when there is no answer. Same wording as the app. */
const CLIENT_ERRORS = {
  NETWORK_ERROR: "ما في اتصال بالإنترنت",
  TIMEOUT: "النت بطيء، جرّب مرة تانية",
} as const;
type ClientCode = keyof typeof CLIENT_ERRORS;

export class ApiRequestError extends Error {
  constructor(
    readonly code: ErrorCode | ClientCode,
    /** Arabic, ready to show. */
    message: string,
    /** 0 when the server did not answer. */
    readonly status: number,
    readonly details: Record<string, unknown> = {},
    /** Seconds, from Retry-After. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export const clientError = (code: ClientCode) => new ApiRequestError(code, CLIENT_ERRORS[code], 0);

export function toRequestError(
  status: number,
  json: unknown,
  retryAfter: string | null = null,
): ApiRequestError {
  const body = (json as { error?: { code?: unknown; details?: unknown } } | null)?.error;
  // Never the raw text of a proxy or an old server: only codes we know have a message.
  const code = isErrorCode(body?.code)
    ? body.code
    : status === 503
      ? "SERVICE_UNAVAILABLE"
      : "INTERNAL_ERROR";
  const details = body?.details && typeof body.details === "object" ? body.details : {};
  const seconds = Number(retryAfter);
  return new ApiRequestError(
    code,
    ERRORS[code].message,
    status,
    details as Record<string, unknown>,
    retryAfter && Number.isFinite(seconds) ? seconds : null,
  );
}

/** The one text to show for anything that went wrong. */
export const errorMessage = (error: unknown): string =>
  error instanceof ApiRequestError ? error.message : ERRORS.INTERNAL_ERROR.message;

export const isCode = (error: unknown, ...codes: ApiRequestError["code"][]): boolean =>
  error instanceof ApiRequestError && codes.includes(error.code);

/** The first message of each field the server refused, e.g. { priceBefore: "…" }. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiRequestError)) return {};
  const { fields } = error.details;
  if (!fields || typeof fields !== "object") return {};
  return Object.fromEntries(
    Object.entries(fields).flatMap(([name, messages]) => {
      const first: unknown = Array.isArray(messages) ? messages[0] : null;
      return typeof first === "string" ? [[name, first]] : [];
    }),
  );
}
