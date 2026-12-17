import { Icon } from "@/components/panel/icon";
import { supportUrl } from "@/lib/support";
import { LandingIcon } from "./icons";
import { LEGAL, SOCIAL, supportPhone } from "./links";
import { Logo } from "./parts";

export function ForStores() {
  return (
    <section
      id="stores"
      className="scroll-mt-16 bg-surface px-4 pb-12 lg:scroll-mt-28 lg:px-8 lg:pb-26"
    >
      <div className="relative mx-auto flex max-w-[1408px] flex-col gap-3.5 overflow-hidden rounded-xl bg-brand-500 px-6 py-8 text-on-brand lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:rounded-[32px] lg:p-16">
        <div className="absolute -top-20 -left-[70px] size-45 rounded-full bg-brand-700 lg:top-auto lg:-bottom-30 lg:-left-15 lg:size-65" />
        <div className="absolute -bottom-4 left-10 h-11 w-[110px] rounded-pill bg-accent-500 lg:-top-6 lg:bottom-auto lg:left-[150px] lg:h-18 lg:w-45" />
        <div className="relative flex flex-col gap-3.5 lg:max-w-[620px] lg:gap-3">
          <h2 className="text-[28px] leading-[42px] font-extrabold lg:text-[44px] lg:leading-15">
            عندك محل؟ <br className="lg:hidden" />
            انضم لوفرلي
          </h2>
          <p className="text-base leading-7 text-brand-100 lg:text-[19px] lg:leading-8">
            اعرض عروضك لزباين جداد بكل الشام، والانضمام مجاني.
          </p>
        </div>
        {supportUrl && (
          <a
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="relative mt-1.5 mb-3.5 flex h-14 items-center justify-center gap-2.5 rounded-2xl bg-surface text-[17px] font-extrabold text-brand-700 outline-offset-2 outline-white hover:bg-brand-100 focus-visible:outline-2 lg:my-0 lg:h-15 lg:rounded-[18px] lg:px-8 lg:text-lg"
          >
            <LandingIcon name="chat" strokeWidth={2} className="size-[22px] lg:size-6" />
            تواصل معنا
          </a>
        )}
      </div>
    </section>
  );
}

const link = "outline-offset-2 outline-white hover:underline focus-visible:outline-2";
const heading = "hidden text-sm font-bold text-brand-100 lg:block";

export function Footer() {
  return (
    <footer className="bg-brand-700 px-4 pt-10 pb-8 text-on-brand lg:px-8 lg:pt-16">
      <div className="mx-auto flex max-w-7xl flex-col gap-7 lg:gap-10">
        <div className="flex flex-col gap-7 lg:flex-row lg:justify-between lg:gap-10">
          <div className="flex flex-col gap-3 lg:max-w-[360px] lg:gap-3.5">
            <div className="flex items-center gap-2.5 lg:gap-3">
              <Logo
                className="size-11 rounded-[12px] lg:size-13 lg:rounded-[14px]"
                name="text-[22px] font-extrabold lg:text-[26px]"
              />
            </div>
            <p className="text-[15px] leading-[26px] text-brand-100 lg:text-base lg:leading-7">
              كل عروض الشام بمكان واحد. اطلب، والمحل بيوصّلك.
            </p>
            <div className="flex flex-wrap gap-2 lg:gap-2.5">
              {SOCIAL.map(({ href, label }) => (
                <a
                  key={label}
                  href={href}
                  className={`flex size-12 items-center justify-center rounded-full bg-surface text-center text-[10px] leading-3 font-bold text-brand-700 ${link}`}
                >
                  {label}
                </a>
              ))}
            </div>
          </div>
          <nav
            aria-label="روابط قانونية"
            className="flex flex-col text-base font-semibold lg:gap-3"
          >
            <span className={heading}>المعلومات</span>
            {LEGAL.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                className={`flex min-h-11 items-center lg:min-h-0 lg:leading-[30px] ${link}`}
              >
                {label}
              </a>
            ))}
          </nav>
          {supportUrl && (
            <div className="flex flex-col gap-3">
              <span className={heading}>تواصل معنا</span>
              <a
                href={supportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-11 items-center gap-2.5 text-lg font-bold lg:min-h-0 ${link}`}
              >
                <Icon name="phone" />
                <span dir="ltr">{supportPhone}</span>
              </a>
            </div>
          )}
        </div>
        <p className="border-t border-brand-100/20 pt-5 text-[13px] text-brand-100 lg:pt-6 lg:text-sm">
          © 2026 وفرلي. كل الحقوق محفوظة.
        </p>
      </div>
    </footer>
  );
}
