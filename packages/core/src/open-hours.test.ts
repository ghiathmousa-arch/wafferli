import { describe, expect, it } from "vitest";
import {
  closingTime,
  damascusDay,
  getOpenState,
  type DayHours,
  isAcceptingOrders,
  isWithinOpenHours,
  nextOpening,
  openStatus,
  spokenTime,
} from "./open-hours";

// Damascus is UTC+3 all year. 2026-12-13 is a Sunday, so December (13 + n) is weekday n.
const at = (date: string) => new Date(`2026-12-${date}:00+03:00`);
const week = (opensAt: string, closesAt: string, closedDays: number[] = []): DayHours[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    opensAt,
    closesAt,
    isClosed: closedDays.includes(weekday),
  }));

describe("isWithinOpenHours", () => {
  it.each([
    ["14T08:59", false],
    ["14T09:00", true],
    ["14T16:59", true],
    ["14T17:00", false],
  ])("09:00-17:00 at %s -> %s", (date, expected) => {
    expect(isWithinOpenHours(week("09:00", "17:00"), at(date))).toBe(expected);
  });

  it.each([
    ["14T10:59", false],
    ["14T11:00", true],
    ["14T23:59", true],
    ["15T00:00", true],
    ["15T01:59", true],
    ["15T02:00", false],
  ])("11:00-02:00 at %s -> %s", (date, expected) => {
    expect(isWithinOpenHours(week("11:00", "02:00"), at(date))).toBe(expected);
  });

  it("assigns the hours after midnight to the previous day", () => {
    const closedTuesday = week("11:00", "02:00", [2]);
    expect(isWithinOpenHours(closedTuesday, at("15T01:00"))).toBe(true); // Monday's shift
    expect(isWithinOpenHours(closedTuesday, at("15T12:00"))).toBe(false);
    expect(isWithinOpenHours(closedTuesday, at("16T01:00"))).toBe(false); // no Tuesday shift
  });

  it("wraps around the week from Saturday to Sunday", () => {
    const saturdayOnly = week("20:00", "03:00", [0, 1, 2, 3, 4, 5]);
    expect(isWithinOpenHours(saturdayOnly, at("13T02:00"))).toBe(true);
    expect(isWithinOpenHours(saturdayOnly, at("13T21:00"))).toBe(false);
  });

  it("supports closing at midnight and opening around the clock", () => {
    expect(isWithinOpenHours(week("10:00", "00:00"), at("14T23:59"))).toBe(true);
    expect(isWithinOpenHours(week("10:00", "00:00"), at("15T00:00"))).toBe(false);
    expect(isWithinOpenHours(week("00:00", "00:00"), at("14T04:00"))).toBe(true);
  });

  it("uses Damascus time, not UTC", () => {
    const mondayOnly = week("00:00", "02:00", [0, 2, 3, 4, 5, 6]);
    expect(isWithinOpenHours(mondayOnly, new Date("2026-12-13T21:30:00Z"))).toBe(true);
  });

  it("is closed without hours, and rejects malformed ones", () => {
    expect(isWithinOpenHours([], at("14T12:00"))).toBe(false);
    expect(() => isWithinOpenHours(week("9:00", "17:00"), at("14T12:00"))).toThrow(RangeError);
  });
});

describe("isAcceptingOrders", () => {
  const accepting = (now: string, closedAt: string | null = null, hours = week("11:00", "02:00")) =>
    isAcceptingOrders({
      brandStatus: "ACTIVE",
      hours,
      manualClosedAt: closedAt === null ? null : at(closedAt),
      now: at(now),
    });

  it("needs an active store within its hours", () => {
    expect(accepting("14T12:00")).toBe(true);
    expect(accepting("14T05:00")).toBe(false);
    for (const brandStatus of [
      "PENDING",
      "INACTIVE",
      "SUSPENDED",
      "CLOSED",
      "UNDER_REVIEW",
    ] as const) {
      expect(
        isAcceptingOrders({
          brandStatus,
          hours: week("11:00", "02:00"),
          manualClosedAt: null,
          now: at("14T12:00"),
        }),
      ).toBe(false);
    }
  });

  it("stays closed for the rest of the shift, then reopens with the next day's", () => {
    expect(accepting("14T15:00", "14T14:00")).toBe(false);
    expect(accepting("15T01:00", "14T14:00")).toBe(false); // same shift, after midnight
    expect(accepting("15T10:59", "14T14:00")).toBe(false);
    expect(accepting("15T11:00", "14T14:00")).toBe(true);
  });

  it("treats closing after midnight as part of yesterday's shift", () => {
    expect(accepting("15T01:30", "15T01:00")).toBe(false);
    expect(accepting("15T11:00", "15T01:00")).toBe(true);
  });

  it("treats closing before opening as closing for that day", () => {
    expect(accepting("14T12:00", "14T09:00")).toBe(false);
    expect(accepting("15T12:00", "14T09:00")).toBe(true);
  });

  it("skips weekly days off when reopening", () => {
    const closedTuesday = week("11:00", "02:00", [2]);
    expect(accepting("15T12:00", "14T14:00", closedTuesday)).toBe(false);
    expect(accepting("16T11:00", "14T14:00", closedTuesday)).toBe(true);
  });
});

