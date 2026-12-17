"use client";

import {
  OFFER_REJECT_REASONS,
  reviewOfferSchema,
  type OfferRejectReasonCode,
  type ReviewOfferInput,
} from "@wafferli/shared";
import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/panel/chip";
import { Segmented } from "@/components/panel/controls";
import { Modal } from "@/components/panel/dialog";
import { Field, FieldError, TextArea } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Picture } from "@/components/panel/picture";
import { CardBones, Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button, ButtonLink } from "@/components/ui/button";
import { reviewRows } from "@/lib/admin/offer-diff";
import { useAdminAction, useReviewQueue, useSummary, type ReviewOffer } from "@/lib/admin/queries";
import { discountPercent, formatAgo, formatDuration, formatMoney } from "@/lib/format";
import { parseForm } from "@/lib/forms";
import { useNow } from "@/lib/use-now";
import { cardClass, Loaded, MoreButton } from "./parts";
import { AdminPage } from "./shell";

type QueueType = "new" | "edit";

function useDecide() {
  return useAdminAction<{ id: string; body: ReviewOfferInput }>(({ id, body }) => ({
    path: `/admin/offers/${id}/review`,
    method: "POST",
    body,
  }));
}

/** What the customer will see, in the shape of their phone. */
function PhonePreview({ offer }: { offer: ReviewOffer }) {
  const now = useNow();
  const { kind, priceBefore, priceAfter, endsAt } = offer;
  const before = kind === "DISCOUNT" ? priceBefore : null;
  return (
    <div
      role="group"
      aria-label="معاينة كما بيشوفها الزبون"
      className="mx-auto h-[612px] w-[300px] shrink-0 rounded-[40px] bg-ink p-2.5 shadow-[0_20px_50px_rgba(30,10,69,0.25)] xl:mx-0"
    >
      <div className="flex h-full w-full flex-col overflow-hidden rounded-[32px] bg-white">
        <div className="relative h-[230px] shrink-0 bg-brand-50">
          <Picture src={offer.imageUrl} alt={offer.title} className="h-full w-full" />
          {before ? (
            <span className="absolute bottom-2.5 left-2.5 inline-flex h-[26px] items-center rounded-full bg-accent-500 px-[9px] text-[13px] font-extrabold">
              <bdi dir="ltr">-{discountPercent(before, priceAfter)}%</bdi>
            </span>
          ) : null}
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 px-3.5 py-3">
          {endsAt ? (
            <span className="inline-flex h-[22px] shrink-0 items-center self-start rounded-full bg-accent-100 px-2 text-[11px] font-extrabold text-accent-ink">
              {Date.parse(endsAt) > now
                ? `بيخلص بعد ${formatDuration(Date.parse(endsAt) - now)}`
                : "خلص وقته"}
            </span>
          ) : null}
          <strong className="shrink-0 text-[17px] leading-[26px] font-extrabold">
            {offer.title}
          </strong>
          <span className="shrink-0 text-[12px] font-bold text-ink-soft">
            {[offer.brand.name, offer.brand.area].filter(Boolean).join(" · ")}
          </span>
          <span className="flex shrink-0 items-baseline gap-2">
            <strong className="text-[22px] font-extrabold">{formatMoney(priceAfter)}</strong>
            {before ? <s className="text-[13px] text-ink-muted">{formatMoney(before)}</s> : null}
          </span>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {offer.optionGroups.map((group) => (
              <div key={group.id} className="mt-1">
                <strong className="text-[13px] font-extrabold">{group.name}</strong>
                {group.values.map((value, index) => (
                  <div
                    key={value.id}
                    className="flex items-center gap-2 border-t border-[#f1edf8] py-[7px] text-[12px] font-bold"
                  >
                    <span
                      className={cn(
                        "size-3.5 border-2",
                        group.maxSelect === 1 ? "rounded-full" : "rounded-[4px]",
                        index === 0 && group.required ? "border-brand-500" : "border-line-strong",
                      )}
                    />
                    <span className="flex-1">{value.name}</span>
                    <span className="text-ink-soft">
                      {value.extraPrice > 0 ? `+${formatMoney(value.extraPrice)}` : "بدون زيادة"}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <span className="flex h-[42px] shrink-0 items-center justify-center rounded-[14px] bg-brand-500 text-[14px] font-extrabold text-white">
            أضف للسلة · {formatMoney(priceAfter)}
          </span>
        </div>
      </div>
    </div>
  );
}

function Facts({ offer }: { offer: ReviewOffer }) {
  const rows = reviewRows(offer);
  const changes = rows.filter(({ was }) => was !== undefined).length;
  const now = useNow();
  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[20px] font-extrabold">{offer.title}</h2>
        <Chip small tone={offer.current ? "yellow" : "purple"}>
          {offer.current ? "تعديل" : "عرض جديد"}
        </Chip>
      </div>
      <span className="text-[13px] font-bold text-ink-soft">
        {offer.brand.name} ·{" "}
        {offer.current
          ? `تعديل على عرض منشور · ${formatAgo(offer.waitingSince, now)}`
          : `وصل ${formatAgo(offer.waitingSince, now)}`}
      </span>
      {offer.current ? (
        <Note tone="warning">
          {changes === 1 ? "تغيير واحد" : changes === 2 ? "تغييرين" : `${changes} تغييرات`} من
          النسخة المنشورة. العرض بيضل ظاهر بنسخته القديمة لحتى توافق.
        </Note>
      ) : null}
      <dl>
        {rows.map(({ label, now: value, was }) => (
          <div
            key={label}
            className={cn(
              "grid grid-cols-[110px_minmax(0,1fr)] gap-2.5 border-t border-[#f1edf8] py-[9px] text-[14px] sm:grid-cols-[120px_minmax(0,1fr)]",
              was !== undefined && "-mx-2.5 rounded-[8px] bg-[#fffbea] px-2.5",
            )}
          >
            <dt className="font-bold text-ink-soft">{label}</dt>
            {was === undefined ? (
              <dd className="font-extrabold break-words whitespace-pre-line">{value}</dd>
            ) : (
              <dd className="flex flex-wrap items-center gap-1.5 font-extrabold">
                <del className="rounded-[6px] bg-danger-100 px-1.5 py-px text-danger-600">
                  كان {was}
                </del>
                <span aria-hidden="true" className="text-ink-muted">
                  ←
                </span>
                <ins className="rounded-[6px] bg-success-100 px-1.5 py-px text-success-800 no-underline">
                  صار {value}
                </ins>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}

const REASONS = Object.entries(OFFER_REJECT_REASONS) as [OfferRejectReasonCode, string][];

function RejectModal({
  offer,
  onClose,
  onDone,
}: {
  offer: ReviewOffer;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<OfferRejectReasonCode | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const decide = useDecide();
  const toast = useToast();

  function submit() {
    const { data, errors: wrong } = parseForm(reviewOfferSchema, {
      decision: "REJECT",
      reason: reason ?? undefined,
      updatedAt: offer.updatedAt,
      ...(note.trim() ? { note } : {}),
    });
    setErrors(wrong ?? {});
    if (!data) return;
    decide.mutate(
      { id: offer.id, body: data },
      {
        onSuccess: () => {
          toast.done(offer.current ? "انرفض التعديل، والعرض ضل متل ما هو" : "انرفض العرض");
          onDone();
        },
        onError: (error) => {
          toast.failed(error);
          onClose();
        },
      },
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`رفض "${offer.title}"`}
      className="max-w-[520px]"
      footer={
        <>
          <Button variant="danger" size="admin-lg" loading={decide.isPending} onClick={submit}>
            تأكيد الرفض
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            رجوع
          </Button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-extrabold">
          السبب <span className="text-danger-600">*</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {REASONS.map(([code, label]) => (
            <label
              key={code}
              className={cn(
                "focus-ring-within relative inline-flex h-9 items-center rounded-full border-[1.5px] px-3 text-[13px] font-extrabold",
                code === reason
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-[#d9d1ea] bg-white text-brand-700 hover:bg-brand-50",
              )}
            >
              <input
                type="radio"
                name="reason"
                className="sr-only"
                checked={code === reason}
                onChange={() => setReason(code)}
              />
              {label}
            </label>
          ))}
        </div>
        {errors.reason ? <FieldError>{errors.reason}</FieldError> : null}
      </fieldset>
      <Field compact label="ملاحظة للمحل" error={errors.note}>
        <TextArea value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <Note tone="tint">
        {offer.current
          ? "المحل بيوصله سبب الرفض، والنسخة المنشورة بتضل ظاهرة للزبون."
          : "المحل بيوصله سبب الرفض، وفيه يعدّل ويبعت العرض من جديد."}
      </Note>
    </Modal>
  );
}

function Detail({
  offer,
  position,
  total,
  onNext,
}: {
  offer: ReviewOffer;
  position: number;
  total: number;
  onNext: () => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const approve = useDecide();
  const toast = useToast();
  return (
    <section
      aria-label={`مراجعة ${offer.title}`}
      className={cn(cardClass, "flex min-w-0 flex-1 flex-col xl:overflow-hidden")}
    >
      <div className="flex flex-1 flex-col items-start gap-6 px-5 py-[18px] xl:flex-row xl:overflow-auto">
        <PhonePreview offer={offer} />
        <Facts offer={offer} />
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2.5 rounded-b-[16px] border-t border-hairline bg-white px-5 py-3 xl:static">
        <Button
          variant="success"
          size="admin-lg"
          className="px-5"
          loading={approve.isPending}
          onClick={() =>
            approve.mutate(
              { id: offer.id, body: { decision: "APPROVE", updatedAt: offer.updatedAt } },
              {
                onSuccess: () => toast.done(offer.current ? "انتشر التعديل" : "انتشر العرض"),
                onError: toast.failed,
              },
            )
          }
        >
          <Icon name="check" size={18} stroke={2.6} />
          موافقة ونشر
        </Button>
        <Button
          variant="danger-soft"
          size="admin-lg"
          disabled={approve.isPending}
          onClick={() => setRejecting(true)}
        >
          رفض
        </Button>
        <span className="ms-auto text-[12px] font-bold text-ink-muted">
          {position} من {total}
        </span>
        <Button variant="secondary" size="admin-lg" disabled={total < 2} onClick={onNext}>
          التالي
          <Icon name="arrow" stroke={2.2} className="rotate-180" />
        </Button>
      </div>
      {rejecting ? (
        <RejectModal
          offer={offer}
          onClose={() => setRejecting(false)}
          onDone={() => setRejecting(false)}
        />
      ) : null}
    </section>
  );
}

function NothingToReview() {
  return (
    <section
      className={cn(
        cardClass,
        "flex flex-1 flex-col items-center justify-center gap-2.5 px-6 py-14 text-center",
      )}
    >
      <div className="relative size-[140px]">
        <span className="absolute inset-0 rounded-full bg-success-100" />
        <span className="absolute inset-7 flex items-center justify-center rounded-full bg-success-600 text-white">
          <Icon name="check" size={40} stroke={3} />
        </span>
        <span className="absolute top-2 left-2.5 size-[18px] rounded-full bg-accent-500" />
        <span className="absolute right-1 bottom-3.5 size-3 rounded-full bg-brand-500" />
      </div>
      <h2 className="text-[22px] font-extrabold">ما في عروض بانتظار المراجعة</h2>
      <p className="text-[14px] text-ink-soft">أول ما يبعت محل عرض جديد أو يعدّل سعر، بيطلع هون.</p>
      <ButtonLink variant="secondary" size="admin" href="/admin" className="mt-1.5">
        رجوع للرئيسية
      </ButtonLink>
    </section>
  );
}

export function OfferReviewPage({ startWith }: { startWith: QueueType }) {
  const router = useRouter();
  const [type, setType] = useState<QueueType>(startWith);
  const [selected, setSelected] = useState<string | null>(null);
  const counts = useSummary().data?.offers;
  const query = useReviewQueue(type);
  const now = useNow();
  const tabLabel = (text: string, value: number | undefined) =>
    value === undefined ? text : `${text} (${value})`;

  return (
    <AdminPage title="مراجعة العروض" className="xl:overflow-hidden">
      <Loaded query={{ ...query, data: query.rows }} bones={<CardBones rows={5} />}>
        {(offers) => {
          // After a decision the next one slides into the same place.
          const index = Math.max(
            0,
            offers.findIndex(({ id }) => id === selected),
          );
          const offer = offers[index];
          const total = Math.max(
            offers.length,
            (type === "new" ? counts?.new : counts?.edits) ?? 0,
          );
          return (
            <div className="flex flex-1 flex-col gap-4 xl:min-h-0 xl:flex-row">
              <aside
                aria-label="قائمة المراجعة"
                className={cn(
                  cardClass,
                  "flex shrink-0 flex-col gap-3 p-3.5 xl:w-[368px] xl:overflow-auto",
                )}
              >
                <Segmented<QueueType>
                  compact
                  label="نوع المراجعة"
                  value={type}
                  options={[
                    { value: "new", label: tabLabel("عروض جديدة", counts?.new) },
                    { value: "edit", label: tabLabel("تعديلات", counts?.edits) },
                  ]}
                  onChange={(next) => {
                    setType(next);
                    setSelected(null);
                    router.replace(next === "edit" ? "/admin/offers?type=edit" : "/admin/offers");
                  }}
                />
                {offers.length === 0 ? (
                  <p className="px-2 py-5 text-center text-[13px] font-bold text-ink-soft">
                    القائمة فاضية
                  </p>
                ) : (
                  <ul className="flex gap-1 overflow-x-auto xl:flex-col xl:overflow-visible">
                    {offers.map((row) => {
                      const current = row === offer;
                      return (
                        <li key={row.id} className="shrink-0">
                          <button
                            type="button"
                            aria-current={current}
                            onClick={() => setSelected(row.id)}
                            className={cn(
                              "focus-ring flex w-[280px] items-center gap-2.5 rounded-[14px] border-[1.5px] p-2.5 text-start xl:w-full",
                              current
                                ? "border-brand-500 bg-brand-50"
                                : "border-transparent hover:bg-[#fbfafe]",
                            )}
                          >
                            <Picture src={row.imageUrl} className="size-[52px] rounded-[12px]" />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <strong className="truncate text-[14px] leading-[22px] font-extrabold">
                                {row.title}
                              </strong>
                              <span className="truncate text-[12px] font-bold text-ink-soft">
                                {row.brand.name} · {formatAgo(row.waitingSince, now)}
                              </span>
                            </span>
                            {row.current ? (
                              <Chip small tone="yellow">
                                تعديل
                              </Chip>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <MoreButton query={query} />
              </aside>
              {offer ? (
                <Detail
                  key={offer.id}
                  offer={offer}
                  position={index + 1}
                  total={total}
                  onNext={() => setSelected(offers[(index + 1) % offers.length]?.id ?? null)}
                />
              ) : (
                <NothingToReview />
              )}
            </div>
          );
        }}
      </Loaded>
    </AdminPage>
  );
}
