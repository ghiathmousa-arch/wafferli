import { describe, expect, it } from "vitest";
import { parseSetting, SETTINGS, type SettingKey } from "./settings";

describe("settings", () => {
  it.each(Object.keys(SETTINGS) as SettingKey[])("%s has a valid default", (key) => {
    expect(SETTINGS[key].schema.safeParse(SETTINGS[key].default).success).toBe(true);
  });

  it("keeps the defaults Ghiath confirmed", () => {
    expect(SETTINGS.escalationMinutes.default).toEqual({
      remindStore: 3,
      alertAdmin: 5,
      autoCancel: 10,
    });
    expect(SETTINGS.autoConfirmHours.default).toBe(2);
    expect(SETTINGS.openOrderLimits.default).toEqual({ newCustomer: 1, trustedCustomer: 3 });
  });

  it("uses the stored value when it is valid", () => {
    expect(parseSetting("tempBanDays", 14)).toBe(14);
  });

  it.each([undefined, null, "7", 0, -1, 1.5])("falls back to the default for %s", (value) => {
    expect(parseSetting("tempBanDays", value)).toBe(7);
  });
});
