"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChangePasswordForm } from "@/components/panel/change-password-form";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button } from "@/components/ui/button";
import { supportUrl } from "@/lib/support";
import { Card, InnerHeader, InnerMain, StickyBar } from "./inner-page";

/** DashChangePassword. `forced`: signed in with a temporary password, so there is no way back. */
export function StoreChangePassword({ forced }: { forced: boolean }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[720px] flex-1 flex-col">
      <InnerHeader
        title="تغيير كلمة السر"
        back={forced ? undefined : "/store/settings"}
        backLabel="رجوع للإعدادات"
      />
      <InnerMain>
        {forced ? <Note tone="warning">لازم تغيّر كلمة السر أول</Note> : null}
        <Card>
          <ChangePasswordForm
            id="change-password"
            onBusy={setBusy}
            onDone={() => {
              if (forced) return window.location.replace("/store");
              toast.done("تغيّرت كلمة السر");
              router.push("/store/settings");
            }}
          >
            <Note>
              {supportUrl ? (
                <a href={supportUrl} target="_blank" rel="noopener" className="focus-ring rounded">
                  نسيت كلمة السر الحالية؟ تواصل مع الإدارة عالواتساب.
                </a>
              ) : (
                "نسيت كلمة السر الحالية؟ تواصل مع الإدارة عالواتساب."
              )}
            </Note>
          </ChangePasswordForm>
        </Card>
      </InnerMain>
      <StickyBar>
        <Button type="submit" form="change-password" size="lg" block loading={busy}>
          {busy ? null : <Icon name="check" stroke={2.6} />}
          حفظ التغييرات
        </Button>
      </StickyBar>
    </div>
  );
}
