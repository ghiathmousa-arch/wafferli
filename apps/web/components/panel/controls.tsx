"use client";

import { cn } from "cn";
import { useId, type ReactNode } from "react";
import { Icon } from "./icon";

/** On and off, at once. `tone` is the color when it is on. */
export function Toggle({
  checked,
  onChange,
  label,
  tone = "brand",
  small = false,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  tone?: "brand" | "red" | "green";
  /** The admin's size. */
  small?: boolean;
  disabled?: boolean;
}) {
  const on = { brand: "bg-brand-500", red: "bg-danger-600", green: "bg-success-600" }[tone];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      // The invisible edge makes the target 44px high without changing the look.
      className={cn(
        "focus-ring relative shrink-0 rounded-full transition-colors before:absolute before:-inset-x-1 disabled:opacity-60",
        small ? "h-[26px] w-11 before:-inset-y-[9px]" : "h-8 w-[52px] before:-inset-y-1.5",
        checked ? on : "bg-line-strong",
      )}
    >
      <span
        className={cn(
          "absolute rounded-full bg-white shadow-[0_1px_3px_rgba(31,18,53,0.3)] transition-[right] motion-reduce:transition-none",
          small ? "top-[3px] size-5" : "top-1 size-6",
          checked ? (small ? "right-[21px]" : "right-6") : small ? "right-[3px]" : "right-1",
        )}
      />
    </button>
  );
}

/** A few short choices side by side. Real radio buttons, so arrow keys work. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-1 rounded-[14px] bg-brand-100 p-1"
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "focus-ring-within relative inline-flex flex-1 items-center justify-center rounded-[10px] px-2.5 text-center font-extrabold",
              compact ? "h-9 text-[13px] whitespace-nowrap" : "min-h-11 text-[15px]",
              checked
                ? "bg-white text-brand-700 shadow-[0_2px_6px_rgba(59,15,122,0.12)]"
                : "text-ink-soft",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              checked={checked}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "focus-ring-within relative flex min-h-11 items-center gap-2.5 rounded-lg text-[14px] font-bold",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-[22px] shrink-0 items-center justify-center rounded-[6px] border-2 text-white",
          checked ? "border-brand-500 bg-brand-500" : "border-line-strong bg-white",
        )}
      >
        {checked ? <Icon name="check" size={14} stroke={3} /> : null}
      </span>
      {children}
    </label>
  );
}
