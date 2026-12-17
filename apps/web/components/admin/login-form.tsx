"use client";

import { cn } from "cn";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Field, PasswordInput, PhoneInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useCountdown } from "@/components/panel/use-countdown";
import { useLogin, type LoginValues } from "@/components/panel/use-login";
import { Button } from "@/components/ui/button";

const ATTEMPTS = 3;

function Backdrop() {
  return (
    <div aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1.4px)] bg-size-[22px_22px]" />
      <div className="absolute -top-40 -right-[140px] size-[460px] rounded-full bg-brand-500 opacity-50 blur-[90px] md:-top-[260px] md:-right-[120px] md:size-[720px] md:blur-[140px]" />
      <div className="absolute -bottom-[180px] -left-40 size-[360px] rounded-full bg-brand-700 opacity-90 blur-[120px] md:-bottom-60 md:-left-[100px] md:size-[560px]" />
      <div className="absolute -right-[60px] bottom-[120px] size-[220px] rounded-full bg-accent-500 opacity-[0.14] blur-[80px] md:right-[380px] md:bottom-[140px]" />
    </div>
  );
}

/** The dark page with the logo in two rings and a white card. */
export function AdminAuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-night px-4 py-6">
      <Backdrop />
      <div className="relative z-1 flex w-full max-w-[440px] flex-col items-center gap-5 md:gap-[26px]">
        <div className="relative flex size-[168px] items-center justify-center md:size-[188px]">
          <span className="absolute inset-0 rounded-full border border-white/8" />
          <span className="absolute inset-5 rounded-full border border-white/12" />
          <Image
            src="/logo.jpg"
            alt="وفرلي"
            width={108}
            height={108}
            priority
            className="size-[88px] rounded-[22px] shadow-[0_0_0_6px_rgba(255,255,255,0.06),0_24px_50px_rgba(0,0,0,0.45)] md:size-[108px] md:rounded-[28px]"
          />
        </div>
        <main className="flex w-full flex-col gap-4.5 rounded-[28px] bg-white px-5 py-6 shadow-[0_40px_90px_rgba(10,2,30,0.55)] md:px-8 md:pt-8 md:pb-7">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-brand-100 px-2.5 text-[12px] font-extrabold text-brand-700">
              <Icon name="shield" size={14} stroke={2.4} />
              للمسؤولين بس
            </span>
            <h1 className="text-[24px] leading-[38px] font-extrabold md:text-[26px]">{title}</h1>
          </div>
          {children}
        </main>
        <p className="flex items-center gap-1.5 text-[12px] font-bold text-[#cfc6e6]">
          <Icon name="lock" size={14} stroke={2.2} />
          كل محاولات الدخول بتنسجل
        </p>
      </div>
    </div>
  );
}

const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export function AdminLogin({ next, hasSession }: { next: string | null; hasSession: boolean }) {
  const [values, setValues] = useState<LoginValues>({ phone: "", password: "" });
  const [errors, setErrors] = useState<Partial<LoginValues>>({});
  const [failures, setFailures] = useState(0);
  const [forgot, setForgot] = useState(false);
  const { status, problem, login } = useLogin("admin", { next, hasSession });

  const retryAfter =
    problem?.code === "RATE_LIMITED" && "retryAfter" in problem ? problem.retryAfter : 0;
  const left = useCountdown(retryAfter ?? 0, problem);
  const locked = left > 0;
  const busy = status !== "form";
  const wrong = problem?.code === "INVALID_CREDENTIALS";
  // The server locks after three; a page that was just opened does not know about earlier ones.
  const remaining = ATTEMPTS - failures;

  const set = (name: keyof LoginValues) => (event: { target: { value: string } }) => {
    setValues({ ...values, [name]: event.target.value });
    setErrors({ ...errors, [name]: undefined });
  };

  return (
    <AdminAuthFrame title="لوحة إدارة وفرلي">
      {locked ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-[16px] bg-danger-100 p-3.5 text-danger-600"
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-600 text-white">
            <Icon name="lock" stroke={2.4} />
          </span>
          <div className="flex flex-col gap-1">
            <strong className="text-[15px] leading-6 font-extrabold">
              انقفل الحساب مؤقتاً بعد 3 محاولات، جرّب بعد 15 دقيقة
            </strong>
            <span className="text-[13px] font-bold">
              بينفتح بعد{" "}
              <bdi dir="ltr" className="tabular-nums" aria-live="off">
                {clock(left)}
              </bdi>
            </span>
          </div>
        </div>
      ) : null}
      <form
        noValidate
        className="flex flex-col gap-3.5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || locked) return;
          const invalid = await login(values);
          setErrors(invalid ?? {});
          if (!invalid) setFailures((before) => before + 1);
        }}
      >
        <Field label="رقم الموبايل" error={errors.phone}>
          <PhoneInput
            name="phone"
            icon="user"
            value={values.phone}
            onChange={set("phone")}
            disabled={busy || locked}
          />
        </Field>
        <Field label="كلمة السر" error={errors.password}>
          <PasswordInput
            name="password"
            icon="lock"
            placeholder="••••••••"
            autoComplete="current-password"
            value={values.password}
            onChange={set("password")}
            disabled={busy || locked}
            boxClassName={cn(wrong && "border-danger-600")}
          />
        </Field>
        {problem && !locked ? (
          <Note tone="danger" className="-mt-1 font-extrabold">
            {wrong && remaining > 0
              ? `${problem.message}. ${remaining === 2 ? "باقيلك محاولتين" : "باقيلك محاولة وحدة"}`
              : problem.message}
          </Note>
        ) : null}
        <div className="relative flex">
          <button
            type="button"
            aria-expanded={forgot}
            onClick={() => setForgot(!forgot)}
            className="focus-ring min-h-9 rounded-md text-[14px] font-extrabold text-brand-500 before:absolute before:-inset-y-1"
          >
            نسيت كلمة السر؟
          </button>
          {forgot ? (
            <div
              role="status"
              className="absolute top-[42px] right-0 z-3 w-[284px] rounded-[12px] bg-ink px-3 py-2.5 text-[13px] leading-5 font-bold text-white shadow-[0_12px_28px_rgba(31,18,53,0.3)]"
            >
              <span className="absolute -top-1.5 right-[22px] size-3 rotate-45 bg-ink" />
              تواصل مع المسؤول التقني لإعادة تعيينها
            </div>
          ) : null}
        </div>
        <Button type="submit" size="lg" block loading={busy} disabled={locked}>
          دخول
        </Button>
      </form>
    </AdminAuthFrame>
  );
}
