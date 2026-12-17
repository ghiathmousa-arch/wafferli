"use client";

import type { ReviewStoreInput } from "@wafferli/shared";
import { cn } from "cn";
import { useState, type ReactNode } from "react";
import { Chip } from "@/components/panel/chip";
import { Checkbox } from "@/components/panel/controls";
import { Modal } from "@/components/panel/dialog";
import { Field, Select, TextArea } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { LogoCircle } from "@/components/panel/picture";
import { Bone, Loading, Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button } from "@/components/ui/button";
import { paymentNames, summarizeDelivery, summarizeHours } from "@/lib/admin/labels";
import {
  useAdminAction,
  useStore,
  useWaitingStores,
  type StoreProfile,
  type StoreRow,
} from "@/lib/admin/queries";
import { formatDuration, formatMoney, formatPhone } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { InviteTabs } from "./invite-tabs";
import { cardClass, EmptyCard, Loaded, MoreButton } from "./parts";
import { AdminPage } from "./shell";

const useDecide = (id: string) =>
  useAdminAction<ReviewStoreInput>((body) => ({
    path: `/admin/stores/${id}/review`,
    method: "POST",
    body,
  }));

const SECTIONS = [
  "العنوان",
  "شعار المحل",
  "ساعات العمل",
  "التوصيل والأجور",
  "سياسة الاستبدال",
  "التصنيف",
];
const NOTE_REQUIRED = "اكتب للمحل شو المطلوب";
const NOTE_LIMIT = 200;

