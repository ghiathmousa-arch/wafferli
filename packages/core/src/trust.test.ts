import { describe, expect, it } from "vitest";
import { getOpenOrderLimit, isNewCustomer, isSharedDevice, suggestBan } from "./trust";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

describe("isNewCustomer", () => {
  const confirmed = (n: number) => ({ status: "CONFIRMED", at: day(n) }) as const;
  const notReceived = (n: number) => ({ status: "NOT_RECEIVED", at: day(n) }) as const;

  it.each([
    ["no history", [], true],
    ["one confirmed", [confirmed(1)], false],
    ["only not received", [notReceived(1)], true],
    ["not received last", [confirmed(1), notReceived(2)], true],
    ["recovered afterwards", [notReceived(1), confirmed(2)], false],
    ["unsorted input", [notReceived(5), confirmed(1)], true],
  ])("%s -> %s", (_name, outcomes, expected) => {
    expect(isNewCustomer(outcomes)).toBe(expected);
  });
});

describe("getOpenOrderLimit", () => {
  it("defaults to 1 for new and 2 for trusted customers", () => {
    expect(getOpenOrderLimit(true)).toBe(1);
    expect(getOpenOrderLimit(false)).toBe(2);
  });

  it("uses the admin's limits", () => {
    expect(getOpenOrderLimit(false, { newCustomer: 1, trustedCustomer: 5 })).toBe(5);
  });
});

describe("suggestBan", () => {
  it.each([
    ["never", [], null],
    ["once", [1], null],
    ["twice within 30 days", [1, 20], "BANNED_TEMP"],
    ["exactly 30 days apart", [1, 31], "BANNED_TEMP"],
    ["31 days apart", [1, 32], null],
    ["a third time within 30 days", [1, 10, 20], "BANNED"],
    ["again in a later window", [1, 10, 100, 110], "BANNED"],
    ["once, long after a temporary ban", [1, 10, 100], null],
    ["unsorted input", [20, 1], "BANNED_TEMP"],
  ])("%s -> %s", (_name, days, expected) => {
    expect(suggestBan(days.map(day))).toBe(expected);
  });
});

describe("isSharedDevice", () => {
  it("needs two different accounts", () => {
    expect(isSharedDevice(["a", "a"])).toBe(false);
    expect(isSharedDevice(["a", "b"])).toBe(true);
  });
});
