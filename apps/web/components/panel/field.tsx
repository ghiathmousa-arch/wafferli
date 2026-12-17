"use client";

import { toAsciiDigits } from "@wafferli/shared";
import { cn } from "cn";
import { createContext, use, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";

interface FieldState {
  id: string;
  describedBy?: string;
  invalid: boolean;
  compact: boolean;
}
const FieldContext = createContext<FieldState | null>(null);

/** A label, one control, and either its error or a hint. `compact` is the admin's size. */
export function Field({
  label,
  hint,
  error,
  required = false,
  compact = false,
  aside,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  required?: boolean;
  compact?: boolean;
  /** Next to the label, such as a character counter. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  const hasNote = Boolean(error || hint);
  return (
    <FieldContext
      value={{ id, invalid: Boolean(error), compact, describedBy: hasNote ? noteId : undefined }}
    >
      <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={id}
            className={compact ? "text-[13px] font-extrabold" : "text-[14px] leading-5 font-bold"}
          >
            {label}
            {required ? (
              <span aria-hidden="true" className="text-danger-600">
                {" "}
                *
              </span>
            ) : null}
          </label>
          {aside}
        </div>
        {children}
        {error ? (
          <FieldError id={noteId}>{error}</FieldError>
        ) : hint ? (
          <p id={noteId} className="text-[13px] leading-5 font-medium text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-center gap-1.5 text-[13px] leading-5 font-bold text-danger-600"
    >
      <Icon name="info" size={16} className="shrink-0" />
      {children}
    </p>
  );
}

const boxClass = (compact: boolean, invalid: boolean) =>
  cn(
    "flex w-full items-center border-[1.5px] bg-white text-ink transition-colors focus-within:border-brand-500 focus-within:ring-1 focus-within:ring-brand-500 has-disabled:border-line has-disabled:bg-brand-50 has-disabled:text-ink-muted",
    compact ? "min-h-11 gap-2 rounded-[12px] px-3" : "min-h-[52px] gap-2.5 rounded-[16px] px-3.5",
    invalid ? "border-danger-600" : "border-line-strong",
  );
const inputClass = (compact: boolean) =>
  cn(
    "w-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle disabled:cursor-not-allowed",
    compact ? "h-10 text-[14px]" : "h-12 text-[16px]",
  );

function useControl() {
  const field = use(FieldContext);
  return {
    compact: field?.compact ?? false,
    invalid: field?.invalid ?? false,
    aria: {
      id: field?.id,
      "aria-invalid": field?.invalid || undefined,
      "aria-describedby": field?.describedBy,
    },
  };
}

export interface TextInputProps extends ComponentProps<"input"> {
  icon?: IconName;
  before?: ReactNode;
  after?: ReactNode;
  boxClassName?: string;
}

export function TextInput({
  icon,
  before,
  after,
  className,
  boxClassName,
  ...props
}: TextInputProps) {
  const { compact, invalid, aria } = useControl();
  return (
    <div className={cn(boxClass(compact, invalid), boxClassName)}>
      {icon ? <Icon name={icon} className="shrink-0 text-ink-soft" /> : null}
      {before}
      <input type="text" {...aria} {...props} className={cn(inputClass(compact), className)} />
      {after}
    </div>
  );
}

export function TextArea({ className, ...props }: ComponentProps<"textarea">) {
  const { compact, invalid, aria } = useControl();
  return (
    <textarea
      rows={3}
      {...aria}
      {...props}
      className={cn(
        boxClass(compact, invalid),
        "block resize-none outline-none placeholder:text-ink-subtle focus:border-brand-500 focus:ring-1 focus:ring-brand-500",
        compact ? "py-2.5 text-[14px] leading-[22px]" : "py-3 text-[16px] leading-[26px]",
        className,
      )}
    />
  );
}

export function PasswordInput(props: TextInputProps) {
  const [shown, setShown] = useState(false);
  return (
    <TextInput
      {...props}
      type={shown ? "text" : "password"}
      after={
        <button
          type="button"
          aria-label={shown ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="focus-ring -me-2 inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-ink-muted aria-pressed:text-brand-500"
        >
          <Icon name="eye" size={22} />
        </button>
      }
    />
  );
}

/** Takes the number with or without 0 or +963; phoneSchema makes it one form. */
export function PhoneInput(props: TextInputProps) {
  return (
    <TextInput
      type="tel"
      inputMode="tel"
      autoComplete="username"
      dir="ltr"
      placeholder="9XX XXX XXX"
      {...props}
      className={cn("text-right", props.className)}
      after={
        <span
          dir="ltr"
          className="border-r border-line pr-2.5 text-[15px] font-bold text-ink-muted"
        >
          +963
        </span>
      }
    />
  );
}

/** Whole liras with separators while typing; also accepts Arabic digits. */
export function NumberInput({
  value,
  onValue,
  unit,
  ...props
}: Omit<TextInputProps, "value" | "onChange"> & {
  value: number | null;
  onValue: (value: number | null) => void;
  unit?: string;
}) {
  return (
    <TextInput
      inputMode="numeric"
      autoComplete="off"
      dir="ltr"
      {...props}
      className={cn("text-right font-bold", props.className)}
      value={value === null ? "" : value.toLocaleString("en-US")}
      onChange={(event) => {
        const digits = toAsciiDigits(event.target.value).replace(/\D/g, "").slice(0, 9);
        onValue(digits === "" ? null : Number(digits));
      }}
      after={
        unit ? (
          <span className="shrink-0 text-[14px] font-bold text-ink-muted">{unit}</span>
        ) : (
          props.after
        )
      }
    />
  );
}

/** The browser's own list: the best one on a phone, and it works with a keyboard. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  const { compact, invalid, aria } = useControl();
  return (
    <div className={cn(boxClass(compact, invalid), "relative px-0")}>
      <select
        {...aria}
        {...props}
        className={cn(
          inputClass(compact),
          "cursor-pointer appearance-none rounded-[inherit] ps-3.5 pe-10 font-bold",
          className,
        )}
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={18}
        stroke={2.4}
        className="pointer-events-none absolute end-3 text-ink-muted"
      />
    </div>
  );
}
