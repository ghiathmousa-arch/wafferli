import { damascusDay, isOfferVisible, VISIBLE_BRAND_STATUSES } from "@wafferli/core";
import { getPrisma, type BrandStatus } from "@wafferli/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as home } from "@/app/api/v1/public/home/route";
import { GET as offerDetails } from "@/app/api/v1/public/offers/[id]/route";
import { GET as listOffers } from "@/app/api/v1/public/offers/route";
import { GET as searchRoute } from "@/app/api/v1/public/search/route";
import { GET as storeDetails } from "@/app/api/v1/public/stores/[id]/route";
import { GET as listStores } from "@/app/api/v1/public/stores/route";
import { call, databaseUrl, TestWorld, type Answer } from "@/server/testing/api";

/** Only this file puts stores in this seed category. */
const LANE = "seed-category-8";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);
const ahead = (ms: number) => new Date(Date.now() + ms);
const ids = (answer: Answer): string[] => answer.data.map((row: { id: string }) => row.id);

/** Opens at 10 and closes at 11, but never on the current hour, so it is closed now. */
const closedHours = () => {
  const hour = (new Date(Date.now() + 3 * HOUR).getUTCHours() + 12) % 24; // in Damascus
  const pad = (n: number) => `${String(n).padStart(2, "0")}:00`;
  return Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    opensAt: pad(hour),
    closesAt: pad((hour + 1) % 24),
  }));
};

