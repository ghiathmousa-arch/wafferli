import { Icon } from "@/components/panel/icon";
import { buttonVariants } from "@/components/ui/button";
import { supportUrl } from "@/lib/support";
import { Pattern } from "../login-frame";

function Drawing() {
  return (
    <div aria-hidden="true" className="relative h-[200px] w-[220px]">
      <div className="absolute top-2.5 left-5 size-[180px] rounded-full bg-brand-100" />
      <svg width="220" height="200" viewBox="0 0 220 200" className="absolute inset-0">
        <rect x="58" y="78" width="104" height="82" rx="10" fill="#FFFFFF" />
        <path d="M50 78h120l-10-30H60z" fill="#5B21B6" />
        <g fill="#F7931E">
          <path d="M60 48h20l-4 30H50z" />
          <path d="M100 48h20v30h-24z" />
          <path d="M140 48h20l10 30h-26z" />
        </g>
        <path
          d="M50 78a10 10 0 0 0 20 0 10 10 0 0 0 20 0 10 10 0 0 0 20 0 10 10 0 0 0 20 0 10 10 0 0 0 20 0 10 10 0 0 0 20 0"
          fill="#3B0F7A"
        />
        <rect x="96" y="112" width="28" height="48" rx="4" fill="#EDE7F8" />
        <rect x="70" y="104" width="18" height="18" rx="4" fill="#EDE7F8" />
        <rect x="132" y="104" width="18" height="18" rx="4" fill="#EDE7F8" />
        <circle cx="166" cy="150" r="26" fill="#F7931E" />
        <circle cx="166" cy="150" r="19" fill="#FFFFFF" />
        <path
          d="M166 139v11l7 5"
          stroke="#1F1235"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="40" cy="40" r="8" fill="#F7931E" />
        <circle cx="192" cy="36" r="5" fill="#5B21B6" />
      </svg>
    </div>
  );
}

/** DashRegisterSent: right after the owner asked for approval. */
export function StoreSent() {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col items-center overflow-hidden bg-brand-50 px-6 pt-20 pb-8 text-center md:justify-center md:pt-8">
      <Pattern />
      <main className="relative z-2 flex w-full max-w-[440px] flex-col items-center gap-3 rounded-[28px] bg-white px-6 pt-8 pb-6 shadow-[0_24px_64px_rgba(59,15,122,0.12)]">
        <Drawing />
        <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-accent-100 px-2.5 text-[12px] font-extrabold text-accent-ink">
          <Icon name="clock" size={14} stroke={2.4} />
          قيد المراجعة
        </span>
        <h1 className="text-[26px] leading-[38px] font-extrabold">طلبك قيد المراجعة</h1>
        <p className="text-[16px] leading-[26px] text-ink-muted">رح نتواصل معك قريباً</p>
        {supportUrl ? (
          <a
            href={supportUrl}
            target="_blank"
            rel="noopener"
            className={buttonVariants({
              variant: "secondary",
              size: "lg",
              block: true,
              className: "mt-2",
            })}
          >
            <Icon name="chat" />
            تواصل مع الإدارة
          </a>
        ) : null}
      </main>
    </div>
  );
}
