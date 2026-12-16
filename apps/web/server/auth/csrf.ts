import { timingSafeEqual } from "node:crypto";
import { CSRF_COOKIE, CSRF_HEADER } from "@wafferli/shared";
import type { NextRequest } from "next/server";
import { ApiError } from "@/server/http/api-error";

/** The browser sets Origin itself on every request that changes data; a page cannot forge it. */
export function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = origin ? new URL(origin).host : null;
  } catch {
    // "null" and malformed origins are refused below.
  }
  if (!originHost || originHost !== host) throw new ApiError("CSRF_FAILED");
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