it("says why a store is closed", () => {
  const hours = [1, 2].map((weekday) => ({
    weekday,
    opensAt: "11:00",
    closesAt: "02:00",
    isClosed: false,
  }));
  const at = (iso: string) => new Date(`${iso}+03:00`);
  const monday = { brandStatus: "ACTIVE" as const, hours, manualClosedAt: null };
  const noon = at("2026-12-21T12:00:00");
  expect(getOpenState({ ...monday, now: noon })).toBe("OPEN");
  expect(getOpenState({ ...monday, now: at("2026-12-21T10:00:00") })).toBe("OUTSIDE_HOURS");
  expect(getOpenState({ ...monday, brandStatus: "SUSPENDED", now: noon })).toBe("STORE_INACTIVE");
  const closed = { ...monday, manualClosedAt: noon };
  expect(getOpenState({ ...closed, now: at("2026-12-22T01:00:00") })).toBe("CLOSED_MANUALLY");
  expect(getOpenState({ ...closed, now: at("2026-12-22T11:00:00") })).toBe("OPEN");
});

describe("closingTime and nextOpening", () => {
  it("tells when the running shift ends, also after midnight", () => {
    expect(closingTime(week("11:00", "02:00"), at("14T12:00"))).toBe("02:00");
    expect(closingTime(week("11:00", "02:00"), at("15T01:00"))).toBe("02:00");
    expect(closingTime(week("11:00", "02:00"), at("15T03:00"))).toBeNull();
    expect(closingTime([], at("15T03:00"))).toBeNull();
  });

  it("has no closing time when the next shift follows at once", () => {
    const always = week("00:00", "00:00", [2]);
    expect(closingTime(always, at("13T12:00"))).toBeNull();
    expect(closingTime(always, at("14T12:00"))).toBe("00:00"); // closed on Tuesday
  });

  it("finds the next start, today, tomorrow or after the days off", () => {
    const hours = week("10:00", "23:00", [2, 3]);
    expect(nextOpening(hours, at("14T08:00"))).toEqual({
      weekday: 1,
      opensAt: "10:00",
      daysAhead: 0,
    });
    expect(nextOpening(hours, at("13T12:00"))).toMatchObject({ weekday: 1, daysAhead: 1 });
    expect(nextOpening(hours, at("14T12:00"))).toMatchObject({ weekday: 4, daysAhead: 3 });
    expect(nextOpening(week("10:00", "23:00", [0, 1, 2, 3, 4, 5, 6]), at("14T12:00"))).toBeNull();
    const mondays = week("10:00", "23:00", [0, 2, 3, 4, 5, 6]);
    expect(nextOpening(mondays, at("14T12:00"))).toMatchObject({ weekday: 1, daysAhead: 7 });
  });
});

describe("damascusDay", () => {
  it("runs from midnight to midnight in Damascus", () => {
    const { start, end } = damascusDay(at("14T01:30"));
    expect(start.toISOString()).toBe("2026-12-13T21:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-14T21:00:00.000Z");
    expect(damascusDay(at("14T23:59")).start).toEqual(start);
    expect(damascusDay(at("15T00:00")).start).toEqual(end);
  });
});

describe("spokenTime", () => {
  it.each([
    ["10:00", "10"],
    ["10:30", "10:30"],
    ["05:00", "5"],
    ["12:00", "12 الضهر"],
    ["16:15", "4:15 العصر"],
    ["19:00", "7 المسا"],
    ["23:00", "11 بالليل"],
    ["00:00", "12 بالليل"],
    ["02:00", "2 بالليل"],
  ])("%s -> %s", (time, expected) => {
    expect(spokenTime(time)).toBe(expected);
  });
});

describe("openStatus", () => {
  const status = (
    hours: DayHours[],
    now: string,
    extra: Partial<Parameters<typeof openStatus>[0]> = {},
  ) => openStatus({ brandStatus: "ACTIVE", hours, manualClosedAt: null, now: at(now), ...extra });

  it("says open, with the closing time", () => {
    expect(status(week("10:00", "23:00"), "14T12:00")).toEqual({
      state: "OPEN",
      isOpen: true,
      label: "مفتوح",
      opensHint: null,
      closesAt: "23:00",
      opensAt: null,
    });
  });

  it("says when it opens later today, tomorrow, or on a named day", () => {
    expect(status(week("10:00", "23:00"), "14T08:00")).toMatchObject({
      isOpen: false,
      label: "مغلق",
      opensHint: "بيفتح الساعة 10",
      opensAt: "10:00",
    });
    expect(status(week("10:00", "23:00"), "14T23:30").opensHint).toBe("بيفتح بكرا الساعة 10");
    // Tuesday night; closed Wednesday and Thursday, so the next opening is Friday.
    expect(status(week("10:00", "23:00", [3, 4]), "16T23:30").opensHint).toBe(
      "بيفتح الجمعة الساعة 10",
    );
  });

  it("after midnight in a late shift, still counts as open", () => {
    expect(status(week("11:00", "02:00"), "15T01:00")).toMatchObject({
      isOpen: true,
      closesAt: "02:00",
    });
  });

  it("closed by hand skips the rest of today, even a second shift", () => {
    const split: DayHours[] = [
      ...week("09:00", "13:00"),
      ...[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        opensAt: "17:00",
        closesAt: "22:00",
        isClosed: false,
      })),
    ];
    const result = status(split, "14T10:00", { manualClosedAt: at("14T09:30") });
    expect(result).toMatchObject({ state: "CLOSED_MANUALLY", opensHint: "بيفتح بكرا الساعة 9" });
  });

  it("an inactive store is closed without a time", () => {
    expect(status(week("10:00", "23:00"), "14T12:00", { brandStatus: "INACTIVE" })).toEqual({
      state: "STORE_INACTIVE",
      isOpen: false,
      label: "مغلق",
      opensHint: null,
      closesAt: null,
      opensAt: null,
    });
  });

  it("without any working day, closed with no hint", () => {
    expect(status(week("10:00", "23:00", [0, 1, 2, 3, 4, 5, 6]), "14T12:00").opensHint).toBeNull();
  });
});
