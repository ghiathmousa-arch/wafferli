import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as loyalty from "@/app/api/v1/store/loyalty/route";
import * as settings from "@/app/api/v1/store/settings/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

const PERCENT = { active: true, everyN: 4, rewardType: "PERCENT", percent: 20, maxDiscount: 150 };

describe.skipIf(!databaseUrl)("store payments and loyalty", () => {
  let world: TestWorld;

  beforeAll(() => {
    world = new TestWorld();
  });
  afterAll(() => world.cleanUp());

  const patch = (as: TestUser, body: object) => call(settings.PATCH, { as, method: "PATCH", body });
  const getLoyalty = (as: TestUser) => call(loyalty.GET, { as });
  const putLoyalty = (as: TestUser, body: object) => call(loyalty.PUT, { as, method: "PUT", body });

  it("is for store owners only", async () => {
    for (const as of [await world.user("ADMIN"), await world.user("CUSTOMER")]) {
      expect((await getLoyalty(as)).code).toBe("FORBIDDEN");
      expect((await putLoyalty(as, PERCENT)).code).toBe("FORBIDDEN");
    }
    const withoutStore = await world.user("STORE_OWNER");
    expect((await getLoyalty(withoutStore)).code).toBe("STORE_NOT_SET_UP");
  });

  describe("accepted payments", () => {
    it("starts with cash only", async () => {
      const { owner } = await world.store();
      expect((await call(settings.GET, { as: owner })).data.acceptedPayments).toEqual(["CASH"]);
    });

    it("saves the choice without repeats, in a fixed order", async () => {
      const { owner, brandId } = await world.store();
      const { status, data } = await patch(owner, {
        acceptedPayments: ["SHAM_CASH", "CASH", "SYRIATEL_CASH", "SHAM_CASH"],
      });
      expect(status).toBe(200);
      expect(data.acceptedPayments).toEqual(["CASH", "SYRIATEL_CASH", "SHAM_CASH"]);
      const row = await getPrisma().brand.findUniqueOrThrow({ where: { id: brandId } });
      expect(row.acceptedPayments).toEqual(["CASH", "SYRIATEL_CASH", "SHAM_CASH"]);
    });

    it("refuses unknown methods and dropping cash", async () => {
      const { owner } = await world.store();
      for (const acceptedPayments of [["CASH", "PAYPAL"], ["MTN_CASH"], [], "CASH"]) {
        const { code, details } = await patch(owner, { acceptedPayments });
        expect(code).toBe("VALIDATION_ERROR");
        expect(Object.keys(details.fields)).toEqual(["acceptedPayments"]);
      }
      expect((await call(settings.GET, { as: owner })).data.acceptedPayments).toEqual(["CASH"]);
    });
  });

  describe("loyalty program", () => {
    it("has none until the owner saves one", async () => {
      const { owner } = await world.store();
      const { status, data } = await getLoyalty(owner);
      expect(status).toBe(200);
      expect(data).toBeNull();
    });

    it("saves, reads back and replaces the program", async () => {
      const { owner, brandId } = await world.store();
      expect((await putLoyalty(owner, PERCENT)).data).toEqual(PERCENT);
      expect((await getLoyalty(owner)).data).toEqual(PERCENT);

      // No cap: an empty maxDiscount.
      const uncapped = { ...PERCENT, maxDiscount: null };
      expect((await putLoyalty(owner, uncapped)).data).toEqual(uncapped);

      // A free delivery keeps no percent or cap.
      const free = { ...PERCENT, rewardType: "FREE_DELIVERY", everyN: 10 };
      expect((await putLoyalty(owner, free)).data).toEqual({
        ...free,
        percent: null,
        maxDiscount: null,
      });
      expect(await getPrisma().loyaltyProgram.count({ where: { brandId } })).toBe(1);
    });

    it("can be switched off with the percent left empty", async () => {
      const { owner } = await world.store();
      await putLoyalty(owner, PERCENT);
      const off = { ...PERCENT, active: false, percent: null };
      expect((await putLoyalty(owner, off)).data).toEqual(off);
    });

    it("refuses out-of-range values, field by field", async () => {
      const { owner } = await world.store();
      const bad: [string, object][] = [
        ["everyN", { everyN: 1 }],
        ["everyN", { everyN: 11 }],
        ["everyN", { everyN: 2.5 }],
        ["percent", { percent: null }],
        ["percent", { percent: 0 }],
        ["percent", { percent: 100 }],
        ["maxDiscount", { maxDiscount: 0 }],
        ["maxDiscount", { maxDiscount: -5 }],
        ["rewardType", { rewardType: "CASHBACK" }],
      ];
      for (const [field, change] of bad) {
        const { code, details } = await putLoyalty(owner, { ...PERCENT, ...change });
        expect(code, field).toBe("VALIDATION_ERROR");
        expect(Object.keys(details.fields)).toEqual([field]);
      }
      expect((await getLoyalty(owner)).data).toBeNull();
    });

    it("only touches the caller's own store", async () => {
      const first = await world.store();
      const second = await world.store();
      await putLoyalty(first.owner, PERCENT);
      expect((await getLoyalty(second.owner)).data).toBeNull();
      const row = await getPrisma().loyaltyProgram.findUniqueOrThrow({
        where: { brandId: first.brandId },
      });
      expect(row.percent).toBe(20);
    });

    it("cannot be changed while the store is suspended", async () => {
      const { owner, brandId } = await world.store();
      await getPrisma().brand.update({ where: { id: brandId }, data: { status: "SUSPENDED" } });
      expect((await putLoyalty(owner, PERCENT)).code).toBe("STORE_NOT_EDITABLE");
      expect((await getLoyalty(owner)).status).toBe(200);
    });
  });
});
