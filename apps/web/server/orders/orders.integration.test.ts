import { randomUUID } from "node:crypto";
import { getPrisma } from "@wafferli/db";
import { IDEMPOTENCY_KEY_HEADER } from "@wafferli/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as cancel } from "@/app/api/v1/me/orders/[id]/cancel/route";
import { GET as getOrder } from "@/app/api/v1/me/orders/[id]/route";
import { POST as quote } from "@/app/api/v1/me/orders/quote/route";
import { GET as listOrders, POST as placeOrder } from "@/app/api/v1/me/orders/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

type Store = Awaited<ReturnType<TestWorld["store"]>>;

describe.skipIf(!databaseUrl)("orders", () => {
  let world: TestWorld;
  let store: Store;
  let burger: string;
  let drink: string;
  let size: { group: string; normal: string; double: string };

  beforeAll(async () => {
    world = new TestWorld();
    store = await world.store({
      name: "برغر هاوس",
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
      include: { values: { orderBy: { sortOrder: "asc" } } },
    });
    size = {
      group: group.id,
      normal: group.values[0]?.id ?? "",
      double: group.values[1]?.id ?? "",
    };
    burger = (
      await world.offer(store.brandId, {
        title: "وجبة برغر كلاسيك",
        priceBefore: 550,
        priceAfter: 400,
        optionGroups: { create: { groupId: group.id } },
      })
    ).id;
    drink = (await world.offer(store.brandId, { title: "مشروب بارد", priceAfter: 75 })).id;
  });
  afterAll(() => world.cleanUp());

  const customer = async () => {
    const user = await world.user("CUSTOMER");
    const { id } = await getPrisma().address.create({
      data: {
        userId: user.id,
        label: "البيت",
        areaId: "seed-area-1",
        details: "شارع الفردوس، بناء 12",
        landmark: "جنب الصيدلية",
      },
    });
    return { user, addressId: id };
  };

  const cart = (extra: object = {}) => ({
    storeId: store.brandId,
    items: [
      { offerId: burger, quantity: 1, optionValueIds: [size.double] },
      { offerId: drink, quantity: 2 },
    ],
    ...extra,
  });
  // 520 + 150 = 670, and 15 for seed-area-1.
  const SUBTOTAL = 670;

  const askQuote = (as: TestUser, body: object) => call(quote, { as, body });
  const place = (as: TestUser, body: object, key: string | null = randomUUID()) =>
    call(placeOrder, { as, body, headers: key ? { [IDEMPOTENCY_KEY_HEADER]: key } : {} });
  const delivery = (addressId: string, expectedTotal = SUBTOTAL + 15) =>
    cart({ fulfillment: "DELIVERY", addressId, expectedTotal });
  const pickup = (expectedTotal = SUBTOTAL) => cart({ fulfillment: "PICKUP", expectedTotal });

  describe("quote", () => {
    it("prices the cart from the database, with the delivery fee of the address", async () => {
      const { user, addressId } = await customer();
      const { status, data } = await askQuote(user, cart({ fulfillment: "DELIVERY", addressId }));
      expect(status).toBe(200);
      expect(data).toMatchObject({
        store: { id: store.brandId, name: "برغر هاوس", open: { isOpen: true } },
        fulfillment: "DELIVERY",
        lines: [
          {
            index: 0,
            offerId: burger,
            title: "وجبة برغر كلاسيك",
            unitPrice: 520,
            quantity: 1,
            lineTotal: 520,
            options: [{ group: "الحجم", value: "دبل", extraPrice: 120 }],
          },
          { index: 1, offerId: drink, unitPrice: 75, quantity: 2, lineTotal: 150, options: [] },
        ],
        subtotal: SUBTOTAL,
        loyaltyDiscount: 0,
        deliveryFee: 15,
        total: SUBTOTAL + 15,
        loyaltyReward: null,
        loyalty: null,
        area: { id: "seed-area-1" },
        minOrder: 200,
        missingForMinOrder: 0,
        acceptedPayments: ["CASH"],
        problems: [],
        canPlace: true,
      });
    });

    it("works with only an area, and for pickup", async () => {
      const { user } = await customer();
      const byArea = await askQuote(user, cart({ fulfillment: "DELIVERY", areaId: "seed-area-2" }));
      expect(byArea.data).toMatchObject({ deliveryFee: 25, canPlace: true });
      const atStore = await askQuote(user, cart({ fulfillment: "PICKUP" }));
      expect(atStore.data).toMatchObject({ deliveryFee: 0, total: SUBTOTAL, canPlace: true });
    });

    it("lists what stops the order instead of failing", async () => {
      const { user } = await customer();
      const answer = await askQuote(user, {
        storeId: store.brandId,
        fulfillment: "DELIVERY",
        areaId: "seed-area-3",
        items: [
          { offerId: drink, quantity: 1 },
          { offerId: burger, quantity: 1 },
        ],
      });
      expect(answer.status).toBe(200);
      expect(answer.data.problems).toEqual([
        { code: "OPTION_TOO_FEW", itemIndex: 1, message: expect.any(String) },
        { code: "AREA_NOT_COVERED", message: "المحل ما بيوصّل لمنطقتك" },
      ]);
      expect(answer.data.canPlace).toBe(false);

      const small = await askQuote(user, {
        storeId: store.brandId,
        fulfillment: "PICKUP",
        items: [{ offerId: drink, quantity: 2 }],
      });
      expect(small.data).toMatchObject({
        missingForMinOrder: 50,
        problems: [{ code: "BELOW_MIN_ORDER" }],
      });
      const noAddress = await askQuote(user, cart({ fulfillment: "DELIVERY" }));
      expect(noAddress.data.problems).toEqual([
        { code: "ADDRESS_REQUIRED", message: "اختار عنوان التوصيل" },
      ]);
    });

    it("needs a customer, and only the customer's own address", async () => {
      expect((await call(quote, { body: cart({ fulfillment: "PICKUP" }) })).status).toBe(401);
      const owner = await world.user("STORE_OWNER");
      expect((await askQuote(owner, cart({ fulfillment: "PICKUP" }))).status).toBe(403);
      const alice = await customer();
      const bob = await customer();
      const stolen = await askQuote(
        bob.user,
        cart({ fulfillment: "DELIVERY", addressId: alice.addressId }),
      );
      expect(stolen).toMatchObject({ status: 404, code: "NOT_FOUND" });
    });

    it("shows the loyalty reward of the next order", async () => {
      const loyal = await world.store({ delivery: { deliveryMode: "PICKUP_ONLY" } });
      const meal = await world.offer(loyal.brandId, { priceAfter: 1000 });
      await getPrisma().loyaltyProgram.create({
        data: {
          brandId: loyal.brandId,
          everyN: 3,
          rewardType: "PERCENT",
          percent: 20,
          maxDiscount: 150,
        },
      });
      const { user } = await customer();
      await world.order(user.id, loyal);
      await world.order(user.id, loyal);
      const { data } = await askQuote(user, {
        storeId: loyal.brandId,
        fulfillment: "PICKUP",
        items: [{ offerId: meal.id, quantity: 1 }],
      });
      expect(data).toMatchObject({
        subtotal: 1000,
        loyaltyDiscount: 150,
        total: 850,
        loyaltyReward: { type: "PERCENT", percent: 20, maxDiscount: 150, orderNumber: 3 },
        loyalty: { nextOrderNumber: 3, nextOrderRewarded: true },
      });
    });
  });

  describe("placing", () => {
    it("creates a NEW order with snapshots, an event and the new-customer flag", async () => {
      const { user, addressId } = await customer();
      const answer = await place(user, { ...delivery(addressId), notes: "بلا بصل" });
      expect(answer.status).toBe(201);
      expect(answer.data).toMatchObject({
        status: "NEW",
        fulfillment: "DELIVERY",
        store: { id: store.brandId, name: "برغر هاوس" },
        address: {
          label: "البيت",
          area: { id: "seed-area-1" },
          details: "شارع الفردوس، بناء 12",
          landmark: "جنب الصيدلية",
          contactPhone: user.phone,
        },
        notes: "بلا بصل",
        items: [
          {
            offerId: burger,
            title: "وجبة برغر كلاسيك",
            unitPrice: 520,
            quantity: 1,
            lineTotal: 520,
            options: [{ group: "الحجم", value: "دبل", extraPrice: 120 }],
          },
          { offerId: drink, title: "مشروب بارد", unitPrice: 75, quantity: 2, lineTotal: 150 },
        ],
        subtotal: SUBTOTAL,
        deliveryFee: 15,
        total: SUBTOTAL + 15,
        canCancel: true,
        events: [{ status: "NEW", reason: null }],
      });
      const row = await getPrisma().order.findUniqueOrThrow({
        where: { id: answer.data.id },
        include: { events: true },
      });
      expect(row).toMatchObject({ isFirstOrder: true, branchId: store.branchId });
      expect(row.events[0]).toMatchObject({
        fromStatus: null,
        actorId: user.id,
        actorType: "CUSTOMER",
      });
      expect(
        await getPrisma().analyticsEvent.count({ where: { userId: user.id, type: "ORDER" } }),
      ).toBe(2);
    });

    it("keeps its snapshots when the offer and the address change later", async () => {
      const { user, addressId } = await customer();
      const cheap = await world.offer(store.brandId, { title: "قبل", priceAfter: 300 });
      const { data } = await place(user, {
        storeId: store.brandId,
        fulfillment: "DELIVERY",
        addressId,
        items: [{ offerId: cheap.id, quantity: 1 }],
        expectedTotal: 315,
      });
      await getPrisma().offer.update({
        where: { id: cheap.id },
        data: { title: "بعد", priceAfter: 999 },
      });
      await getPrisma().address.update({
        where: { id: addressId },
        data: { details: "مكان تاني" },
      });
      const again = await call(getOrder, { as: user, params: { id: data.id } });
      expect(again.data.items[0]).toMatchObject({ title: "قبل", unitPrice: 300 });
      expect(again.data.address.details).toBe("شارع الفردوس، بناء 12");
    });

    it("takes a new address typed at checkout, and a contact phone", async () => {
      const { user } = await customer();
      const answer = await place(
        user,
        cart({
          fulfillment: "DELIVERY",
          address: { areaId: "seed-area-2", details: "المالكي، شارع الجلاء" },
          contactPhone: "0933 111 222",
          expectedTotal: SUBTOTAL + 25,
        }),
      );
      expect(answer.status).toBe(201);
      expect(answer.data.address).toEqual({
        label: null,
        area: { id: "seed-area-2", name: expect.any(String) },
        details: "المالكي، شارع الجلاء",
        landmark: null,
        contactPhone: "0933111222",
      });
      const outside = await place(
        user,
        cart({
          fulfillment: "DELIVERY",
          address: { areaId: "seed-area-3", details: "منطقة بعيدة كتير" },
          expectedTotal: SUBTOTAL,
        }),
      );
      expect(outside.code).toBe("AREA_NOT_COVERED");
    });

    it("gives back the same order for the same Idempotency-Key, even at the same moment", async () => {
      const { user } = await customer();
      const key = randomUUID();
      const [first, second] = await Promise.all([
        place(user, pickup(), key),
        place(user, pickup(), key),
      ]);
      expect([first.status, second.status].sort()).toEqual([200, 201]);
      expect(first.data.id).toBe(second.data.id);
      const third = await place(user, pickup(), key);
      expect(third).toMatchObject({ status: 200, data: { id: first.data.id } });
      expect(await getPrisma().order.count({ where: { customerId: user.id } })).toBe(1);
    });

    it("needs the Idempotency-Key", async () => {
      const { user } = await customer();
      expect((await place(user, pickup(), null)).code).toBe("IDEMPOTENCY_KEY_REQUIRED");
      expect((await place(user, pickup(), "not-a-uuid")).code).toBe("IDEMPOTENCY_KEY_REQUIRED");
    });

    it("refuses a total that changed since the customer saw it", async () => {
      const { user } = await customer();
      const answer = await place(user, pickup(SUBTOTAL - 1));
      expect(answer).toMatchObject({
        status: 409,
        code: "TOTAL_CHANGED",
        details: { total: SUBTOTAL },
      });
      expect(await getPrisma().order.count({ where: { customerId: user.id } })).toBe(0);
    });

    it("checks again that offers are live and not sold out", async () => {
      const { user } = await customer();
      const soldOut = await world.offer(store.brandId, { priceAfter: 300, soldOut: true });
      const ended = await world.offer(store.brandId, {
        priceAfter: 300,
        endsAt: new Date(Date.now() - 1000),
      });
      const hidden = await world.offer(store.brandId, { priceAfter: 300, hidden: true });
      const order = (offerId: string) =>
        place(user, {
          storeId: store.brandId,
          fulfillment: "PICKUP",
          items: [
            { offerId: drink, quantity: 3 },
            { offerId, quantity: 1 },
          ],
          expectedTotal: 525,
        });
      expect(await order(soldOut.id)).toMatchObject({
        code: "OFFER_SOLD_OUT",
        details: { itemIndex: 1 },
      });
      expect((await order(ended.id)).code).toBe("OFFER_EXPIRED");
      expect((await order(hidden.id)).code).toBe("OFFER_UNAVAILABLE");
    });

    it("refuses a cart that mixes stores", async () => {
      const { user } = await customer();
      const other = await world.store();
      const foreign = await world.offer(other.brandId, { priceAfter: 300 });
      const answer = await place(user, {
        storeId: store.brandId,
        fulfillment: "PICKUP",
        items: [
          { offerId: drink, quantity: 3 },
          { offerId: foreign.id, quantity: 1 },
        ],
        expectedTotal: 525,
      });
      expect(answer).toMatchObject({ code: "CART_MIXED_STORES", details: { itemIndex: 1 } });
    });

    it("refuses while the store is closed or inactive", async () => {
      const { user } = await customer();
      for (const options of [
        { delivery: { deliveryMode: "PICKUP_ONLY" as const, manualClosedAt: new Date() } },
        { status: "INACTIVE" as const },
      ]) {
        const shut = await world.store(options);
        const offer = await world.offer(shut.brandId, { priceAfter: 300 });
        const answer = await place(user, {
          storeId: shut.brandId,
          fulfillment: "PICKUP",
          items: [{ offerId: offer.id, quantity: 1 }],
          expectedTotal: 300,
        });
        expect(answer).toMatchObject({ status: 409, code: "STORE_CLOSED" });
      }
    });

    it("allows one open order to a new customer and three to a trusted one", async () => {
      const fresh = await customer();
      expect((await place(fresh.user, pickup())).status).toBe(201);
      const refused = await place(fresh.user, pickup());
      expect(refused).toMatchObject({ code: "TOO_MANY_OPEN_ORDERS", details: { limit: 1 } });

      const trusted = await customer();
      await world.order(trusted.user.id, store); // CONFIRMED
      for (let i = 0; i < 3; i++) {
        const placed = await place(trusted.user, pickup());
        expect(placed.status).toBe(201);
        const row = await getPrisma().order.findUniqueOrThrow({ where: { id: placed.data.id } });
        expect(row.isFirstOrder).toBe(false);
      }
      expect((await place(trusted.user, pickup())).code).toBe("TOO_MANY_OPEN_ORDERS");
    });

    it("treats a customer whose last order was not received as new again", async () => {
      const { user } = await customer();
      await world.order(user.id, store); // CONFIRMED
      const lost = await world.order(user.id, store, { status: "NOT_RECEIVED" });
      await getPrisma().orderEvent.create({
        data: { orderId: lost.id, toStatus: "NOT_RECEIVED", actorType: "STORE" },
      });
      const placed = await place(user, pickup());
      const row = await getPrisma().order.findUniqueOrThrow({ where: { id: placed.data.id } });
      expect(row.isFirstOrder).toBe(true);
      expect((await place(user, pickup())).code).toBe("TOO_MANY_OPEN_ORDERS");
    });

    it("uses the loyalty reward, which comes back when the order is cancelled", async () => {
      const loyal = await world.store({ delivery: { deliveryMode: "PICKUP_ONLY" } });
      const meal = await world.offer(loyal.brandId, { priceAfter: 1000 });
      await getPrisma().loyaltyProgram.create({
        data: {
          brandId: loyal.brandId,
          everyN: 2,
          rewardType: "PERCENT",
          percent: 10,
          maxDiscount: null,
        },
      });
      const { user } = await customer();
      await world.order(user.id, loyal);
      const body = {
        storeId: loyal.brandId,
        fulfillment: "PICKUP",
        items: [{ offerId: meal.id, quantity: 1 }],
        expectedTotal: 900,
      };
      const placed = await place(user, body);
      expect(placed.data).toMatchObject({
        loyaltyDiscount: 100,
        loyaltyRewardType: "PERCENT",
        total: 900,
      });

      const before = await askQuote(user, body);
      expect(before.data.loyaltyReward).toBeNull();
      await call(cancel, { as: user, params: { id: placed.data.id }, body: {} });
      const after = await askQuote(user, body);
      expect(after.data).toMatchObject({ loyaltyDiscount: 100, loyaltyReward: { orderNumber: 2 } });
    });

    it("limits a customer to 5 orders an hour", async () => {
      const { user } = await customer();
      await world.order(user.id, store); // trusted, so cancelling keeps the slots free
      for (let i = 0; i < 5; i++) {
        const placed = await place(user, pickup());
        expect(placed.status).toBe(201);
        await call(cancel, { as: user, params: { id: placed.data.id }, body: {} });
      }
      expect((await place(user, pickup())).status).toBe(429);
    });
  });

  describe("cancelling and reading", () => {
    it("cancels before the store accepts, and not after", async () => {
      const { user } = await customer();
      const { data } = await place(user, pickup());
      const done = await call(cancel, {
        as: user,
        params: { id: data.id },
        body: { note: "غيّرت رأيي" },
      });
      expect(done.data).toMatchObject({ status: "CANCELLED_BY_CUSTOMER", canCancel: false });
      const event = await getPrisma().orderEvent.findFirstOrThrow({
        where: { orderId: data.id, toStatus: "CANCELLED_BY_CUSTOMER" },
      });
      expect(event).toMatchObject({
        fromStatus: "NEW",
        actorId: user.id,
        responsibility: "CUSTOMER",
        reason: "غيّرت رأيي",
      });
      expect((await call(cancel, { as: user, params: { id: data.id }, body: {} })).code).toBe(
        "TRANSITION_NOT_ALLOWED",
      );

      const accepted = await world.order(user.id, store, { status: "ACCEPTED" });
      const late = await call(cancel, { as: user, params: { id: accepted.id }, body: {} });
      expect(late).toMatchObject({ status: 409, code: "TRANSITION_NOT_ALLOWED" });
    });

    it("one customer can neither read, list nor cancel another's order", async () => {
      const alice = await customer();
      const bob = await customer();
      const { data } = await place(alice.user, pickup());

      expect((await call(getOrder, { as: bob.user, params: { id: data.id } })).code).toBe(
        "NOT_FOUND",
      );
      expect((await call(cancel, { as: bob.user, params: { id: data.id }, body: {} })).code).toBe(
        "NOT_FOUND",
      );
      expect((await call(listOrders, { as: bob.user })).data).toEqual([]);
      const row = await getPrisma().order.findUniqueOrThrow({ where: { id: data.id } });
      expect(row.status).toBe("NEW");

      const owner = await world.user("STORE_OWNER");
      expect((await call(getOrder, { as: owner, params: { id: data.id } })).code).toBe("FORBIDDEN");
    });

    it("lists current and past orders, newest first", async () => {
      const { user } = await customer();
      await world.order(user.id, store, { status: "CONFIRMED" });
      await world.order(user.id, store, { status: "HANDED_OVER" });
      const { data: placed } = await place(user, pickup());

      const current = await call(listOrders, { as: user, query: { tab: "current" } });
      expect(current.meta.total).toBe(2);
      expect(current.data[0]).toMatchObject({
        id: placed.id,
        status: "NEW",
        store: { id: store.brandId, name: "برغر هاوس" },
        items: [
          { title: "وجبة برغر كلاسيك", quantity: 1 },
          { title: "مشروب بارد", quantity: 2 },
        ],
        total: SUBTOTAL,
        reason: null,
        hasComplaint: false,
      });
      expect(current.data[1].status).toBe("HANDED_OVER");
      const past = await call(listOrders, { as: user, query: { tab: "past" } });
      expect(past.data.map((order: { status: string }) => order.status)).toEqual(["CONFIRMED"]);
    });
  });
});
