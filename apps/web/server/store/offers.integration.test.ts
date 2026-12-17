import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reviewOffer } from "@/app/api/v1/admin/offers/[id]/review/route";
import { GET as reviewQueue } from "@/app/api/v1/admin/offers/review/route";
import { PATCH as patchStore } from "@/app/api/v1/admin/stores/[id]/route";
import * as offer from "@/app/api/v1/store/offers/[id]/route";
import { POST as createOffer } from "@/app/api/v1/store/offers/route";
import * as group from "@/app/api/v1/store/option-groups/[id]/route";
import * as groups from "@/app/api/v1/store/option-groups/route";
import * as settings from "@/app/api/v1/store/settings/route";
import { POST as sign } from "@/app/api/v1/store/uploads/sign/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

const PIZZA = { title: "بيتزا مارغريتا", kind: "DISCOUNT", priceBefore: 500, priceAfter: 400 };
const image = (brandId: string) =>
  `https://res.cloudinary.com/demo/image/upload/v1/wafferli/stores/${brandId}/0b0e7a51-3c5c-4a3e-9d0e-0123456789ab.webp`;
const SIZE = {
  name: "الحجم",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  values: [{ name: "وسط" }, { name: "كبير", extraPrice: 150 }],
};

describe.skipIf(!databaseUrl)("store offers", () => {
  let world: TestWorld;
  let admin: TestUser;
  let owner: TestUser;
  let brandId: string;
  let stranger: TestUser;
  let strangerBrandId: string;

  beforeAll(async () => {
    world = new TestWorld();
    admin = await world.user("ADMIN");
    ({ owner, brandId } = await world.store());
    ({ owner: stranger, brandId: strangerBrandId } = await world.store());
  });
  beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    vi.stubEnv("CLOUDINARY_API_KEY", "key");
    vi.stubEnv("CLOUDINARY_API_SECRET", "secret");
  });
  afterAll(() => world.cleanUp());

  /** With an image of `owner`'s store, unless the body has its own. */
  const create = (body: object, as = owner) =>
    call(createOffer, { as, body: { imageUrl: image(brandId), ...body } });
  const read = (id: string, as = owner) => call(offer.GET, { as, params: { id } });
  const patch = (id: string, body: object, as = owner) =>
    call(offer.PATCH, { as, method: "PATCH", body, params: { id } });
  const makeGroup = (body: object = SIZE, as = owner) => call(groups.POST, { as, body });
  const putGroup = (id: string, body: object, as = owner) =>
    call(group.PUT, { as, method: "PUT", body, params: { id } });
  const approve = async (id: string) => {
    const { updatedAt } = (await read(id)).data;
    const body = { decision: "APPROVE", updatedAt };
    expect((await call(reviewOffer, { as: admin, body, params: { id } })).status).toBe(200);
  };
  const published = async (body: object = PIZZA) => {
    const { data } = await create(body);
    await approve(data.id);
    return data.id as string;
  };

  it("creates an offer with options, waiting for review", async () => {
    const extras = { ...SIZE, name: "إضافات", required: false, minSelect: 0, maxSelect: 2 };
    const [size, extra] = [(await makeGroup()).data, (await makeGroup(extras)).data];
    const answer = await create({ ...PIZZA, optionGroupIds: [extra.id, size.id] });
    expect(answer.status).toBe(201);
    expect(answer.data).toMatchObject({
      ...PIZZA,
      reviewStatus: "PENDING",
      endsAt: null,
      soldOut: false,
      hidden: false,
      optionGroups: [
        { name: "إضافات" },
        {
          name: "الحجم",
          values: [
            { name: "وسط", extraPrice: 0 },
            { name: "كبير", extraPrice: 150 },
          ],
        },
      ],
    });
    expect((await read(answer.data.id)).data).toEqual(answer.data);
    const row = await getPrisma().offer.findUniqueOrThrow({ where: { id: answer.data.id } });
    expect(row).toMatchObject({ brandId, titleNormalized: "بيتزا مارغريتا" });
  });

  it.each([
    ["title", { title: " x " }],
    ["priceBefore", { priceBefore: 400 }],
    ["priceBefore", { priceBefore: null }],
    ["priceBefore", { kind: "FIXED" }],
    ["priceAfter", { priceAfter: 0 }],
    ["priceAfter", { priceAfter: 99.5 }],
    ["endsAt", { endsAt: "2020-01-01T00:00:00Z" }],
    ["endsAt", { startsAt: "2030-01-02T00:00:00Z", endsAt: "2030-01-01T00:00:00Z" }],
    ["description", { description: "x".repeat(1001) }],
    ["optionGroupIds", { optionGroupIds: ["missing"] }],
    ["imageUrl", { imageUrl: undefined }],
    ["imageUrl", { imageUrl: null }],
  ])("refuses a wrong %s: %o", async (field, change) => {
    const { code, details } = await create({ ...PIZZA, ...change });
    expect(code).toBe("VALIDATION_ERROR");
    expect(Object.keys(details.fields)).toEqual([field]);
  });

  const queued = async (id: string, type: "new" | "edit") =>
    (await call(reviewQueue, { as: admin, query: { type, limit: "50" } })).data.find(
      (row: { id: string }) => row.id === id,
    );
  const reject = async (id: string) => {
    const { updatedAt } = (await read(id)).data;
    const body = { decision: "REJECT", reason: "MISLEADING_PRICE", note: "غالي", updatedAt };
    expect((await call(reviewOffer, { as: admin, body, params: { id } })).status).toBe(200);
  };

  describe("editing a published offer", () => {
    it("keeps the old version live until an admin approves the new one", async () => {
      const id = await published();
      for (const body of [{ hidden: true }, { hidden: false }, { title: PIZZA.title }, PIZZA]) {
        expect((await patch(id, body)).data).toMatchObject({
          state: expect.any(String),
          pending: null,
        });
      }
      const edited = (await patch(id, { priceAfter: 350 })).data;
      expect(edited).toMatchObject({
        state: "LIVE",
        priceAfter: 400,
        pending: { title: PIZZA.title, priceBefore: 500, priceAfter: 350 },
      });
      // A second edit adds to the first, and is checked together with it.
      expect((await patch(id, { priceAfter: 600 })).details.fields).toHaveProperty("priceBefore");
      const endsAt = "2090-01-01T00:00:00.000Z";
      expect((await patch(id, { title: "بيتزا جديدة", endsAt })).data.pending).toMatchObject({
        title: "بيتزا جديدة",
        priceAfter: 350,
        endsAt,
      });

      expect(await queued(id, "new")).toBeUndefined();
      expect(await queued(id, "edit")).toMatchObject({
        title: "بيتزا جديدة",
        priceAfter: 350,
        current: { title: PIZZA.title, priceAfter: 400, endsAt: null },
      });

      await approve(id);
      expect((await read(id)).data).toMatchObject({
        state: "LIVE",
        title: "بيتزا جديدة",
        priceAfter: 350,
        endsAt,
        pending: null,
      });
      const row = await getPrisma().offer.findUniqueOrThrow({ where: { id } });
      expect(row.titleNormalized).toBe("بيتزا جديده");
      expect(await queued(id, "edit")).toBeUndefined();
    });

    it("drops a refused edit with the reason, and the next edit clears it", async () => {
      const id = await published();
      await patch(id, { priceAfter: 450 });
      await reject(id);
      expect((await read(id)).data).toMatchObject({
        state: "LIVE",
        priceAfter: 400,
        pending: null,
        reviewReason: "MISLEADING_PRICE",
        reviewNote: "غالي",
      });
      expect((await patch(id, { priceAfter: 380 })).data).toMatchObject({ reviewReason: null });
    });

    it("stops waiting when the store takes the edit back", async () => {
      const id = await published();
      await patch(id, { priceAfter: 450 });
      expect((await patch(id, { priceAfter: 400 })).data.pending).toBeNull();
      expect(await queued(id, "edit")).toBeUndefined();
    });

    it("refuses an approval of a version that changed meanwhile", async () => {
      const id = await published();
      const { updatedAt } = (await patch(id, { priceAfter: 450 })).data;
      await patch(id, { priceAfter: 460 });
      const body = { decision: "APPROVE", updatedAt };
      expect((await call(reviewOffer, { as: admin, body, params: { id } })).code).toBe("CONFLICT");
      expect((await read(id)).data.priceAfter).toBe(400);
    });
  });

  it("publishes offers of a trusted store without a review, and records it", async () => {
    const { owner: trusted, brandId: id } = await world.store();
    const trust = (value: boolean, as = admin) =>
      call(patchStore, { as, method: "PATCH", body: { trusted: value }, params: { id } });
    expect((await trust(true, trusted)).code).toBe("FORBIDDEN");
    const pizza = { ...PIZZA, imageUrl: image(id) };
    const waiting = (await create(pizza, trusted)).data.id;
    expect((await trust(true)).data.trusted).toBe(true);
    await trust(true); // no second entry in the log

    const { data } = await create(pizza, trusted);
    expect(data.state).toBe("LIVE");
    expect((await patch(data.id, { priceAfter: 300 }, trusted)).data).toMatchObject({
      state: "LIVE",
      priceAfter: 300,
      pending: null,
    });
    expect((await read(waiting, trusted)).data.state).toBe("PENDING"); // sent before the trust

    expect((await trust(false)).data.trusted).toBe(false);
    expect((await patch(data.id, { priceAfter: 310 }, trusted)).data.priceAfter).toBe(300);

    const log = await getPrisma().adminAuditLog.findMany({
      where: { targetId: { in: [id, data.id] } },
      orderBy: { createdAt: "asc" },
    });
    expect(log.map(({ action, adminId }) => [action, adminId])).toEqual([
      ["store.trust", admin.id],
      ["offer.publish_trusted", trusted.id],
      ["offer.edit_trusted", trusted.id],
      ["store.untrust", admin.id],
    ]);
  });

  it("clears the refusal when a rejected offer is corrected", async () => {
    const { data } = await create(PIZZA);
    const body = { decision: "REJECT", reason: "BAD_IMAGE", updatedAt: data.updatedAt };
    await call(reviewOffer, { as: admin, body, params: { id: data.id } });
    expect((await read(data.id)).data.reviewReason).toBe("BAD_IMAGE");
    expect((await patch(data.id, { description: "أوضح" })).data).toMatchObject({
      reviewStatus: "PENDING",
      reviewReason: null,
    });
  });

  it("hides a deleted offer but keeps the row for old orders", async () => {
    const id = await published();
    const remove = () => call(offer.DELETE, { as: owner, method: "DELETE", params: { id } });
    expect((await remove()).status).toBe(200);
    expect((await remove()).code).toBe("NOT_FOUND");
    expect((await read(id)).code).toBe("NOT_FOUND");
    expect(await getPrisma().offer.findUnique({ where: { id } })).not.toBeNull();
  });

  it("gives another store no access to offers and groups", async () => {
    const id = await published();
    const mine = (await makeGroup()).data.id;
    expect((await read(id, stranger)).code).toBe("NOT_FOUND");
    expect((await patch(id, { priceAfter: 1 }, stranger)).code).toBe("NOT_FOUND");
    const remove = { as: stranger, method: "DELETE" };
    expect((await call(offer.DELETE, { ...remove, params: { id } })).code).toBe("NOT_FOUND");
    expect((await putGroup(mine, SIZE, stranger)).code).toBe("NOT_FOUND");
    expect((await call(group.DELETE, { ...remove, params: { id: mine } })).code).toBe("NOT_FOUND");
    expect((await call(groups.GET, { as: stranger })).data).toEqual([]);
    const stolen = await create(
      { ...PIZZA, imageUrl: image(strangerBrandId), optionGroupIds: [mine] },
      stranger,
    );
    expect(stolen.details.fields).toHaveProperty("optionGroupIds");
    expect((await read(id)).data.priceAfter).toBe(400);
    for (const as of [admin, await world.user("CUSTOMER")]) {
      expect((await create(PIZZA, as)).code).toBe("FORBIDDEN");
    }
  });

  describe("option groups", () => {
    it("edits a group in place as long as nothing published shows it", async () => {
      const { data } = await makeGroup();
      const { id } = (await create({ ...PIZZA, optionGroupIds: [data.id] })).data;
      const [medium, large] = data.values;
      expect((await putGroup(data.id, { ...SIZE, values: [medium, large] })).data).toEqual(data);
      const changed = await putGroup(data.id, {
        ...SIZE,
        values: [{ name: "صغير" }, { ...large, extraPrice: 200 }],
      });
      expect(changed.data).toMatchObject({
        id: data.id,
        values: [
          { id: expect.any(String), name: "صغير", extraPrice: 0 },
          { ...large, extraPrice: 200 },
        ],
      });
      expect((await read(id)).data.optionGroups).toEqual([changed.data]);
    });

    it("keeps the old options live on published offers until the new ones are approved", async () => {
      const { data } = await makeGroup();
      const id = await published({ ...PIZZA, optionGroupIds: [data.id] });
      const draft = (await create({ ...PIZZA, optionGroupIds: [data.id] })).data.id;
      const untouched = await published();

      const [medium, large] = data.values;
      expect((await putGroup(data.id, { ...SIZE, values: [medium, large] })).data).toEqual(data);
      expect((await read(id)).data.pending).toBeNull();

      const copy = (await putGroup(data.id, { ...SIZE, values: [{ ...large, extraPrice: 200 }] }))
        .data;
      expect(copy.id).not.toBe(data.id);
      expect((await read(id)).data).toMatchObject({
        state: "LIVE",
        optionGroups: [data],
        pending: { optionGroups: [copy] },
      });
      expect((await read(draft)).data.optionGroups).toEqual([copy]);
      expect((await read(untouched)).data.pending).toBeNull();
      expect(await queued(id, "edit")).toMatchObject({
        optionGroups: [copy],
        current: { optionGroups: [data] },
      });

      // The new group is in use, although no live offer shows it yet.
      await patch(draft, { optionGroupIds: [] });
      const remove = { as: owner, method: "DELETE", params: { id: copy.id } };
      expect((await call(group.DELETE, remove)).code).toBe("IN_USE");

      await approve(id);
      expect((await read(id)).data).toMatchObject({ optionGroups: [copy], pending: null });
    });

    it("refuses groups that cannot work, and values of other groups", async () => {
      const foreign = (await makeGroup()).data.values[0];
      const { data } = await makeGroup();
      for (const body of [
        { ...SIZE, minSelect: 0 },
        { ...SIZE, minSelect: 2, maxSelect: 1 },
        { ...SIZE, maxSelect: 3 },
        { ...SIZE, values: [] },
        { ...SIZE, values: [{ name: "وسط" }, { name: "وسط " }] },
        { ...SIZE, values: [foreign] },
      ]) {
        expect((await putGroup(data.id, body)).code).toBe("VALIDATION_ERROR");
      }
    });

    it("deletes only groups that no offer uses", async () => {
      const { data } = await makeGroup();
      const { data: user } = await create({ ...PIZZA, optionGroupIds: [data.id] });
      const remove = () =>
        call(group.DELETE, { as: owner, method: "DELETE", params: { id: data.id } });
      expect((await remove()).code).toBe("IN_USE");
      const listed = (await call(groups.GET, { as: owner })).data;
      expect(listed).toContainEqual({ ...data, offerCount: 1 });
      await patch(user.id, { optionGroupIds: [] });
      expect((await remove()).status).toBe(200);
    });
  });

  describe("images", () => {
    it("answers clearly while Cloudinary is not configured", async () => {
      vi.stubEnv("CLOUDINARY_CLOUD_NAME", "");
      const answer = await call(sign, { as: owner, method: "POST" });
      expect(answer).toMatchObject({ status: 503, code: "UPLOADS_NOT_CONFIGURED" });
      expect((await create(PIZZA)).code).toBe("UPLOADS_NOT_CONFIGURED");
    });

    it("signs for the caller's own folder, 30 times an hour", async () => {
      for (let i = 0; i < 30; i++) {
        const { data } = await call(sign, { as: stranger, method: "POST" });
        expect(data.fields.public_id).not.toContain(brandId);
      }
      expect((await call(sign, { as: stranger, method: "POST" })).code).toBe("RATE_LIMITED");
      const { data } = await call(sign, { as: owner, method: "POST" });
      expect(data.fields.public_id).toContain(`wafferli/stores/${brandId}/`);
    });

    it("accepts only images of this store, for offers and the logo", async () => {
      const { data } = await create(PIZZA);
      expect(data.imageUrl).toBe(image(brandId));
      for (const imageUrl of [image("other"), "https://evil.test/a.webp"]) {
        expect((await create({ ...PIZZA, imageUrl })).code).toBe("INVALID_IMAGE");
        expect((await patch(data.id, { imageUrl })).code).toBe("INVALID_IMAGE");
      }
      expect((await patch(data.id, { imageUrl: null })).details.fields).toHaveProperty("imageUrl");
      const other = image(brandId).replace("0b0e7a51", "1c1f8b62");
      expect((await patch(data.id, { imageUrl: other })).data.imageUrl).toBe(other);
      const logo = (logoUrl: string | null) =>
        call(settings.PATCH, { as: owner, method: "PATCH", body: { logoUrl } });
      expect((await logo(image("other"))).code).toBe("INVALID_IMAGE");
      expect((await logo(image(brandId))).data.logoUrl).toBe(image(brandId));
      expect((await logo(null)).data.logoUrl).toBeNull();
    });

    it("asks for an image when an offer from before the rule is edited", async () => {
      const { id } = (await create(PIZZA)).data;
      await getPrisma().offer.update({ where: { id }, data: { imageUrl: null } });
      expect((await patch(id, { hidden: true })).data.hidden).toBe(true);
      expect((await patch(id, { priceAfter: 300 })).details.fields).toHaveProperty("imageUrl");
      const fixed = await patch(id, { priceAfter: 300, imageUrl: image(brandId) });
      expect(fixed.data).toMatchObject({ priceAfter: 300, imageUrl: image(brandId) });
    });
  });
});
