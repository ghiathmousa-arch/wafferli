import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Spinner } from "@/components/panel/spinner";

/** Sizes and colors from docs/design/screens (DashBlocks and the Admin screens). */
export const buttonVariants = cva(
  "focus-ring inline-flex shrink-0 items-center justify-center gap-2 font-extrabold whitespace-nowrap transition-colors select-none disabled:cursor-not-allowed disabled:bg-disabled-fill disabled:text-ink-muted disabled:shadow-none",
  {
    variants: {
      variant: {
        primary: "bg-brand-500 text-white hover:bg-brand-700 active:bg-brand-700",
        secondary: "bg-brand-100 text-brand-700 hover:bg-[#e2d8f4] active:bg-[#e2d8f4]",
        success: "bg-success-600 text-white hover:bg-success-800 active:bg-success-800",
        danger: "bg-danger-600 text-white hover:bg-[#8a1a12] active:bg-[#8a1a12]",
        "danger-soft": "bg-danger-100 text-danger-600 hover:bg-[#fbd3cf] active:bg-[#fbd3cf]",
        link: "bg-transparent text-brand-500 hover:underline disabled:bg-transparent",
      },
      size: {
        lg: "h-14 rounded-[16px] px-5 text-[17px]",
        md: "h-12 rounded-[14px] px-4 text-[16px]",
        sm: "h-11 rounded-[14px] px-3.5 text-[15px]",
        /** Admin panel, for a mouse. */
        admin: "h-10 gap-1.5 rounded-[12px] px-3.5 text-[14px]",
        "admin-lg": "h-11 gap-1.5 rounded-[12px] px-3.5 text-[14px]",
        "admin-sm": "h-8 gap-1.5 rounded-[12px] px-3 text-[13px]",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
type Variants = VariantProps<typeof buttonVariants>;

/** `loading` keeps the keyboard focus, which `disabled` would throw away. */
export function Button({
  className,
  variant,
  size,
  block,
  loading = false,
  children,
  type = "button",
  onClick,
  ...props
}: ComponentProps<"button"> & Variants & { loading?: boolean }) {
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      className={cn(
        buttonVariants({ variant, size, block }),
        loading && "cursor-progress opacity-85",
        className,
      )}
      onClick={loading ? (event) => event.preventDefault() : onClick}
      {...props}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  className,
  variant,
  size,
  block,
  ...props
}: ComponentProps<typeof Link> & Variants) {
  return <Link className={cn(buttonVariants({ variant, size, block }), className)} {...props} />;
}
