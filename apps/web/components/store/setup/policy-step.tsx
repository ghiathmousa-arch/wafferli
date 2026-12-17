"use client";

import {
  loyaltySchema,
  PAYMENT_METHODS,
  updateStoreSchema,
  type LoyaltyInput,
  type LoyaltySettings,
  type PaymentMethod,
  type UpdateStoreInput,
} from "@wafferli/shared";
import { cn } from "cn";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FieldError } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { useToast } from "@/components/panel/toast";
import { api } from "@/lib/api/client";
import { ApiRequestError, errorMessage, isCode } from "@/lib/api/errors";
import { useSaveStore, useStoreSettings, type StoreSettings } from "@/lib/store/queries";
import { firstErrors, focusFirstError } from "../form-errors";
import { SetupCard, SetupFrame, setupStep } from "./frame";
import { LoyaltyCard, NEW_LOYALTY } from "./loyalty-card";

const SUGGESTIONS = [
  "لا إرجاع للأكل",
  "استبدال خلال 3 أيام",
  "استبدال إذا في غلط بالطلب",
  "ما في إرجاع بعد الاستعمال",
];

const PAYMENT_ROWS: { value: PaymentMethod; label: string; text?: string }[] = [
  { value: "CASH", label: "كاش عند الاستلام", text: "الطريقة الأساسية بوفرلي" },
  { value: "SYRIATEL_CASH", label: "سيريتل كاش" },
  { value: "MTN_CASH", label: "إم تي إن كاش" },
  { value: "SHAM_CASH", label: "شام كاش" },
];

const isPaymentMethod = (value: string): value is PaymentMethod =>
  (PAYMENT_METHODS as readonly string[]).includes(value);

/**
 * A switched-off program keeps its numbers, but a half-typed one is not worth
 * an error on fields the owner cannot see.
 */
function loyaltyToSave(loyalty: LoyaltySettings): LoyaltyInput {
  if (loyalty.active) return loyalty;
  const { percent, maxDiscount } = loyalty;
  return {
    ...loyalty,
    percent: percent !== null && percent >= 1 && percent <= 99 ? percent : null,
    maxDiscount: maxDiscount !== null && maxDiscount >= 1 ? maxDiscount : null,
  };
}

