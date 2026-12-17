"use client";

import { useQuery } from "@tanstack/react-query";
import {
  deliverySchema,
  moneySchema,
  type DeliveryInput,
  type ListEntry,
  type UpdateStoreInput,
} from "@wafferli/shared";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Checkbox } from "@/components/panel/controls";
import { FieldError } from "@/components/panel/field";
import { Icon, type IconName } from "@/components/panel/icon";
import { MoneyInput } from "@/components/panel/money-input";
import { Bone, Loading } from "@/components/panel/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useSaveStore, useStoreSettings, type StoreSettings } from "@/lib/store/queries";
import { focusFirstError } from "../form-errors";
import { useSetupDraft } from "./draft";
import { SetupCard, SetupFrame, setupStep } from "./frame";

type Mode = DeliveryInput["deliveryMode"];
interface AreaChoice {
  on: boolean;
  fee: number | null;
}

const NOT_CHOSEN: AreaChoice = { on: false, fee: null };

/** Zero is a real answer (free delivery); an empty field is not. */
function feeError(fee: number | null): string | undefined {
  if (fee === null) return "اكتب الأجرة";
  return moneySchema.safeParse(fee).error?.issues[0]?.message;
}

function ModeCard({
  icon,
  title,
  text,
  checked,
  onPick,
  children,
}: {
  icon: IconName;
  title: string;
  text: string;
  checked: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <label
        className={cn(
          "focus-ring-within relative flex min-h-[76px] items-center gap-3 rounded-[18px] border-2 p-3.5",
          checked ? "border-brand-500 bg-brand-50" : "border-line bg-white",
        )}
      >
        <input
          type="radio"
          name="delivery-mode"
          className="sr-only"
          checked={checked}
          onChange={onPick}
        />
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-brand-100 text-brand-500">
          <Icon name={icon} size={22} />
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-[16px] leading-6 font-extrabold">{title}</span>
          <span className="text-[13px] leading-5 font-semibold text-ink-soft">{text}</span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "size-[22px] shrink-0 rounded-full bg-white",
            checked ? "border-[7px] border-brand-500" : "border-2 border-line-strong",
          )}
        />
      </label>
      {checked ? children : null}
    </>
  );
}

