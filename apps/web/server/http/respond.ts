import { ERRORS, type ApiFailure, type ApiSuccess } from "@wafferli/shared";
import { NextResponse } from "next/server";
import type { ApiError } from "./api-error";

export function ok<T>(
  data: T,
  options: { status?: number; meta?: ApiSuccess<T>["meta"] } = {},
): NextResponse<ApiSuccess<T>> {
  const body: ApiSuccess<T> = options.meta ? { data, meta: options.meta } : { data };
  return NextResponse.json(body, { status: options.status ?? 200 });
}

export function fail(error: ApiError): NextResponse<ApiFailure> {
  const { status, message } = ERRORS[error.code];
  return NextResponse.json(
    {
      error: { code: error.code, message, ...(error.details ? { details: error.details } : {}) },
    },
    { status, headers: error.headers },
  );
}
