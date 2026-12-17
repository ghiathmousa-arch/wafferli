import { CSRF_COOKIE } from "@wafferli/shared";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { InviteGate } from "@/components/store/register/invite-gate";
import { RegisterForm } from "@/components/store/register/register-form";
import { getPanelUser } from "@/server/auth/panel-session";
import { loadPanelStore } from "@/server/store/panel-store";

export const metadata: Metadata = { title: "تسجيل محل جديد" };

/** Opened from an invite link, by an owner without a store, or to correct a draft (?edit). */
export default async function StoreRegisterPage({ searchParams }: PageProps<"/store/register">) {
  const { token, edit } = await searchParams;
  const user = await getPanelUser("STORE_OWNER");
  if (user) {
    const store = await loadPanelStore(user.id);
    if (store && !(edit !== undefined && store.canEditIdentity)) redirect("/store");
    return <RegisterForm account={{ phone: user.phone }} store={store} />;
  }
  const hasSession = (await cookies()).has(CSRF_COOKIE);
  return <InviteGate token={typeof token === "string" ? token : null} hasSession={hasSession} />;
}
