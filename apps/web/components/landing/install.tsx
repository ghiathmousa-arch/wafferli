import { SectionHeading } from "./parts";

/**
 * The tabs are radio buttons and CSS, so they work before (and without) JavaScript.
 * Tailwind finds class names by reading this file: they must be written out in full.
 */
const BRANDS = [
  {
    id: "samsung",
    name: "سامسونج",
    path: "الإعدادات ← التطبيقات ← الوصول الخاص ← تثبيت تطبيقات غير معروفة",
    input: "peer/samsung",
    tabs: "peer-checked/samsung:[&_[for=phone-samsung]]:bg-brand-500 peer-checked/samsung:[&_[for=phone-samsung]]:text-on-brand peer-focus-visible/samsung:[&_[for=phone-samsung]]:outline-2",
    panel: "peer-checked/samsung:grid",
  },
  {
    id: "xiaomi",
    name: "شاومي",
    path: "الإعدادات ← حماية الخصوصية ← أذونات خاصة ← تثبيت تطبيقات غير معروفة",
    input: "peer/xiaomi",
    tabs: "peer-checked/xiaomi:[&_[for=phone-xiaomi]]:bg-brand-500 peer-checked/xiaomi:[&_[for=phone-xiaomi]]:text-on-brand peer-focus-visible/xiaomi:[&_[for=phone-xiaomi]]:outline-2",
    panel: "peer-checked/xiaomi:grid",
  },
  {
    id: "other",
    name: "غيره",
    path: 'إذا ما طلع التنبيه: دوّر بالإعدادات على "تثبيت تطبيقات غير معروفة"',
    input: "peer/other",
    tabs: "peer-checked/other:[&_[for=phone-other]]:bg-brand-500 peer-checked/other:[&_[for=phone-other]]:text-on-brand peer-focus-visible/other:[&_[for=phone-other]]:outline-2",
    panel: "peer-checked/other:grid",
  },
];
const tabs = BRANDS.map((brand) => brand.tabs).join(" ");

const STEPS = [
  {
    title: "حمّل الملف",
    text: 'اضغط "حمّل التطبيق" بهالصفحة، وافتح ملف وفرلي من الإشعارات أو من التنزيلات.',
    picture: "تنبيه انتهاء التنزيل",
  },
  {
    title: "اسمح بالتثبيت من مصادر غير معروفة",
    text: 'لما يطلع التنبيه اضغط "الإعدادات"، وفعّل "السماح من هذا المصدر" وارجع.',
    picture: "إعداد السماح من هذا المصدر",
    showsPath: true,
  },
  {
    title: "إذا ظهر تحذير Play Protect",
    text: 'اضغط "تفاصيل إضافية" ثم "ثبّت على أي حال". التحذير بيطلع لأن التطبيق مو من Google Play.',
    picture: "تحذير Play Protect",
  },
  {
    title: "افتح التطبيق وأنشئ حساب",
    text: "رقم موبايلك وكلمة سر بس، بلا كود تفعيل.",
    picture: "شاشة إنشاء حساب",
  },
];

export function Install() {
  return (
    <section
      id="install"
      className="scroll-mt-16 bg-surface px-4 py-12 lg:scroll-mt-21 lg:px-8 lg:pt-22 lg:pb-26"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-5 lg:gap-10">
        <SectionHeading title="طريقة التثبيت" />
        <fieldset className="relative min-w-0">
          <legend className="sr-only">نوع الموبايل</legend>
          {BRANDS.map(({ id, input }, index) => (
            <input
              key={id}
              type="radio"
              name="phone"
              id={`phone-${id}`}
              defaultChecked={index === 0}
              className={`sr-only ${input}`}
            />
          ))}
          <div
            className={`mb-5 flex gap-1.5 rounded-[20px] border border-line bg-brand-50 p-1.5 lg:mx-auto lg:mb-10 lg:w-fit ${tabs}`}
          >
            {BRANDS.map(({ id, name }) => (
              <label
                key={id}
                htmlFor={`phone-${id}`}
                className="flex h-12 flex-1 cursor-pointer items-center justify-center rounded-[14px] px-2 font-bold outline-offset-2 outline-focus-ring lg:min-w-30 lg:flex-none lg:px-[22px]"
              >
                {name}
              </label>
            ))}
          </div>
          {BRANDS.map(({ id, name, path, panel }) => (
            <ol key={id} className={`hidden gap-3 lg:grid-cols-2 lg:gap-6 xl:grid-cols-4 ${panel}`}>
              {STEPS.map(({ title, text, picture, showsPath }, index) => (
                <li
                  key={title}
                  className="flex items-start gap-3.5 rounded-[20px] bg-brand-50 p-4 lg:flex-col lg:items-stretch lg:gap-3 lg:rounded-xl lg:p-6"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2 lg:flex-none lg:gap-3 lg:pb-2">
                    <div className="flex items-center gap-2.5 lg:gap-3">
                      <span className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-500 text-[15px] font-extrabold text-on-brand lg:size-10 lg:text-lg">
                        {index + 1}
                      </span>
                      <h3 className="text-base leading-6 font-extrabold lg:text-lg lg:leading-7">
                        {title}
                      </h3>
                    </div>
                    <p className="text-sm leading-6 text-ink-muted lg:text-[15px] lg:leading-[26px]">
                      {text}
                    </p>
                    {showsPath && (
                      <p className="rounded-[10px] bg-surface px-2.5 py-2 text-xs leading-5 font-semibold text-brand-700 lg:rounded-[12px] lg:px-3 lg:py-2.5 lg:text-[13px] lg:leading-[22px]">
                        {path}
                      </p>
                    )}
                  </div>
                  {/* TODO: a real screenshot of this step on each brand, with next/image. */}
                  <div className="w-28 flex-none rounded-xl bg-ink p-1.5 lg:mx-auto lg:mt-auto lg:w-[202px] lg:rounded-[30px] lg:p-[7px]">
                    <div className="flex aspect-9/19 items-center justify-center rounded-[19px] bg-brand-100 p-2.5 text-center text-xs leading-[18px] font-bold text-brand-700 lg:rounded-xl lg:p-4 lg:text-[13px] lg:leading-5">
                      لقطة شاشة {name}: {picture}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ))}
        </fieldset>
      </div>
    </section>
  );
}
