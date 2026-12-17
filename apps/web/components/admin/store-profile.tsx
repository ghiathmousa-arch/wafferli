"use client";

import { cn } from "cn";
import type { ReactNode } from "react";
import { Chip } from "@/components/panel/chip";
import { Toggle } from "@/components/panel/controls";
import { Icon } from "@/components/panel/icon";
import { LogoCircle } from "@/components/panel/picture";
import { Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatShift, paymentNames, STORE_STATUS } from "@/lib/admin/labels";
import { useAdminAction, useStore, type StoreProfile } from "@/lib/admin/queries";
import { formatDate, formatMoney, formatPhone, WEEK_ORDER, WEEKDAYS } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cardClass, Loaded, SwitchRow, TableBones, Tabs } from "./parts";
import { AdminPage } from "./shell";
import { OpenNow } from "./stores";

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-2.5 border-t border-[#f1edf8] py-2 text-[14px]">
    <dt className="font-bold">{label}</dt>
    <dd className="text-end font-extrabold">{children}</dd>
  </div>
);
const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={cn(cardClass, "px-[18px] py-4")}>
    <h3 className="mb-3 text-[16px] leading-6 font-extrabold">{title}</h3>
    {children}
  </section>
);

/** They need orders and ratings, which have no API yet. */
const NUMBERS = [
  "طلبات الأسبوع",
  "نسبة القبول",
  "متوسط الرد",
  "التقييم",
  "نسبة الشكاوى",
  "مخالفات 30 يوم",
];

/** Decision of 2026-12-17: offers of a trusted store are published without review. */
function TrustCard({ store }: { store: StoreProfile }) {
  const toast = useToast();
  const save = useAdminAction<boolean>((trusted) => ({
    path: `/admin/stores/${store.id}`,
    method: "PATCH",
    body: { trusted },
  }));
  return (
    <Card title="الثقة والنشر">
      <div className="flex flex-col gap-3">
        <SwitchRow title="محل موثوق" text="عروضه الجديدة وتعديلاته بتننشر بلا مراجعة">
          <Toggle
            small
            tone="green"
            label="محل موثوق"
            checked={store.trusted}
            disabled={save.isPending}
            onChange={(trusted) =>
              save.mutate(trusted, {
                onSuccess: () =>
                  toast.done(
                    trusted ? `${store.name} صار موثوق` : `عروض ${store.name} رجعت للمراجعة`,
                  ),
                onError: toast.failed,
              })
            }
          />
        </SwitchRow>
        <Note>العروض يلي صارت بانتظار المراجعة بتضل بمكانها لحتى تقرر فيها.</Note>
      </div>
    </Card>
  );
}

