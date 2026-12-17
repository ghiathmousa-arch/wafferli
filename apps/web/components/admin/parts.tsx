"use client";

import { cn } from "cn";
import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "@/components/panel/icon";
import { Bone, ErrorState, Loading } from "@/components/panel/states";
import { Button } from "@/components/ui/button";

export const cardClass = "rounded-[16px] bg-white shadow-admin";

interface Tab {
  label: string;
  /** Missing = comes in a later phase. */
  href?: string;
}
/** Parts of one section, each with its own address. */
export function Tabs({ label, tabs, current }: { label: string; tabs: Tab[]; current: string }) {
  return (
    <nav
      aria-label={label}
      className="flex shrink-0 gap-[22px] overflow-x-auto border-b border-line"
    >
      {tabs.map(({ href, label: text }) => {
        const base =
          "inline-flex h-[47px] shrink-0 items-center gap-1.5 border-b-[3px] px-1 text-[14px] whitespace-nowrap";
        if (!href) {
          return (
            <span
              key={text}
              aria-disabled="true"
              className={cn(base, "border-transparent font-bold text-ink-muted/70")}
            >
              {text}
              <span className="text-[11px]">قريباً</span>
            </span>
          );
        }
        const active = href === current;
        return (
          <Link
            key={text}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              base,
              "rounded-t-[6px] outline-brand-500 focus-visible:outline-2 focus-visible:-outline-offset-2",
              active
                ? "border-brand-500 font-extrabold text-brand-700"
                : "border-transparent font-bold text-ink-soft hover:text-brand-700",
            )}
          >
            {text}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pills above a table, with how many rows each one has. */
export function Filters<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count?: number | undefined }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={cn(
              "focus-ring relative inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] px-3 text-[13px] font-extrabold whitespace-nowrap before:absolute before:-inset-y-1 before:inset-x-0",
              on
                ? "border-brand-500 bg-brand-500 text-white"
                : "border-[#d9d1ea] bg-white text-brand-700 hover:bg-brand-50",
            )}
          >
            {option.label}
            {option.count === undefined ? null : (
              <span
                className={cn(
                  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px]",
                  on ? "bg-white/22" : "bg-brand-100",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** A filter next to the search, at the same height. */
export function FilterSelect({
  label,
  className,
  children,
  ...props
}: ComponentProps<"select"> & { label: string }) {
  return (
    <div className={cn("relative w-full", className)}>
      <select
        aria-label={label}
        {...props}
        className="focus-ring h-[43px] w-full cursor-pointer appearance-none truncate rounded-[12px] border-[1.5px] border-[#d9d1ea] bg-white ps-3 pe-9 text-[14px] font-bold"
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        stroke={2.4}
        className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

export function SearchBox({
  label,
  className,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <div
      className={cn(
        "focus-ring-within flex h-10 w-full items-center gap-2 rounded-[12px] border-[1.5px] border-[#d9d1ea] bg-white px-3 text-ink-soft",
        className,
      )}
    >
      <Icon name="search" size={17} stroke={2.2} className="shrink-0" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        {...props}
        className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-subtle"
      />
    </div>
  );
}

interface Column {
  label: string;
  /** A CSS grid track: "120px", "minmax(0,1.3fr)". */
  width: string;
  /** For a column without a visible title. */
  hidden?: boolean;
}

/**
 * A table drawn as a grid. On a narrow screen it scrolls sideways inside its
 * card, from `minWidth` down.
 */
export function Table({
  label,
  columns,
  minWidth,
  children,
  footer,
}: {
  label: string;
  columns: Column[];
  minWidth: number;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className={cn(cardClass, "shrink-0 overflow-x-auto px-2.5 pt-1.5 pb-2")}>
      <div
        role="table"
        aria-label={label}
        className="text-[13px] leading-5"
        style={
          {
            minWidth,
            "--cols": columns.map(({ width }) => width).join(" "),
          } as CSSProperties
        }
      >
        <div
          role="row"
          className="grid h-[41px] grid-cols-(--cols) items-center border-b border-line px-2"
        >
          {columns.map(({ label: text, hidden }) => (
            <span
              key={text}
              role="columnheader"
              className="px-2.5 text-[12px] font-extrabold whitespace-nowrap text-ink-soft"
            >
              {hidden ? <span className="sr-only">{text}</span> : text}
            </span>
          ))}
        </div>
        {children}
      </div>
      {footer}
    </section>
  );
}

const rowClass =
  "relative grid min-h-[53px] grid-cols-(--cols) items-center border-b border-[#f1edf8] px-2";
/** `hover` is for rows that open a page: their link covers the whole row. */
export const Row = ({ hover = false, children }: { hover?: boolean; children: ReactNode }) => (
  <div role="row" className={cn(rowClass, hover && "hover:bg-[#fbfafe]")}>
    {children}
  </div>
);
export const Cell = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <span role="cell" className={cn("min-w-0 px-2.5 py-1.5", className)}>
    {children}
  </span>
);

export const TableBones = ({ rows = 6 }: { rows?: number }) => (
  <Loading className={cn(cardClass, "flex flex-col px-4 py-3")}>
    {Array.from({ length: rows }, (_, row) => (
      <div key={row} className="flex h-[52px] items-center gap-6 border-b border-[#f1edf8]">
        <Bone className="h-4 w-1/4" />
        <Bone className="h-4 w-1/6" />
        <Bone className="h-4 w-1/6" />
        <Bone className="ms-auto h-6 w-20 rounded-full" />
      </div>
    ))}
  </Loading>
);

/** Waiting, failed or loaded: every admin list goes through here. */
export function Loaded<T>({
  query,
  bones = <TableBones />,
  children,
}: {
  query: { data: T | undefined; error: unknown; refetch: () => unknown };
  bones?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <div className={cardClass}>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  return bones;
}

/** Under a list that comes in pages. */
export function MoreButton({
  query,
}: {
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown };
}) {
  if (!query.hasNextPage) return null;
  return (
    <Button
      variant="secondary"
      size="admin"
      loading={query.isFetchingNextPage}
      onClick={() => void query.fetchNextPage()}
      className="mx-auto"
    >
      عرض المزيد
    </Button>
  );
}

export function EmptyCard({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cn(cardClass, "flex flex-col items-center gap-2 px-6 py-14 text-center")}>
      <span className="mb-1 inline-flex size-16 items-center justify-center rounded-full bg-brand-100 text-brand-500">
        <Icon name={icon} size={30} />
      </span>
      <h2 className="text-[18px] leading-7 font-extrabold">{title}</h2>
      {text ? <p className="text-[14px] leading-6 text-ink-soft">{text}</p> : null}
      {children ? <div className="mt-2">{children}</div> : null}
    </section>
  );
}

/** A tinted row with a name on one side and a switch on the other. */
export function SwitchRow({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[12px] bg-brand-50 px-3 py-2.5">
      <div className="flex flex-col">
        <span className="text-[14px] font-extrabold">{title}</span>
        {text ? <span className="text-[12px] font-semibold text-ink-soft">{text}</span> : null}
      </div>
      {children}
    </div>
  );
}
