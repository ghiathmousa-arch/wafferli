import { OFFER_STATES, offerState } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as soldOut } from "@/app/api/v1/store/offers/[id]/sold-out/route";
import { POST as bulkPrice } from "@/app/api/v1/store/offers/bulk-price/route";
import { GET as listOffers } from "@/app/api/v1/store/offers/route";
import { POST as openState } from "@/app/api/v1/store/open-state/route";
import { GET as getSettings } from "@/app/api/v1/store/settings/route";
import { call, databaseUrl, TestWorld } from "@/server/testing/api";

type Store = Awaited<ReturnType<TestWorld["store"]>>;
const DAY = 86_400_000;

describe.skipIf(!databaseUrl)("store tools", () => {
  let world: TestWorld;
  let stranger: Store;

  beforeAll(async () => {
    world = new TestWorld();
    stranger = await world.store();
  });
  afterAll(() => world.cleanUp());

  const addOffer = ({ brandId }: Store, data: Partial<Prisma.OfferUncheckedCreateInput> = {}) =>
    getPrisma().offer.create({
      data: {
        brandId,
        title: "عرض",
        titleNormalized: "عرض",
        kind: "DISCOUNT",
        priceBefore: 500,
        priceAfter: 400,
        reviewStatus: "APPROVED",
        ...data,
      },
    });
  const prices = async (id: string) => {
    const row = await getPrisma().offer.findUniqueOrThrow({ where: { id } });
    return [row.priceBefore, row.priceAfter, row.reviewStatus];
  };

  describe("my offers", () => {
    const list = ({ owner }: Store, query: Record<string, string> = {}) =>
      call(listOffers, { as: owner, query });

    it("pages from newest to oldest without gaps or repeats", async () => {
      const store = await world.store();
      const createdAt = new Date("2026-01-01T00:00:00Z"); // ties are settled by id
      const ids = [];
      for (let i = 0; i < 5; i++) ids.push((await addOffer(store, { createdAt })).id);
      const newest = await addOffer(store);
      await addOffer(store, { deletedAt: new Date() });
      await addOffer(stranger);

      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await list(store, { limit: "2", ...(cursor ? { cursor } : {}) });
        seen.push(...page.data.map((row: { id: string }) => row.id));
        cursor = page.meta.nextCursor;
      } while (cursor);
      expect(seen[0]).toBe(newest.id);
      expect(seen.slice(1)).toEqual(ids.sort().reverse());
    });

    it("filters by state exactly as core computes it", async () => {
      const store = await world.store();
      const past = new Date(Date.now() - DAY);
      const future = new Date(Date.now() + DAY);
      const rows = [];
      for (const reviewStatus of ["PENDING", "APPROVED", "REJECTED"] as const)
        for (const hidden of [false, true])
          for (const isSoldOut of [false, true])
            for (const startsAt of [past, future])
              for (const endsAt of [null, past, new Date(future.getTime() + DAY)])
                rows.push({ reviewStatus, hidden, soldOut: isSoldOut, startsAt, endsAt });
      await getPrisma().offer.createMany({
        data: rows.map((row) => ({
          ...row,
          brandId: store.brandId,
          title: "عرض",
          titleNormalized: "عرض",
          kind: "FIXED" as const,
          priceAfter: 1,
        })),
      });
      let total = 0;
      for (const state of OFFER_STATES) {
        const { data } = await list(store, { state, limit: "50" });
        expect(data.length).toBe(
          rows.filter((row) => offerState(row, new Date()) === state).length,
        );
        expect(data.every((row: { state: string }) => row.state === state)).toBe(true);
        total += data.length;
      }
      expect(total).toBe(rows.length);
      expect((await list(store, { state: "NOPE" })).code).toBe("VALIDATION_ERROR");
    });
  });

  it("marks an offer sold out and back without a review", async () => {
    const store = await world.store();
    const { id } = await addOffer(store);
    const mark = (as: Store, value: unknown) =>
      call(soldOut, { as: as.owner, body: { soldOut: value }, params: { id } });
    expect((await mark(store, true)).data).toMatchObject({ state: "SOLD_OUT", soldOut: true });
    expect((await mark(store, false)).data).toMatchObject({ state: "LIVE" });
    expect((await mark(store, "yes")).code).toBe("VALIDATION_ERROR");
    expect((await mark(stranger, true)).code).toBe("NOT_FOUND");
  });

  describe("bulk price", () => {
    const change = ({ owner }: Store, body: object) => call(bulkPrice, { as: owner, body });

    it("previews first, then applies once", async () => {
      const store = await world.store();
      const discount = await addOffer(store, { priceBefore: 555, priceAfter: 399 });
      const fixed = await addOffer(store, { kind: "FIXED", priceBefore: null, priceAfter: 350 });
      const tiny = await addOffer(store, { priceBefore: 2, priceAfter: 1 });
      const other = await addOffer(stranger);

      const preview = await change(store, { percent: -10 });
      expect(preview.data.applied).toBe(false);
      const next = new Map(
        preview.data.offers.map((row: { id: string; next: unknown }) => [row.id, row.next]),
      );
      expect(next).toEqual(
        new Map<string, unknown>([
          [discount.id, { priceBefore: 500, priceAfter: 360 }],
          [fixed.id, { priceBefore: null, priceAfter: 315 }],
          [tiny.id, null],
        ]),
      );
      expect(await prices(discount.id)).toEqual([555, 399, "APPROVED"]);

      const { version } = preview.data;
      const clicks = await Promise.all([
        change(store, { percent: -10, version }),
        change(store, { percent: -10, version }),
      ]);
      expect(clicks.map(({ code }) => code).sort()).toEqual(["CONFLICT", undefined]);
      // Live at once: no review.
      expect(await prices(discount.id)).toEqual([500, 360, "APPROVED"]);
      expect(await prices(fixed.id)).toEqual([null, 315, "APPROVED"]);
      expect(await prices(tiny.id)).toEqual([2, 1, "APPROVED"]);
      expect(await prices(other.id)).toEqual([500, 400, "APPROVED"]);

      // Written by a raw query, so check that the time zone came out right.
      const { updatedAt } = await getPrisma().offer.findUniqueOrThrow({ where: { id: fixed.id } });
      expect(Math.abs(Date.now() - updatedAt.getTime())).toBeLessThan(60_000);

      const log = await getPrisma().adminAuditLog.findMany({ where: { targetId: store.brandId } });
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({
        adminId: store.owner.id,
        action: "offer.bulk_price",
        meta: { percent: -10 },
      });
      expect((log[0]?.meta as { offers: unknown[] }).offers).toContainEqual({
        id: fixed.id,
        from: [null, 350],
        to: [null, 315],
      });
    });

    it("moves the price of an edit that waits, and leaves its other changes", async () => {
      const store = await world.store();
      const edited = await addOffer(store, {
        pendingChanges: { title: "جديد", kind: "DISCOUNT", priceBefore: 500, priceAfter: 300 },
        pendingAt: new Date(),
      });
      const renamed = await addOffer(store, {
        pendingChanges: { title: "جديد" },
        pendingAt: new Date(),
      });
      const { version } = (await change(store, { percent: 10 })).data;
      await change(store, { percent: 10, version });
      const pendingOf = async (id: string) =>
        (await getPrisma().offer.findUniqueOrThrow({ where: { id } })).pendingChanges;
      expect(await prices(edited.id)).toEqual([550, 440, "APPROVED"]);
      expect(await pendingOf(edited.id)).toEqual({
        title: "جديد",
        kind: "DISCOUNT",
        priceBefore: 550,
        priceAfter: 330,
      });
      expect(await pendingOf(renamed.id)).toEqual({ title: "جديد" });
    });

    it("touches only the chosen offers, and only this store's", async () => {
      const store = await world.store();
      const [chosen, left] = [await addOffer(store), await addOffer(store)];
      const theirs = await addOffer(stranger);
      const body = { percent: 50, offerIds: [chosen.id] };
      const { version } = (await change(store, body)).data;
      expect((await change(store, { ...body, percent: 60, version })).code).toBe("CONFLICT");
      expect((await change(store, { ...body, version })).data.applied).toBe(true);
      expect(await prices(chosen.id)).toEqual([750, 600, "APPROVED"]);
      expect(await prices(left.id)).toEqual([500, 400, "APPROVED"]);

      const stolen = await change(store, { percent: 50, offerIds: [chosen.id, theirs.id] });
      expect(stolen.details.fields).toHaveProperty("offerIds");
    });

    it.each([0, 2.5, -91, 201, "10"])("refuses %s percent", async (percent) => {
      expect((await change(stranger, { percent })).code).toBe("VALIDATION_ERROR");
    });

    it("leaves prices alone that would pass the highest allowed price", async () => {
      const store = await world.store();
      await addOffer(store, { kind: "FIXED", priceBefore: null, priceAfter: 9_000_000 });
      expect((await change(store, { percent: 200 })).data.offers[0].next).toBeNull();
    });
  });

  describe("open switch", () => {
    const turn = ({ owner }: Store, open: boolean) =>
      call(openState, { as: owner, body: { open } }).then(({ data }) => data.openState);

    it("closes, shows it in the settings, and opens again", async () => {
      const store = await world.store();
      expect(await turn(store, false)).toBe("CLOSED_MANUALLY");
      expect((await call(getSettings, { as: store.owner })).data.openState).toBe("CLOSED_MANUALLY");
      expect((await call(getSettings, { as: stranger.owner })).data.openState).toBe("OPEN");
      expect(await turn(store, true)).toBe("OPEN");
    });

    it("comes back by itself on the next day", async () => {
      const store = await world.store();
      await getPrisma().branch.update({
        where: { id: store.branchId },
        data: { manualClosedAt: new Date(Date.now() - DAY) },
      });
      expect((await call(getSettings, { as: store.owner })).data.openState).toBe("OPEN");
    });

    it("does not open a store outside its hours", async () => {
      const store = await world.store();
      await getPrisma().branchHours.updateMany({
        where: { branchId: store.branchId },
        data: { isClosed: true },
      });
      expect(await turn(store, true)).toBe("OUTSIDE_HOURS");
    });
  });
});
