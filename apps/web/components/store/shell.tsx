"use client";

import { cn } from "cn";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/panel/icon";
import { openHint } from "@/lib/store/open-hint";
import { useOpenSwitch, useStoreSettings, type StoreSettings } from "@/lib/store/queries";
import { useNow } from "@/lib/use-now";

const TABS: { href: string; label: string; icon: IconName; soon?: boolean }[] = [
  { href: "/store", label: "الرئيسية", icon: "home" },
  { href: "/store/orders", label: "الطلبات", icon: "receipt", soon: true },
  { href: "/store/offers", label: "عروضي", icon: "tag" },
  { href: "/store/settings", label: "الإعدادات", icon: "cog" },
];

/** Which tab a page belongs to; its own pages sit deeper, like /store/offers/new. */
const isActive = (href: string, pathname: string) =>
  href === "/store" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

export function StoreAvatar({
  store,
  className,
}: {
  store: Pick<StoreSettings, "name" | "logoUrl">;
  className?: string;
}) {
  if (!store.logoUrl) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-100 text-[18px] font-extrabold text-accent-ink",
          className,
        )}
      >
        {store.name.slice(0, 1)}
      </span>
    );
  }
  return (
    // Cloudinary already sends the right size, so next/image would only add a step.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={store.logoUrl}
      alt=""
      className={cn("size-11 shrink-0 rounded-full bg-white object-cover", className)}
    />
  );
}

/** `wide`: also from 1024px, for pages without the sidebar. */
export function TopBar({ store, wide = false }: { store: StoreSettings; wide?: boolean }) {
  const { toggle, pending } = useOpenSwitch();
  const open = store.openState === "OPEN";
  const now = useNow();
  return (
    <header
      className={cn(
        "flex h-[76px] w-full items-center gap-2.5 bg-brand-700 ps-4 pe-3 text-white",
        !wide && "lg:hidden",
      )}
    >
      <StoreAvatar store={store} className="ring-2 ring-white" />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[17px] leading-6 font-extrabold">{store.name}</span>
          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-accent-500 px-[7px] text-[11px] font-extrabold text-ink">
            لوحة المحل
          </span>
        </span>
        <span className="truncate text-[12px] leading-[18px] font-semibold text-brand-100">
          {openHint(store, now)}
        </span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={open}
        aria-label="حالة المحل"
        aria-busy={pending || undefined}
        onClick={() => toggle(store)}
        className={cn(
          "relative h-12 w-28 shrink-0 rounded-full border-2 border-white text-[16px] font-extrabold outline-offset-2 outline-white focus-visible:outline-2",
          open ? "bg-success-600" : "bg-danger-600",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-1 inline-flex size-9 items-center justify-center rounded-full bg-white",
            open ? "left-1 text-success-600" : "right-1 text-danger-600",
          )}
        >
          <Icon name={open ? "check" : "x"} size={18} stroke={3} />
        </span>
        <span
          className={cn("absolute inset-y-0 flex items-center", open ? "right-3.5" : "left-3.5")}
        >
          {open ? "مفتوح" : "مغلق"}
        </span>
      </button>
    </header>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="تنقل لوحة المحل"
      className="sticky bottom-0 z-5 mt-auto flex h-[calc(72px+env(safe-area-inset-bottom))] w-full items-center border-t border-line bg-white px-2 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(59,15,122,0.08)] lg:hidden"
    >
      {TABS.map(({ href, label, icon, soon }) => {
        const active = isActive(href, pathname);
        const className = cn(
          "focus-ring flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl",
          active ? "text-brand-700" : "text-ink-muted",
          soon && "opacity-60",
        );
        const content = (
          <>
            <span
              className={cn(
                "relative inline-flex h-[30px] w-14 items-center justify-center rounded-full",
                active && "bg-brand-100 text-brand-500",
              )}
            >
              <Icon name={icon} size={22} />
            </span>
            <span
              className={cn("text-[12px] leading-4", active ? "font-extrabold" : "font-semibold")}
            >
              {soon ? `${label} · قريباً` : label}
            </span>
          </>
        );
        return soon ? (
          <span key={href} aria-disabled="true" className={className}>
            {content}
          </span>
        ) : (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={className}
          >
            {content}
          </Link>
        );
      })}
    </nav>
  );
}

