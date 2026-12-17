// Helpers for the *.integration.test.ts files: real routes, real database.
import { normalizeArabic } from "@wafferli/core";
import { getPrisma, type Prisma, type Role } from "@wafferli/db";
import { randomUUID } from "node:crypto";
import { NextRequest, type NextResponse } from "next/server";
import { vi } from "vitest";
import { randomToken, signAccessToken } from "@/server/auth/tokens";

/** A migrated and seeded database. The integration tests are skipped without one. */
export const databaseUrl = process.env.TEST_DATABASE_URL;

type Handler<P> = (request: NextRequest, context: { params: Promise<P> }) => Promise<NextResponse>;

interface CallOptions<P> {
  as?: TestUser;
  method?: string;
  body?: unknown;
  query?: Record<string, string>;
  params?: P;
  headers?: Record<string, string>;
}

export interface TestUser {
  id: string;
  phone: string;
  token: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- tests read any answer shape */
export interface Answer {
  status: number;
  headers: Headers;
  data: any;
  meta: { nextCursor: string | null; total?: number };
  code: string | undefined;
  details: any;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function call<P>(handler: Handler<P>, options: CallOptions<P> = {}): Promise<Answer> {
  const { as, body, query, params } = options;
  const request = new NextRequest(`http://localhost/api/v1/test?${new URLSearchParams(query)}`, {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    headers: {
      host: "localhost",
      ...options.headers,
      ...(as ? { authorization: `Bearer ${as.token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const response = await handler(request, { params: Promise.resolve(params as P) });
  const text = await response.text(); // empty for 304
  const json = text ? JSON.parse(text) : {};
  return {
    status: response.status,
    headers: response.headers,
    data: json.data,
    meta: json.meta,
    code: json.error?.code,
    details: json.error?.details,
  };
}

/** Creates rows for one test file, and removes them and all that hangs on them. */
export class TestWorld {
  private readonly userIds: string[] = [];
  readonly tag = randomToken().slice(0, 8);

  constructor() {
    vi.stubEnv("DATABASE_URL", databaseUrl);
    vi.stubEnv("JWT_SECRET", randomToken());
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  }

  newPhone(): string {
    return `098${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  }

  async user(role: Role): Promise<TestUser> {
    const { id, phone } = await getPrisma().user.create({
      data: { role, firstName: "تجربة", phone: this.newPhone(), passwordHash: "unused" },
    });
    this.userIds.push(id);
    return { id, phone, token: await signAccessToken({ userId: id, role }) };
  }

  /**
   * A seed category that only one test file uses (never seed-category-1 or 2,
   * which hold the seed stores). Each call hides the test stores already in it,
   * so a test can check public lists filtered by it. Categories themselves are
   * never created: the admin tests reorder the whole list at the same time.
   */
  async category(id: string): Promise<string> {
    await getPrisma().brand.updateMany({
      where: { categoryId: id, deletedAt: null, NOT: { id: { startsWith: "seed-" } } },
      data: { deletedAt: new Date() },
    });
    return id;
  }

  /**
   * An owner with an approved store. By default it is open all day and only
   * offers pickup.
   */
  async store(
    options: {
      categoryId?: string;
      name?: string;
      status?: Prisma.BrandCreateInput["status"];
      hours?: { weekday: number; opensAt: string; closesAt: string; isClosed?: boolean }[];
      delivery?: Pick<
        Prisma.BranchCreateWithoutBrandInput,
        "deliveryMode" | "flatDeliveryFee" | "minOrder" | "deliveryPaused" | "manualClosedAt"
      >;
      zones?: { areaId: string; fee: number }[];
    } = {},
  ): Promise<{ owner: TestUser; brandId: string; branchId: string }> {
    const owner = await this.user("STORE_OWNER");
    const name = options.name ?? "محل تجربة";
    const { id: brandId, branches } = await getPrisma().brand.create({
      data: {
        name,
        nameNormalized: normalizeArabic(name),
        categoryId: options.categoryId ?? "seed-category-1",
        status: options.status ?? "ACTIVE",
        policyText: "تجربة",
        members: { create: { userId: owner.id } },
        branches: {
          create: {
            address: "تجربة",
            areaId: "seed-area-1",
            phone: owner.phone,
            deliveryMode: "PICKUP_ONLY",
            ...options.delivery,
            hours: {
              create:
                options.hours ??
                Array.from({ length: 7 }, (_, weekday) => ({
                  weekday,
                  opensAt: "00:00",
                  closesAt: "00:00",
                })),
            },
            ...(options.zones ? { zones: { create: options.zones } } : {}),
          },
        },
      },
      select: { id: true, branches: { select: { id: true } } },
    });
    return { owner, brandId, branchId: branches[0]?.id ?? "" };
  }

  /** An approved offer, live now, with a picture. */
  async offer(brandId: string, data: Partial<Prisma.OfferUncheckedCreateInput> = {}) {
    const title = data.title ?? "عرض تجربة";
    return getPrisma().offer.create({
      data: {
        brandId,
        title,
        titleNormalized: normalizeArabic(title),
        imageUrl: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
        kind: "DISCOUNT",
        priceBefore: 500,
        priceAfter: 400,
        startsAt: new Date(Date.now() - 3_600_000),
        reviewStatus: "APPROVED",
        ...data,
      },
    });
  }

  /**
   * An order written straight to the table, for history (loyalty, ratings).
   * CONFIRMED orders get their OrderEvent, which is where confirmation times live.
   */
  async order(
    customerId: string,
    store: { brandId: string; branchId: string },
    data: Partial<Prisma.OrderUncheckedCreateInput> = {},
  ) {
    const status = data.status ?? "CONFIRMED";
    return getPrisma().order.create({
      data: {
        customerId,
        brandId: store.brandId,
        branchId: store.branchId,
        fulfillment: "PICKUP",
        subtotal: 400,
        deliveryFee: 0,
        total: 400,
        idempotencyKey: randomUUID(),
        ...data,
        status,
        ...(status === "CONFIRMED"
          ? { events: { create: { toStatus: "CONFIRMED", actorType: "SYSTEM" } } }
          : {}),
      },
    });
  }

  /** For accounts made through the API. */
  async adopt(id: string): Promise<TestUser> {
    this.userIds.push(id);
    const { phone, role } = await getPrisma().user.findUniqueOrThrow({ where: { id } });
    return { id, phone, token: await signAccessToken({ userId: id, role }) };
  }

  async cleanUp(): Promise<void> {
    const prisma = getPrisma();
    const users = { in: this.userIds };
    const brands = await prisma.brand.findMany({
      where: { members: { some: { userId: users } } },
      select: { id: true },
    });
    const brandId = { in: brands.map(({ id }) => id) };
    const orders = { OR: [{ customerId: users }, { brandId }] };
    await prisma.$transaction([
      prisma.adminAuditLog.deleteMany({ where: { adminId: users } }),
      prisma.invite.deleteMany({ where: { createdById: users } }),
      prisma.analyticsEvent.deleteMany({ where: { OR: [{ userId: users }, { brandId }] } }),
      prisma.rating.deleteMany({ where: { OR: [{ customerId: users }, { brandId }] } }),
      prisma.complaint.deleteMany({ where: { order: orders } }),
      prisma.storeViolation.deleteMany({ where: { brandId } }),
      prisma.order.deleteMany({ where: orders }),
      prisma.loyaltyProgram.deleteMany({ where: { brandId } }),
      prisma.offer.deleteMany({ where: { brandId } }),
      prisma.optionGroup.deleteMany({ where: { brandId } }),
      prisma.loyaltyProgram.deleteMany({ where: { brandId } }),
      prisma.branch.deleteMany({ where: { brandId } }),
      prisma.storeMember.deleteMany({ where: { brandId } }),
      prisma.brand.deleteMany({ where: { id: brandId } }),
      prisma.user.deleteMany({ where: { id: users } }),
    ]);
    vi.unstubAllEnvs();
  }
}
