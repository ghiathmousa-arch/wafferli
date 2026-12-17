import { CSRF_COOKIE } from "@wafferli/shared";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AdminLogin } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { next } = await searchParams;
  const hasSession = (await cookies()).has(CSRF_COOKIE);
  return <AdminLogin next={typeof next === "string" ? next : null} hasSession={hasSession} />;
}
