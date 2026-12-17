"use client";

import {
  createInviteSchema,
  INVITE_STATUSES,
  type CreatedInvite,
  type CreateInviteInput,
} from "@wafferli/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/panel/chip";
import { Segmented } from "@/components/panel/controls";
import { Modal } from "@/components/panel/dialog";
import { Field, PhoneInput, TextInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatDayName, formatUntil, INVITE_STATUS } from "@/lib/admin/labels";
import { useAdminAction, useInvites, useSummary, type AdminInvite } from "@/lib/admin/queries";
import { fieldErrors, isCode } from "@/lib/api/errors";
import { formatClock, formatDate, formatPhone } from "@/lib/format";
import { parseForm } from "@/lib/forms";
import { whatsappShareUrl } from "@/lib/support";
import { useNow } from "@/lib/use-now";
import { InviteTabs } from "./invite-tabs";
import { Cell, EmptyCard, Filters, Loaded, MoreButton, Row, Table } from "./parts";
import { AdminPage } from "./shell";

const HOURS = [
  { value: "24", label: "24 ساعة" },
  { value: "48", label: "48 ساعة" },
  { value: "168", label: "أسبوع" },
] as const;
type Hours = (typeof HOURS)[number]["value"];

interface Created {
  storeName: string;
  phone: string;
  hours: string;
  url: string;
}

function CreateModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (created: Created) => void;
}) {
  const [storeName, setStoreName] = useState("");
  const [phone, setPhone] = useState("");
  const [hours, setHours] = useState<Hours>("48");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toast = useToast();
  const create = useAdminAction<CreateInviteInput, CreatedInvite>((body) => ({
    path: "/admin/invites",
    method: "POST",
    body,
  }));

  function submit() {
    const { data, errors: wrong } = parseForm(createInviteSchema, {
      storeName,
      phone,
      hours: Number(hours),
    });
    setErrors(wrong ?? {});
    if (!data) return;
    create.mutate(data, {
      onSuccess: ({ token }) =>
        onCreated({
          storeName: data.storeName,
          phone: data.phone,
          hours: HOURS.find(({ value }) => value === hours)?.label ?? "",
          url: `${window.location.origin}/store/register?${new URLSearchParams({ token })}`,
        }),
      onError: (error) =>
        isCode(error, "VALIDATION_ERROR") ? setErrors(fieldErrors(error)) : toast.failed(error),
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="إنشاء رابط دعوة"
      className="max-w-[520px]"
      footer={
        <>
          <Button size="admin-lg" loading={create.isPending} onClick={submit}>
            <Icon name="link" size={16} stroke={2.2} />
            إنشاء الرابط
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            إلغاء
          </Button>
        </>
      }
    >
      <Field compact required label="اسم المحل" error={errors.storeName}>
        <TextInput
          value={storeName}
          maxLength={60}
          onChange={(event) => {
            setStoreName(event.target.value);
            setErrors({});
          }}
        />
      </Field>
      <Field compact required label="رقم صاحب المحل" error={errors.phone}>
        <PhoneInput
          autoComplete="off"
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            setErrors({});
          }}
          onKeyDown={(event) => event.key === "Enter" && submit()}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-extrabold">صلاحية الرابط</span>
        <Segmented
          compact
          label="صلاحية الرابط"
          value={hours}
          options={HOURS}
          onChange={setHours}
        />
      </div>
      <Note tone="tint">
        الرابط بينستعمل مرة وحدة، وبيفتح فورم التسجيل وفيه الاسم والرقم معبّايين.
      </Note>
    </Modal>
  );
}

