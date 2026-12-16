import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE } from "@/server/auth/cookies";
import { verifyAccessToken } from "@/server/auth/tokens";
import { contentSecurityPolicy } from "@/server/security/headers";
import { panelRedirect } from "@/server/security/panel-access";

/** Guards the pages of the two panels. No database here, so it stays fast. */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const session = token ? await verifyAccessToken(token) : null;

  const target = panelRedirect(pathname, search, session?.role ?? null);
  if (target) return NextResponse.redirect(new URL(target, request.url));

  const policy = contentSecurityPolicy(crypto.randomUUID());
  const headers = new Headers(request.headers);
  // Next reads the nonce from here. Panel pages must render dynamically to get it.
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/admin/:path*", "/store/:path*"] };