export function PolicyStep({
  initialStore,
  initialLoyalty,
}: {
  initialStore: StoreSettings;
  /** null when the store never saved a program. */
  initialLoyalty: LoyaltySettings | null;
}) {
  const store = useStoreSettings(initialStore);
  const [policy, setPolicy] = useState(store.policyText ?? "");
  const [payments, setPayments] = useState<PaymentMethod[]>(() =>
    store.acceptedPayments.filter(isPaymentMethod),
  );
  const [loyalty, setLoyalty] = useState<LoyaltySettings>(initialLoyalty ?? NEW_LOYALTY);
  const [error, setError] = useState<string | undefined>();
  const [loyaltyErrors, setLoyaltyErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const toast = useToast();
  const savePolicy = useSaveStore<UpdateStoreInput>("/store/settings", "PATCH");
  const send = useSaveStore<undefined>("/store/submit", "POST");
  const saveLoyalty = useMutation({
    mutationFn: (body: LoyaltyInput) =>
      api<LoyaltySettings>("/store/loyalty", { method: "PUT", body }),
  });

  const write = (text: string) => {
    setPolicy(text);
    setError(undefined);
  };
  const toggle = (value: PaymentMethod) =>
    setPayments((current) =>
      current.includes(value) ? current.filter((other) => other !== value) : [...current, value],
    );
  const changeLoyalty = (next: LoyaltySettings) => {
    setLoyalty(next);
    setLoyaltyErrors({});
  };

  async function submit() {
    const input = updateStoreSchema.safeParse({
      policyText: policy,
      acceptedPayments: ["CASH", ...payments],
    });
    // Nothing to save for a program that was never switched on.
    const program =
      loyalty.active || initialLoyalty ? loyaltySchema.safeParse(loyaltyToSave(loyalty)) : null;
    setError(input.success ? undefined : firstErrors(input.error).policyText);
    setLoyaltyErrors(program && !program.success ? firstErrors(program.error) : {});
    if (!input.success || (program && !program.success)) return focusFirstError(form.current);

    setBusy(true);
    setProblem(null);
    try {
      const { policyText, acceptedPayments } = input.data;
      await savePolicy.mutateAsync({ policyText, acceptedPayments });
      if (program) await saveLoyalty.mutateAsync(program.data);
      await send.mutateAsync(undefined);
      window.location.replace("/store/setup/sent");
    } catch (reason) {
      setBusy(false);
      if (reason instanceof ApiRequestError && isCode(reason, "SETUP_INCOMPLETE")) {
        const { missingSteps } = reason.details;
        const missing: unknown[] = Array.isArray(missingSteps) ? missingSteps : [];
        const step = missing.includes("HOURS") ? 1 : missing.includes("DELIVERY_ZONES") ? 2 : null;
        if (step) {
          toast.failed(reason);
          return router.push(setupStep(step));
        }
      }
      setProblem(errorMessage(reason));
    }
  }

  return (
    <SetupFrame
      store={store}
      step={3}
      formRef={form}
      busy={busy}
      problem={problem}
      onSubmit={() => void submit()}
    >
      <SetupCard
        title="سياسة الاستبدال والإرجاع"
        text="بتبيّن للزبون بصفحة محلك وقبل ما يأكّد الطلب."
        className="gap-2.5"
      >
        <textarea
          rows={3}
          aria-label="سياسة الاستبدال والإرجاع"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "policy-error" : undefined}
          placeholder="اكتب سياستك بكلمتين"
          value={policy}
          onChange={(event) => write(event.target.value)}
          className={cn(
            "min-h-24 w-full resize-none rounded-[16px] border-[1.5px] bg-white px-3.5 py-3 text-[16px] leading-[26px] outline-none placeholder:text-ink-subtle focus:border-brand-500 focus:ring-1 focus:ring-brand-500",
            error ? "border-danger-600" : "border-line-strong",
          )}
        />
        {error ? <FieldError id="policy-error">{error}</FieldError> : null}
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => write(`${policy.trim() ? `${policy.trim()} ` : ""}${text}.`)}
              className="focus-ring inline-flex min-h-11 items-center gap-1 rounded-full bg-brand-100 px-3 text-[13px] font-bold text-brand-700"
            >
              <Icon name="plus" size={14} stroke={2.6} />
              {text}
            </button>
          ))}
        </div>
      </SetupCard>
      <SetupCard
        title="طرق الدفع اللي بتقبلها"
        text="معلومة للزبون بس. الدفع بيصير بينك وبينه برّا التطبيق."
        className="gap-1.5"
      >
        <ul className="mt-1">
          {PAYMENT_ROWS.map(({ value, label, text }) => {
            const always = value === "CASH";
            const on = always || payments.includes(value);
            return (
              <li key={value} className="border-t border-line">
                <label className="focus-ring-within relative flex min-h-[52px] items-center gap-2.5 rounded-lg">
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    aria-disabled={always || undefined}
                    onChange={() => {
                      if (!always) toggle(value);
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex size-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 text-white",
                      on ? "border-brand-500 bg-brand-500" : "border-line-strong bg-white",
                    )}
                  >
                    {on ? <Icon name="check" size={14} stroke={3} /> : null}
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="text-[15px] font-bold">{label}</span>
                    {text ? (
                      <span className="text-[12px] font-semibold text-ink-soft">{text}</span>
                    ) : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </SetupCard>
      <LoyaltyCard value={loyalty} onChange={changeLoyalty} errors={loyaltyErrors} />
    </SetupFrame>
  );
}
