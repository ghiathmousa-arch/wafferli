import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as reviewOffer } from "@/app/api/v1/admin/offers/[id]/review/route";
import * as offer from "@/app/api/v1/store/offers/[id]/route";
import { POST as createOffer } from "@/app/api/v1/store/offers/route";
import * as group from "@/app/api/v1/store/option-groups/[id]/route";
import * as groups from "@/app/api/v1/store/option-groups/route";
import * as settings from "@/app/api/v1/store/settings/route";
import { POST as sign } from "@/app/api/v1/store/uploads/sign/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

const PIZZA = { title: "بيتزا مارغريتا", kind: "DISCOUNT", priceBefore: 500, priceAfter: 400 };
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

  beforeAll(async () => {
    world = new TestWorld();
    admin = await world.user("ADMIN");
    ({ owner, brandId } = await world.store());
    ({ owner: stranger } = await world.store());
  });
  beforeEach(() => void vi.stubEnv("CLOUDINARY_CLOUD_NAME", ""));
  afterAll(() => world.cleanUp());

  const create = (body: object, as = owner) => call(createOffer, { as, body });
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
  ])("refuses a wrong %s: %o", async (field, change) => {
    const { code, details } = await create({ ...PIZZA, ...change });
    expect(code).toBe("VALIDATION_ERROR");
    expect(Object.keys(details.fields)).toEqual([field]);
  });

  it("sends a published offer back to review when its content changes, and only then", async () => {
    const id = await published();
    for (const body of [{ hidden: true }, { hidden: false }, { title: PIZZA.title }, PIZZA]) {
      expect((await patch(id, body)).data.reviewStatus).toBe("APPROVED");
    }
    expect((await patch(id, { priceAfter: 350 })).data).toMatchObject({
      reviewStatus: "PENDING",
      priceAfter: 350,
      priceBefore: 500,
    });
    // Checked together with the fields that were not sent.
    expect((await patch(id, { priceAfter: 600 })).details.fields).toHaveProperty("priceBefore");
    const fixed = await patch(id, { kind: "FIXED", priceBefore: null });
    expect(fixed.data).toMatchObject({ kind: "FIXED", priceBefore: null });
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
    const stolen = await create({ ...PIZZA, optionGroupIds: [mine] }, stranger);
    expect(stolen.details.fields).toHaveProperty("optionGroupIds");
    expect((await read(id)).data.priceAfter).toBe(400);
    for (const as of [admin, await world.user("CUSTOMER")]) {
      expect((await create(PIZZA, as)).code).toBe("FORBIDDEN");
    }
  });

  describe("option groups", () => {
    it("edits values in place and has the offers reviewed again", async () => {
      const { data } = await makeGroup();
      const id = await published({ ...PIZZA, optionGroupIds: [data.id] });
      const untouched = await published();

      const [medium, large] = data.values;
      expect((await putGroup(data.id, { ...SIZE, values: [medium, large] })).data).toEqual(data);
      expect((await read(id)).data.reviewStatus).toBe("APPROVED");

      const changed = await putGroup(data.id, {
        ...SIZE,
        values: [{ name: "صغير" }, { ...large, extraPrice: 200 }],
      });
      expect(changed.data.values).toEqual([
        { id: expect.any(String), name: "صغير", extraPrice: 0 },
        { ...large, extraPrice: 200 },
      ]);
      expect((await read(id)).data.reviewStatus).toBe("PENDING");
      expect((await read(untouched)).data.reviewStatus).toBe("APPROVED");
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
    const image = (brand: string) =>
      `https://res.cloudinary.com/demo/image/upload/v1/wafferli/stores/${brand}/0b0e7a51-3c5c-4a3e-9d0e-0123456789ab.webp`;
    const configure = () => {
      vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
      vi.stubEnv("CLOUDINARY_API_KEY", "key");
      vi.stubEnv("CLOUDINARY_API_SECRET", "secret");
    };

    it("answers clearly while Cloudinary is not configured", async () => {
      const answer = await call(sign, { as: owner, method: "POST" });
      expect(answer).toMatchObject({ status: 503, code: "UPLOADS_NOT_CONFIGURED" });
    });

    it("signs for the caller's own folder, 30 times an hour", async () => {
      configure();
      for (let i = 0; i < 30; i++) {
        const { data } = await call(sign, { as: stranger, method: "POST" });
        expect(data.fields.public_id).not.toContain(brandId);
      }
      expect((await call(sign, { as: stranger, method: "POST" })).code).toBe("RATE_LIMITED");
      const { data } = await call(sign, { as: owner, method: "POST" });
      expect(data.fields.public_id).toContain(`wafferli/stores/${brandId}/`);
    });

    it("accepts only images of this store, for offers and the logo", async () => {
      configure();
      const { data } = await create({ ...PIZZA, imageUrl: image(brandId) });
      expect(data.imageUrl).toBe(image(brandId));
      for (const imageUrl of [image("other"), "https://evil.test/a.webp"]) {
        expect((await create({ ...PIZZA, imageUrl })).code).toBe("INVALID_IMAGE");
        expect((await patch(data.id, { imageUrl })).code).toBe("INVALID_IMAGE");
      }
      const logo = (logoUrl: string | null) =>
        call(settings.PATCH, { as: owner, method: "PATCH", body: { logoUrl } });
      expect((await logo(image("other"))).code).toBe("INVALID_IMAGE");
      expect((await logo(image(brandId))).data.logoUrl).toBe(image(brandId));
      expect((await logo(null)).data.logoUrl).toBeNull();
    });
  });
});