describe.skipIf(!databaseUrl)("customer catalog", () => {
  let world: TestWorld;

  beforeAll(() => {
    world = new TestWorld();
  });
  afterAll(() => world.cleanUp());

  async function allPages(query: Record<string, string>): Promise<string[]> {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Answer = await call(listOffers, {
        query: { ...query, limit: "7", ...(cursor ? { cursor } : {}) },
      });
      expect(page.status).toBe(200);
      seen.push(...ids(page));
      cursor = page.meta.nextCursor;
    } while (cursor);
    return seen;
  }

  describe("visibility", () => {
    it("shows exactly what isOfferVisible allows, for every combination", async () => {
      const categoryId = await world.category(LANE);
      const now = new Date();
      const statuses: BrandStatus[] = [
        "ACTIVE",
        "INACTIVE",
        "UNDER_REVIEW",
        "PENDING",
        "SUSPENDED",
        "CLOSED",
      ];
      const expected: string[] = [];
      const made: string[] = [];
      // Fixed instants: creating 432 rows takes seconds, and core must see what the API sees.
      const [started, starts, ended, ends] = [ago(HOUR), ahead(HOUR), ago(60_000), ahead(DAY)];
      for (const status of statuses) {
        const store = await world.store({ categoryId, status });
        for (const reviewStatus of ["PENDING", "APPROVED", "REJECTED"] as const)
          for (const hidden of [false, true])
            for (const deletedAt of [null, started])
              for (const startsAt of [started, starts])
                for (const endsAt of [null, ended, ends]) {
                  const offer = await world.offer(store.brandId, {
                    reviewStatus,
                    hidden,
                    deletedAt,
                    startsAt,
                    endsAt,
                    // Last in the admin's review queue, which other test files read meanwhile.
                    updatedAt: ahead(365 * DAY),
                  });
                  made.push(offer.id);
                  const visible = isOfferVisible(
                    { ...offer, brand: { status, deletedAt: null } },
                    now,
                  );
                  if (visible) expected.push(offer.id);
                }
      }
      expect(expected.length).toBe(VISIBLE_BRAND_STATUSES.length * 2);
      try {
        const seen = await allPages({ category: categoryId });
        expect(new Set(seen).size).toBe(seen.length);
        expect(seen.sort()).toEqual(expected.sort());
      } finally {
        await getPrisma().offer.deleteMany({ where: { id: { in: made } } });
      }
    });

    it("keeps sold-out offers with their flag, and the offers of an inactive store", async () => {
      const categoryId = await world.category(LANE);
      const active = await world.store({ categoryId });
      const inactive = await world.store({ categoryId, status: "INACTIVE" });
      const soldOut = await world.offer(active.brandId, { soldOut: true });
      const resting = await world.offer(inactive.brandId);

      const { data } = await call(listOffers, { query: { category: categoryId } });
      const byId = new Map(data.map((card: { id: string }) => [card.id, card]));
      expect(byId.get(soldOut.id)).toMatchObject({
        soldOut: true,
        store: { open: { isOpen: true } },
      });
      expect(byId.get(resting.id)).toMatchObject({
        soldOut: false,
        store: { open: { isOpen: false, label: "مغلق", opensHint: null } },
      });
    });
  });

  describe("cards", () => {
    it("carry prices, discount, time left, a small image and the store's open state", async () => {
      const categoryId = await world.category(LANE);
      const store = await world.store({ categoryId, name: "برغر هاوس", hours: closedHours() });
      const offer = await world.offer(store.brandId, {
        priceBefore: 1700,
        priceAfter: 1240,
        endsAt: ahead(2 * HOUR + 60_000),
      });
      const { data } = await call(listOffers, { query: { category: categoryId } });
      expect(data).toEqual([
        {
          id: offer.id,
          title: "عرض تجربة",
          imageUrl:
            "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_400/sample.jpg",
          kind: "DISCOUNT",
          priceBefore: 1700,
          priceAfter: 1240,
          discountPercent: 27,
          endsAt: offer.endsAt?.toISOString(),
          timeLeft: "باقي ساعتين",
          soldOut: false,
          store: {
            id: store.brandId,
            name: "برغر هاوس",
            areaName: expect.any(String),
            open: {
              isOpen: false,
              label: "مغلق",
              opensHint: expect.stringMatching(/^بيفتح (بكرا )?الساعة /),
              closesAt: null,
            },
          },
        },
      ]);
    });
  });

  describe("home", () => {
    it("fills each section by its rule, narrowed by the category chip", async () => {
      const categoryId = await world.category(LANE);
      const store = await world.store({ categoryId });
      const other = await world.store({ categoryId });
      const today = damascusDay(new Date()).end;
      const endsSoon = await world.offer(store.brandId, {
        endsAt: new Date(today.getTime() - 60_000),
        priceBefore: 1000,
        priceAfter: 900,
      });
      const endsTomorrow = await world.offer(store.brandId, {
        endsAt: new Date(today.getTime() + 2 * HOUR),
        priceBefore: 1000,
        priceAfter: 400,
        startsAt: ago(2 * HOUR),
      });
      const fixed = await world.offer(other.brandId, {
        kind: "FIXED",
        priceBefore: null,
        priceAfter: 300,
        startsAt: ago(10 * 60_000),
      });

      const answer = await call(home, { query: { category: categoryId } });
      expect(answer.status).toBe(200);
      const { data } = answer;
      const sectionIds = (key: string) => data[key].items.map((card: { id: string }) => card.id);
      expect(sectionIds("endingToday")).toEqual([endsSoon.id]);
      expect(sectionIds("strongest")).toEqual([endsTomorrow.id, endsSoon.id]);
      expect(sectionIds("fresh")).toEqual([fixed.id, endsSoon.id, endsTomorrow.id]);
      expect(data.stores.items.map((s: { id: string }) => s.id)).toEqual([
        store.brandId,
        other.brandId,
      ]);
      expect(data.stores.items[0]).toMatchObject({ liveOfferCount: 2, open: { label: "مفتوح" } });
      expect(data.featured).toEqual([]);
      expect(data.categories).toContainEqual(expect.objectContaining({ id: categoryId }));
    });

    it("puts today's DailyFeature first in the slider", async () => {
      const categoryId = await world.category(LANE);
      const store = await world.store({ categoryId });
      await world.offer(store.brandId);
      await world.offer(store.brandId, { priceBefore: 900 });
      const noon = new Date(damascusDay(new Date()).start.getTime() + 12 * HOUR);
      const date = new Date(`${noon.toISOString().slice(0, 10)}T00:00:00Z`);
      const prisma = getPrisma();
      const before = await prisma.dailyFeature.findUnique({ where: { date } });
      await prisma.dailyFeature.upsert({
        where: { date },
        update: { categoryId, source: "SCHEDULED" },
        create: { date, categoryId, source: "SCHEDULED" },
      });
      try {
        const { data } = await call(home);
        expect(data.slider[0]).toMatchObject({
          type: "DAILY",
          category: { id: categoryId },
          offerCount: 2,
          imageUrl: expect.stringContaining("w_800"),
        });
        expect(data.slider.length).toBeLessThanOrEqual(4);
        expect(data.slider.slice(1).every((s: { type: string }) => s.type === "OFFER")).toBe(true);
      } finally {
        if (before) {
          await prisma.dailyFeature.update({
            where: { date },
            data: { categoryId: before.categoryId, source: before.source },
          });
        } else {
          await prisma.dailyFeature.delete({ where: { date } });
        }
      }
    });

    it("is cacheable, and answers 304 to the same ETag", async () => {
      const first = await call(home);
      expect(first.headers.get("cache-control")).toContain("public");
      const etag = first.headers.get("etag");
      expect(etag).toBeTruthy();
      const again = await call(home, { headers: { "if-none-match": etag ?? "" } });
      expect(again.status).toBe(304);
    });
  });

  describe("offer lists", () => {
    it("pages the strongest discounts in order, without gaps or repeats", async () => {
      const categoryId = await world.category(LANE);
      const store = await world.store({ categoryId });
      const made: { id: string; priceAfter: number }[] = [];
      for (const priceAfter of [900, 500, 500, 700, 100, 300, 800, 500, 650, 200]) {
        made.push(await world.offer(store.brandId, { priceBefore: 1000, priceAfter }));
      }
      await world.offer(store.brandId, { kind: "FIXED", priceBefore: null, priceAfter: 50 });
      const seen = await allPages({ category: categoryId, section: "strong" });
      const discount = (id: string) => 1000 - (made.find((o) => o.id === id)?.priceAfter ?? 0);
      expect(seen).toHaveLength(10);
      for (let i = 1; i < seen.length; i++) {
        expect(discount(seen[i - 1] ?? "")).toBeGreaterThanOrEqual(discount(seen[i] ?? ""));
      }
    });

    it("refuses a cursor that is not ours", async () => {
      const answer = await call(listOffers, { query: { cursor: "bm9wZQ" } });
      expect(answer).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    });
  });

  describe("search", () => {
    let categoryId: string;
    let store: Awaited<ReturnType<TestWorld["store"]>>;

    beforeAll(async () => {
      categoryId = await world.category(LANE);
      store = await world.store({
        categoryId,
        name: "مطعم الأمانة",
        delivery: { deliveryMode: "ZONES" },
        zones: [{ areaId: "seed-area-2", fee: 50 }],
      });
    });

    const find = (q: string, query: Record<string, string> = {}) =>
      call(searchRoute, { query: { q, category: categoryId, ...query } });

    it.each([
      ["شاورما دجاج", "شاورمه"],
      ["أرز بالحليب", "ارز"],
      ["كنافة نابلسية", "كنافه"],
      ["حلوى الجبن", "حلوي"],
      ["بِيتزا", "بيتزا"],
    ])("finds %s by %s", async (title, q) => {
      const offer = await world.offer(store.brandId, { title });
      const { status, data } = await find(q);
      expect(status).toBe(200);
      expect(data.items.map((card: { id: string }) => card.id)).toContain(offer.id);
    });

    it("counts both tabs, and finds the store by its name", async () => {
      const answer = await find("الامانه", { type: "stores" });
      expect(answer.data.counts.stores).toBe(1);
      expect(answer.data.items[0]).toMatchObject({ id: store.brandId, name: "مطعم الأمانة" });
    });

    it("applies the discount, price and delivery filters", async () => {
      const strong = await world.offer(store.brandId, {
        title: "فلافل كبيرة",
        priceBefore: 1000,
        priceAfter: 350,
      });
      const weak = await world.offer(store.brandId, {
        title: "فلافل صغيرة",
        priceBefore: 1000,
        priceAfter: 900,
      });
      const found = async (query: Record<string, string>) =>
        (await find("فلافل", query)).data.items.map((card: { id: string }) => card.id);

      expect((await found({})).sort()).toEqual([strong.id, weak.id].sort());
      expect(await found({ minDiscount: "60" })).toEqual([strong.id]);
      expect(await found({ maxPrice: "500" })).toEqual([strong.id]);
      expect(await found({ minPrice: "500" })).toEqual([weak.id]);
      expect((await found({ delivery: "true", area: "seed-area-2" })).length).toBe(2);
      expect(await found({ delivery: "true", area: "seed-area-3" })).toEqual([]);
      expect(await found({ sort: "price_low" })).toEqual([strong.id, weak.id]);
      expect(await found({ sort: "price_high" })).toEqual([weak.id, strong.id]);
    });

    it("takes % and _ literally", async () => {
      const { data } = await find("%");
      expect(data.items).toEqual([]);
      expect((await find("_")).data.counts.offers).toBe(0);
    });

    it("refuses an empty search", async () => {
      expect((await find("   ")).status).toBe(400);
      expect((await find("ـــ")).status).toBe(400); // only tatweel, empty once normalized
    });
  });

  describe("offer details", () => {
    it("has options, store, delivery, policy and payments", async () => {
      const categoryId = await world.category(LANE);
      const store = await world.store({
        categoryId,
        delivery: { deliveryMode: "ZONES", minOrder: 200 },
        zones: [
          { areaId: "seed-area-1", fee: 15 },
          { areaId: "seed-area-2", fee: 25 },
        ],
      });
      const group = await getPrisma().optionGroup.create({
        data: {
          brandId: store.brandId,
          name: "الحجم",
          required: true,
          minSelect: 1,
          maxSelect: 1,
          values: {
            create: [
              { name: "عادي", extraPrice: 0, sortOrder: 0 },
              { name: "دبل", extraPrice: 120, sortOrder: 1 },
            ],
          },
        },
      });
      const offer = await world.offer(store.brandId, {
        description: "برغر لحم مشوي",
        priceBefore: 550,
        priceAfter: 400,
        optionGroups: { create: { groupId: group.id } },
      });

      const { status, data, headers } = await call(offerDetails, { params: { id: offer.id } });
      expect(status).toBe(200);
      expect(headers.get("cache-control")).toContain("public");
      expect(data).toMatchObject({
        id: offer.id,
        description: "برغر لحم مشوي",
        imageLargeUrl: expect.stringContaining("w_800"),
        saving: 150,
        discountPercent: 27,
        canOrder: true,
        optionGroups: [
          {
            id: group.id,
            name: "الحجم",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            values: [
              { name: "عادي", extraPrice: 0 },
              { name: "دبل", extraPrice: 120 },
            ],
          },
        ],
        store: { id: store.brandId, address: "تجربة", open: { isOpen: true } },
        delivery: { mode: "ZONES", pickup: true, flatFee: null, minOrder: 200 },
        policyText: "تجربة",
        acceptedPayments: ["CASH"],
      });
      expect(data.delivery.zones.map((z: { fee: number }) => z.fee).sort()).toEqual([15, 25]);
      expect(data.viewer).toBeUndefined();
    });

    it("cannot be ordered while the store is closed", async () => {
      const store = await world.store({ hours: closedHours() });
      const offer = await world.offer(store.brandId);
      const { data } = await call(offerDetails, { params: { id: offer.id } });
      expect(data).toMatchObject({ canOrder: false, store: { open: { isOpen: false } } });
    });

    it("shows a signed-in customer's loyalty progress, privately", async () => {
      const store = await world.store();
      const customer = await world.user("CUSTOMER");
      await getPrisma().loyaltyProgram.create({
        data: {
          brandId: store.brandId,
          everyN: 3,
          rewardType: "PERCENT",
          percent: 20,
          maxDiscount: 150,
        },
      });
      await world.order(customer.id, store);
      await world.order(customer.id, store, { status: "NEW" });
      const offer = await world.offer(store.brandId);

      const { data, headers } = await call(offerDetails, {
        as: customer,
        params: { id: offer.id },
      });
      expect(headers.get("cache-control")).toBe("private, no-cache");
      expect(data.viewer).toEqual({
        following: false,
        loyalty: {
          everyN: 3,
          rewardType: "PERCENT",
          percent: 20,
          maxDiscount: 150,
          count: 1,
          nextOrderNumber: 2,
          ordersBeforeReward: 1,
          nextOrderRewarded: false,
        },
      });
    });

    it.each([
      ["pending", { reviewStatus: "PENDING" as const }, "ACTIVE" as const],
      ["hidden", { hidden: true }, "ACTIVE" as const],
      ["expired", { endsAt: ago(1000) }, "ACTIVE" as const],
      ["of a suspended store", {}, "SUSPENDED" as const],
    ])("is not found when %s", async (_, data, status) => {
      const store = await world.store({ status });
      const offer = await world.offer(store.brandId, data);
      const answer = await call(offerDetails, { params: { id: offer.id } });
      expect(answer).toMatchObject({ status: 404, code: "NOT_FOUND" });
    });
  });

  describe("store page", () => {
    it("has info, hours, delivery, offers, and a rating only from five", async () => {
      const store = await world.store({
        name: "قهوة وبس",
        delivery: { deliveryMode: "ALL_DAMASCUS", flatDeliveryFee: 25 },
      });
      const offer = await world.offer(store.brandId);
      const customer = await world.user("CUSTOMER");
      const rate = async (stars: number) => {
        const order = await world.order(customer.id, store);
        await getPrisma().rating.create({
          data: { orderId: order.id, customerId: customer.id, brandId: store.brandId, stars },
        });
      };
      for (const stars of [5, 4, 5, 4]) await rate(stars);

      const page = () => call(storeDetails, { params: { id: store.brandId } });
      const first = await page();
      expect(first.status).toBe(200);
      expect(first.data).toMatchObject({
        id: store.brandId,
        name: "قهوة وبس",
        rating: null,
        hours: expect.arrayContaining([expect.objectContaining({ weekday: 0 })]),
        delivery: { mode: "ALL_DAMASCUS", flatFee: 25, zones: [] },
        liveOfferCount: 1,
        offers: { items: [expect.objectContaining({ id: offer.id })], nextCursor: null },
        coverUrl: expect.stringContaining("w_800"),
        loyaltyProgram: null,
      });
      expect(first.data.hours).toHaveLength(7);

      await rate(5);
      expect((await page()).data.rating).toEqual({ average: 4.6, count: 5 });
    });

    it("shows an inactive store as closed, and hides a closed one", async () => {
      const inactive = await world.store({ status: "INACTIVE" });
      const answer = await call(storeDetails, { params: { id: inactive.brandId } });
      expect(answer.data.open).toMatchObject({ isOpen: false, label: "مغلق" });
      const closed = await world.store({ status: "CLOSED" });
      expect((await call(storeDetails, { params: { id: closed.brandId } })).status).toBe(404);
    });
  });

  describe("stores tab", () => {
    it("filters, counts and pages", async () => {
      const categoryId = await world.category(LANE);
      const open = await world.store({
        categoryId,
        name: "ماركت الحي",
        delivery: { deliveryMode: "ALL_DAMASCUS", flatDeliveryFee: 10 },
      });
      const closed = await world.store({ categoryId, name: "عطور الياسمين", hours: closedHours() });
      const zoned = await world.store({
        categoryId,
        name: "سبورت لاين",
        delivery: { deliveryMode: "ZONES" },
        zones: [{ areaId: "seed-area-2", fee: 20 }],
      });
      await world.offer(open.brandId);
      await world.offer(open.brandId);
      await world.offer(zoned.brandId);
      const list = (query: Record<string, string> = {}) =>
        call(listStores, { query: { category: categoryId, ...query } });

      const all = await list();
      expect(all.meta.total).toBe(3);
      expect(ids(all)).toEqual([open.brandId, zoned.brandId, closed.brandId]);
      expect(all.data[0]).toMatchObject({ liveOfferCount: 2, open: { isOpen: true } });
      expect(all.data[0].following).toBeUndefined();

      expect(ids(await list({ openNow: "true" }))).toEqual([open.brandId, zoned.brandId]);
      expect(ids(await list({ deliversTo: "seed-area-2" }))).toEqual([open.brandId, zoned.brandId]);
      expect(ids(await list({ deliversTo: "seed-area-3" }))).toEqual([open.brandId]);
      expect(ids(await list({ q: "الياسمين" }))).toEqual([closed.brandId]);

      const first = await list({ limit: "2" });
      expect(ids(first)).toEqual([open.brandId, zoned.brandId]);
      const second = await list({ limit: "2", cursor: first.meta.nextCursor ?? "" });
      expect(ids(second)).toEqual([closed.brandId]);
      expect(second.meta.nextCursor).toBeNull();
    });
  });
});
