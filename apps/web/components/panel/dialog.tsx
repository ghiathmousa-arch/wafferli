"use client";

import { Dialog } from "@base-ui/react/dialog";
import { cn } from "cn";
import type { ReactNode } from "react";
import { Icon } from "./icon";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Under the title. */
  text?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

const backdrop =
  "fixed inset-0 z-40 bg-[rgba(30,10,69,0.55)] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none";

/** Centered, for the admin panel. Focus stays inside and Escape closes it. */
export function Modal({ open, onClose, title, text, children, footer, className }: DialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4 leading-[normal]">
          <Dialog.Popup
            className={cn(
              "flex max-h-[min(820px,100%)] w-full max-w-[480px] flex-col overflow-hidden rounded-[20px] bg-white text-ink shadow-[0_30px_80px_rgba(30,10,69,0.35)] outline-none transition-[opacity,scale] duration-200 data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-none",
              className,
            )}
          >
            <div className="flex items-start gap-2.5 border-b border-hairline px-5 pt-4.5 pb-3.5">
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-[18px] leading-7 font-extrabold">
                  {title}
                </Dialog.Title>
                {text ? (
                  <Dialog.Description className="text-[13px] leading-5 font-semibold text-ink-soft">
                    {text}
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close
                aria-label="إغلاق"
                className="focus-ring relative inline-flex size-9 items-center justify-center rounded-[10px] bg-brand-50 text-ink-soft before:absolute before:-inset-1"
              >
                <Icon name="x" size={18} stroke={2.4} />
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-5 py-4">
              {children}
            </div>
            {footer ? (
              <div className="flex gap-2.5 border-t border-hairline px-5 py-3.5">{footer}</div>
            ) : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Slides up from the bottom of a phone; a centered card from 768px. For the store panel. */
export function Sheet({ open, onClose, title, text, children, footer, className }: DialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdrop} />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center leading-[normal] md:items-center md:p-4">
          <Dialog.Popup
            className={cn(
              "flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-white text-ink shadow-raised outline-none transition-transform duration-250 data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none md:max-w-[480px] md:rounded-[24px]",
              className,
            )}
          >
            <span
              aria-hidden="true"
              className="mx-auto mt-2.5 h-[5px] w-11 shrink-0 rounded-full bg-[#d9d1ea] md:hidden"
            />
            <div className="flex items-start justify-between gap-2.5 px-4 pt-3 pb-1">
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-[20px] leading-[30px] font-extrabold">
                  {title}
                </Dialog.Title>
                {text ? (
                  <Dialog.Description className="text-[14px] leading-[22px] text-ink-muted">
                    {text}
                  </Dialog.Description>
                ) : null}
              </div>
              <Dialog.Close
                aria-label="إغلاق"
                className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-brand-50 text-ink-soft"
              >
                <Icon name="x" stroke={2.4} />
              </Dialog.Close>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-auto px-4 py-3">
              {children}
            </div>
            {footer ? <div className="flex flex-col gap-2 px-4 pt-1 pb-5">{footer}</div> : null}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
