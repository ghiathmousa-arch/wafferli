"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CardBones, ErrorState } from "@/components/panel/states";
import { api, renewSession } from "@/lib/api/client";
import { isCode } from "@/lib/api/errors";
import { InviteInvalid } from "./invite-invalid";
import { RegisterForm } from "./register-form";

/** The answer of POST /auth/invite. */
export interface InviteDetails {
  storeName: string | null;
  phone: string | null;
  expiresAt: string;
}

/**
 * For somebody who is not signed in. An owner who opens the same link again
 * after registering still has a session, and goes on where they stopped.
 */
export function InviteGate({ token, hasSession }: { token: string | null; hasSession: boolean }) {
  const [refused, setRefused] = useState(false);
  const invite = useQuery({
    queryKey: ["invite", token],
    queryFn: async () => {
      if (hasSession) {
        const session = await renewSession();
        if (session?.user.role === "STORE_OWNER") {
          window.location.replace("/store");
          return new Promise<never>(() => undefined); // until the next page opens
        }
      }
      if (!token) return null;
      try {
        return await api<InviteDetails>("/auth/invite", { method: "POST", body: { token } });
      } catch (error) {
        // A token that was cut off while copying does not even pass validation.
        if (isCode(error, "INVITE_INVALID", "VALIDATION_ERROR")) return null;
        throw error;
      }
    },
    // Asked once: after registering, the same link is used up.
    staleTime: Infinity,
  });

  if (refused || invite.data === null) return <InviteInvalid />;
  if (invite.data && token) {
    return (
      <RegisterForm token={token} invite={invite.data} onInviteRefused={() => setRefused(true)} />
    );
  }
  if (invite.isError) {
    return <ErrorState error={invite.error} onRetry={() => void invite.refetch()} />;
  }
  return (
    <div className="mx-auto w-full max-w-[560px] p-4">
      <CardBones picture={false} />
    </div>
  );
}
