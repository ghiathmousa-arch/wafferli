import { Icon } from "@/components/panel/icon";
import { ButtonLink, buttonVariants } from "@/components/ui/button";
import { supportUrl } from "@/lib/support";
import { LoginFrame } from "../login-frame";

/** The API gives one answer for a wrong, expired, revoked or used link, so this names them all. */
export function InviteInvalid() {
  return (
    <LoginFrame title="رابط الدعوة ما عاد يشتغل">
      <p
        role="alert"
        className="rounded-[16px] bg-accent-100 p-3.5 text-[14px] leading-[23px] font-semibold text-[#6b4300]"
      >
        يا إما الرابط مو كامل، يا إما خلصت مدته، أو استعمله حدا من قبل. اطلب رابط جديد من إدارة
        وفرلي.
      </p>
      {supportUrl ? (
        <a
          href={supportUrl}
          target="_blank"
          rel="noopener"
          className={buttonVariants({ size: "lg", block: true })}
        >
          <Icon name="whatsapp" />
          تواصل مع الإدارة
        </a>
      ) : null}
      <p className="text-center text-[14px] leading-[22px] text-ink-muted">
        سجّلت محلك من قبل؟ فوت على حسابك وكمّل من وين ما وقفت.
      </p>
      <ButtonLink href="/store/login" variant="secondary" size="lg" block>
        تسجيل الدخول
      </ButtonLink>
    </LoginFrame>
  );
}
