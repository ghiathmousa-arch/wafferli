"use client";

import { useState } from "react";
import { Field, PasswordInput, PhoneInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useLogin, type LoginValues } from "@/components/panel/use-login";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { isCode } from "@/lib/api/errors";
import { count } from "@/lib/format";
import { gateOf, type StoreGate } from "@/lib/store/gate";
import type { StoreSettings } from "@/lib/store/queries";
import { supportUrl } from "@/lib/support";
import { AccountNotice } from "./account-notice";
import { LoginFrame } from "./login-frame";

export function StoreLogin({ next, hasSession }: { next: string | null; hasSession: boolean }) {
  const [values, setValues] = useState<LoginValues>({ phone: "", password: "" });
  const [errors, setErrors] = useState<Partial<LoginValues>>({});
  const [forgot, setForgot] = useState(false);
  const [gate, setGate] = useState<StoreGate | null>(null);

  const { status, problem, login } = useLogin("store", {
    next,
    hasSession,
    check: async () => {
      try {
        const found = gateOf(await api<StoreSettings>("/store/settings"));
        setGate(found);
        return found === null;
      } catch (error) {
        // An account without a store yet finishes its registration inside the panel.
        if (isCode(error, "STORE_NOT_SET_UP")) return true;
        throw error;
      }
    },
  });
  const busy = status !== "form";
  const wrong = problem?.code === "INVALID_CREDENTIALS";
  const banned = problem?.code === "ACCOUNT_BANNED";
  const limited = problem?.code === "RATE_LIMITED" && "retryAfter" in problem;

  const set = (name: keyof LoginValues) => (event: { target: { value: string } }) => {
    setValues({ ...values, [name]: event.target.value });
    setErrors({ ...errors, [name]: undefined });
  };

  return (
    <LoginFrame text="سجّل دخول لتدير عروضك وطلباتك">
      {gate ? <AccountNotice kind={gate.kind} note={gate.note} /> : null}
      {banned ? <AccountNotice kind="blocked" /> : null}
      <form
        noValidate
        className="flex flex-col gap-3.5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setGate(null);
          setErrors((await login(values)) ?? {});
        }}
      >
        <Field label="رقم الموبايل" error={errors.phone}>
          <PhoneInput name="phone" value={values.phone} onChange={set("phone")} disabled={busy} />
        </Field>
        <Field
          label="كلمة السر"
          error={errors.password ?? (wrong ? `${problem.message}. جرّب مرة تانية.` : undefined)}
        >
          <PasswordInput
            name="password"
            placeholder="كلمة السر"
            autoComplete="current-password"
            value={values.password}
            onChange={set("password")}
            disabled={busy}
          />
        </Field>
        {problem && !wrong && !banned ? (
          <Note tone="danger">
            {limited && problem.retryAfter
              ? `حاولت كتير. جرّب بعد ${count(Math.ceil(problem.retryAfter / 60), "minute")}.`
              : problem.message}
          </Note>
        ) : null}
        <Button type="submit" size="lg" block loading={busy}>
          {busy ? "عم نسجّل دخولك…" : "تسجيل الدخول"}
        </Button>
      </form>
      <button
        type="button"
        aria-expanded={forgot}
        onClick={() => setForgot(!forgot)}
        className="focus-ring min-h-11 self-center rounded-lg px-2 text-[15px] font-extrabold text-brand-500"
      >
        نسيت كلمة السر؟
      </button>
      {forgot ? (
        <div className="-mt-1.5 flex flex-col gap-2.5 rounded-[16px] border border-line bg-brand-50 p-3.5">
          <span className="flex gap-2 text-[14px] leading-[22px] font-bold text-brand-700">
            <Icon name="info" size={18} className="mt-0.5 shrink-0" />
            تواصل مع إدارة وفرلي لإعادة تعيين كلمة السر
          </span>
          {supportUrl ? (
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener"
              className={buttonVariants({
                variant: "secondary",
                block: true,
                className: "rounded-[16px] text-[15px]",
              })}
            >
              <Icon name="chat" />
              تواصل مع الإدارة
            </a>
          ) : null}
        </div>
      ) : null}
    </LoginFrame>
  );
}
