// Helpers for the *.integration.test.ts files: real routes, real database.
import { getPrisma, type Role } from "@wafferli/db";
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
  data: any;
  meta: { nextCursor: string | null };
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
  const json = await response.json();
  return {
    status: response.status,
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

  /** An owner with an approved store, open all day, that only offers pickup. */
  async store(): Promise<{ owner: TestUser; brandId: string; branchId: string }> {
    const owner = await this.user("STORE_OWNER");
    const { id: brandId, branches } = await getPrisma().brand.create({
      data: {
        name: "محل تجربة",
        nameNormalized: "محل تجربه",
        categoryId: "seed-category-1",
        status: "ACTIVE",
        policyText: "تجربة",
        members: { create: { userId: owner.id } },
        branches: {
          create: {
            address: "تجربة",
            areaId: "seed-area-1",
            phone: owner.phone,
            deliveryMode: "PICKUP_ONLY",
            hours: {
              create: Array.from({ length: 7 }, (_, weekday) => ({
                weekday,
                opensAt: "00:00",
                closesAt: "00:00",
              })),
            },
          },
        },
      },
      select: { id: true, branches: { select: { id: true } } },
    });
    return { owner, brandId, branchId: branches[0]?.id ?? "" };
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
    await prisma.$transaction([
      prisma.adminAuditLog.deleteMany({ where: { adminId: users } }),
      prisma.invite.deleteMany({ where: { createdById: users } }),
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
