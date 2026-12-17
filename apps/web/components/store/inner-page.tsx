import { cn } from "cn";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/panel/icon";

/** The white bar with a back arrow, on every page below a tab. */
export function InnerHeader({
  title,
  back,
  backLabel,
  onBack,
  children,
}: {
  title: string;
  back?: string;
  backLabel?: string;
  /** Instead of the link, when leaving needs a question first. */
  onBack?: () => void;
  children?: ReactNode;
}) {
  const className =
    "focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-[12px] hover:bg-brand-50";
  const arrow = <Icon name="arrow" size={24} stroke={2.2} />;
  return (
    <header className="sticky top-0 z-6 flex h-16 items-center gap-1 bg-white px-2 shadow-header lg:px-6">
      {onBack ? (
        <button type="button" aria-label={backLabel} onClick={onBack} className={className}>
          {arrow}
        </button>
      ) : back ? (
        <Link href={back} aria-label={backLabel} className={className}>
          {arrow}
        </Link>
      ) : (
        <span className="w-2" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-[20px] leading-[30px] font-extrabold">{title}</h1>
      {children}
    </header>
  );
}

export function InnerMain({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("flex w-full max-w-[720px] flex-col gap-4 p-4 lg:px-8 lg:py-6", className)}>
      {children}
    </main>
  );
}

/** White card that groups fields. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn("flex flex-col gap-3.5 rounded-[20px] bg-white p-4 shadow-panel", className)}
    >
      {children}
    </section>
  );
}

/** The main button stays in reach of the thumb. */
export function StickyBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-5 mt-auto bg-white px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-bar lg:px-8">
      <div className="flex w-full flex-col gap-2 lg:max-w-[656px]">{children}</div>
    </div>
  );
}