export function DeliveryStep({ initialStore }: { initialStore: StoreSettings }) {
  const store = useStoreSettings(initialStore);
  const { draft, update } = useSetupDraft(store.id);
  const [picked, setPicked] = useState<Mode | null>(
    store.deliveryMode === "PICKUP_ONLY" ? null : store.deliveryMode,
  );
  const mode = picked ?? (draft.deliveryChosen ? store.deliveryMode : null);
  const [flatFee, setFlatFee] = useState<number | null>(
    store.deliveryMode === "ALL_DAMASCUS" ? store.flatDeliveryFee : null,
  );
  const [choices, setChoices] = useState<Record<string, AreaChoice>>(() =>
    Object.fromEntries(store.zones.map(({ area, fee }) => [area.id, { on: true, fee }])),
  );
  const [minOrder, setMinOrder] = useState<number | null>(store.minOrder || null);
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();

  const list = useQuery({
    queryKey: ["public", "areas"],
    queryFn: ({ signal }) => api<ListEntry[]>("/public/areas", { signal }),
    staleTime: 5 * 60_000,
  });
  const listed = new Set(list.data?.map(({ id }) => id));
  const areas: { id: string; name: string }[] = [
    ...(list.data ?? []),
    // Switched off by an admin since, but still one of this store's areas.
    ...store.zones.map(({ area }) => area).filter(({ id }) => !listed.has(id)),
  ];
  const chosen = areas.filter(({ id }) => choices[id]?.on);

  const saveDelivery = useSaveStore<DeliveryInput>("/store/zones", "PUT");
  const saveSettings = useSaveStore<UpdateStoreInput>("/store/settings", "PATCH");
  const problem = saveDelivery.error ?? saveSettings.error;

  const minError =
    minOrder === null ? undefined : moneySchema.safeParse(minOrder).error?.issues[0]?.message;
  const modeError =
    mode === null
      ? "اختار كيف بتوصّل طلباتك"
      : mode === "ZONES" && chosen.length === 0
        ? "اختار منطقة وحدة على الأقل"
        : null;

  const setArea = (id: string, changes: Partial<AreaChoice>) =>
    setChoices({ ...choices, [id]: { ...(choices[id] ?? NOT_CHOSEN), ...changes } });

  async function submit() {
    setChecked(true);
    const input = deliverySchema.safeParse({
      deliveryMode: mode,
      flatDeliveryFee: flatFee,
      zones: chosen.map(({ id }) => ({ areaId: id, fee: choices[id]?.fee })),
    });
    if (!input.success || minError) return focusFirstError(form.current);
    try {
      await saveDelivery.mutateAsync(input.data);
      // An emptied field means that there is no minimum any more.
      if ((minOrder ?? 0) !== store.minOrder) {
        await saveSettings.mutateAsync({ minOrder: minOrder ?? 0 });
      }
    } catch {
      return; // shown from the mutations
    }
    setDone(true);
    update({ deliveryChosen: true });
    router.push(setupStep(3));
  }

  return (
    <SetupFrame
      store={store}
      step={2}
      formRef={form}
      busy={saveDelivery.isPending || saveSettings.isPending || done}
      problem={problem ? errorMessage(problem) : null}
      onSubmit={() => void submit()}
    >
      <SetupCard title="كيف بتوصّل طلباتك؟" text="فيك تغيّرها بعدين من الإعدادات.">
        <div
          role="radiogroup"
          aria-label="طريقة التوصيل"
          data-error={checked && modeError ? true : undefined}
          className="flex flex-col gap-2.5"
        >
          <ModeCard
            icon="truck"
            title="بوصّل لكل الشام"
            text="أجرة وحدة لكل المناطق"
            checked={mode === "ALL_DAMASCUS"}
            onPick={() => setPicked("ALL_DAMASCUS")}
          >
            <div className="px-1 pb-1.5">
              <MoneyInput
                label="أجرة التوصيل"
                value={flatFee}
                onValue={setFlatFee}
                error={checked ? feeError(flatFee) : undefined}
              />
            </div>
          </ModeCard>
          <ModeCard
            icon="pin"
            title="بوصّل لمناطق محددة"
            text="كل منطقة بأجرتها"
            checked={mode === "ZONES"}
            onPick={() => setPicked("ZONES")}
          >
            <div className="px-1">
              <div className="flex justify-between pb-1.5 text-[13px] leading-5 font-bold text-ink-soft">
                <span>المنطقة</span>
                <span className="w-[150px]">أجرة التوصيل</span>
              </div>
              {list.isPending ? (
                <Loading className="flex flex-col gap-3">
                  {[0, 1, 2, 3].map((row) => (
                    <Bone key={row} className="h-11" />
                  ))}
                </Loading>
              ) : null}
              {list.isError ? (
                <div className="flex flex-col items-start gap-2 pb-2">
                  <FieldError>{errorMessage(list.error)}</FieldError>
                  <Button variant="secondary" size="sm" onClick={() => void list.refetch()}>
                    <Icon name="refresh" size={18} />
                    إعادة المحاولة
                  </Button>
                </div>
              ) : null}
              <ul>
                {areas.map(({ id, name }) => {
                  const { on, fee } = choices[id] ?? NOT_CHOSEN;
                  return (
                    <li key={id} className="flex items-start gap-2.5 border-t border-line py-2.5">
                      <Checkbox
                        className="flex-1 text-[15px]"
                        checked={on}
                        onChange={(next) => setArea(id, { on: next })}
                      >
                        {name}
                      </Checkbox>
                      <div className={cn("w-[150px] shrink-0", !on && "opacity-45")}>
                        <MoneyInput
                          hideLabel
                          small
                          label={`أجرة التوصيل على ${name}`}
                          value={fee}
                          onValue={(next) => setArea(id, { fee: next })}
                          disabled={!on}
                          error={checked && on ? feeError(fee) : undefined}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </ModeCard>
          <ModeCard
            icon="store"
            title="استلام من المحل بس"
            text="الزباين بيجوا لعندك"
            checked={mode === "PICKUP_ONLY"}
            onPick={() => setPicked("PICKUP_ONLY")}
          >
            <p className="mx-1 rounded-[14px] bg-brand-50 px-3 py-2.5 text-[13px] leading-[21px] font-semibold text-ink-soft">
              رح يبيّن للزباين إنو الاستلام من محلك بس، مع عنوانك.
            </p>
          </ModeCard>
        </div>
        {checked && modeError ? <FieldError>{modeError}</FieldError> : null}
      </SetupCard>
      <SetupCard
        title="الحد الأدنى للطلب"
        optional
        text="الزبون ما بيقدر يطلب أقل من هالمبلغ. اتركه فاضي إذا ما في حد."
        className="gap-2.5"
      >
        <MoneyInput
          hideLabel
          label="الحد الأدنى للطلب"
          value={minOrder}
          onValue={setMinOrder}
          error={minError}
        />
      </SetupCard>
    </SetupFrame>
  );
}