function Profile({ store }: { store: StoreProfile }) {
  const now = useNow();
  const branch = store.branches[0];
  const owner = store.members[0]?.user;
  const phone = branch?.phone ?? owner?.phone;
  const status = STORE_STATUS[store.status];
  return (
    <>
      <section className={cn(cardClass, "flex flex-wrap items-center gap-4 px-5 py-[18px]")}>
        <LogoCircle
          name={store.name}
          logoUrl={store.logoUrl}
          className="size-[72px] text-[28px] ring-4 ring-brand-100"
        />
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] leading-8 font-extrabold">{store.name}</h2>
            <Chip small tone={status.tone}>
              {status.label}
            </Chip>
            {store.trusted ? (
              <span className="inline-flex h-[22px] items-center rounded-[8px] bg-success-100 px-2 text-[12px] font-extrabold text-success-800">
                موثوق
              </span>
            ) : null}
            <OpenNow openState={store.openState} />
          </div>
          <p className="text-[13px] font-bold text-ink-soft">
            {[
              store.category.name,
              branch ? `${branch.area.name}، ${branch.address}` : null,
              `منضم من ${formatDate(store.createdAt, now)}`,
              owner ? `صاحب المحل: ${owner.firstName}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            {phone ? (
              <>
                {" · "}
                <bdi dir="ltr">{formatPhone(phone)}</bdi>
              </>
            ) : null}
          </p>
        </div>
        <div className="flex gap-4">
          {phone ? (
            <a
              href={`tel:${phone}`}
              className={buttonVariants({ variant: "secondary", size: "admin" })}
            >
              <Icon name="phone" size={16} stroke={2.2} />
              اتصل
            </a>
          ) : null}
          <Button size="admin" disabled title="قريباً">
            <Icon name="refresh" size={16} stroke={2.2} />
            تغيير الحالة · قريباً
          </Button>
        </div>
      </section>
      <Tabs
        label="أقسام ملف المحل"
        current={`/admin/stores/${store.id}`}
        tabs={[
          { label: "نظرة عامة", href: `/admin/stores/${store.id}` },
          { label: `العروض (${store.offerCount})` },
          { label: "الطلبات" },
          { label: "التقييمات" },
          { label: "المخالفات" },
          { label: "الحسابات" },
        ]}
      />
      <dl className="grid shrink-0 grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {NUMBERS.map((label) => (
          <div key={label} className="flex flex-col gap-0.5 px-3.5 py-3">
            <dt className="text-[12px] font-bold text-ink-soft">{label}</dt>
            <dd className="text-[22px] leading-[30px] font-extrabold text-ink-muted">—</dd>
            <dd className="text-[12px] font-bold text-ink-soft">قريباً</dd>
          </div>
        ))}
      </dl>
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card title="ساعات العمل">
          <dl>
            {WEEK_ORDER.map((weekday) => {
              const day = branch?.hours.find((hours) => hours.weekday === weekday);
              return (
                <Line key={weekday} label={WEEKDAYS[weekday] ?? ""}>
                  <span className={cn(day?.isClosed && "text-danger-600")}>
                    {day ? formatShift(day) : "—"}
                  </span>
                </Line>
              );
            })}
          </dl>
        </Card>
        <Card title="التوصيل والمناطق">
          <dl>
            {branch?.deliveryMode === "PICKUP_ONLY" ? (
              <Line label="التوصيل">استلام من المحل بس</Line>
            ) : null}
            {branch?.deliveryMode === "ALL_DAMASCUS" ? (
              <Line label="لكل الشام">{formatMoney(branch.flatDeliveryFee)}</Line>
            ) : null}
            {branch?.zones.map(({ area, fee }) => (
              <Line key={area.id} label={area.name}>
                {formatMoney(fee)}
              </Line>
            ))}
            <Line label="الحد الأدنى للطلب">
              {branch && branch.minOrder > 0 ? formatMoney(branch.minOrder) : "ما في"}
            </Line>
            <Line label="إيقاف التوصيل مؤقتاً">
              {/* Only the store changes it. */}
              <Toggle
                small
                disabled
                checked={branch?.deliveryPaused ?? false}
                label="إيقاف التوصيل مؤقتاً"
                onChange={() => undefined}
              />
            </Line>
          </dl>
        </Card>
        <div className="flex flex-col gap-4">
          <TrustCard store={store} />
          <Card title="برنامج الولاء والسياسة">
            <dl>
              <Line label="برنامج الولاء">
                <span className="font-bold text-ink-soft">قريباً</span>
              </Line>
              <Line label="سياسة الاستبدال">
                <span className="font-bold text-ink-soft">{store.policyText ?? "—"}</span>
              </Line>
              <Line label="طرق الدفع">
                <span className="font-bold text-ink-soft">
                  {paymentNames(store.acceptedPayments)}
                </span>
              </Line>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}

export function StoreProfilePage({ id }: { id: string }) {
  const query = useStore(id);
  return (
    <AdminPage
      title="ملف المحل"
      crumb={{ href: "/admin/stores", label: "المحلات", current: query.data?.name ?? "…" }}
    >
      <Loaded query={query} bones={<TableBones />}>
        {(store) => <Profile store={store} />}
      </Loaded>
    </AdminPage>
  );
}