function EditModal({ store, onClose }: { store: StoreRow; onClose: () => void }) {
  const [parts, setParts] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const decide = useDecide(store.id);
  const toast = useToast();

  function submit() {
    if (!note.trim()) return setError(NOTE_REQUIRED);
    const text = parts.length > 0 ? `${parts.join("، ")}: ${note.trim()}` : note.trim();
    decide.mutate(
      { decision: "REQUEST_CHANGES", note: text },
      {
        onSuccess: () => toast.done(`انبعت طلب التعديل لـ ${store.name}`),
        onError: toast.failed,
        onSettled: onClose,
      },
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`طلب تعديل من ${store.name}`}
      className="max-w-[520px]"
      footer={
        <>
          <Button size="admin-lg" loading={decide.isPending} onClick={submit}>
            <Icon name="send" size={16} stroke={2.2} />
            إرسال طلب التعديل
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            رجوع
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-0.5 text-[13px] font-extrabold">شو لازم يتعدّل؟</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {SECTIONS.map((part) => (
            <Checkbox
              key={part}
              checked={parts.includes(part)}
              onChange={(on) =>
                setParts(SECTIONS.filter((item) => (item === part ? on : parts.includes(item))))
              }
            >
              {part}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      <Field compact required label="ملاحظة" error={error}>
        <TextArea
          value={note}
          maxLength={NOTE_LIMIT}
          onChange={(event) => {
            setNote(event.target.value);
            setError(undefined);
          }}
        />
      </Field>
      <Note tone="tint">
        صاحب المحل بيشوف الملاحظة لما يفوت على لوحته، وبيعدّل، والطلب بيرجع لهون بعد التعديل.
      </Note>
    </Modal>
  );
}

const REJECT_REASONS = ["المعلومات ناقصة أو غلط", "غير هيك"] as const;

function RejectModal({ store, onClose }: { store: StoreRow; onClose: () => void }) {
  const [reason, setReason] = useState<string>(REJECT_REASONS[0]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const decide = useDecide(store.id);
  const toast = useToast();

  function submit() {
    if (!note.trim()) return setError(NOTE_REQUIRED);
    decide.mutate(
      {
        decision: "REJECT",
        note: reason === "غير هيك" ? note.trim() : `${reason}: ${note.trim()}`,
      },
      {
        onSuccess: () => toast.done(`انرفض طلب ${store.name}`),
        onError: toast.failed,
        onSettled: onClose,
      },
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`رفض طلب ${store.name}`}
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
      <Field compact label="السبب">
        <Select value={reason} onChange={(event) => setReason(event.target.value)}>
          {REJECT_REASONS.map((text) => (
            <option key={text}>{text}</option>
          ))}
        </Select>
      </Field>
      <Field compact required label="ملاحظة لصاحب المحل" error={error}>
        <TextArea
          value={note}
          maxLength={NOTE_LIMIT}
          onChange={(event) => {
            setNote(event.target.value);
            setError(undefined);
          }}
        />
      </Field>
      <Note tone="warning">
        الرفض نهائي لهالطلب. إذا بدك يصلّح شي، استعمل &quot;طلب تعديل&quot;.
      </Note>
    </Modal>
  );
}

const Detail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-0.5">
    <dt className="text-[12px] font-bold text-ink-soft">{label}</dt>
    <dd className="text-[14px] leading-[22px] font-bold break-words">{children}</dd>
  </div>
);

function Details({ store }: { store: StoreProfile }) {
  const branch = store.branches[0];
  return (
    <dl className="grid grid-cols-1 gap-x-[18px] gap-y-3 rounded-[14px] border border-[#f1edf8] bg-[#fbfafe] p-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <Detail label="التصنيف">{store.category.name}</Detail>
      <Detail label="المنطقة">{branch?.area.name ?? "—"}</Detail>
      <Detail label="العنوان">{branch?.address ?? "—"}</Detail>
      <Detail label="ساعات العمل">{summarizeHours(branch?.hours ?? [])}</Detail>
      <Detail label="التوصيل">{branch ? summarizeDelivery(branch) : "—"}</Detail>
      <Detail label="الحد الأدنى">
        {branch && branch.minOrder > 0 ? formatMoney(branch.minOrder) : "ما في"}
      </Detail>
      <Detail label="سياسة الاستبدال">{store.policyText ?? "—"}</Detail>
      <Detail label="طرق الدفع">{paymentNames(store.acceptedPayments)}</Detail>
    </dl>
  );
}

function Application({ store }: { store: StoreRow }) {
  const query = useStore(store.id);
  const [open, setOpen] = useState<"edit" | "reject" | null>(null);
  const approve = useDecide(store.id);
  const toast = useToast();
  const now = useNow();
  const owner = query.data?.members[0]?.user;
  const inviter = owner?.inviteUsed?.createdBy.firstName;
  return (
    <section
      aria-labelledby={`store-${store.id}`}
      className={cn(cardClass, "flex flex-col gap-3.5 px-5 py-[18px]")}
    >
      <div className="flex flex-wrap items-center gap-3">
        <LogoCircle name={store.name} logoUrl={store.logoUrl} className="size-[52px] text-[20px]" />
        <div className="flex min-w-[220px] flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`store-${store.id}`} className="text-[18px] font-extrabold">
              {store.name}
            </h2>
            <Chip small tone="yellow">
              بانتظار الموافقة
            </Chip>
          </div>
          <span className="text-[13px] font-bold text-ink-soft">
            {owner ? (
              <>
                {owner.firstName} · <bdi dir="ltr">{formatPhone(owner.phone)}</bdi> ·{" "}
              </>
            ) : null}
            {store.submittedAt
              ? `سجّل من ${formatDuration(now - Date.parse(store.submittedAt))}`
              : null}
            {inviter ? ` · من رابط دعوة ${inviter}` : null}
          </span>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="success"
            size="admin"
            loading={approve.isPending}
            onClick={() =>
              approve.mutate(
                { decision: "APPROVE" },
                {
                  onSuccess: () => toast.done(`${store.name} صار فعّال`),
                  onError: toast.failed,
                },
              )
            }
          >
            <Icon name="check" size={16} stroke={2.6} />
            موافقة
          </Button>
          <Button variant="secondary" size="admin" onClick={() => setOpen("edit")}>
            <Icon name="edit" size={16} stroke={2.2} />
            طلب تعديل
          </Button>
          <Button variant="danger-soft" size="admin" onClick={() => setOpen("reject")}>
            رفض
          </Button>
        </div>
      </div>
      <Loaded
        query={query}
        bones={
          <Loading>
            <Bone className="h-[134px] rounded-[14px]" />
          </Loading>
        }
      >
        {(profile) => <Details store={profile} />}
      </Loaded>
      {open === "edit" ? <EditModal store={store} onClose={() => setOpen(null)} /> : null}
      {open === "reject" ? <RejectModal store={store} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

export function ApprovalsPage() {
  const query = useWaitingStores();
  return (
    <AdminPage title="الدعوات والانضمام">
      <InviteTabs current="/admin/invites/pending" />
      <Loaded query={{ ...query, data: query.rows }}>
        {(stores) =>
          stores.length > 0 ? (
            stores.map((store) => <Application key={store.id} store={store} />)
          ) : (
            <EmptyCard
              icon="check"
              title="ما في طلبات بانتظار الموافقة"
              text="أول ما يسجّل محل من رابط دعوة ويكمّل معلوماته، بيطلع هون."
            />
          )
        }
      </Loaded>
      <MoreButton query={query} />
    </AdminPage>
  );
}
