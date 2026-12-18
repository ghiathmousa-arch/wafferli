import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as area from "@/app/api/v1/admin/areas/[id]/route";
import * as areas from "@/app/api/v1/admin/areas/route";
import * as category from "@/app/api/v1/admin/categories/[id]/route";
import * as categoryOrder from "@/app/api/v1/admin/categories/order/route";
import * as categories from "@/app/api/v1/admin/categories/route";
import * as invite from "@/app/api/v1/admin/invites/[id]/route";
import * as invites from "@/app/api/v1/admin/invites/route";
import * as offerReview from "@/app/api/v1/admin/offers/[id]/review/route";
import * as offerQueue from "@/app/api/v1/admin/offers/review/route";
import * as storeReview from "@/app/api/v1/admin/stores/[id]/review/route";
import * as store from "@/app/api/v1/admin/stores/[id]/route";
import * as stores from "@/app/api/v1/admin/stores/route";
import * as summary from "@/app/api/v1/admin/summary/route";
import { POST as readInvite } from "@/app/api/v1/auth/invite/route";
import { POST as register } from "@/app/api/v1/auth/register/route";
import { call, databaseUrl, TestWorld, type TestUser } from "@/server/testing/api";

describe.skipIf(!databaseUrl)("admin API", () => {
  let world: TestWorld;
  let admin: TestUser;
  let owner: TestUser;

  beforeAll(async () => {
    world = new TestWorld();
    admin = await world.user("ADMIN");
    owner = await world.user("STORE_OWNER");
  });
  afterAll(() => world.cleanUp());

  const audit = (targetId: string) =>
    getPrisma()
      .adminAuditLog.findMany({
        where: { targetId, adminId: admin.id },
        orderBy: { createdAt: "asc" },
      })
      .then((rows) => rows.map(({ action }) => action));

  const makeBrand = (submittedAt: Date | null) =>
    getPrisma().brand.create({
      data: {
        name: "محل تجربة",
        nameNormalized: "محل تجربه",
        categoryId: "seed-category-1",
        submittedAt,
        members: { create: { userId: owner.id } },
      },
    });

  it("is closed to every other role", async () => {
    const customer = await world.user("CUSTOMER");
    const params = { id: "x" };
    for (const as of [owner, customer]) {
      const answers = await Promise.all([
        call(categories.GET, { as }),
        call(categories.POST, { as, body: { name: "تجربة" } }),
        call(category.PATCH, { as, method: "PATCH", body: { active: false }, params }),
        call(category.DELETE, { as, method: "DELETE", params }),
        call(areas.POST, { as, body: { name: "تجربة" } }),
        call(invites.GET, { as }),
        call(invites.POST, { as, body: {} }),
        call(invite.DELETE, { as, method: "DELETE", params }),
        call(summary.GET, { as }),
        call(categoryOrder.PUT, { as, method: "PUT", body: { ids: ["x"] } }),
        call(stores.GET, { as }),
        call(store.GET, { as, params }),
        call(storeReview.POST, { as, body: { decision: "APPROVE" }, params }),
        call(offerQueue.GET, { as }),
        call(offerReview.POST, { as, body: {}, params }),
      ]);
      for (const { code } of answers) expect(code).toBe("FORBIDDEN");
    }
    expect((await call(categories.GET)).code).toBe("UNAUTHENTICATED");
  });

  it.each([
    ["category", categories, category],
    ["area", areas, area],
  ] as const)("creates, edits and deletes a %s, with an audit trail", async (kind, all, one) => {
    const name = `تجربة ${world.tag}`;
    const created = await call(all.POST, { as: admin, body: { name: `  تجربة   ${world.tag} ` } });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ name, active: true });
    const { id } = created.data;

    const list = (await call(all.GET, { as: admin })).data;
    expect(list.at(-1)).toMatchObject({ ...created.data, stores: 0 }); // at the end by default

    expect((await call(all.POST, { as: admin, body: { name } })).code).toBe("NAME_TAKEN");
    const edited = await call(one.PATCH, {
      as: admin,
      method: "PATCH",
      body: { active: false },
      params: { id },
    });
    expect(edited.data).toEqual({ ...created.data, active: false });
    const nothing = { as: admin, method: "PATCH", body: {}, params: { id } };
    expect((await call(one.PATCH, nothing)).code).toBe("VALIDATION_ERROR");

    const remove = () => call(one.DELETE, { as: admin, method: "DELETE", params: { id } });
    expect((await remove()).status).toBe(200);
    expect((await remove()).code).toBe("NOT_FOUND");
    expect(await audit(id)).toEqual([`${kind}.create`, `${kind}.update`, `${kind}.delete`]);
  });

  it("does not delete a category or an area that is in use", async () => {
    const remove = { as: admin, method: "DELETE" };
    const usedCategory = { ...remove, params: { id: "seed-category-1" } };
    const usedArea = { ...remove, params: { id: "seed-area-1" } };
    expect((await call(category.DELETE, usedCategory)).code).toBe("IN_USE");
    expect((await call(area.DELETE, usedArea)).code).toBe("IN_USE");
    expect(await audit("seed-area-1")).toEqual([]); // the failed action left no trace
  });

  describe("invites", () => {
    const phone = "0944300711";
    const create = async (body: object = {}) =>
      (
        await call(invites.POST, {
          as: admin,
          body: { storeName: "مطعم أبو سمير", phone, ...body },
        })
      ).data as {
        id: string;
        token: string;
        expiresAt: string;
      };
    /** As the panel does it, from a browser. */
    const join = (inviteToken: string) =>
      call(register, {
        headers: { origin: "http://localhost", "x-real-ip": `invite-${world.tag}` },
        body: { firstName: "محل", phone: world.newPhone(), password: "a-password", inviteToken },
      });
    const find = async (id: string) =>
      (await call(invites.GET, { as: admin, query: { limit: "50" } })).data.find(
        (row: { id: string }) => row.id === id,
      );

    it("gives the token once, for the chosen time, and shows who used it", async () => {
      const { id, token, expiresAt } = await create({ hours: 168 });
      expect((Date.parse(expiresAt) - Date.now()) / 86_400_000).toBeCloseTo(7, 2);
      const row = await find(id);
      expect(row).toMatchObject({ status: "ACTIVE", storeName: "مطعم أبو سمير", usedBy: null });
      expect(JSON.stringify(row)).not.toContain(token);

      const read = () => call(readInvite, { body: { token } });
      expect((await read()).data).toEqual({ storeName: "مطعم أبو سمير", phone, expiresAt });

      const { user } = (await join(token)).data;
      await world.adopt(user.id);
      expect((await read()).code).toBe("INVITE_INVALID");
      expect(await find(id)).toMatchObject({ status: "USED", usedBy: { id: user.id } });

      const revoke = { as: admin, method: "DELETE", params: { id } };
      expect((await call(invite.DELETE, revoke)).code).toBe("CONFLICT");
    });

    it("stops working once revoked", async () => {
      const { id, token } = await create();
      const revoke = { as: admin, method: "DELETE", params: { id } };
      expect((await call(invite.DELETE, revoke)).status).toBe(200);
      expect((await call(invite.DELETE, revoke)).status).toBe(200); // harmless twice
      expect((await join(token)).code).toBe("INVITE_INVALID");
      expect((await find(id)).status).toBe("REVOKED");
      expect(await audit(id)).toEqual(["invite.create", "invite.revoke"]);
      const missing = { ...revoke, params: { id: "missing" } };
      expect((await call(invite.DELETE, missing)).code).toBe("NOT_FOUND");
    });
  });

  it("filters the invites by status, with the numbers for the tabs", async () => {
    const note = `tabs-${world.tag}`;
    const body = { storeName: "تجربة", phone: "0944300711", hours: 24, note };
    const first = (await call(invites.POST, { as: admin, body })).data;
    const second = (await call(invites.POST, { as: admin, body })).data;
    await call(invite.DELETE, { as: admin, method: "DELETE", params: { id: first.id } });

    // Only this test's invites (the unique note), so parallel test files never count.
    const mine = async (status: string) => {
      const ids: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await call(invites.GET, {
          as: admin,
          query: { status, limit: "50", ...(cursor ? { cursor } : {}) },
        });
        for (const row of page.data as { id: string; note: string | null }[]) {
          if (row.note === note) ids.push(row.id);
        }
        cursor = page.meta.nextCursor ?? undefined;
      } while (cursor);
      return ids;
    };
    expect(await mine("ACTIVE")).toEqual([second.id]);
    expect(await mine("REVOKED")).toEqual([first.id]);

    // The tab numbers equal the numbers of the list at that moment. Another test
    // file may create an invite in between, so poll until both agree.
    const allInvites = async () => {
      const counts: Record<string, number> = { ACTIVE: 0, USED: 0, EXPIRED: 0, REVOKED: 0 };
      let cursor: string | undefined;
      do {
        const page = await call(invites.GET, {
          as: admin,
          query: { limit: "50", ...(cursor ? { cursor } : {}) },
        });
        for (const row of page.data as { status: string }[]) counts[row.status] += 1;
        cursor = page.meta.nextCursor ?? undefined;
      } while (cursor);
      return counts;
    };
    await expect
      .poll(async () => {
        const [numbers, listed] = await Promise.all([
          call(summary.GET, { as: admin }),
          allInvites(),
        ]);
        return JSON.stringify(numbers.data.invites) === JSON.stringify(listed);
      })
      .toBe(true);

    const wrong = { as: admin, body: { ...body, hours: 25 } };
    expect((await call(invites.POST, wrong)).code).toBe("VALIDATION_ERROR");
  });

  it("puts the categories in a new order, but only the whole list", async () => {
    const ids: string[] = (await call(categories.GET, { as: admin })).data.map(
      (row: { id: string }) => row.id,
    );
    const order = (next: string[]) =>
      call(categoryOrder.PUT, { as: admin, method: "PUT", body: { ids: next } });
    expect((await order([...ids].reverse())).status).toBe(200);
    const reversed = (await call(categories.GET, { as: admin })).data;
    expect(reversed[0].id).toBe(ids.at(-1));
    expect((await order(ids.slice(1))).code).toBe("CONFLICT");
    expect((await order(ids)).status).toBe(200);
  });

  describe("store applications", () => {
    const decide = (id: string, body: object) =>
      call(storeReview.POST, { as: admin, body, params: { id } });
    const status = async (id: string) =>
      (await call(store.GET, { as: admin, params: { id } })).data;

    it("lists those waiting, oldest first, page by page", async () => {
      const oldest = await makeBrand(new Date("2020-01-01T00:00:00Z"));
      const sameTime = await makeBrand(new Date("2020-01-01T00:00:00Z"));
      const draft = await makeBrand(null);
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let i = 0; i < 2; i++) {
        const query = { waiting: "true", limit: "1", ...(cursor ? { cursor } : {}) };
        const page = await call(stores.GET, { as: admin, query });
        expect(page.data).toHaveLength(1);
        seen.push(page.data[0].id);
        cursor = page.meta.nextCursor ?? undefined;
      }
      expect(seen.sort()).toEqual([oldest.id, sameTime.id].sort());

      const everything = await call(stores.GET, {
        as: admin,
        query: { status: "PENDING", limit: "50" },
      });
      expect(everything.data.map((row: { id: string }) => row.id)).toContain(draft.id);
      const search = async (q: string) =>
        (await call(stores.GET, { as: admin, query: { q, limit: "50" } })).data.map(
          (row: { id: string }) => row.id,
        );
      expect(await search("محل تجربه")).toContain(draft.id); // spelled another way
      expect(await search(owner.phone)).toContain(draft.id);
      expect(await search("ما في هيك محل")).toEqual([]);
      const { applications } = (await call(summary.GET, { as: admin })).data;
      expect(applications.count).toBeGreaterThanOrEqual(2);
      expect([oldest.id, sameTime.id]).toContain(applications.first[0].id);
      const broken = { as: admin, query: { cursor: "nonsense" } };
      expect((await call(stores.GET, broken)).code).toBe("VALIDATION_ERROR");
    });

    it("approves once", async () => {
      const { id } = await makeBrand(new Date());
      expect((await decide(id, { decision: "APPROVE" })).status).toBe(200);
      expect(await status(id)).toMatchObject({ status: "ACTIVE", members: [{ role: "OWNER" }] });
      expect((await decide(id, { decision: "REJECT", note: "لأ" })).code).toBe("CONFLICT");
      expect(await audit(id)).toEqual(["store.approve"]);
    });

    it("asks for changes or rejects, always with a note", async () => {
      const { id } = await makeBrand(new Date());
      for (const decision of ["REQUEST_CHANGES", "REJECT"]) {
        expect((await decide(id, { decision })).code).toBe("VALIDATION_ERROR");
      }
      await decide(id, { decision: "REQUEST_CHANGES", note: "العنوان ناقص" });
      expect(await status(id)).toMatchObject({
        status: "PENDING",
        submittedAt: null,
        reviewNote: "العنوان ناقص",
      });
      // Not waiting any more, until the store submits again.
      expect((await decide(id, { decision: "APPROVE" })).code).toBe("CONFLICT");

      await getPrisma().brand.update({ where: { id }, data: { submittedAt: new Date() } });
      await decide(id, { decision: "REJECT", note: "برا دمشق" });
      expect(await status(id)).toMatchObject({ status: "CLOSED", reviewNote: "برا دمشق" });
      expect(await audit(id)).toEqual(["store.request_changes", "store.reject"]);
      expect((await decide("missing", { decision: "APPROVE" })).code).toBe("NOT_FOUND");
    });
  });

  describe("offer review", () => {
    const decide = (id: string, body: object) =>
      call(offerReview.POST, { as: admin, body, params: { id } });
    const makeOffer = async () => {
      const { id: brandId } = await makeBrand(null);
      return getPrisma().offer.create({
        data: { brandId, title: "عرض", titleNormalized: "عرض", kind: "FIXED", priceAfter: 100 },
      });
    };

    it("shows pending offers and approves the version that was seen", async () => {
      const { id } = await makeOffer();
      const queue = await call(offerQueue.GET, { as: admin, query: { limit: "50" } });
      const seen = queue.data.find((row: { id: string }) => row.id === id);
      expect(seen).toMatchObject({ title: "عرض", brand: { name: "محل تجربة" }, optionGroups: [] });

      const { updatedAt } = seen;
      await getPrisma().offer.update({ where: { id }, data: { priceAfter: 90 } });
      expect((await decide(id, { decision: "APPROVE", updatedAt })).code).toBe("CONFLICT");

      const now = (await getPrisma().offer.findUniqueOrThrow({ where: { id } })).updatedAt;
      const good = { decision: "APPROVE", updatedAt: now.toISOString() };
      expect((await decide(id, good)).status).toBe(200);
      expect((await decide(id, good)).code).toBe("CONFLICT");
      expect(await audit(id)).toEqual(["offer.approve"]);
    });

    it("rejects with a reason", async () => {
      const { id, updatedAt } = await makeOffer();
      const reject = (extra: object) =>
        decide(id, { decision: "REJECT", updatedAt: updatedAt.toISOString(), ...extra });
      expect((await reject({})).code).toBe("VALIDATION_ERROR");
      expect((await reject({ reason: "OTHER" })).code).toBe("VALIDATION_ERROR");
      expect((await reject({ reason: "BAD_IMAGE", note: "الصورة غامقة" })).status).toBe(200);
      expect(await getPrisma().offer.findUnique({ where: { id } })).toMatchObject({
        reviewStatus: "REJECTED",
        reviewReason: "BAD_IMAGE",
        reviewNote: "الصورة غامقة",
      });
      expect(await audit(id)).toEqual(["offer.reject"]);
    });
  });
});
