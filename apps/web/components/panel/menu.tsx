"use client";

import { Menu } from "@base-ui/react/menu";
import { cn } from "cn";
import Link from "next/link";
import { Icon, type IconName } from "./icon";

export interface MenuEntry {
  icon: IconName;
  label: string;
  danger?: boolean;
  href?: string;
  onSelect?: () => void;
}

/** The three dots on a row. */
export function RowMenu({ label, entries }: { label: string; entries: MenuEntry[] }) {
  const item = (danger = false) =>
    cn(
      "flex min-h-12 w-full cursor-pointer items-center gap-2.5 px-3.5 text-[15px] font-bold outline-none data-highlighted:bg-brand-50",
      danger ? "border-t border-hairline text-danger-600" : "text-ink",
    );
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        aria-label={label}
        className="focus-ring -me-1 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-[12px] text-brand-700 hover:bg-brand-100 data-popup-open:bg-brand-100"
      >
        <Icon name="dots" size={22} stroke={2.4} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-30">
          <Menu.Popup className="min-w-[190px] overflow-hidden rounded-[16px] bg-white py-1.5 leading-[normal] shadow-[0_12px_32px_rgba(31,18,53,0.18)] outline-none">
            {entries.map(({ icon, label: text, danger, href, onSelect }) =>
              href ? (
                <Menu.LinkItem key={text} className={item(danger)} render={<Link href={href} />}>
                  <Icon name={icon} stroke={2.2} />
                  {text}
                </Menu.LinkItem>
              ) : (
                <Menu.Item key={text} className={item(danger)} onClick={onSelect}>
                  <Icon name={icon} stroke={2.2} />
                  {text}
                </Menu.Item>
              ),
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
