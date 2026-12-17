"use client";

import { LandingIcon } from "./icons";
import { SECTIONS } from "./links";

/** Opens without JavaScript; the script only closes it after a link is chosen. */
export function MobileMenu() {
  return (
    <details className="lg:hidden">
      <summary
        aria-label="القائمة"
        className="focus-ring flex size-11 cursor-pointer list-none items-center justify-center rounded-[14px] bg-brand-50 [&::-webkit-details-marker]:hidden"
      >
        <LandingIcon name="menu" className="size-[22px]" />
      </summary>
      <nav
        aria-label="أقسام الصفحة"
        className="absolute inset-x-0 top-full border-b border-line bg-surface px-4 pb-3"
        onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
      >
        {SECTIONS.map(({ href, label }) => (
          <a
            key={href}
            href={href}
            className="focus-ring flex h-13 items-center border-b border-line px-2 text-[17px] font-bold"
          >
            {label}
          </a>
        ))}
      </nav>
    </details>
  );
}
