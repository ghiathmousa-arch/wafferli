import { CSRF_COOKIE } from "@wafferli/shared";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { StoreLogin } from "@/components/store/login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function StoreLoginPage({ searchParams }: PageProps<"/store/login">) {
  const { next } = await searchParams;
  // The refresh cookie is only sent to the auth routes, but this one lives as long.
  const hasSession = (await cookies()).has(CSRF_COOKIE);
  return <StoreLogin next={typeof next === "string" ? next : null} hasSession={hasSession} />;
}
