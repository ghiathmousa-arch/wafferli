import { cn } from "cn";
import type { ReactNode } from "react";

const TONES = {
  green: "bg-success-100 text-success-800 [--dot:var(--color-success-600)]",
  orange: "bg-accent-100 text-accent-ink",
  purple: "bg-brand-100 text-brand-700 [--dot:var(--color-brand-500)]",
  solid: "bg-brand-500 text-white",
  grey: "bg-disabled-fill text-ink-soft [--dot:var(--color-ink-muted)]",
  red: "bg-danger-100 text-danger-600",
  dark: "bg-ink text-white",
  yellow: "bg-warning-100 text-warning-800 [--dot:#ca8a04]",
} as const;
export type ChipTone = keyof typeof TONES;

/** Every status is a color and a word. `small` is the size in the admin's tables. */
export function Chip({
  tone,
  small = false,
  children,
}: {
  tone: ChipTone;
  small?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full leading-none font-extrabold whitespace-nowrap",
        small ? "h-6 px-[9px] text-[12px]" : "h-7 px-[11px] text-[13px]",
        TONES[tone],
      )}
    >
      <span className={cn("rounded-full bg-(--dot,currentColor)", small ? "size-1.5" : "size-2")} />
      {children}
    </span>
  );
}

/** Orange is only for discounts. */
export const DiscountBadge = ({ percent }: { percent: number }) => (
  <span className="inline-flex h-[22px] items-center rounded-full bg-accent-500 px-[7px] text-[12px] font-extrabold text-ink">
    <bdi dir="ltr">-{percent}%</bdi>
  </span>
);
