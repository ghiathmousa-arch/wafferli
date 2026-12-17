"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import type { AuthUser } from "@wafferli/shared";
import { cn } from "cn";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Modal } from "@/components/panel/dialog";
import { Icon, type IconName } from "@/components/panel/icon";
import { useToast } from "@/components/panel/toast";
import { signOut } from "@/components/panel/use-login";
import { Button } from "@/components/ui/button";
import { useSummary } from "@/lib/admin/queries";
import { api } from "@/lib/api/client";

interface Section {
  icon: IconName;
  label: string;
  href: string;
}
const SECTIONS: Section[] = [
  { icon: "home", label: "الرئيسية", href: "/admin" },
  { icon: "receipt", label: "الطلبات المباشرة", href: "/admin/orders" },
  { icon: "store", label: "المحلات", href: "/admin/stores" },
  { icon: "link", label: "الدعوات والانضمام", href: "/admin/invites" },
  { icon: "tag", label: "مراجعة العروض", href: "/admin/offers" },
  { icon: "users", label: "الزبائن", href: "/admin/customers" },
  { icon: "alert", label: "الشكاوى", href: "/admin/complaints" },
  { icon: "grid", label: "المحتوى", href: "/admin/content" },
  { icon: "chart", label: "الإحصائيات", href: "/admin/stats" },
  { icon: "cog", label: "الإعدادات", href: "/admin/settings" },
  { icon: "list", label: "السجلات", href: "/admin/logs" },
];

const isCurrent = (href: string, pathname: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

function Badge({ value, tone }: { value: number; tone: "red" | "orange" }) {
  if (value === 0) return null;
  return (
    <span
      className={cn(
        "ms-auto inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-[7px] text-[12px] font-extrabold",
        tone === "red" ? "bg-danger-600 text-white" : "bg-accent-500 text-ink",
      )}
    >
      <span className="sr-only">بانتظارك: </span>
      {value}
    </span>
  );
}

function SystemStatus() {
  const { isSuccess, isError } = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => api<{ status: string }>("/health", { signal }),
    refetchInterval: 120_000,
  });
  if (!isSuccess && !isError) return null;
  return (
    <p className="mt-auto flex items-center gap-2 rounded-[12px] bg-white/8 px-3 py-2.5 text-[12px] font-bold text-line">
      <span className={cn("size-2 rounded-full", isSuccess ? "bg-[#4ade80]" : "bg-danger-600")} />
      {isSuccess ? "كل الأنظمة شغّالة" : "في مشكلة بالاتصال بالنظام"}
    </p>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data } = useSummary();
  const badges: Record<string, ReactNode> = {
    "/admin/invites": <Badge value={data?.applications.count ?? 0} tone="red" />,
    "/admin/offers": <Badge value={data ? data.offers.new + data.offers.edits : 0} tone="orange" />,
  };
  return (
    <>
      <div className="flex items-center gap-2.5 px-1.5">
        <Image
          src="/logo.jpg"
          alt=""
          width={80}
          height={80}
          className="size-10 rounded-[11px]"
          priority
        />
        <div className="flex flex-col">
          <strong className="text-[17px] leading-6 font-extrabold text-white">وفرلي</strong>
          <span className="text-[11px] font-bold text-[#cfc6e6]">لوحة الإدارة</span>
        </div>
      </div>
      <nav aria-label="أقسام الإدارة" className="flex flex-col gap-0.5">
        {SECTIONS.map(({ icon, label, href }) => {
          const base =
            "relative flex min-h-[42px] items-center gap-3 rounded-[12px] px-3 text-[14px]";
          const current = isCurrent(href, pathname);
          return (
            <Link
              key={label}
              href={href}
              aria-current={current ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                base,
                "outline-accent-500 transition-colors focus-visible:outline-2",
                current
                  ? "bg-white/12 font-extrabold text-white"
                  : "font-semibold text-[#d9d1ea] hover:bg-white/6",
              )}
            >
              {current ? (
                <span className="absolute top-[9px] -right-3 h-6 w-1 rounded-l-[4px] bg-accent-500" />
              ) : null}
              <Icon name={icon} />
              {label}
              {badges[href]}
            </Link>
          );
        })}
      </nav>
      <SystemStatus />
    </>
  );
}

interface Frame {
  user: AuthUser;
  openMenu: () => void;
  askLogout: () => void;
}
const FrameContext = createContext<Frame | null>(null);

function LogoutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function leave() {
    setBusy(true);
    try {
      await signOut();
      window.location.replace("/admin/login");
    } catch (error) {
      toast.failed(error);
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="بدك تطلع من اللوحة؟"
      className="max-w-[420px]"
      footer={
        <>
          <Button variant="danger" size="admin-lg" loading={busy} onClick={leave}>
            تسجيل الخروج
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            خليني
          </Button>
        </>
      }
    >
      <p className="text-[14px] leading-6 font-semibold text-ink-soft">
        بتحتاج الرقم وكلمة السر لترجع تفوت.
      </p>
    </Modal>
  );
}

