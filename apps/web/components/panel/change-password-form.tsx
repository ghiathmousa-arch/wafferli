"use client";

import { changePasswordSchema, passwordSchema, type AuthResult } from "@wafferli/shared";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { api } from "@/lib/api/client";
import { errorMessage, fieldErrors, isCode } from "@/lib/api/errors";
import { Field, PasswordInput } from "./field";
import { Note } from "./states";

interface Values {
  currentPassword: string;
  newPassword: string;
  repeat: string;
}

/** The three fields and their rules; each panel puts its own button under them. */
export function ChangePasswordForm({
  id,
  compact = false,
  onBusy,
  onDone,
  children,
}: {
  id: string;
  compact?: boolean;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
  children?: ReactNode;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Values>({
    defaultValues: { currentPassword: "", newPassword: "", repeat: "" },
  });

  const submit = handleSubmit(async ({ currentPassword, newPassword }) => {
    const input = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!input.success) {
      for (const { path, message } of input.error.issues) {
        setError(path[0] as keyof Values, { message });
      }
      return;
    }
    onBusy(true);
    setProblem(null);
    try {
      await api<AuthResult>("/auth/change-password", { method: "POST", body: input.data });
      onDone();
    } catch (error) {
      onBusy(false);
      if (isCode(error, "WRONG_PASSWORD")) {
        return setError("currentPassword", { message: errorMessage(error) }, { shouldFocus: true });
      }
      const refused = Object.entries(fieldErrors(error));
      for (const [name, message] of refused) setError(name as keyof Values, { message });
      if (refused.length === 0) setProblem(errorMessage(error));
    }
  });

  return (
    <form id={id} noValidate onSubmit={submit} className="flex flex-col gap-3.5">
      <Field compact={compact} label="كلمة السر الحالية" error={errors.currentPassword?.message}>
        <PasswordInput
          icon="lock"
          placeholder="••••••••"
          autoComplete="current-password"
          {...register("currentPassword")}
        />
      </Field>
      <Field
        compact={compact}
        label="كلمة السر الجديدة"
        hint="8 أحرف أو أكتر"
        error={errors.newPassword?.message}
      >
        <PasswordInput
          icon="lock"
          placeholder="••••••••"
          autoComplete="new-password"
          {...register("newPassword", {
            validate: (value) => passwordSchema.safeParse(value).error?.issues[0]?.message ?? true,
          })}
        />
      </Field>
      <Field compact={compact} label="أكّد كلمة السر الجديدة" error={errors.repeat?.message}>
        <PasswordInput
          icon="lock"
          placeholder="••••••••"
          autoComplete="new-password"
          {...register("repeat", {
            validate: (value) => value === getValues("newPassword") || "الكلمتين مو متل بعض",
          })}
        />
      </Field>
      {problem ? <Note tone="danger">{problem}</Note> : null}
      {children}
    </form>
  );
}
