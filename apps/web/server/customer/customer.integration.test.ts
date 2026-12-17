import { getPrisma } from "@wafferli/db";
import { MAX_ADDRESSES } from "@wafferli/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DELETE as deleteAddress,
  PATCH as patchAddress,
} from "@/app/api/v1/me/addresses/[id]/route";
import { GET as listAddresses, POST as addAddress } from "@/app/api/v1/me/addresses/route";
import { DELETE as unfollow, POST as follow } from "@/app/api/v1/me/follows/[storeId]/route";
import { GET as listFollows } from "@/app/api/v1/me/follows/route";
import { GET as getPrefs, PATCH as patchPrefs } from "@/app/api/v1/me/notification-prefs/route";
import { GET as getMe, PATCH as patchMe } from "@/app/api/v1/me/route";
import { GET as storeDetails } from "@/app/api/v1/public/stores/[id]/route";
import { GET as listStores } from "@/app/api/v1/public/stores/route";
import { POST as sendEvents } from "@/app/api/v1/telemetry/events/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

const address = { areaId: "seed-area-1", details: "شارع الفردوس، بناء 12، الطابق 3" };

describe.skipIf(!databaseUrl)("customer account", () => {
  let world: TestWorld;
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    world = new TestWorld();
    alice = await world.user("CUSTOMER");
    bob = await world.user("CUSTOMER");
  });
  afterAll(() => world.cleanUp());

  describe("who may call", () => {
    it.each([
      ["profile", getMe],
      ["addresses", listAddresses],
      ["preferences", getPrefs],
      ["follows", listFollows],
    ])("%s needs a customer", async (_, handler) => {
      expect((await call(handler)).code).toBe("UNAUTHENTICATED");
      const owner = await world.user("STORE_OWNER");
      expect((await call(handler, { as: owner })).code).toBe("FORBIDDEN");
    });
  });

  describe("profile", () => {
    it("shows name, phone and counts, and renames", async () => {
      const me = await world.user("CUSTOMER");
      const { data } = await call(getMe, { as: me });
      expect(data).toEqual({
        id: me.id,
        firstName: "تجربة",
        phone: me.phone,
        followCount: 0,
        addressCount: 0,
      });
      const renamed = await call(patchMe, {
        as: me,
        method: "PATCH",
        body: { firstName: " ريم " },
      });
      expect(renamed.data.firstName).toBe("ريم");
      expect(
        (await call(patchMe, { as: me, method: "PATCH", body: { firstName: "ر" } })).status,
      ).toBe(400);
    });
  });

  describe("addresses", () => {
    it("adds, lists, edits and deletes", async () => {
      const me = await world.user("CUSTOMER");
      const added = await call(addAddress, {
        as: me,
        body: {
          ...address,
          label: "البيت",
          landmark: "جنب صيدلية الشفاء",
          contactPhone: "944 123 456",
        },
      });
      expect(added.status).toBe(201);
      expect(added.data).toMatchObject({
        label: "البيت",
        area: { id: "seed-area-1", name: expect.any(String) },
        details: address.details,
        landmark: "جنب صيدلية الشفاء",
        contactPhone: "0944123456",
        lat: null,
        lng: null,
      });
      const { id } = added.data;

      const edited = await call(patchAddress, {
        as: me,
        method: "PATCH",
        params: { id },
        body: { label: "الشغل", areaId: "seed-area-2" },
      });
      expect(edited.data).toMatchObject({ label: "الشغل", area: { id: "seed-area-2" } });
      expect((await call(listAddresses, { as: me })).data).toHaveLength(1);

      const removed = await call(deleteAddress, { as: me, method: "DELETE", params: { id } });
      expect(removed.status).toBe(200);
      expect((await call(listAddresses, { as: me })).data).toEqual([]);
    });

    it("refuses an unknown or inactive area", async () => {
      const answer = await call(addAddress, { as: alice, body: { ...address, areaId: "nope" } });
      expect(answer).toMatchObject({
        status: 400,
        details: { fields: { areaId: expect.any(Array) } },
      });
    });

    it("stops at the limit", async () => {
      const me = await world.user("CUSTOMER");
      for (let i = 0; i < MAX_ADDRESSES; i++) {
        expect((await call(addAddress, { as: me, body: address })).status).toBe(201);
      }
      expect((await call(addAddress, { as: me, body: address })).code).toBe("TOO_MANY_ADDRESSES");
    });

    it("one customer can neither see, change nor delete another's address", async () => {
      const { data } = await call(addAddress, { as: alice, body: { ...address, label: "سر" } });
      expect((await call(listAddresses, { as: bob })).data).toEqual([]);

      const change = await call(patchAddress, {
        as: bob,
        method: "PATCH",
        params: { id: data.id },
        body: { label: "مسروق" },
      });
      expect(change).toMatchObject({ status: 404, code: "NOT_FOUND" });
      const remove = await call(deleteAddress, {
        as: bob,
        method: "DELETE",
        params: { id: data.id },
      });
      expect(remove).toMatchObject({ status: 404, code: "NOT_FOUND" });

      const row = await getPrisma().address.findUniqueOrThrow({ where: { id: data.id } });
      expect(row.label).toBe("سر");
    });
  });

  describe("notification preferences", () => {
    it("start all on, change one at a time, and never turn order notifications off", async () => {
      const me = await world.user("CUSTOMER");
      expect((await call(getPrefs, { as: me })).data).toEqual({
        followedStores: true,
        dailyDeal: true,
        strongOffers: true,
        orders: true,
        dailyMarketingLimit: 3,
      });
      const changed = await call(patchPrefs, {
        as: me,
        method: "PATCH",
        body: { strongOffers: false, orders: false },
      });
      expect(changed.data).toMatchObject({ strongOffers: false, dailyDeal: true, orders: true });
      expect((await call(getPrefs, { as: bob })).data.strongOffers).toBe(true);
    });
  });

  describe("follows", () => {
    it("follow and unfollow, safely repeated, and seen on the store page and lists", async () => {
      const me = await world.user("CUSTOMER");
      const categoryId = await world.category("seed-category-7");
      const store = await world.store({ categoryId });

      for (let i = 0; i < 2; i++) {
        const answer = await call(follow, { as: me, params: { storeId: store.brandId } });
        expect(answer).toMatchObject({ status: 200, data: { following: true } });
      }
      expect((await call(listFollows, { as: me })).data).toEqual([
        expect.objectContaining({ id: store.brandId, following: true }),
      ]);
      expect((await call(getMe, { as: me })).data.followCount).toBe(1);
      const page = await call(storeDetails, { as: me, params: { id: store.brandId } });
      expect(page.data.viewer).toEqual({ following: true, loyalty: null });
      const tab = await call(listStores, { as: me, query: { category: categoryId } });
      expect(tab.data[0].following).toBe(true);
      expect(tab.headers.get("cache-control")).toBe("private, no-cache");

      // Another customer sees their own state, not this one's.
      expect(
        (await call(listStores, { as: bob, query: { category: categoryId } })).data[0].following,
      ).toBe(false);

      for (let i = 0; i < 2; i++) {
        const answer = await call(unfollow, {
          as: me,
          method: "DELETE",
          params: { storeId: store.brandId },
        });
        expect(answer.data).toEqual({ following: false });
      }
      expect((await call(listFollows, { as: me })).data).toEqual([]);
    });

    it("unfollowing touches only the caller's own follow", async () => {
      const store = await world.store();
      await call(follow, { as: alice, params: { storeId: store.brandId } });
      await call(unfollow, { as: bob, method: "DELETE", params: { storeId: store.brandId } });
      const page = await call(storeDetails, { as: alice, params: { id: store.brandId } });
      expect(page.data.viewer.following).toBe(true);
    });

    it("cannot follow a store customers cannot see", async () => {
      const store = await world.store({ status: "SUSPENDED" });
      const answer = await call(follow, { as: alice, params: { storeId: store.brandId } });
      expect(answer).toMatchObject({ status: 404, code: "NOT_FOUND" });
    });
  });

  describe("telemetry", () => {
    it("stores a batch, drops unknown offers, and keeps the customer when signed in", async () => {
      const store = await world.store();
      const offer = await world.offer(store.brandId);
      const answer = await call(sendEvents, {
        as: alice,
        headers: { "x-device-id": `device-${world.tag}-a` },
        body: {
          events: [
            { type: "VIEW", offerId: offer.id },
            { type: "VIEW", offerId: offer.id },
            { type: "CLICK", offerId: offer.id },
            { type: "VIEW", offerId: "gone" },
          ],
        },
      });
      expect(answer).toMatchObject({ status: 202, data: { accepted: 3 } });
      const rows = await getPrisma().analyticsEvent.findMany({ where: { offerId: offer.id } });
      expect(rows).toHaveLength(3);
      expect(rows.every((row) => row.brandId === store.brandId && row.userId === alice.id)).toBe(
        true,
      );

      const anonymous = await call(sendEvents, {
        headers: { "x-device-id": `device-${world.tag}-b` },
        body: { events: [{ type: "VIEW", offerId: offer.id }] },
      });
      expect(anonymous.status).toBe(202);
      const last = await getPrisma().analyticsEvent.findFirst({
        where: { offerId: offer.id, userId: null },
      });
      expect(last).not.toBeNull();
    });

    it("limits batches per device", async () => {
      const headers = { "x-device-id": `device-${world.tag}-limit` };
      const body = { events: [{ type: "VIEW", offerId: "gone" }] };
      const statuses = [];
      for (let i = 0; i < 11; i++)
        statuses.push((await call(sendEvents, { headers, body })).status);
      expect(statuses.slice(0, 10).every((status) => status === 202)).toBe(true);
      expect(statuses[10]).toBe(429);
    });

    it("refuses events the app may not send", async () => {
      const answer = await call(sendEvents, {
        headers: { "x-device-id": `device-${world.tag}-c` },
        body: { events: [{ type: "ORDER", offerId: "x" }] },
      });
      expect(answer.status).toBe(400);
    });
  });
});