/** The frame of every admin page. Below 1024px the sidebar becomes a drawer. */
export function AdminShell({ user, children }: { user: AuthUser; children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [leaving, setLeaving] = useState(false);
  return (
    <FrameContext
      value={{ user, openMenu: () => setMenu(true), askLogout: () => setLeaving(true) }}
    >
      <div className="flex h-dvh w-full overflow-hidden bg-brand-50 text-ink">
        <aside
          aria-label="قائمة الإدارة"
          className="hidden w-[248px] shrink-0 flex-col gap-[18px] overflow-y-auto bg-night px-3 py-[18px] lg:flex"
        >
          <SidebarContent />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
      <Dialog.Root open={menu} onOpenChange={setMenu}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-[rgba(30,10,69,0.55)] lg:hidden" />
          <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-[272px] flex-col gap-[18px] overflow-y-auto bg-night px-3 py-[18px] leading-[normal] outline-none lg:hidden">
            <Dialog.Title className="sr-only">قائمة الإدارة</Dialog.Title>
            <SidebarContent onNavigate={() => setMenu(false)} />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <LogoutModal open={leaving} onClose={() => setLeaving(false)} />
    </FrameContext>
  );
}

/** Finds stores. The "/" key jumps here, as the design shows. */
function GlobalSearch() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest(
        "input, textarea, select, [role=dialog]",
      );
      if (event.key !== "/" || event.ctrlKey || event.metaKey || typing) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <form
      role="search"
      className="focus-ring-within ms-auto hidden h-[42px] w-[420px] min-w-0 shrink items-center gap-2 rounded-[12px] border border-line bg-brand-50 px-3 text-ink-soft md:flex"
      onSubmit={(event) => {
        event.preventDefault();
        const q = input.current?.value.trim();
        router.push(q ? `/admin/stores?${new URLSearchParams({ q })}` : "/admin/stores");
      }}
    >
      <Icon name="search" size={18} stroke={2.2} />
      <input
        ref={input}
        aria-label="دوّر على محل"
        placeholder="دوّر على محل"
        className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-subtle"
      />
      <kbd className="rounded-[6px] border border-[#d9d1ea] px-1.5 py-px text-[11px] font-bold text-ink-muted">
        /
      </kbd>
    </form>
  );
}

/** The bar on top, with the title of the page, and the page itself. */
export function AdminPage({
  title,
  crumb,
  children,
  className,
}: {
  title: string;
  /** The page above this one, and what this one is about. */
  crumb?: { href: string; label: string; current: string };
  children: ReactNode;
  className?: string;
}) {
  const frame = use(FrameContext);
  if (!frame) throw new Error("AdminPage needs an AdminShell");
  const { user, openMenu, askLogout } = frame;
  return (
    <>
      <header className="flex h-[69px] shrink-0 items-center gap-3 border-b border-line bg-white px-4 md:gap-5 lg:px-6">
        <button
          type="button"
          aria-label="القائمة"
          onClick={openMenu}
          className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-brand-50 text-ink-soft lg:hidden"
        >
          <Icon name="list" />
        </button>
        <div className="flex min-w-0 flex-col">
          {crumb ? (
            <nav aria-label="مكانك" className="flex gap-1.5 text-[12px] leading-[18px] font-bold">
              <Link href={crumb.href} className="focus-ring rounded text-brand-500 hover:underline">
                {crumb.label}
              </Link>
              <span aria-hidden="true">‹</span>
              <span className="truncate text-ink-soft">{crumb.current}</span>
            </nav>
          ) : null}
          <h1 className="truncate text-[20px] leading-[30px] font-extrabold">{title}</h1>
        </div>
        <GlobalSearch />
        <div className="ms-auto flex shrink-0 items-center gap-2.5 md:ms-0">
          <span
            aria-hidden="true"
            className="inline-flex size-9 items-center justify-center rounded-full bg-accent-500 text-[15px] font-extrabold"
          >
            {user.firstName.charAt(0)}
          </span>
          <div className="hidden flex-col sm:flex">
            <strong className="text-[14px] leading-5 font-extrabold">{user.firstName}</strong>
            <span className="text-[12px] font-semibold text-ink-soft">مدير رئيسي</span>
          </div>
          <button
            type="button"
            aria-label="تسجيل الخروج"
            title="تسجيل الخروج"
            onClick={askLogout}
            className="focus-ring relative inline-flex size-10 items-center justify-center rounded-[12px] bg-brand-50 text-ink-soft before:absolute before:-inset-0.5 hover:bg-brand-100"
          >
            <Icon name="logout" size={19} stroke={2.2} />
          </button>
        </div>
      </header>
      <main
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-4 pt-5 pb-8 lg:px-6",
          className,
        )}
      >
        {children}
      </main>
    </>
  );
}
