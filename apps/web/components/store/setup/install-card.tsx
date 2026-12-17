"use client";

import { cn } from "cn";
import Image from "next/image";
import type { ReactNode } from "react";
import { Icon } from "@/components/panel/icon";
import { useToast } from "@/components/panel/toast";
import { Button } from "@/components/ui/button";
import { SetupCard } from "./frame";

const Line = ({ className }: { className?: string }) => (
  <span className={cn("block h-1.5 rounded-[3px] bg-line", className)} />
);

const PICTURES: { text: string; picture: ReactNode }[] = [
  {
    text: "اضغط على ⋮ بأعلى المتصفح",
    picture: (
      <>
        <span className="absolute inset-x-2.5 top-3 flex h-7 items-center justify-between rounded-[10px] bg-white px-2">
          <Line className="w-[50px]" />
          <span className="inline-flex size-[22px] items-center justify-center rounded-full bg-accent-500 text-[16px] leading-none font-extrabold">
            ⋮
          </span>
        </span>
        <span className="absolute inset-x-2.5 top-[50px] flex flex-col gap-1.5">
          <Line />
          <Line className="w-[70%]" />
        </span>
      </>
    ),
  },
  {
    text: 'اختار "إضافة إلى الشاشة الرئيسية"',
    picture: (
      <span className="absolute inset-x-2.5 top-2.5 flex flex-col gap-[5px] rounded-[10px] bg-white p-1.5">
        <span className="h-3.5 rounded-[5px] bg-brand-50" />
        <span className="flex h-[22px] items-center gap-1 rounded-md border-[1.5px] border-brand-500 bg-brand-100 px-1.5">
          <span className="size-2.5 rounded-[3px] bg-brand-500" />
          <span className="h-[5px] flex-1 rounded-[3px] bg-brand-500" />
        </span>
        <span className="h-3.5 rounded-[5px] bg-brand-50" />
      </span>
    ),
  },
  {
    text: "افتح اللوحة من أيقونة وفرلي",
    picture: (
      <span className="absolute inset-x-3.5 top-3 grid grid-cols-4 gap-2">
        {Array.from({ length: 6 }, (_, index) =>
          index === 2 ? (
            <Image
              key={index}
              src="/logo.jpg"
              alt=""
              width={24}
              height={24}
              className="aspect-square w-full rounded-[7px] ring-2 ring-accent-500"
            />
          ) : (
            <span key={index} className="aspect-square rounded-[7px] bg-line" />
          ),
        )}
      </span>
    ),
  },
];

/** From the design. The button gets its real work in section 2.5 (PWA and Web Push). */
export function InstallCard() {
  const toast = useToast();
  return (
    <SetupCard title="ثبّت اللوحة على موبايلك" text="بتصير متل التطبيق، بتفتحها بضغطة.">
      <ol className="grid grid-cols-3 gap-2.5">
        {PICTURES.map(({ text, picture }, index) => (
          <li key={text} className="flex flex-col gap-2">
            <div
              aria-hidden="true"
              className="relative h-24 overflow-hidden rounded-[14px] bg-brand-50"
            >
              {picture}
            </div>
            <span className="flex items-start gap-1.5 text-[12px] leading-[18px] font-bold">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[11px] font-extrabold text-white">
                {index + 1}
              </span>
              {text}
            </span>
          </li>
        ))}
      </ol>
      <Button
        size="lg"
        block
        className="h-[60px] text-[18px]"
        onClick={() => toast.done("الإشعارات لسا مو جاهزة، منخبرك أول ما تشتغل")}
      >
        <Icon name="bell" size={24} stroke={2.2} />
        فعّل الإشعارات
      </Button>
      <p
        role="note"
        className="flex items-start gap-2 rounded-[14px] bg-accent-100 px-3.5 py-3 text-[13px] leading-[21px] font-bold text-accent-ink"
      >
        <Icon name="info" size={18} className="mt-px shrink-0" />
        بدون إشعارات ما رح تسمع صوت الطلبات الجديدة، وممكن تفوتك طلبات.
      </p>
    </SetupCard>
  );
}
