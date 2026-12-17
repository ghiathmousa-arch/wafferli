"use client";

import { cn } from "cn";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/panel/icon";
import { ButtonLink } from "@/components/ui/button";
import { useSummary, type AdminSummary } from "@/lib/admin/queries";
import { count, formatDuration } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cardClass, Loaded, TableBones } from "./parts";
import { AdminPage } from "./shell";

function Task({
  icon,
  tone,
  title,
  text,
  since,
  action,
}: {
  icon: IconName;
  tone: string;
  title: string;
  text: string;
  since: string;
  action: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2 border-t border-[#f1edf8] px-1 py-3 md:grid-cols-[40px_minmax(0,1fr)_150px_auto]">
      <span className={cn("inline-flex size-10 items-center justify-center rounded-[12px]", tone)}>
        <Icon name={icon} stroke={2.2} />
      </span>
      <div className="flex min-w-0 flex-col">
        <strong className="text-[14px] leading-[22px] font-extrabold">{title}</strong>
        <span className="text-[13px] leading-5 font-semibold text-ink-soft">{text}</span>
      </div>
      <span className="col-start-2 text-[13px] font-bold text-ink-soft md:col-start-auto">
        {since}
      </span>
      <div className="col-start-2 md:col-start-auto">{action}</div>
    </li>
  );
}

function storesTask({ applications }: AdminSummary, now: number) {
  const [first, second] = applications.first;
  if (!first) return null;
  const others = applications.count - 1;
  return (
    <Task
      key="stores"
      icon="store"
      tone="bg-brand-100 text-brand-500"
      title={`${first.name} بانتظار الموافقة`}
      text={[
        first.category,
        first.area,
        others === 1 && second ? `ومعه ${second.name}` : null,
        others > 1 ? `ومعه ${count(others, "store")}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      since={`سجّل من ${formatDuration(now - Date.parse(first.submittedAt))}`}
      action={
        <ButtonLink size="admin" href="/admin/invites/pending">
          راجع الطلبات
        </ButtonLink>
      }
    />
  );
}

function offersTask({ offers }: AdminSummary, now: number) {
  const total = offers.new + offers.edits;
  if (total === 0 || !offers.oldest) return null;
  const onlyEdits = offers.new === 0;
  return (
    <Task
      key="offers"
      icon="tag"
      tone="bg-warning-100 text-warning-800"
      title={`${count(total, "offer")} بانتظار المراجعة`}
      text={[
        `من ${count(offers.stores, "store")}`,
        onlyEdits ? "كلهم تعديلات" : offers.edits > 0 ? `منهم تعديلات: ${offers.edits}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      since={`أقدمها من ${formatDuration(now - Date.parse(offers.oldest))}`}
      action={
        <ButtonLink size="admin" href={onlyEdits ? "/admin/offers?type=edit" : "/admin/offers"}>
          ابدأ المراجعة
        </ButtonLink>
      }
    />
  );
}

const NUMBERS: { icon: IconName; tone: string; label: string }[] = [
  { icon: "receipt", tone: "bg-brand-100 text-brand-500", label: "طلبات اليوم" },
  { icon: "check", tone: "bg-success-100 text-success-800", label: "وصلت" },
  { icon: "x", tone: "bg-danger-100 text-danger-600", label: "انلغت" },
  { icon: "clock", tone: "bg-accent-100 text-accent-ink", label: "متوسط رد المحل" },
  { icon: "store", tone: "bg-brand-100 text-brand-500", label: "محلات فاتحة هلأ" },
];

/** The numbers of the day have no API until the orders exist. */
const Numbers = () => (
  <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
    {NUMBERS.map(({ icon, tone, label }) => (
      <section key={label} className={cn(cardClass, "flex min-w-0 flex-col gap-1.5 px-4 py-3.5")}>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex size-[30px] items-center justify-center rounded-[10px]",
              tone,
            )}
          >
            <Icon name={icon} size={17} stroke={2.2} />
          </span>
          <h2 className="text-[13px] font-bold text-ink-soft">{label}</h2>
        </div>
        <strong className="text-[28px] leading-9 font-extrabold text-ink-muted">—</strong>
        <span className="text-[12px] leading-[18px] font-bold text-ink-soft">قريباً</span>
      </section>
    ))}
  </div>
);

const SoonPanel = ({ title, icon }: { title: string; icon: IconName }) => (
  <section className={cn(cardClass, "px-[18px] py-4")}>
    <h2 className="mb-3 text-[16px] leading-6 font-extrabold">{title}</h2>
    <div className="flex flex-col items-center gap-2 border-t border-[#f1edf8] py-10 text-[14px] font-bold text-ink-soft">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-100 text-brand-500">
        <Icon name={icon} size={24} />
      </span>
      قريباً
    </div>
  </section>
);

/** What waits for a decision is real. The rest comes with the orders. */
export function AdminHome() {
  const query = useSummary();
  const now = useNow();
  return (
    <AdminPage title="الرئيسية">
      <Numbers />
      <Loaded query={query} bones={<TableBones rows={2} />}>
        {(summary) => {
          const tasks = [storesTask(summary, now), offersTask(summary, now)].filter(Boolean);
          return (
            <section
              className={cn(
                cardClass,
                "border-[1.5px] px-[18px] py-4",
                tasks.length > 0 ? "border-[#fbd3cf]" : "border-transparent",
              )}
            >
              <div className="mb-3 flex items-center gap-2.5">
                <h2 className="flex flex-1 items-center gap-2 text-[16px] leading-6 font-extrabold">
                  <span
                    className={cn(
                      "size-2.5 rounded-full",
                      tasks.length > 0
                        ? "bg-danger-600 shadow-[0_0_0_4px_var(--color-danger-100)]"
                        : "bg-success-600 shadow-[0_0_0_4px_var(--color-success-100)]",
                    )}
                  />
                  بدها انتباهك
                </h2>
                {tasks.length > 0 ? (
                  <span className="inline-flex h-[22px] items-center rounded-[8px] bg-danger-100 px-2 text-[12px] font-extrabold text-danger-600">
                    {count(tasks.length, "item")}
                  </span>
                ) : null}
              </div>
              {tasks.length > 0 ? (
                <ul>{tasks}</ul>
              ) : (
                <p className="border-t border-[#f1edf8] px-1 pt-4 pb-1 text-[14px] font-semibold text-ink-soft">
                  ما في شي بانتظارك هلأ.
                </p>
              )}
            </section>
          );
        }}
      </Loaded>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <SoonPanel title="آخر الطلبات" icon="receipt" />
        <SoonPanel title="تنبيهات النظام" icon="alert" />
      </div>
    </AdminPage>
  );
}
