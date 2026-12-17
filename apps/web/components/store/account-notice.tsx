import { Icon } from "@/components/panel/icon";
import { buttonVariants } from "@/components/ui/button";
import { supportUrl } from "@/lib/support";

export type AccountNoticeKind = "review" | "blocked";

/** Why a right password does not open the panel yet. DashLoginReview and DashLoginSuspended. */
export function AccountNotice({ kind, note }: { kind: AccountNoticeKind; note?: string | null }) {
  if (kind === "review") {
    return (
      <div
        role="status"
        className="flex flex-col gap-1.5 rounded-[16px] bg-accent-100 p-3.5 text-accent-ink"
      >
        <strong className="flex items-center gap-1.5 text-[15px] leading-[23px]">
          <Icon name="clock" size={18} stroke={2.2} />
          حسابك قيد المراجعة
        </strong>
        <span className="text-[13px] leading-[21px] font-semibold text-[#6b4300]">
          استلمنا طلب انضمامك وإدارة وفرلي عم تراجعه. منبعتلك رسالة أول ما يتفعّل حسابك.
        </span>
      </div>
    );
  }
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-[16px] bg-danger-100 p-3.5 text-danger-600"
    >
      <strong className="flex items-center gap-1.5 text-[15px] leading-[23px]">
        <Icon name="lock" size={18} stroke={2.2} />
        حسابك موقوف، تواصل مع الإدارة
      </strong>
      <span className="text-[13px] leading-[21px] font-semibold text-[#8a1a12]">
        {note ?? "عروضك مخفية عن الزبائن لحد ما تتواصل معنا ونحل الموضوع."}
      </span>
      {supportUrl ? (
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener"
          className={buttonVariants({ variant: "danger", block: true, className: "text-[15px]" })}
        >
          <Icon name="chat" />
          تواصل مع الإدارة
        </a>
      ) : null}
    </div>
  );
}
