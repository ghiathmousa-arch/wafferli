"use client";

import { loginSchema, type AuthResult, type AuthUser } from "@wafferli/shared";
import { useEffect, useState } from "react";
import { api, renewSession } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { PANELS, safeNext, type PanelName } from "@/lib/auth/panels";

export interface LoginValues {
  phone: string;
  password: string;
}
export type LoginProblem = ApiRequestError | { code: "FORBIDDEN" | "BLOCKED"; message: string };

export const signOut = () => api<null>("/auth/logout", { method: "POST" });

/**
 * Signing in to a panel. The access cookie lasts 15 minutes and the session 30
 * days, so a visitor who may still have a session is let in without the form.
 *
 * `check` may refuse an account that is right but may not enter yet.
 */
export function useLogin(
  panel: PanelName,
  {
    next,
    hasSession,
    check,
  }: { next: string | null; hasSession: boolean; check?: (user: AuthUser) => Promise<boolean> },
) {
  const [status, setStatus] = useState<"checking" | "form" | "sending">(
    hasSession ? "checking" : "form",
  );
  const [problem, setProblem] = useState<LoginProblem | null>(null);
  const { role, password } = PANELS[panel];
  const target = safeNext(next, panel);

  useEffect(() => {
    if (!hasSession) return;
    let active = true;
    renewSession()
      .then((session) => {
        if (!active) return;
        // Another role keeps its session; this form only opens this panel.
        if (session?.user.role !== role) return setStatus("form");
        window.location.replace(session.user.mustChangePassword ? password : target);
      })
      .catch(() => active && setStatus("form"));
    return () => {
      active = false;
    };
  }, [hasSession, role, password, target]);

  async function login(values: LoginValues): Promise<Partial<LoginValues> | null> {
    const input = loginSchema.safeParse(values);
    if (!input.success) {
      const issues = input.error.issues.map(({ path, message }) => [path[0], message] as const);
      return Object.fromEntries(issues.reverse()) as Partial<LoginValues>;
    }
    setStatus("sending");
    setProblem(null);
    try {
      const { user } = await api<AuthResult>("/auth/login", { method: "POST", body: input.data });
      if (user.role !== role) {
        await signOut();
        setProblem({ code: "FORBIDDEN", message: "هالحساب مو إلو صلاحية يفوت من هون" });
      } else if (user.mustChangePassword) {
        window.location.replace(password);
        return null;
      } else if (check && !(await check(user))) {
        await signOut();
      } else {
        window.location.replace(target);
        return null; // keeps the button busy until the panel opens
      }
    } catch (error) {
      setProblem(
        error instanceof ApiRequestError
          ? error
          : new ApiRequestError("INTERNAL_ERROR", "صار خطأ عنا، جرّب مرة تانية", 500),
      );
    }
    setStatus("form");
    return null;
  }

  return { status, problem, login };
}
