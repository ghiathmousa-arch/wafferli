import { cn } from "cn";
import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

/** The orange price tags around the card. Positions from DashLogin and DashLoginDesktop. */
export function Tag({
  size,
  className,
  style,
}: {
  size: number;
  className: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={(size * 44) / 64}
      viewBox="0 0 64 44"
      className={cn("absolute drop-shadow-[0_8px_14px_rgba(247,147,30,0.35)]", className)}
      style={style}
    >
      <path d="M4 22V8a6 6 0 0 1 6-6h26l26 20-26 20H10a6 6 0 0 1-6-6z" fill="#F7931E" />
      <circle cx="14" cy="22" r="4" fill="#F6F3FC" />
      <g stroke="#1F1235" strokeWidth="3" strokeLinecap="round" fill="none">
        <circle cx="30" cy="16" r="3" />
        <circle cx="42" cy="28" r="3" />
        <path d="M44 14 28 30" />
      </g>
    </svg>
  );
}

export function Pattern() {
  return (
    <svg aria-hidden="true" width="100%" height="100%" className="absolute inset-0 block">
      <defs>
        <pattern id="wf-pattern" width="132" height="132" patternUnits="userSpaceOnUse">
          <g
            fill="none"
            stroke="#E2D9F3"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <g transform="translate(14 16) rotate(-18 18 14)">
              <path d="M2 14V4a2 2 0 0 1 2-2h12l16 12-16 12H4a2 2 0 0 1-2-2z" />
              <circle cx="9" cy="14" r="2.5" />
              <circle cx="18" cy="10" r="1.6" />
              <circle cx="24" cy="18" r="1.6" />
              <path d="M25 9l-8 10" />
            </g>
            <g transform="translate(80 70)">
              <path d="M3 10h26l-2.5 22h-21z" />
              <path d="M10 10V7a6 6 0 0 1 12 0v3" />
            </g>
            <g transform="translate(86 12) rotate(14)">
              <circle cx="5" cy="5" r="2" />
              <circle cx="15" cy="15" r="2" />
              <path d="M16 4 4 16" />
            </g>
            <g transform="translate(20 86) rotate(10)">
              <path d="M2 12V4a2 2 0 0 1 2-2h9l12 10-12 10H4a2 2 0 0 1-2-2z" />
              <circle cx="8" cy="12" r="2" />
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#wf-pattern)" />
    </svg>
  );
}

/** The purple pattern with one white card, for the store's login. */
export function LoginFrame({
  title = "أهلاً فيك",
  text,
  children,
}: {
  title?: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-brand-50 px-4 pt-[72px] pb-12 md:px-6 md:py-16">
      <Pattern />
      <div aria-hidden="true" className="md:hidden">
        <Tag size={56} className="top-9 left-[18px] -rotate-16" />
        <Tag size={48} className="top-[150px] -right-2 rotate-14" />
        <Tag size={52} className="bottom-10 left-7 rotate-10" />
      </div>
      <div aria-hidden="true" className="max-md:hidden">
        <Tag size={84} className="top-[18%] left-[calc(50%-360px)] -rotate-16" />
        <Tag size={72} className="top-[58%] right-[calc(50%-380px)] rotate-12" />
        <Tag size={56} className="bottom-[10%] left-[calc(50%-300px)] rotate-8" />
        <Tag size={48} className="top-[9%] right-[calc(50%-300px)] -rotate-6" />
      </div>
      <main className="relative z-2 flex w-full max-w-[440px] flex-col gap-4 rounded-[28px] bg-white px-[22px] pt-7 pb-5 shadow-[0_24px_64px_rgba(59,15,122,0.12)] md:px-9 md:pt-9 md:pb-7">
        <div className="flex flex-col items-center gap-2 text-center">
          <Image
            src="/logo.jpg"
            alt="وفرلي"
            width={72}
            height={72}
            priority
            className="rounded-[20px]"
          />
          <span className="inline-flex h-[26px] items-center rounded-full bg-accent-500 px-2.5 text-[12px] font-extrabold">
            لوحة المحل
          </span>
          <h1 className="mt-1 text-[26px] leading-[38px] font-extrabold">{title}</h1>
          {text ? <p className="text-[15px] leading-6 text-ink-muted">{text}</p> : null}
        </div>
        {children}
      </main>
      <p className="absolute inset-x-0 bottom-5 z-2 text-center text-[13px] font-semibold text-ink-muted max-md:hidden">
        وفرلي · لوحة المحل للمحلات المشتركة بس
      </p>
    </div>
  );
}
