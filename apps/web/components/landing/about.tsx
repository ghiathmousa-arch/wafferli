import { Icon } from "@/components/panel/icon";
import { LandingIcon } from "./icons";
import { AppScreen, SectionHeading } from "./parts";

const STEPS = [
  {
    icon: <LandingIcon name="offer" strokeWidth={1.8} className="size-[26px] lg:size-[30px]" />,
    title: "تصفّح العروض",
    text: "كل عروض محلات الشام بمكان واحد.",
  },
  {
    icon: <LandingIcon name="order" strokeWidth={1.8} className="size-[26px] lg:size-[30px]" />,
    title: "اطلب من التطبيق",
    text: "اختار عرضك واطلبه بثواني.",
  },
  {
    icon: <Icon name="truck" stroke={1.8} className="size-[26px] lg:size-[30px]" />,
    title: "استلم وادفع عند الاستلام",
    text: "المحل بيوصّلك الطلب لباب البيت.",
  },
];

export function HowItWorks() {
  return (
    <section
      id="how"
      className="scroll-mt-16 bg-surface px-4 py-12 lg:scroll-mt-21 lg:px-8 lg:py-22"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:gap-12">
        <SectionHeading title="كيف بيشتغل وفرلي؟">تلات خطوات، والعرض بيوصلك لعندك.</SectionHeading>
        <ol className="grid gap-3 lg:grid-cols-3 lg:gap-6">
          {STEPS.map(({ icon, title, text }, index) => (
            <li
              key={title}
              className="relative flex items-start gap-3.5 rounded-[20px] bg-brand-50 p-[18px] lg:flex-col lg:rounded-xl lg:p-8"
            >
              <span className="flex size-13 flex-none items-center justify-center rounded-2xl bg-brand-100 text-brand-500 lg:size-15 lg:rounded-[18px]">
                {icon}
              </span>
              <div className="flex flex-col gap-0.5 lg:gap-3.5">
                <p className="text-[13px] leading-5 font-extrabold text-brand-500 lg:absolute lg:top-10 lg:left-8 lg:text-[44px] lg:leading-none">
                  <span className="lg:sr-only">الخطوة </span>
                  {index + 1}
                </p>
                <h3 className="text-lg leading-7 font-extrabold lg:text-[22px] lg:leading-[34px]">
                  {title}
                </h3>
                <p className="text-[15px] leading-[26px] text-ink-muted lg:text-base lg:leading-7">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const SCREENS = [
  { screen: "home", title: "الرئيسية", text: "عرض اليوم وأقوى الخصومات من أول نظرة." },
  { screen: "offer", title: "تفاصيل العرض", text: "السعر قبل وبعد، والمدة الباقية، والخيارات." },
  { screen: "tracking", title: "تتبّع الطلب", text: "بتعرف وين صار طلبك خطوة بخطوة." },
] as const;

export function Screens() {
  return (
    <section id="screens" className="flex flex-col gap-6 py-12 lg:gap-14 lg:pt-22 lg:pb-28">
      <SectionHeading title="شوف التطبيق من جوّا">
        <span className="lg:hidden">اسحب لتشوف باقي الشاشات.</span>
        <span className="hidden lg:inline">بسيط، بالعربي، ومعمول للموبايل.</span>
      </SectionHeading>
      {/* The side padding lets the first and the last screen stop in the middle. */}
      <div
        role="group"
        aria-label="شاشات التطبيق"
        tabIndex={0}
        className="focus-ring flex snap-x snap-mandatory gap-5 overflow-x-auto px-[calc(50%-150px)] pt-1 pb-4 lg:snap-none lg:justify-center lg:gap-6 lg:overflow-visible lg:p-0 xl:gap-18"
      >
        {SCREENS.map(({ screen, title, text }) => (
          <figure
            key={screen}
            className="flex w-[300px] flex-none snap-center flex-col items-center gap-4 lg:gap-6 lg:odd:pt-14"
          >
            <AppScreen
              screen={screen}
              className="shadow-[0_12px_28px_rgba(59,15,122,0.12)] lg:shadow-raised"
            />
            <figcaption className="flex flex-col gap-0.5 text-center lg:gap-1">
              <strong className="text-lg leading-7 font-extrabold lg:text-xl lg:leading-[30px]">
                {title}
              </strong>
              <span className="text-[15px] leading-6 text-ink-muted lg:text-base lg:leading-[26px]">
                {text}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

const TRUST = [
  {
    icon: "bell",
    title: "ما منطلب غير صلاحية الإشعارات",
    text: "لا موقع، ولا صور، ولا جهات اتصال. بس إشعارات طلبك.",
  },
  {
    icon: "cash",
    title: "الدفع نقداً عند الاستلام",
    text: "بتدفع لما يوصلك الطلب وتشوفه بعينك.",
  },
  {
    icon: "store",
    title: "محلات حقيقية بنتحقق منها",
    text: "كل محل بينضم بدعوة منا، ومنتابع عروضه وتقييماته.",
  },
] as const;

export function Trust() {
  return (
    <section id="trust" className="px-4 py-12 lg:px-8 lg:py-22">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:gap-10">
        <SectionHeading title="ليش فيك تثق بوفرلي">
          تطبيق بسيط، ما بياخد غير اللي بيلزمه.
        </SectionHeading>
        <ul className="grid gap-3 lg:grid-cols-3 lg:gap-6">
          {TRUST.map(({ icon, title, text }) => (
            <li
              key={icon}
              className="flex flex-col gap-3 rounded-xl bg-surface p-5 shadow-card lg:p-7"
            >
              <span className="flex size-13 items-center justify-center rounded-2xl bg-brand-100 text-brand-500">
                <Icon name={icon} size={26} stroke={1.8} />
              </span>
              <h3 className="text-lg leading-7 font-extrabold">{title}</h3>
              <p className="text-[15px] leading-[26px] text-ink-muted">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