function Sidebar({ store, pathname }: { store: StoreSettings; pathname: string }) {
  const { toggle, pending } = useOpenSwitch();
  const open = store.openState === "OPEN";
  const now = useNow();
  return (
    <aside
      aria-label="قائمة لوحة المحل"
      className="sticky top-0 flex h-dvh w-[272px] shrink-0 flex-col gap-[22px] overflow-auto border-l border-line bg-white px-4 py-5 max-lg:hidden"
    >
      <div className="flex items-center gap-2.5 px-1.5">
        <Image src="/logo.jpg" alt="" width={44} height={44} className="rounded-[12px]" />
        <strong className="text-[20px] font-extrabold">وفرلي</strong>
        <span className="inline-flex h-6 items-center rounded-full bg-accent-500 px-[9px] text-[12px] font-extrabold">
          لوحة المحل
        </span>
      </div>
      <div className="flex flex-col gap-3 rounded-[18px] bg-brand-700 p-3.5 text-white">
        <div className="flex items-center gap-2.5">
          <StoreAvatar store={store} />
          <span className="flex min-w-0 flex-col">
            <strong className="truncate text-[16px] leading-6 font-extrabold">{store.name}</strong>
            <span className="text-[12px] leading-[18px] text-line">{openHint(store, now)}</span>
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={open}
          aria-label="حالة المحل"
          aria-busy={pending || undefined}
          onClick={() => toggle(store)}
          className={cn(
            "flex h-11 items-center justify-between rounded-full border-2 border-white ps-1.5 pe-4 text-[16px] font-extrabold outline-offset-2 outline-white focus-visible:outline-2",
            open ? "bg-success-600" : "bg-danger-600",
          )}
        >
          <span className="inline-flex items-center gap-2">
            <span
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-full bg-white",
                open ? "text-success-600" : "text-danger-600",
              )}
            >
              <Icon name={open ? "check" : "x"} size={18} stroke={3} />
            </span>
            {open ? "مفتوح" : "مغلق"}
          </span>
          <span className="text-[12px] font-bold">اضغط للتغيير</span>
        </button>
      </div>
      <nav aria-label="أقسام اللوحة" className="flex flex-col gap-1">
        {TABS.map(({ href, label, icon, soon }) => {
          const active = isActive(href, pathname);
          const className = cn(
            "focus-ring flex min-h-12 items-center gap-3 rounded-[14px] px-3.5 text-[16px]",
            active
              ? "bg-brand-100 font-extrabold text-brand-700"
              : "font-bold text-ink-soft hover:bg-brand-50",
          );
          if (soon) {
            return (
              <span key={href} aria-disabled="true" className={cn(className, "opacity-60")}>
                <Icon name={icon} size={22} />
                {label}
                <span className="ms-auto text-[12px]">قريباً</span>
              </span>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={className}
            >
              <Icon name={icon === "cog" ? "store" : icon} size={22} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

/**
 * Around every page of the panel. On a phone the four tabs show the purple bar
 * and the tab bar; deeper pages bring their own white header instead.
 */
export function StoreShell({
  initialStore,
  children,
}: {
  initialStore: StoreSettings;
  children: ReactNode;
}) {
  const store = useStoreSettings(initialStore);
  const pathname = usePathname();
  const isTab = TABS.some(({ href }) => href === pathname);
  return (
    <div className="flex min-h-dvh w-full flex-1">
      <Sidebar store={store} pathname={pathname} />
      <div className="flex min-w-0 flex-1 flex-col">
        {isTab ? <TopBar store={store} /> : null}
        {children}
        {isTab ? <BottomNav pathname={pathname} /> : null}
      </div>
    </div>
  );
}
