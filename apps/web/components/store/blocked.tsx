"use client";

import { useState } from "react";
import { useToast } from "@/components/panel/toast";
import { signOut } from "@/components/panel/use-login";
import { Button } from "@/components/ui/button";
import type { StoreGate } from "@/lib/store/gate";
import { AccountNotice } from "./account-notice";
import { LoginFrame } from "./login-frame";

/** For an owner who is signed in while the store waits for approval or is suspended. */
export function StoreBlocked({ gate }: { gate: StoreGate }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <LoginFrame>
      <AccountNotice kind={gate.kind} note={gate.note} />
      <Button
        variant="secondary"
        size="lg"
        block
        loading={busy}
        onClick={() => {
          setBusy(true);
          signOut()
            .then(() => window.location.replace("/store/login"))
            .catch((error: unknown) => {
              setBusy(false);
              toast.failed(error);
            });
        }}
      >
        تسجيل الخروج
      </Button>
    </LoginFrame>
  );
}
