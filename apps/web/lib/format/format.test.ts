import { describe, expect, it } from "vitest";
import {
  count,
  discountPercent,
  formatAgo,
  formatClock,
  formatDate,
  formatDay,
  formatLeft,
  formatMoney,
  formatOldMoney,
  formatPhone,
  formatTime,
  fromLocalInput,
  spokenTime,
  toLocalInput,
} from "./index";

describe("money", () => {
  it("is written as in the design", () => {
    expect(formatMoney(55_000)).toBe("55,000 ل.س");
    expect(formatMoney(0)).toBe("0 ل.س");
    expect(formatOldMoney(15)).toBe("1,500 ليرة قديمة");
  });

  it("never rounds a discount up", () => {
    expect(discountPercent(120, 90)).toBe(25);
    expect(discountPercent(275, 200)).toBe(27);
    expect(discountPercent(1000, 1)).toBe(99);
    expect(discountPercent(0, 0)).toBe(0);
  });
});

describe("count", () => {
  it.each([
    [1, "عرض واحد"],
    [2, "عرضين"],
    [3, "3 عروض"],
    [10, "10 عروض"],
    [11, "11 عرض"],
    [0, "0 عرض"],
    [103, "103 عروض"],
    [1200, "1,200 عرض"],
  ])("%s", (value, text) => expect(count(value, "offer")).toBe(text));
});

describe("time", () => {
  const now = Date.parse("2026-12-16T09:00:00Z");
  const later = (minutes: number) => new Date(now + minutes * 60_000);

  it("tells how much is left and how long ago, in the largest unit", () => {
    expect(formatLeft(later(50), now)).toBe("باقي 50 دقيقة");
    expect(formatLeft(later(5 * 60 + 59), now)).toBe("باقي 5 ساعات");
    expect(formatLeft(later(3 * 24 * 60), now)).toBe("باقي 3 أيام");
    expect(formatLeft(later(8 * 24 * 60), now)).toBe("باقي أسبوع");
    expect(formatLeft(later(65 * 24 * 60), now)).toBe("باقي شهرين");
    expect(formatAgo(later(-0.5), now)).toBe("هلأ");
    expect(formatAgo(later(-120), now)).toBe("من ساعتين");
  });

  it("uses Damascus, whatever the device is set to", () => {
    expect(formatDay("2026-12-15T21:30:00Z")).toBe("الأربعاء 16 كانون الأول");
    expect(formatDate("2027-01-05T10:00:00Z", now)).toBe("5 كانون التاني 2027");
    expect(formatClock("2026-12-16T21:05:00Z")).toBe("12:05 ص");
  });

  it("writes and says the hours of the day", () => {
    expect(formatTime("00:00")).toBe("12:00 ص");
    expect(formatTime("14:30")).toBe("2:30 م");
    expect(spokenTime("23:00")).toBe("11 بالليل");
    expect(spokenTime("10:30")).toBe("10:30 الصبح");
    expect(spokenTime("02:00")).toBe("2 بالليل");
    expect(spokenTime("13:00")).toBe("1 الضهر");
  });

  it("converts the value of a date field both ways", () => {
    expect(toLocalInput("2026-12-16T20:30:00Z")).toBe("2026-12-16T23:30");
    expect(fromLocalInput("2026-12-16T23:30").toISOString()).toBe("2026-12-16T20:30:00.000Z");
    // Before 2022 the clocks still changed: UTC+2 in winter.
    expect(fromLocalInput("2021-01-10T12:00").toISOString()).toBe("2021-01-10T10:00:00.000Z");
  });
});

it("groups the digits of a phone number", () => {
  expect(formatPhone("0944555210")).toBe("0944 555 210");
  expect(formatPhone("0111234")).toBe("0111234");
});
