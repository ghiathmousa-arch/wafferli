"use client";

import { LOYALTY_EVERY_N, type LoyaltySettings } from "@wafferli/shared";
import { cn } from "cn";
import { useId } from "react";
import { Toggle } from "@/components/panel/controls";
import { Field, NumberInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { MoneyInput } from "@/components/panel/money-input";
import { formatMoney } from "@/lib/format";
import { SetupCard } from "./frame";

type Loyalty = LoyaltySettings;
const { min: MIN_ORDERS, max: MAX_ORDERS } = LOYALTY_EVERY_N;

/** What a store starts from before it saved a program of its own. */
export const NEW_LOYALTY: Loyalty = {
  active: false,
  everyN: 3,
  rewardType: "PERCENT",
  percent: 20,
  maxDiscount: 150,
};

const REWARDS = [
  { value: "PERCENT", label: "خصم %" },
  { value: "FREE_DELIVERY", label: "توصيل مجاني" },
] as const;

/** What a customer sees one order before the reward. */
export function LoyaltyPreview({ everyN, rewardType, percent, maxDiscount }: Loyalty) {
  const isPercent = rewardType === "PERCENT";
  const cap = isPercent && maxDiscount ? `الخصم لحد ${formatMoney(maxDiscount)}. ` : "";
  return (
    <div className="flex flex-col gap-3 rounded-[20px] bg-brand-500 p-4 text-white">
      <span className="text-[16px] leading-6 font-extrabold">
        باقي طلب واحد على {isPercent ? `خصم ${percent ?? 0}%` : "توصيل مجاني"}
      </span>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-1.5">
        {Array.from({ length: everyN }, (_, index) => {
          const last = index === everyN - 1;
          return (
            <span
              key={index}
              className={cn(
                "inline-flex size-[34px] shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold",
                last ? "border-2 border-dashed border-white" : "bg-white text-brand-500",
              )}
            >
              {last ? (isPercent ? `${percent ?? 0}%` : "مجاني") : "✓"}
            </span>
          );
        })}
      </div>
      <span className="text-[12px] leading-[18px] font-semibold text-brand-100">
        {cap}بتنحسب الطلبات اللي استلمها الزبون بس.
      </span>
    </div>
  );
}

export function LoyaltyCard({
  value,
  onChange,
  errors = {},
}: {
  value: Loyalty;
  onChange: (value: Loyalty) => void;
  errors?: Partial<Record<"percent" | "maxDiscount", string>>;
}) {
  const name = useId();
  const set = (changes: Partial<Loyalty>) => onChange({ ...value, ...changes });
  const { active, everyN, rewardType, percent, maxDiscount } = value;
  const stepButton =
    "focus-ring inline-flex size-11 items-center justify-center rounded-[12px] bg-white text-brand-500 disabled:opacity-45";

  return (
    <SetupCard
      title="مكافأة الزبون الدائم"
      optional
      text="بتشجّع الزبون يرجع يطلب منك."
      aside={
        <Toggle
          label="مكافأة الزبون الدائم"
          checked={active}
          onChange={(next) => set({ active: next })}
        />
      }
    >
      {active ? (
        <div className="flex flex-col gap-3.5 border-t border-line pt-1.5">
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-[14px] leading-5 font-bold">كل كم طلب؟</span>
            <div className="flex items-center gap-1.5 rounded-[15px] bg-brand-50 p-[3px]">
              <button
                type="button"
                aria-label="زيد"
                disabled={everyN >= MAX_ORDERS}
                onClick={() => set({ everyN: everyN + 1 })}
                className={stepButton}
              >
                <Icon name="plus" size={18} stroke={2.4} />
              </button>
              <span aria-live="polite" className="min-w-7 text-center text-[18px] font-extrabold">
                {everyN}
              </span>
              <button
                type="button"
                aria-label="نقّص"
                disabled={everyN <= MIN_ORDERS}
                onClick={() => set({ everyN: everyN - 1 })}
                className={stepButton}
              >
                <Icon name="minus" size={18} stroke={2.4} />
              </button>
            </div>
          </div>
          <span className="-mt-2.5 text-[12px] leading-[18px] font-semibold text-ink-soft">
            الطلب رقم {everyN} بياخد المكافأة.
          </span>
          <div className="flex flex-col gap-1.5">
            <span className="text-[14px] leading-5 font-bold">نوع المكافأة</span>
            <div
              role="radiogroup"
              aria-label="نوع المكافأة"
              className="flex gap-1 rounded-[16px] bg-brand-50 p-1"
            >
              {REWARDS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    "focus-ring-within relative inline-flex h-11 flex-1 items-center justify-center rounded-[12px] text-[15px] font-extrabold",
                    rewardType === option.value && "bg-brand-500 text-white",
                  )}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={name}
                    checked={rewardType === option.value}
                    onChange={() => set({ rewardType: option.value })}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>
          {rewardType === "PERCENT" ? (
            <>
              <Field label="نسبة الخصم" error={errors.percent}>
                <NumberInput
                  value={percent}
                  // Two digits at most, so never above 99.
                  onValue={(next) =>
                    set({ percent: next === null ? null : Number(String(next).slice(0, 2)) })
                  }
                  unit="%"
                />
              </Field>
              <MoneyInput
                label="أعلى خصم"
                placeholder="بلا حد"
                error={errors.maxDiscount}
                value={maxDiscount}
                onValue={(next) => set({ maxDiscount: next })}
              />
            </>
          ) : null}
          <div aria-live="polite" className="flex flex-col gap-2">
            <span className="text-[13px] leading-5 font-extrabold text-ink-soft">
              الزبون رح يشوف:
            </span>
            <LoyaltyPreview {...value} />
          </div>
        </div>
      ) : null}
    </SetupCard>
  );
}
