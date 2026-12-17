import { describe, expect, it } from "vitest";
import { gateOf } from "./gate";
import { openHint } from "./open-hint";

describe("gateOf", () => {
  const store = { submittedAt: null, reviewNote: null } as const;
  it("lets a store in unless it waits for approval or was stopped", () => {
    expect(gateOf({ ...store, status: "ACTIVE", submittedAt: "2026-12-01T00:00:00Z" })).toBeNull();
    expect(gateOf({ ...store, status: "PENDING" })).toBeNull();
    expect(gateOf({ ...store, status: "PENDING", submittedAt: "2026-12-01T00:00:00Z" })).toEqual({
      kind: "review",
      note: null,
    });
    expect(gateOf({ ...store, status: "CLOSED", reviewNote: "ناقص" })).toEqual({
      kind: "blocked",
      note: "ناقص",
    });
  });
});

describe("openHint", () => {
  const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    opensAt: "10:00",
    closesAt: "23:00",
    isClosed: weekday === 5 || weekday === 6,
  }));
  const at = (text: string) => Date.parse(`${text}:00+03:00`);

  it("says when the store closes or opens next", () => {
    // 2026-12-16 is a Wednesday.
    expect(openHint({ openState: "OPEN", hours }, at("2026-12-16T12:00"))).toBe(
      "بيسكّر الساعة 11 بالليل",
    );
    expect(openHint({ openState: "CLOSED_MANUALLY", hours }, at("2026-12-16T12:00"))).toBe(
      "مسكّر هلأ · بيرجع يفتح الساعة 10 الصبح",
    );
    expect(openHint({ openState: "OUTSIDE_HOURS", hours }, at("2026-12-17T23:30"))).toBe(
      "مسكّر هلأ · بيرجع يفتح الأحد الساعة 10 الصبح",
    );
    expect(openHint({ openState: "OUTSIDE_HOURS", hours: [] }, at("2026-12-17T23:30"))).toBe(
      "مسكّر هلأ",
    );
  });
});
