"use client";

import { hoursSchema, type HoursInput } from "@wafferli/shared";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Toggle } from "@/components/panel/controls";
import { FieldError } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/errors";
import { formatTime, WEEK_ORDER } from "@/lib/format";
import { useSaveStore, useStoreSettings, type StoreSettings } from "@/lib/store/queries";
import { focusFirstError } from "../form-errors";
import { SetupCard, SetupFrame, setupStep } from "./frame";
import { InstallCard } from "./install-card";

type Day = HoursInput["days"][number];

/** Index = weekday, worded as in DashSetup1. */
const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const dayName = (weekday: number) => DAY_NAMES[weekday % 7] ?? "";
const THURSDAY = 4;
const FRIDAY = 5;

/** The whole week from Saturday, with the design's usual hours for a new store. */
export const startingDays = (saved: readonly Day[]): Day[] =>
  WEEK_ORDER.map(
    (weekday) =>
      saved.find((day) => day.weekday === weekday) ?? {
        weekday,
        opensAt: "10:00",
        closesAt: weekday === THURSDAY ? "00:00" : "23:00",
        isClosed: weekday === FRIDAY,
      },
  );

/** Says out loud what a closing time at or before the opening time means. */
export function nightHint({ weekday, opensAt, closesAt }: Day): string | null {
  if (!opensAt || !closesAt || closesAt > opensAt) return null;
  if (closesAt === opensAt) return "فاتح 24 ساعة";
  return `بيسكّر بعد نص الليل، يعني ${dayName(weekday + 1)} الساعة ${formatTime(closesAt)}`;
}

function TimeInput({
  label,
  day,
  value,
  invalid,
  onChange,
}: {
  label: string;
  day: string;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[12px] leading-[18px] font-bold text-ink-soft">{label}</span>
      <input
        type="time"
        aria-label={`${label} يوم ${day}`}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "h-11 w-full rounded-[12px] border-[1.5px] bg-white px-2 text-[14px] font-bold outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500",
          invalid ? "border-danger-600" : "border-line-strong",
        )}
      />
    </label>
  );
}

export function HoursStep({ initialStore }: { initialStore: StoreSettings }) {
  const store = useStoreSettings(initialStore);
  const [days, setDays] = useState(() => startingDays(store.hours));
  const [checked, setChecked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const save = useSaveStore<HoursInput>("/store/hours", "PUT");

  const set = (weekday: number, changes: Partial<Day>) =>
    setDays(days.map((day) => (day.weekday === weekday ? { ...day, ...changes } : day)));
  function copySaturday() {
    const [saturday] = days;
    if (!saturday) return;
    const { opensAt, closesAt } = saturday;
    setDays(days.map((day) => (day.isClosed ? day : { ...day, opensAt, closesAt })));
  }

  function submit() {
    setChecked(true);
    // A closed day keeps its times for later, so they only have to exist.
    const week = days.map((day) =>
      day.isClosed
        ? { ...day, opensAt: day.opensAt || "10:00", closesAt: day.closesAt || "23:00" }
        : day,
    );
    const input = hoursSchema.safeParse({ days: week });
    if (!input.success) return focusFirstError(form.current);
    save.mutate(input.data, { onSuccess: () => router.push(setupStep(2)) });
  }

  return (
    <SetupFrame
      store={store}
      step={1}
      formRef={form}
      busy={save.isPending || save.isSuccess}
      problem={save.error ? errorMessage(save.error) : null}
      onSubmit={submit}
    >
      <InstallCard />
      <SetupCard
        title="أوقات الدوام"
        text="وقت الإغلاق عروضك بتضل ظاهرة، بس الطلب بيتوقف."
        className="gap-1.5"
      >
        <Button
          variant="secondary"
          size="sm"
          className="mt-1.5 mb-1 gap-1.5 self-start text-[14px]"
          onClick={copySaturday}
        >
          <Icon name="check" size={16} stroke={2.4} />
          نفس أوقات السبت لكل الأيام
        </Button>
        <ul>
          {days.map((day) => {
            const name = dayName(day.weekday);
            const open = !day.isClosed;
            const missing = checked && open && (!day.opensAt || !day.closesAt);
            const hint = nightHint(day);
            return (
              <li key={day.weekday} className="flex flex-col gap-2.5 border-b border-line py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[15px] leading-[23px] font-extrabold">{name}</span>
                  <span className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        "text-[13px] font-bold",
                        open ? "text-success-800" : "text-danger-600",
                      )}
                    >
                      {open ? "فاتح" : "مسكّر"}
                    </span>
                    <Toggle
                      checked={open}
                      label={`دوام يوم ${name}`}
                      onChange={(on) => set(day.weekday, { isClosed: !on })}
                    />
                  </span>
                </div>
                {open ? (
                  <>
                    <div className="flex items-center gap-2">
                      <TimeInput
                        label="بيفتح"
                        day={name}
                        value={day.opensAt}
                        invalid={missing && !day.opensAt}
                        onChange={(opensAt) => set(day.weekday, { opensAt })}
                      />
                      <span aria-hidden="true" className="mt-5 font-extrabold text-ink-muted">
                        –
                      </span>
                      <TimeInput
                        label="بيسكّر"
                        day={name}
                        value={day.closesAt}
                        invalid={missing && !day.closesAt}
                        onChange={(closesAt) => set(day.weekday, { closesAt })}
                      />
                    </div>
                    {missing ? (
                      <FieldError>اكتب وقت الفتح ووقت الإغلاق</FieldError>
                    ) : hint ? (
                      <p className="text-[12px] leading-[18px] font-semibold text-ink-soft">
                        {hint}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
        {checked && days.every(({ isClosed }) => isClosed) ? (
          <FieldError>لازم يكون في يوم دوام على الأقل</FieldError>
        ) : null}
      </SetupCard>
    </SetupFrame>
  );
}
