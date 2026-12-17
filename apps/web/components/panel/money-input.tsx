"use client";

import { cn } from "cn";
import { useId } from "react";
import { formatOldMoney } from "@/lib/format";
import { FieldError, NumberInput } from "./field";

/**
 * A price in new liras, always with the same amount in old ones under it.
 * `small` is for a row of a list, where the label is only read aloud.
 */
export function MoneyInput({
  label,
  value,
  onValue,
  error,
  hideLabel = false,
  small = false,
  disabled = false,
  placeholder,
}: {
  label: string;
  value: number | null;
  onValue: (value: number | null) => void;
  error?: string | undefined;
  hideLabel?: boolean;
  small?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col", hideLabel ? "gap-1" : "gap-1.5")}>
      <label
        htmlFor={id}
        className={hideLabel ? "sr-only" : "text-[14px] leading-5 font-bold text-ink"}
      >
        {label}
      </label>
      <NumberInput
        id={id}
        value={value}
        onValue={onValue}
        unit="ل.س"
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-old${error ? ` ${id}-error` : ""}`}
        className={small ? "h-10" : undefined}
        boxClassName={cn(small && "min-h-11", error && "border-danger-600")}
      />
      <span id={`${id}-old`} className="text-[12px] leading-[18px] font-semibold text-ink-soft">
        = {formatOldMoney(value ?? 0)}
      </span>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}
