import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminChangePassword } from "@/components/admin/change-password";
import { getPanelUser } from "@/server/auth/panel-session";

export const metadata: Metadata = { title: "تغيير كلمة السر" };

export default async function AdminChangePasswordPage() {
  const user = await getPanelUser("ADMIN");
  if (!user) redirect("/admin/login");
  return <AdminChangePassword forced={user.mustChangePassword} />;
}
