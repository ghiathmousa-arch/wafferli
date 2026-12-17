import Image from "next/image";
import type { ReactNode } from "react";
import { Icon } from "@/components/panel/icon";
import { Pattern, Tag } from "../login-frame";

/** The header and the white page of DashRegister; a centered card on a wide screen. */
export function RegisterFrame({ invited, children }: { invited: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-white md:bg-brand-50 md:px-6 md:py-12">
      <main className="mx-auto flex w-full flex-1 flex-col bg-white md:max-w-[560px] md:flex-none md:overflow-hidden md:rounded-[28px] md:shadow-[0_24px_64px_rgba(59,15,122,0.12)]">
        <header className="relative flex flex-col items-center gap-2 overflow-hidden rounded-b-[32px] bg-brand-50 px-6 pt-9 pb-8 text-center">
          <Pattern />
          <Tag size={52} className="top-[22px] left-4 -rotate-16" />
          <Tag size={44} className="right-3.5 bottom-[18px] rotate-12" />
          <Image
            src="/logo.jpg"
            alt="وفرلي"
            width={72}
            height={72}
            priority
            className="relative rounded-[20px]"
          />
          <span className="relative inline-flex h-[26px] items-center rounded-full bg-accent-500 px-2.5 text-[12px] font-extrabold">
            لوحة المحل
          </span>
          <h1 className="relative mt-1 text-[26px] leading-[38px] font-extrabold">
            أهلاً فيك بوفرلي
          </h1>
          <p className="relative text-[15px] leading-6 text-ink-muted">كمّل معلومات محلك لنبلّش</p>
          {invited ? (
            <span className="relative mt-1 inline-flex h-[30px] items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-extrabold text-success-800 shadow-[0_1px_3px_rgba(59,15,122,0.08)]">
              <Icon name="check" size={14} stroke={2.6} />
              وصلتك دعوة من إدارة وفرلي
            </span>
          ) : null}
        </header>
        {children}
      </main>
    </div>
  );
}