/** The only time the link is shown: the server keeps just its hash. */
function CreatedModal({ created, onClose }: { created: Created; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const { storeName, phone, hours, url } = created;
  const message = `أهلين ${storeName}! هاد رابط انضمامكن لوفرلي، بيشتغل مرة وحدة ولمدة ${hours}:\n${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast.done("ما قدرنا ننسخ. حدّد الرابط وانسخه بإيدك.");
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="الرابط جاهز"
      className="max-w-[520px]"
      footer={
        <>
          <a
            href={whatsappShareUrl(message, phone)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "success", size: "admin-lg" })}
          >
            <Icon name="whatsapp" size={18} />
            إرسال على واتساب
          </a>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            تم
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-1.5 text-center">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-success-100 text-success-800">
          <Icon name="check" size={28} stroke={3} />
        </span>
        <strong className="text-[16px] font-extrabold">دعوة {storeName}</strong>
        <span className="text-[13px] font-bold text-ink-soft">
          بتنتهي بعد {hours} · بتنستعمل مرة وحدة
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-[12px] border-[1.5px] border-dashed border-line-strong bg-brand-50 py-1.5 ps-3 pe-1.5">
        <input
          readOnly
          dir="ltr"
          aria-label="رابط الدعوة"
          value={url}
          onFocus={(event) => event.target.select()}
          className="min-w-0 flex-1 truncate bg-transparent text-right text-[15px] font-extrabold text-brand-700 outline-none"
        />
        <Button size="admin" onClick={copy}>
          <Icon name={copied ? "check" : "copy"} size={16} stroke={2.2} />
          {copied ? "انتسخ" : "نسخ"}
        </Button>
      </div>
      <Note tone="warning">انسخ الرابط هلأ، لأنو ما بيطلع مرة تانية.</Note>
    </Modal>
  );
}

function RevokeModal({ invite, onClose }: { invite: AdminInvite; onClose: () => void }) {
  const toast = useToast();
  const revoke = useAdminAction<string>((id) => ({
    path: `/admin/invites/${id}`,
    method: "DELETE",
  }));
  return (
    <Modal
      open
      onClose={onClose}
      title={`إلغاء دعوة ${invite.storeName ?? ""}`}
      footer={
        <>
          <Button
            variant="danger"
            size="admin-lg"
            loading={revoke.isPending}
            onClick={() =>
              revoke.mutate(invite.id, {
                onSuccess: () => toast.done("انلغى الرابط"),
                onError: toast.failed,
                onSettled: onClose,
              })
            }
          >
            تأكيد الإلغاء
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            رجوع
          </Button>
        </>
      }
    >
      <p className="text-[14px] leading-6 font-semibold text-ink-soft">
        الرابط بيوقف فوراً، وما بيرجع يشتغل. إذا لزم، بتعمل رابط جديد.
      </p>
    </Modal>
  );
}

function validity(invite: AdminInvite, now: number): string {
  if (invite.usedAt) return `انستعمل ${formatDate(invite.usedAt, now)}`;
  if (invite.revokedAt) return `انلغى ${formatDate(invite.revokedAt, now)}`;
  if (invite.status === "EXPIRED") return `انتهى ${formatDate(invite.expiresAt, now)}`;
  return formatUntil(invite.expiresAt, now);
}

function InviteRow({ invite, onRevoke }: { invite: AdminInvite; onRevoke: () => void }) {
  const now = useNow();
  const { label, tone } = INVITE_STATUS[invite.status];
  const near = formatDayName(invite.createdAt, now);
  return (
    <Row>
      <Cell className="truncate">
        <strong>{invite.storeName ?? invite.note ?? "—"}</strong>
      </Cell>
      <Cell className="font-bold">
        {invite.phone ? <bdi dir="ltr">{formatPhone(invite.phone)}</bdi> : "—"}
      </Cell>
      <Cell className="truncate">{invite.createdBy}</Cell>
      <Cell className="font-bold text-ink-soft">
        {near ? `${near} ${formatClock(invite.createdAt)}` : formatDate(invite.createdAt, now)}
      </Cell>
      <Cell className="font-bold text-ink-soft">{validity(invite, now)}</Cell>
      <Cell>
        <Chip small tone={tone}>
          {label}
        </Chip>
      </Cell>
      <Cell>
        {invite.status === "ACTIVE" ? (
          <Button
            variant="danger-soft"
            size="admin-sm"
            aria-label={`إلغاء دعوة ${invite.storeName ?? ""}`}
            onClick={onRevoke}
          >
            إلغاء
          </Button>
        ) : null}
      </Cell>
    </Row>
  );
}

type Filter = "ALL" | AdminInvite["status"];

export function InvitesPage({ startNew }: { startNew: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [creating, setCreating] = useState(startNew);
  const [created, setCreated] = useState<Created | null>(null);
  const [revoking, setRevoking] = useState<AdminInvite | null>(null);
  const counts = useSummary().data?.invites;
  const query = useInvites(filter === "ALL" ? undefined : filter);

  function closeNew() {
    setCreating(false);
    if (startNew) router.replace("/admin/invites");
  }

  return (
    <AdminPage title="الدعوات والانضمام">
      <InviteTabs current="/admin/invites" />
      <div className="flex flex-wrap items-center gap-2.5">
        <Filters<Filter>
          label="حالة الرابط"
          value={filter}
          onChange={setFilter}
          options={[
            {
              value: "ALL",
              label: "الكل",
              count: counts && Object.values(counts).reduce((sum, value) => sum + value, 0),
            },
            ...INVITE_STATUSES.map((status) => ({
              value: status,
              label: INVITE_STATUS[status].label,
              count: counts?.[status],
            })),
          ]}
        />
        <Button size="admin" className="ms-auto" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} stroke={2.6} />
          إنشاء رابط دعوة
        </Button>
      </div>
      <Loaded query={{ ...query, data: query.rows }}>
        {(invites) =>
          invites.length > 0 ? (
            <Table
              label="روابط الدعوة"
              minWidth={940}
              columns={[
                { label: "المحل", width: "minmax(0,1.3fr)" },
                { label: "الرقم", width: "140px" },
                { label: "أنشأه", width: "90px" },
                { label: "تاريخ الإنشاء", width: "150px" },
                { label: "الصلاحية", width: "180px" },
                { label: "الحالة", width: "110px" },
                { label: "إلغاء الرابط", width: "100px", hidden: true },
              ]}
            >
              {invites.map((invite) => (
                <InviteRow key={invite.id} invite={invite} onRevoke={() => setRevoking(invite)} />
              ))}
            </Table>
          ) : (
            <EmptyCard
              icon="link"
              title={filter === "ALL" ? "ما في روابط دعوة لسا" : "ما في روابط بهالحالة"}
              {...(filter === "ALL"
                ? { text: "كل محل بينضم من رابط خاص فيه، بينستعمل مرة وحدة." }
                : {})}
            />
          )
        }
      </Loaded>
      <MoreButton query={query} />
      {creating ? (
        <CreateModal
          onClose={closeNew}
          onCreated={(next) => {
            closeNew();
            setCreated(next);
          }}
        />
      ) : null}
      {created ? <CreatedModal created={created} onClose={() => setCreated(null)} /> : null}
      {revoking ? <RevokeModal invite={revoking} onClose={() => setRevoking(null)} /> : null}
    </AdminPage>
  );
}
