import { cn } from "cn";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/errors";
import { Icon, type IconName } from "./icon";

export function EmptyState({
  icon,
  title,
  text,
  children,
  className,
}: {
  icon: IconName;
  title: string;
  text?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[420px] w-full flex-col items-center justify-center gap-2 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="relative mb-2 size-32">
        <div className="flex size-32 items-center justify-center rounded-full bg-brand-100 text-brand-500">
          <Icon name={icon} size={56} stroke={1.6} />
        </div>
        <span className="absolute top-1.5 left-0.5 size-[26px] rounded-full bg-accent-500" />
        <span className="absolute -right-0.5 bottom-2.5 size-3.5 rounded-full bg-brand-500" />
      </div>
      <h2 className="text-[20px] leading-[30px] font-extrabold">{title}</h2>
      {text ? (
        <p className="max-w-[280px] text-[15px] leading-[26px] text-ink-muted">{text}</p>
      ) : null}
      {children ? <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

/** A request failed and there is nothing to show instead. From GenericError in the design. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[420px] w-full flex-col items-center justify-center gap-3 px-6 py-12 text-center"
    >
      <div className="relative mb-3 size-[136px]">
        <span className="absolute inset-0 rounded-full bg-accent-100" />
        <span className="absolute inset-6 flex items-center justify-center rounded-full bg-white text-accent-ink shadow-[0_6px_18px_rgba(59,15,122,0.1)]">
          <Icon name="alert" size={44} />
        </span>
        <span className="absolute top-2 left-1 size-[18px] rounded-full bg-accent-500" />
        <span className="absolute right-0 bottom-3 size-3 rounded-full bg-brand-500" />
      </div>
      <h2 className="text-[24px] leading-9 font-extrabold">صار في مشكلة</h2>
      <p className="max-w-[300px] text-[16px] leading-[26px] text-ink-soft">
        {errorMessage(error)}
      </p>
      <Button size="lg" className="mt-2" onClick={onRetry}>
        <Icon name="refresh" stroke={2.4} />
        إعادة المحاولة
      </Button>
    </div>
  );
}

export const Bone = ({ className }: { className?: string }) => (
  <span className={cn("block rounded-lg bg-skeleton", className)} />
);

/** Grey shapes while a page loads its first data. */
export function Loading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div aria-busy="true" className={cn("animate-pulse motion-reduce:animate-none", className)}>
      <span className="sr-only" role="status">
        عم نحمّل
      </span>
      {children}
    </div>
  );
}

/** White cards with a picture and some lines: offers, stores, settings. */
export function CardBones({ rows = 4, picture = true }: { rows?: number; picture?: boolean }) {
  return (
    <Loading className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-start gap-3 rounded-[20px] bg-white p-3 shadow-panel">
          {picture ? <Bone className="size-[72px] shrink-0 rounded-[14px] bg-brand-100" /> : null}
          <div className="flex flex-1 flex-col gap-2 py-1">
            <Bone className="h-4 w-3/5" />
            <Bone className="h-4 w-2/5" />
            <Bone className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </Loading>
  );
}

const NOTE = {
  info: "bg-brand-50 text-brand-700",
  tint: "bg-brand-100 text-brand-700",
  warning: "bg-warning-100 text-warning-800",
  orange: "bg-accent-100 text-accent-ink",
  danger: "bg-danger-100 text-danger-600",
  success: "bg-success-100 text-success-800",
} as const;

/** One or two lines of advice, or an error that belongs to a whole form. */
export function Note({
  tone = "info",
  icon = tone === "info" || tone === "tint" ? "info" : tone === "success" ? "check" : "alert",
  children,
  className,
}: {
  tone?: keyof typeof NOTE;
  icon?: IconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cn(
        "flex items-start gap-2 rounded-[14px] px-3 py-2.5 text-[13px] leading-5 font-bold",
        NOTE[tone],
        className,
      )}
    >
      <Icon name={icon} size={17} stroke={2.3} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
