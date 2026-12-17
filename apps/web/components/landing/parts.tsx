import Image from "next/image";
import type { ReactNode } from "react";

export function Logo({
  className,
  name,
  eager,
}: {
  className: string;
  name: string;
  eager?: boolean;
}) {
  return (
    <>
      {/* Its name is written next to it. */}
      <Image
        src="/logo.jpg"
        alt=""
        width={52}
        height={52}
        loading={eager ? "eager" : "lazy"}
        className={className}
      />
      <span className={name}>وفرلي</span>
    </>
  );
}

export function SectionHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center lg:gap-2.5">
      <h2 className="text-[28px] leading-[42px] font-extrabold lg:text-[40px] lg:leading-14">
        {title}
      </h2>
      {children && (
        <p className="text-base leading-7 text-ink-muted lg:text-lg lg:leading-[30px]">
          {children}
        </p>
      )}
    </div>
  );
}

// TODO: replace with real screenshots of the app. These were rendered from the Phone* design
// screens, and the food drawings stand in for real offer photos.
const SCREENS = {
  home: { src: "/landing/screen-home.webp", alt: "الشاشة الرئيسية بتطبيق وفرلي" },
  offer: { src: "/landing/screen-offer.webp", alt: "شاشة تفاصيل عرض بتطبيق وفرلي" },
  tracking: { src: "/landing/screen-tracking.webp", alt: "شاشة تتبّع الطلب بتطبيق وفرلي" },
};

export function AppScreen({
  screen,
  preload,
  className = "",
}: {
  screen: keyof typeof SCREENS;
  preload?: boolean;
  className?: string;
}) {
  const { src, alt } = SCREENS[screen];
  return (
    <Image
      src={src}
      alt={alt}
      width={300}
      height={640}
      preload={preload}
      fetchPriority={preload ? "high" : undefined}
      className={`relative max-w-none rounded-[44px] ${className}`}
    />
  );
}
