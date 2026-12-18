import { createHash } from "node:crypto";
import type { ApiSuccess } from "@wafferli/shared";
import { NextResponse, type NextRequest } from "next/server";

/** Public lists: a minute fresh, then served stale while one request refreshes them. */
export const PUBLIC_CACHE = "public, max-age=60, s-maxage=60, stale-while-revalidate=300";
/** Answers that name the customer: never shared, always checked with the ETag. */
export const PRIVATE_CACHE = "private, no-cache";

/**
 * Like `ok`, with an ETag. When the app already has this exact answer it gets an
 * empty 304 instead, which matters on a slow 3G line. `personal` answers carry
 * the customer's own data (follow, loyalty) and must never sit in a shared cache.
 */
export function okCached<T>(
  request: NextRequest,
  data: T,
  options: { meta?: ApiSuccess<T>["meta"]; personal: boolean },
): NextResponse {
  const body = JSON.stringify(options.meta ? { data, meta: options.meta } : { data });
  const etag = `W/"${createHash("sha1").update(body).digest("base64url")}"`;
  const headers = {
    ETag: etag,
    "Cache-Control": options.personal ? PRIVATE_CACHE : PUBLIC_CACHE,
    Vary: "Authorization",
  };
  const known = request.headers
    .get("if-none-match")
    ?.split(",")
    .map((tag) => tag.trim());
  if (known?.includes(etag)) return new NextResponse(null, { status: 304, headers });
  return new NextResponse(body, {
    status: 200,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}
