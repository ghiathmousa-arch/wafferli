import { LandingIcon } from "./icons";
import { SECTIONS } from "./links";
import { MobileMenu } from "./mobile-menu";
import { Logo } from "./parts";

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex h-16 max-w-[1344px] items-center justify-between gap-6 px-4 lg:h-21 lg:px-8">
        <a href="#top" className="focus-ring flex items-center gap-2.5 rounded-[14px] lg:gap-3">
          <Logo
            eager
            className="size-10 rounded-[11px] lg:size-13 lg:rounded-[14px]"
            name="text-[22px] font-extrabold text-brand-500 lg:text-[26px] lg:leading-none"
          />
        </a>
        <nav aria-label="أقسام الصفحة" className="hidden items-center gap-9 font-semibold lg:flex">
          {SECTIONS.map(({ href, label }) => (
            <a key={href} href={href} className="focus-ring hover:text-brand-500">
              {label}
            </a>
          ))}
        </nav>
        <a
          href="#download"
          className="focus-ring hidden h-12 items-center gap-2 rounded-2xl bg-brand-500 px-[22px] font-bold whitespace-nowrap text-on-brand hover:bg-brand-700 lg:inline-flex"
        >
          <LandingIcon name="download" strokeWidth={2} className="size-5" />
          حمّل التطبيق
        </a>
        <MobileMenu />
      </div>
    </header>
  );
}
