import { isWithinOpenHours } from "@wafferli/core";
import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as reviewStore } from "@/app/api/v1/admin/stores/[id]/review/route";
import { GET as publicAreas } from "@/app/api/v1/public/areas/route";
import { GET as publicCategories } from "@/app/api/v1/public/categories/route";
import { PUT as putHours } from "@/app/api/v1/store/hours/route";
import * as settings from "@/app/api/v1/store/settings/route";
import { POST as submit } from "@/app/api/v1/store/submit/route";
import { PUT as putZones } from "@/app/api/v1/store/zones/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

const PROFILE = {
  name: "مطعم الأصيل",
  categoryId: "seed-category-1",
  address: "المزة، جنب الجامع",
  areaId: "seed-area-1",
  phone: "011 123 4567",
};
const POLICY = "التبديل خلال يومين مع الفاتورة";
const week = (opensAt: string, closesAt: string, closedDay = -1) => ({
  days: Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    opensAt,
    closesAt,
    isClosed: weekday === closedDay,
  })),
});

describe.skipIf(!databaseUrl)("store setup", () => {
  let world: TestWorld;
  let admin: TestUser;

  beforeAll(async () => {
    world = new TestWorld();
    admin = await world.user("ADMIN");
  });
  afterAll(() => world.cleanUp());

  const create = (as: TestUser, body: object = PROFILE) => call(settings.POST, { as, body });
  const patch = (as: TestUser, body: object) => call(settings.PATCH, { as, method: "PATCH", body });
  const hours = (as: TestUser, body: object) => call(putHours, { as, method: "PUT", body });
  const zones = (as: TestUser, body: object) => call(putZones, { as, method: "PUT", body });
  const newStore = async () => {
    const owner = await world.user("STORE_OWNER");
    const { data } = await create(owner);
    return { owner, id: data.id as string };
  };
  const review = (id: string, body: object) =>
    call(reviewStore, { as: admin, body, params: { id } });

  it("lists active categories and areas without signing in", async () => {
    const [categories, areas] = [await call(publicCategories), await call(publicAreas)];
    expect(categories.data).toContainEqual(expect.objectContaining({ id: PROFILE.categoryId }));
    expect(areas.data).toContainEqual(expect.objectContaining({ id: PROFILE.areaId }));
    expect(areas.data.every((row: { active: boolean }) => row.active)).toBe(true);
  });

  it("is for store owners only", async () => {
    for (const as of [admin, await world.user("CUSTOMER")]) {
      for (const handler of [settings.GET, settings.POST, settings.PATCH, putHours, submit]) {
        expect((await call(handler, { as, body: {}, method: "POST" })).code).toBe("FORBIDDEN");
      }
    }
  });

  it("starts as a draft that offers pickup only", async () => {
    const owner = await world.user("STORE_OWNER");
    expect((await call(settings.GET, { as: owner })).code).toBe("STORE_NOT_SET_UP");
    const { status, data } = await create(owner);
    expect(status).toBe(201);
    expect(data).toMatchObject({
      name: PROFILE.name,
      status: "PENDING",
      submittedAt: null,
      phone: "0111234567",
      deliveryMode: "PICKUP_ONLY",
      missingSteps: ["HOURS", "POLICY"],
      canEditIdentity: true,
    });
    const row = await getPrisma().brand.findUniqueOrThrow({ where: { id: data.id } });
    expect(row.nameNormalized).toBe("مطعم الاصيل");
  });

  it("creates one store per owner, even for two clicks at once", async () => {
    const owner = await world.user("STORE_OWNER");
    const answers = await Promise.all([create(owner), create(owner)]);
    expect(answers.map(({ code }) => code).sort()).toEqual(["STORE_ALREADY_EXISTS", undefined]);
  });

  it("refuses unknown categories, areas and phones", async () => {
    const owner = await world.user("STORE_OWNER");
    for (const [field, value] of [
      ["categoryId", "missing"],
      ["areaId", "missing"],
      ["phone", "123"],
      ["name", " "],
    ]) {
      const { code, details } = await create(owner, { ...PROFILE, [field as string]: value });
      expect(code).toBe("VALIDATION_ERROR");
      expect(Object.keys(details.fields)).toEqual([field]);
    }
  });

  it("saves hours that end after midnight", async () => {
    const { owner } = await newStore();
    const { data } = await hours(owner, week("11:00", "02:00", 5));
    expect(data.hours).toHaveLength(7);
    expect(data.missingSteps).toEqual(["POLICY"]);
    // Damascus is UTC+3. Monday 2026-12-21 at 01:00 still belongs to Sunday evening.
    const at = (iso: string) => isWithinOpenHours(data.hours, new Date(iso));
    expect(at("2026-12-21T01:00:00+03:00")).toBe(true);
    expect(at("2026-12-21T02:00:00+03:00")).toBe(false);
    // Friday is closed, but Thursday's shift still runs into it.
    expect(at("2026-12-25T01:00:00+03:00")).toBe(true);
    expect(at("2026-12-25T12:00:00+03:00")).toBe(false);

    // Saving again replaces, also when two saves arrive together.
    await Promise.all([hours(owner, week("09:00", "17:00")), hours(owner, week("10:00", "18:00"))]);
    expect((await call(settings.GET, { as: owner })).data.hours).toHaveLength(7);
  });

  it("refuses incomplete or impossible hours", async () => {
    const { owner } = await newStore();
    const { days } = week("09:00", "17:00");
    const bad = [
      { days: days.slice(1) },
      { days: [...days.slice(1), days[1]] },
      { days: days.map((day) => ({ ...day, isClosed: true })) },
      { days: days.map((day) => ({ ...day, closesAt: "24:00" })) },
    ];
    for (const body of bad) expect((await hours(owner, body)).code).toBe("VALIDATION_ERROR");
  });

  it("switches between delivery modes", async () => {
    const { owner } = await newStore();
    const byZone = await zones(owner, {
      deliveryMode: "ZONES",
      zones: [
        { areaId: "seed-area-2", fee: 75 },
        { areaId: "seed-area-1", fee: 50 },
      ],
    });
    expect(byZone.data).toMatchObject({
      deliveryMode: "ZONES",
      zones: [
        { fee: 50, area: { id: "seed-area-1" } },
        { fee: 75, area: { id: "seed-area-2" } },
      ],
    });
    const flat = await zones(owner, { deliveryMode: "ALL_DAMASCUS", flatDeliveryFee: 100 });
    expect(flat.data).toMatchObject({ flatDeliveryFee: 100, zones: [] });

    const zone = { areaId: "seed-area-1", fee: 50 };
    for (const list of [[], [zone, zone], [{ ...zone, fee: 1.5 }], [{ ...zone, fee: -1 }]]) {
      const answer = await zones(owner, { deliveryMode: "ZONES", zones: list });
      expect(answer.code).toBe("VALIDATION_ERROR");
    }
    const missing = await zones(owner, {
      deliveryMode: "ZONES",
      zones: [{ areaId: "missing", fee: 1 }],
    });
    expect(missing.details.fields).toHaveProperty("zones");
    expect((await call(settings.GET, { as: owner })).data.deliveryMode).toBe("ALL_DAMASCUS");
  });

  it("goes from draft to review, back for changes, and to approval", async () => {
    const { owner, id } = await newStore();
    const early = await call(submit, { as: owner, method: "POST" });
    expect(early.code).toBe("SETUP_INCOMPLETE");
    expect(early.details.missingSteps).toEqual(["HOURS", "POLICY"]);

    await hours(owner, week("09:00", "17:00"));
    const saved = await patch(owner, { policyText: POLICY, minOrder: 200, name: "مطعم أصيل" });
    expect(saved.data).toMatchObject({ name: "مطعم أصيل", minOrder: 200, missingSteps: [] });

    const send = () => call(submit, { as: owner, method: "POST" });
    const first = (await send()).data.submittedAt;
    expect(first).toEqual(expect.any(String));
    expect((await send()).data.submittedAt).toBe(first); // twice is harmless

    // The admin approves the name that was submitted, so it is locked now.
    expect((await patch(owner, { name: "اسم تاني" })).code).toBe("STORE_NOT_EDITABLE");
    expect((await patch(owner, { name: "مطعم أصيل", minOrder: 0 })).status).toBe(200);

    await review(id, { decision: "REQUEST_CHANGES", note: "غيّر التصنيف" });
    const returned = (await call(settings.GET, { as: owner })).data;
    expect(returned).toMatchObject({ reviewNote: "غيّر التصنيف", canEditIdentity: true });
    expect((await patch(owner, { categoryId: "seed-category-2" })).status).toBe(200);
    await send();
    await review(id, { decision: "APPROVE" });
    expect((await call(settings.GET, { as: owner })).data).toMatchObject({
      status: "ACTIVE",
      reviewNote: null,
      category: { id: "seed-category-2" },
    });
    expect((await send()).code).toBe("CONFLICT");
  });

  it("lets a refused store look but not change anything", async () => {
    const { owner, id } = await newStore();
    await getPrisma().brand.update({ where: { id }, data: { submittedAt: new Date() } });
    await review(id, { decision: "REJECT", note: "برا دمشق" });
    const { data } = await call(settings.GET, { as: owner });
    expect(data).toMatchObject({ status: "CLOSED", reviewNote: "برا دمشق" });
    expect((await patch(owner, { minOrder: 5 })).code).toBe("STORE_NOT_EDITABLE");
    expect((await hours(owner, week("09:00", "17:00"))).code).toBe("STORE_NOT_EDITABLE");
    expect((await create(owner)).code).toBe("STORE_ALREADY_EXISTS");
  });

  it("changes only the caller's own store", async () => {
    const [mine, other] = [await newStore(), await newStore()];
    // Extra ids in the body are ignored: the store comes from the session.
    await patch(mine.owner, { minOrder: 777, id: other.id, brandId: other.id });
    expect((await call(settings.GET, { as: mine.owner })).data.minOrder).toBe(777);
    expect((await call(settings.GET, { as: other.owner })).data.minOrder).toBe(0);
  });
});
