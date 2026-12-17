import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/shell";
import { getPanelUser } from "@/server/auth/panel-session";

export default async function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await getPanelUser("ADMIN");
  if (!user) redirect("/admin/login");
  if (user.mustChangePassword) redirect("/admin/change-password");
  return <AdminShell user={user}>{children}</AdminShell>;
}
