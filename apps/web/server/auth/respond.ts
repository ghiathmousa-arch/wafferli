import type { AuthResult, AuthTokens, AuthUser } from "@wafferli/shared";
import type { NextResponse } from "next/server";
import { ok } from "@/server/http/respond";
import { setAuthCookies } from "./cookies";

/** Browsers never see the tokens in the body, where JavaScript could read them. */
export function respondWithSession(
  user: AuthUser,
  tokens: AuthTokens,
  options: { inBody: boolean; status?: number },
): NextResponse {
  const result: AuthResult = options.inBody ? { user, tokens } : { user };
  const response = ok(result, { status: options.status });
  if (!options.inBody) setAuthCookies(response, tokens);
  return response;
}
