import type { Metadata } from "next";
import { StoreChangePassword } from "@/components/store/change-password";
import { requireStoreOwner } from "@/server/store/panel-store";

export const metadata: Metadata = { title: "تغيير كلمة السر" };

export default async function StoreChangePasswordPage() {
  const user = await requireStoreOwner(true);
  return <StoreChangePassword forced={user.mustChangePassword} />;
}
