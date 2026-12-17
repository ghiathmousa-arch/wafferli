"use client";

import { cn } from "cn";
import Link from "next/link";
import { useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { Button, ButtonLink } from "@/components/ui/button";
import type { StoreSettings } from "@/lib/store/queries";
import { TopBar } from "../shell";

export const setupStep = (step: number) => `/store/setup/${step}`;
const STEPS = ["التثبيت والدوام", "التوصيل", "سياسة المحل"];

function Progress({ step }: { step: number }) {
  return (
    <div className="flex flex-col gap-2.5 rounded-[20px] bg-white px-4 py-3.5">
      <h1 className="text-[13px] leading-5 font-bold text-ink-soft">
        جهّز محلك · الخطوة {step} من {STEPS.length}
      </h1>
      <ol aria-label="خطوات الإعداد" className="flex gap-2">
        {STEPS.map((label, index) => {
          const current = index + 1 === step;
          return (
            <li
              key={label}
              aria-current={current ? "step" : undefined}
              className="flex flex-1 flex-col gap-1.5"
            >
              <span
                className={cn("h-1.5 rounded-full", index < step ? "bg-brand-500" : "bg-line")}
              />
              <span
                className={cn(
                  "text-[12px] leading-[18px]",
                  current ? "font-extrabold text-brand-700" : "font-semibold text-ink-muted",
                )}
              >
                {index + 1}. {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const noChanges = () => () => undefined;
/** False until React listens: what is typed before that is shown, but never saved. */
const useReady = () =>
  useSyncExternalStore(
    noChanges,
    () => true,
    () => false,
  );

/** Around the three steps: the store's bar, the progress and the buttons at the bottom. */
export function SetupFrame({
  store,
  step,
  formRef,
  busy,
  problem,
  onSubmit,
  children,
}: {
  store: StoreSettings;
  step: 1 | 2 | 3;
  formRef: RefObject<HTMLFormElement | null>;
  busy: boolean;
  problem: string | null;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const ready = useReady();
  return (
    <div className="flex min-h-dvh w-full flex-1 flex-col">
      <TopBar store={store} wide />
      <form
        ref={formRef}
        noValidate
        className="flex flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onSubmit();
        }}
      >
        <fieldset disabled={!ready} className="contents">
          <main className="mx-auto flex w-full max-w-[720px] flex-col gap-3.5 p-4 lg:py-6">
            <Progress step={step} />
            {store.reviewNote ? (
              <Note tone="orange">
                <span className="block">الإدارة طلبت تعديل قبل الموافقة: {store.reviewNote}</span>
                <Link
                  href="/store/register?edit"
                  className="focus-ring inline-flex min-h-11 items-center rounded-lg underline"
                >
                  تعديل معلومات المحل
                </Link>
              </Note>
            ) : null}
            {children}
          </main>
          <div className="sticky bottom-0 z-5 mt-auto bg-white px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-bar">
            <div className="mx-auto flex w-full max-w-[688px] flex-col gap-2.5">
              {problem ? <Note tone="danger">{problem}</Note> : null}
              <div className="flex gap-2.5">
                {step > 1 ? (
                  <ButtonLink
                    href={setupStep(step - 1)}
                    variant="secondary"
                    size="lg"
                    className="px-[18px]"
                  >
                    <Icon name="arrow" stroke={2.2} />
                    رجوع
                  </ButtonLink>
                ) : null}
                <Button type="submit" size="lg" loading={busy} className="flex-1">
                  {step === 3 ? (
                    "خلصنا، يلا نبلّش"
                  ) : (
                    <>
                      التالي
                      <Icon name="arrow" stroke={2.2} className="rotate-180" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </fieldset>
      </form>
    </div>
  );
}

export function SetupCard({
  title,
  optional = false,
  text,
  aside,
  children,
  className,
}: {
  title: string;
  optional?: boolean;
  text: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-3 rounded-[20px] bg-white p-4", className)}>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 className="text-[18px] leading-7 font-extrabold">
            {title}
            {optional ? (
              <span className="text-[13px] font-semibold text-ink-muted"> (اختياري)</span>
            ) : null}
          </h2>
          <p className="text-[13px] leading-5 text-ink-soft">{text}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
