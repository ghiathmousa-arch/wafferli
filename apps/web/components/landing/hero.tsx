import { Fragment } from "react";
import { renderSVG } from "uqr";
import { Icon } from "@/components/panel/icon";
import { appRelease } from "@/lib/app-release";
import { LandingIcon } from "./icons";
import { AppScreen } from "./parts";

const { apkUrl, sizeMb, updatedAt, version } = appRelease;
/** Only what is set; nothing at all before the first release. */
const details = [
  version ? (
    <>
      الإصدار <span dir="ltr">{version}</span>
    </>
  ) : null,
  sizeMb ? (
    <>
      <span className="hidden lg:inline">الحجم </span>
      {sizeMb} ميغابايت
    </>
  ) : null,
  updatedAt ? <>آخر تحديث {updatedAt}</> : null,
].filter((detail) => detail !== null);
const qr = `data:image/svg+xml,${encodeURIComponent(renderSVG(apkUrl, { border: 2 }))}`;

export function Hero() {
  return (
    <section
      id="top"
      className="mx-auto flex max-w-[1344px] scroll-mt-21 flex-col gap-[18px] px-4 pt-7 pb-10 lg:flex-row lg:items-center lg:justify-between lg:gap-14 lg:px-8 lg:pt-18 lg:pb-26"
    >
      <div className="flex flex-col gap-[18px] lg:max-w-[640px] lg:flex-1 lg:gap-6">
        <p className="inline-flex h-8 items-center self-start rounded-pill bg-brand-100 px-3 text-[13px] font-bold text-brand-700 lg:h-[34px] lg:px-3.5 lg:text-sm">
          تطبيق أندرويد مجاني · الدفع عند الاستلام
        </p>
        <h1 className="text-[38px] leading-[54px] font-extrabold lg:text-[56px] lg:leading-[72px]">
          كل عروض الشام
          <br />
          <span className="text-brand-500">بمكان واحد</span>
        </h1>
        <p className="text-base leading-7 text-ink-muted lg:max-w-[620px] lg:text-[19px] lg:leading-[34px]">
          اكتشف عروض وخصومات محلات دمشق، من المطاعم للألبسة والسوبرماركت.{" "}
          <br className="hidden lg:inline" />
          اطلب العرض من التطبيق، والمحل بيوصّلك ياه لباب البيت.
        </p>
        <div id="download" className="flex scroll-mt-40 flex-wrap items-center gap-6 lg:mt-2">
          <a
            href={apkUrl}
            download
            className="focus-ring flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-brand-500 text-lg font-extrabold text-on-brand hover:bg-brand-700 lg:h-16 lg:w-auto lg:rounded-[18px] lg:px-9 lg:text-xl lg:shadow-[0_12px_28px_rgba(91,33,182,0.22)]"
          >
            <LandingIcon name="download" className="size-[22px] lg:size-6" />
            حمّل التطبيق
          </a>
          <div className="hidden items-center gap-3.5 rounded-[20px] bg-surface py-2.5 ps-2.5 pe-[18px] shadow-card lg:flex">
            {/* An inline SVG made at build time: next/image has nothing to optimize. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="رمز QR لتحميل التطبيق" width={92} height={92} />
            <p className="flex flex-col gap-0.5">
              <span className="text-base leading-6 font-extrabold">امسح للتحميل</span>
              <span className="text-[13px] leading-5 text-ink-muted">بكاميرا الموبايل</span>
            </p>
          </div>
        </div>
        {details.length > 0 ? (
          <p className="-mt-1.5 text-center text-[13px] leading-5 font-medium text-ink-muted lg:mt-0 lg:text-start lg:text-sm lg:leading-[22px]">
            {details.map((detail, index) => (
              <Fragment key={index}>
                {index > 0 ? <Dot /> : null}
                {detail}
              </Fragment>
            ))}
          </p>
        ) : null}
      </div>

      <div className="relative flex justify-center pt-4 lg:h-[700px] lg:w-[480px] lg:flex-none lg:items-center lg:pt-0">
        <div className="absolute top-[150px] size-[340px] rounded-full bg-brand-100 lg:top-[120px] lg:left-2.5 lg:size-[460px]" />
        <div className="absolute top-[60px] right-0 h-11 w-24 rounded-pill bg-accent-500 lg:top-24 lg:right-2 lg:h-14 lg:w-30" />
        <div className="absolute bottom-22 left-0 hidden size-18 rounded-full bg-brand-500 lg:block" />
        <AppScreen
          screen="home"
          preload
          className="shadow-[0_20px_48px_rgba(59,15,122,0.18)] lg:shadow-[0_24px_56px_rgba(59,15,122,0.18)]"
        />
        <div className="absolute right-0 bottom-26 hidden items-center gap-2.5 rounded-[18px] bg-surface px-4 py-3 shadow-raised lg:flex xl:-right-7">
          <span className="flex size-9 items-center justify-center rounded-full bg-success-100 text-success-600">
            <Icon name="check" stroke={2.4} />
          </span>
          <p className="flex flex-col">
            <span className="text-sm leading-5 font-extrabold">قبل المحل طلبك</span>
            <span className="text-xs leading-[18px] text-ink-muted">بيتزا الشام · المزة</span>
          </p>
        </div>
        <p className="absolute top-[236px] left-0 hidden items-center gap-2.5 rounded-[18px] bg-surface px-4 py-3 shadow-raised lg:flex xl:-left-7">
          <span className="inline-flex h-7 items-center gap-1 rounded-pill bg-accent-500 px-2.5 text-[13px] font-extrabold">
            خصم <span dir="ltr">27%</span>
          </span>
          <span className="text-lg font-extrabold">400 ل.س</span>
          <s className="text-[13px] text-ink-muted">550 ل.س</s>
        </p>
      </div>
    </section>
  );
}

const Dot = () => (
  <span aria-hidden="true" className="lg:mx-2">
    {" · "}
  </span>
);

/** Always at hand on a phone; the desktop has the QR code. */
export function DownloadBar() {
  return (
    <div className="sticky bottom-0 z-20 bg-surface px-4 pt-3 pb-4 shadow-bar lg:hidden">
      <a
        href={apkUrl}
        download
        className="focus-ring flex h-13 items-center justify-center gap-2.5 rounded-2xl bg-brand-500 text-[17px] font-extrabold text-on-brand hover:bg-brand-700"
      >
        <LandingIcon name="download" className="size-5" />
        حمّل التطبيق
        {sizeMb ? <span className="font-semibold text-brand-100">· {sizeMb} ميغابايت</span> : null}
      </a>
    </div>
  );
}
