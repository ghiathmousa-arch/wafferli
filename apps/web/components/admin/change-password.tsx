"use client";

import { useState } from "react";
import { ChangePasswordForm } from "@/components/panel/change-password-form";
import { Note } from "@/components/panel/states";
import { Button, ButtonLink } from "@/components/ui/button";
import { AdminAuthFrame } from "./login-form";

export function AdminChangePassword({ forced }: { forced: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <AdminAuthFrame title="تغيير كلمة السر">
      {forced ? <Note tone="warning">لازم تغيّر كلمة السر أول</Note> : null}
      <ChangePasswordForm
        id="change-password"
        onBusy={setBusy}
        onDone={() => window.location.replace("/admin")}
      >
        <Button type="submit" size="lg" block loading={busy}>
          حفظ التغييرات
        </Button>
        {forced ? null : (
          <ButtonLink href="/admin" variant="link" size="sm" block>
            رجوع
          </ButtonLink>
        )}
      </ChangePasswordForm>
    </AdminAuthFrame>
  );
}
