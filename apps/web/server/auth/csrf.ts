import { timingSafeEqual } from "node:crypto";
import { CSRF_COOKIE, CSRF_HEADER } from "@wafferli/shared";
import type { NextRequest } from "next/server";
import { ApiError } from "@/server/http/api-error";

/** "missing" for the app, for other servers and for plain GETs of the panels. */
function checkOrigin(request: NextRequest): "same" | "foreign" | "missing" {
  const origin = request.headers.get("origin");
  if (origin === null) return "missing";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host ? "same" : "foreign";
  } catch {
    return "foreign"; // "null" and malformed origins
  }
}

/** The browser sets Origin itself on every request that changes data; a page cannot forge it. */
export function assertSameOrigin(request: NextRequest): void {
  if (checkOrigin(request) !== "same") throw new ApiError("CSRF_FAILED");
}

/**
 * Other websites may not call the API at all. We also send no CORS headers, so
 * their browsers could not read an answer; this stops the request from running.
 */
export function refuseForeignOrigin(request: NextRequest): void {
  if (checkOrigin(request) === "foreign") throw new ApiError("ORIGIN_NOT_ALLOWED");
}

/** Required for every data-changing request that is authenticated by a cookie. */
export function assertCsrf(request: NextRequest): void {
  assertSameOrigin(request);
  const cookie = Buffer.from(request.cookies.get(CSRF_COOKIE)?.value ?? "");
  const header = Buffer.from(request.headers.get(CSRF_HEADER) ?? "");
  if (cookie.length === 0 || cookie.length !== header.length || !timingSafeEqual(cookie, header)) {
    throw new ApiError("CSRF_FAILED");
  }
}
