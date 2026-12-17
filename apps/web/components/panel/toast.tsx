"use client";

import { cn } from "cn";
import { createContext, use, useState, type ReactNode } from "react";
import { errorMessage } from "@/lib/api/errors";
import { Icon } from "./icon";

interface ToastAction {
  label: string;
  run: () => void;
}
interface Toast {
  id: number;
  text: string;
  tone: "done" | "error";
  action?: ToastAction | undefined;
}

/** One at a time: a new one replaces the one on screen. */
function createToaster(show: (toast: Toast | null) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let id = 0;
  const dismiss = () => {
    clearTimeout(timer);
    show(null);
  };
  const open = (toast: Omit<Toast, "id">, ms: number) => {
    clearTimeout(timer);
    id += 1;
    show({ ...toast, id });
    timer = setTimeout(() => show(null), ms);
  };
  return {
    done: (text: string, action?: ToastAction) =>
      open({ text, action, tone: "done" }, action ? 6000 : 3500),
    /** Takes whatever was thrown and shows its Arabic message. */
    failed: (error: unknown) => open({ text: errorMessage(error), tone: "error" }, 6000),
    dismiss,
  };
}
type Toaster = ReturnType<typeof createToaster>;

const ToastContext = createContext<Toaster | null>(null);

export function useToast(): Toaster {
  const toaster = use(ToastContext);
  if (!toaster) throw new Error("useToast needs a ToastProvider");
  return toaster;
}

/** The dark bar from DashOffers ("انحذف …  تراجع"), used for every short answer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [toaster] = useState(() => createToaster(setToast));

  return (
    <ToastContext value={toaster}>
      {children}
      <div
        aria-live={toast?.tone === "error" ? "assertive" : "polite"}
        className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-60 flex justify-center px-4 leading-[normal]"
      >
        {toast ? (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex min-h-[52px] w-full max-w-[420px] animate-in items-center gap-2.5 rounded-[16px] ps-4 pe-2 text-[14px] font-bold text-white shadow-raised duration-200 fade-in slide-in-from-bottom-2 motion-reduce:animate-none",
              toast.tone === "error" ? "bg-danger-600" : "bg-ink",
            )}
          >
            <Icon
              name={toast.tone === "error" ? "alert" : "check"}
              size={18}
              stroke={2.4}
              className="shrink-0"
            />
            <span className="flex-1 py-2">{toast.text}</span>
            {toast.action ? (
              <button
                type="button"
                className="min-h-11 rounded-lg px-3 text-[15px] font-extrabold underline outline-offset-2 outline-white focus-visible:outline-2"
                onClick={() => {
                  toast.action?.run();
                  toaster.dismiss();
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToastContext>
  );
}
