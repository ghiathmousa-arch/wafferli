import { getPrisma, isDatabaseConfigured, type ErrorSource } from "@wafferli/db";
import { redact } from "./redact";

export interface ErrorContext {
  source: ErrorSource;
  requestId?: string;
  appVersion?: string;
  device?: string;
  userId?: string;
}

/**
 * Records an unexpected error in ErrorLog, and in the server log in case the
 * database is the thing that broke. Never throws.
 */
export async function logError(error: unknown, context: ErrorContext): Promise<void> {
  const isError = error instanceof Error;
  const message = redact(isError ? `${error.name}: ${error.message}` : String(error)).slice(
    0,
    2000,
  );
  const stack = isError && error.stack ? redact(error.stack).slice(0, 8000) : undefined;
  console.error(JSON.stringify({ level: "error", ...context, message, stack }));

  if (!isDatabaseConfigured()) return;
  try {
    await getPrisma().errorLog.create({ data: { ...context, message, stack } });
  } catch (cause) {
    console.error(
      JSON.stringify({
        level: "error",
        message: "ErrorLog write failed",
        cause: redact(String(cause)),
      }),
    );
  }
}
