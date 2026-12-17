import type { AdminInvite } from "@wafferli/shared";
import type { ChipTone } from "@/components/panel/chip";
import {
  formatDuration,
  formatMoney,
  formatTime,
  inDamascus,
  WEEK_ORDER,
  WEEKDAYS,
} from "@/lib/format";
import type { StoreRow } from "./queries";

export const STORE_STATUS: Record<StoreRow["status"], { label: string; tone: ChipTone }> = {
  ACTIVE: { label: "فعّال", tone: "green" },
  INACTIVE: { label: "غير فعّال", tone: "grey" },
  SUSPENDED: { label: "موقوف", tone: "red" },
  CLOSED: { label: "مسكّر نهائياً", tone: "dark" },
  UNDER_REVIEW: { label: "قيد المراجعة", tone: "yellow" },
  PENDING: { label: "بانتظار الموافقة", tone: "yellow" },
};

export const INVITE_STATUS: Record<AdminInvite["status"], { label: string; tone: ChipTone }> = {
  ACTIVE: { label: "فعّال", tone: "green" },
  USED: { label: "انستعمل", tone: "purple" },
  EXPIRED: { label: "انتهى", tone: "grey" },
  REVOKED: { label: "ملغى", tone: "red" },
};

const PAYMENTS: Record<string, string> = {
  CASH: "كاش",
  SYRIATEL_CASH: "سيريتل كاش",
  MTN_CASH: "إم تي إن كاش",
  SHAM_CASH: "شام كاش",
};
export const paymentNames = (codes: string[]) =>
  codes.map((code) => PAYMENTS[code] ?? code).join("، ");

interface Day {
  weekday: number;
  opensAt: string;
  closesAt: string;
  isClosed: boolean;
}
export const formatShift = ({ opensAt, closesAt, isClosed }: Day) => {
  if (isClosed) return "مسكّر";
  return opensAt === closesAt ? "24 ساعة" : `${formatTime(opensAt)} – ${formatTime(closesAt)}`;
};

/** "كل يوم 11:00 ص – 9:00 م، الجمعة مسكّر": the usual hours, then the days that differ. */
export function summarizeHours(days: Day[]): string {
  const week = WEEK_ORDER.flatMap((weekday) => days.find((day) => day.weekday === weekday) ?? []);
  if (week.length === 0) return "—";
  const counts = new Map<string, number>();
  for (const day of week) counts.set(formatShift(day), (counts.get(formatShift(day)) ?? 0) + 1);
  const [usual = ""] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
  const others = week.filter((day) => formatShift(day) !== usual);
  return [
    `كل يوم ${usual}`,
    ...others.map((day) => `${WEEKDAYS[day.weekday] ?? ""} ${formatShift(day)}`),
  ].join("، ");
}

interface Delivery {
  deliveryMode: "PICKUP_ONLY" | "ZONES" | "ALL_DAMASCUS";
  flatDeliveryFee: number;
  zones: { fee: number; area: { name: string } }[];
}
export function summarizeDelivery({ deliveryMode, flatDeliveryFee, zones }: Delivery): string {
  if (deliveryMode === "PICKUP_ONLY") return "استلام من المحل بس";
  if (deliveryMode === "ALL_DAMASCUS") return `لكل الشام بأجرة ${formatMoney(flatDeliveryFee)}`;
  return `مناطق محددة: ${zones.map(({ area, fee }) => `${area.name} ${fee.toLocaleString("en-US")}`).join("، ")}`;
}

/** "اليوم" or "أمس"; null for any other day. */
export function formatDayName(date: string, now: number): string | null {
  const key = (at: string | Date) => {
    const { year, month, day } = inDamascus(at);
    return `${year}-${month}-${day}`;
  };
  if (key(date) === key(new Date(now))) return "اليوم";
  return key(date) === key(new Date(now - 86_400_000)) ? "أمس" : null;
}

/** "بعد 46 ساعة": the hours up to three days, so that an admin sees what is left. */
export function formatUntil(date: string, now: number): string {
  const left = new Date(date).getTime() - now;
  const hours = Math.floor(left / 3_600_000);
  return `بعد ${hours > 10 && hours < 72 ? `${hours} ساعة` : formatDuration(left)}`;
}
