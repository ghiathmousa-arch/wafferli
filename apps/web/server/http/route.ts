import { randomUUID } from "node:crypto";
import { isOlderVersion } from "@wafferli/core";
import { APP_VERSION_HEADER, REQUEST_ID_HEADER } from "@wafferli/shared";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { refuseForeignOrigin } from "@/server/auth/csrf";
import { logError } from "@/server/errors/log-error";
import { getSetting } from "@/server/settings";
import { ApiError } from "./api-error";
import { fail } from "./respond";

export interface RequestInfo {
  requestId: string;
}

type RouteHandler<C> = (
  request: NextRequest,
  context: C,
  info: RequestInfo,
) => Promise<NextResponse> | NextResponse;

/**
 * Wrap every /api/v1 handler with this. It turns thrown errors into the unified
 * response, records unexpected ones under a request id, and logs each request
 * without personal data.
 */
export function route<C = unknown>(handler: RouteHandler<C>) {
  return async (request: NextRequest, context: C): Promise<NextResponse> => {
    const startedAt = performance.now();
    const requestId = randomUUID();
    const { pathname } = new URL(request.url);

    let response: NextResponse;
    try {
      refuseForeignOrigin(request);
      await assertSupportedApp(request);
      response = await handler(request, context, { requestId });
    } catch (error) {
      response = await toErrorResponse(error, request, requestId);
    }

    response.headers.set(REQUEST_ID_HEADER, requestId);
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "no-store");
    console.info(
      JSON.stringify({
        level: "info",
        requestId,
        method: request.method,
        path: pathname,
        status: response.status,
        ms: Math.round(performance.now() - startedAt),
      }),
    );
    return response;
  };
}

/** Browsers send no version. The app must update before it may do anything else. */
async function assertSupportedApp(request: NextRequest): Promise<void> {
  const version = request.headers.get(APP_VERSION_HEADER);
  if (version === null) return;
  const minimum = await getSetting("minAppVersion");
  if (isOlderVersion(version, minimum)) throw new ApiError("APP_UPDATE_REQUIRED", { minimum });
}

async function toErrorResponse(
  error: unknown,
  request: NextRequest,
  requestId: string,
): Promise<NextResponse> {
  if (error instanceof ApiError) return fail(error);
  if (error instanceof z.ZodError) {
    return fail(new ApiError("VALIDATION_ERROR", { fields: z.flattenError(error).fieldErrors }));
  }
  await logError(error, {
    source: "API",
    requestId,
    appVersion: request.headers.get(APP_VERSION_HEADER)?.slice(0, 20) ?? undefined,
  });
  return fail(new ApiError("INTERNAL_ERROR", { requestId }));
}

/** For the query string; repeated names keep the last value. */
export function parseQuery<S extends z.ZodType>(request: NextRequest, schema: S): z.output<S> {
  return schema.parse(Object.fromEntries(request.nextUrl.searchParams));
}

export async function parseBody<S extends z.ZodType>(
  request: NextRequest,
  schema: S,
): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError("INVALID_JSON");
  }
  return schema.parse(body);
}
