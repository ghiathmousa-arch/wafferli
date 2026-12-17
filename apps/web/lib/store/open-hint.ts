import { closingTime, nextOpening } from "@wafferli/core";
import { spokenTime, WEEKDAYS } from "@/lib/format";
import type { StoreSettings } from "./queries";

/** The line under the store's name: "بيسكّر الساعة 11 بالليل". */
export function openHint(
  { openState, hours }: Pick<StoreSettings, "openState" | "hours">,
  now: number,
): string {
  const date = new Date(now);
  if (openState === "STORE_INACTIVE") return "المحل مو فعّال هلأ";
  if (openState === "OPEN") {
    const closes = closingTime(hours, date);
    return closes ? `بيسكّر الساعة ${spokenTime(closes)}` : "مفتوح هلأ";
  }
  const next = nextOpening(hours, date);
  if (!next) return "مسكّر هلأ";
  const day = next.daysAhead > 1 ? `${WEEKDAYS[next.weekday]} ` : "";
  return `مسكّر هلأ · بيرجع يفتح ${day}الساعة ${spokenTime(next.opensAt)}`;
}
