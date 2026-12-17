"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { FieldError } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { compressImage } from "@/components/panel/image-upload";
import { Spinner } from "@/components/panel/spinner";
import { errorMessage } from "@/lib/api/errors";

const CHOICES = [
  { icon: "camera", label: "صوّر بالكاميرا", capture: "environment" },
  { icon: "image", label: "اختار من المعرض", capture: undefined },
] as const;

/** Hands back a compressed picture. It is uploaded later, when the store exists. */
export function LogoPicker({
  current,
  onPick,
  disabled,
}: {
  /** The logo that is saved already. */
  current: string | null;
  onPick: (file: File) => void;
  disabled: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const small = await compressImage(file);
      setPreview(URL.createObjectURL(small));
      onPick(small);
      setOpen(false);
    } catch (reason) {
      setError(errorMessage(reason));
    }
    setBusy(false);
  }

  const picture = preview ?? current;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[14px] leading-5 font-bold">لوغو المحل</span>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-busy={busy || undefined}
        disabled={disabled}
        onClick={() => !busy && setOpen(!open)}
        className="focus-ring flex min-h-[104px] items-center gap-3.5 rounded-[20px] border-[1.5px] border-dashed border-line-strong bg-brand-50 p-3.5 text-start disabled:opacity-60"
      >
        <span className="inline-flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-brand-500 shadow-[0_2px_8px_rgba(59,15,122,0.08)]">
          {busy ? (
            <Spinner />
          ) : picture ? (
            // A local preview, or a picture that Cloudinary already made small.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture} alt="" className="size-full object-cover" />
          ) : (
            <Icon name="camera" size={30} stroke={1.8} />
          )}
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="text-[15px] leading-[23px] font-extrabold">
            {busy ? "عم نجهّز الصورة…" : picture ? "غيّر لوغو المحل" : "أضف لوغو المحل"}
          </span>
          <span className="text-[13px] leading-5 font-semibold text-ink-soft">
            صوّر اللوغو، أو اختاره من المعرض
          </span>
        </span>
      </button>
      <div id={id} hidden={!open} className="flex gap-2 [&[hidden]]:hidden">
        {CHOICES.map(({ icon, label, capture }, index) => (
          <Fragment key={label}>
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => inputs.current[index]?.click()}
              className="focus-ring flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-line-strong bg-white text-[14px] font-bold"
            >
              <Icon name={icon} />
              {label}
            </button>
            <input
              ref={(node) => {
                inputs.current[index] = node;
              }}
              type="file"
              accept="image/*"
              capture={capture}
              hidden
              data-testid={`logo-${icon}`}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = ""; // so that the same picture can be picked again
                void pick(file);
              }}
            />
          </Fragment>
        ))}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}
