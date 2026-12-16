import { CSRF_COOKIE, type AuthTokens } from "@wafferli/shared";
import type { NextResponse } from "next/server";
import { ACCESS_TOKEN_SECONDS, randomToken, REFRESH_TOKEN_SECONDS } from "./tokens";

export const ACCESS_COOKIE = "wf_access";
export const REFRESH_COOKIE = "wf_refresh";
/** The refresh token is only ever sent to the auth routes. */
const REFRESH_PATH = "/api/v1/auth";

const base = () => ({
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
});

export function setAuthCookies(response: NextResponse, tokens: AuthTokens): void {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...base(),
    httpOnly: true,
    path: "/",
    maxAge: ACCESS_TOKEN_SECONDS,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(),
    httpOnly: true,
    path: REFRESH_PATH,
    maxAge: REFRESH_TOKEN_SECONDS,
  });
  response.cookies.set(CSRF_COOKIE, randomToken(), {
    ...base(),
    httpOnly: false,
    path: "/",
    maxAge: REFRESH_TOKEN_SECONDS,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, "", { ...base(), httpOnly: true, path: "/", maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, "", {
    ...base(),
    httpOnly: true,
    path: REFRESH_PATH,
    maxAge: 0,
  });
  response.cookies.set(CSRF_COOKIE, "", { ...base(), path: "/", maxAge: 0 });
}
