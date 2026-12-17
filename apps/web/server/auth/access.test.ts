import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getOrder } from "@/app/api/v1/me/orders/[id]/route";
import { verifyLogin } from "./accounts";
import type { ClientInfo } from "./client";
import { requireAuth } from "./guards";
import { ownedByStore } from "./ownership";
import { hashPassword } from "./password";
import { rotateSession } from "./sessions";
import { hashToken, nextRefreshToken, signAccessToken } from "./tokens";

const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  order: { findFirst: vi.fn() },
  session: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
const alertAdmin = vi.hoisted(() => vi.fn());
vi.mock("@wafferli/db", () => ({ getPrisma: () => db, isDatabaseConfigured: () => false }));
vi.mock("@/server/notify/telegram", () => ({ alertAdmin }));
vi.spyOn(console, "info").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

const account = {
  role: "CUSTOMER",
  status: "ACTIVE",
  bannedUntil: null as Date | null,
  deletedAt: null as Date | null,
  mustChangePassword: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("JWT_SECRET", "test-secret-that-is-at-least-32-characters");
});

const call = async (userId: string, init: { method?: string; cookie?: boolean } = {}) => {
  const token = await signAccessToken({ userId, role: "CUSTOMER" });
  const request = new NextRequest("http://localhost/api/v1/me/orders/order-a", {
    method: init.method ?? "GET",
    headers: { host: "localhost" },
  });
  if (init.cookie) request.cookies.set("wf_access", token);
  else request.headers.set("authorization", `Bearer ${token}`);
  return request;
};

describe("requireAuth", () => {
  it("accepts the right role only", async () => {
    db.user.findUnique.mockResolvedValue(account);
    expect(await requireAuth(await call("u1"), ["CUSTOMER"])).toEqual({
      userId: "u1",
      role: "CUSTOMER",
      viaCookie: false,
    });
    await expect(requireAuth(await call("u1"), ["STORE_OWNER", "ADMIN"])).rejects.toThrow(
      "FORBIDDEN",
    );
  });

  it.each([
    ["a missing user", null, "UNAUTHENTICATED"],
    ["a deleted user", { ...account, deletedAt: new Date() }, "UNAUTHENTICATED"],
    ["a banned user", { ...account, status: "BANNED" }, "ACCOUNT_BANNED"],
    ["a temporary password", { ...account, mustChangePassword: true }, "PASSWORD_CHANGE_REQUIRED"],
  ])("refuses %s although the token is still valid", async (_name, user, code) => {
    db.user.findUnique.mockResolvedValue(user);
    await expect(requireAuth(await call("u1"), ["CUSTOMER"])).rejects.toThrow(code);
  });

  it("lets a temporary password through only where it can be changed", async () => {
    db.user.findUnique.mockResolvedValue({ ...account, mustChangePassword: true });
    const options = { allowTemporaryPassword: true };
    const auth = await requireAuth(await call("u1", { cookie: true }), ["CUSTOMER"], options);
    expect(auth.viaCookie).toBe(true);
  });

  it("refuses no token and a bad token", async () => {
    const bare = new NextRequest("http://localhost/x");
    const bad = new NextRequest("http://localhost/x", { headers: { authorization: "Bearer x" } });
    await expect(requireAuth(bare, ["CUSTOMER"])).rejects.toThrow("UNAUTHENTICATED");
    await expect(requireAuth(bad, ["CUSTOMER"])).rejects.toThrow("SESSION_EXPIRED");
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it("needs a CSRF token for cookies that change data, not for bearer tokens", async () => {
    db.user.findUnique.mockResolvedValue(account);
    const roles = ["CUSTOMER"] as const;
    await expect(requireAuth(await call("u1", { cookie: true }), roles)).resolves.toBeDefined();
    await expect(
      requireAuth(await call("u1", { cookie: true, method: "POST" }), roles),
    ).rejects.toThrow("CSRF_FAILED");
    await expect(requireAuth(await call("u1", { method: "POST" }), roles)).resolves.toBeDefined();
  });
});

describe("ownership", () => {
  const orderRow = (id: string, customerId: string) => ({
    id,
    customerId,
    number: 1,
    status: "NEW",
    fulfillment: "PICKUP",
    addressSnapshot: { contactPhone: "0933000000" },
    notes: null,
    subtotal: 100,
    loyaltyDiscount: 0,
    loyaltyRewardType: null,
    deliveryFee: 0,
    total: 100,
    createdAt: new Date(),
    brand: { id: "brand-a", name: "محل", logoUrl: null },
    branch: { phone: "0933000001" },
    items: [],
    events: [],
  });
  const rows = [orderRow("order-a", "customer-a"), orderRow("order-b", "customer-b")];

  it("never lets a customer read another customer's order", async () => {
    db.user.findUnique.mockResolvedValue(account);
    // Behaves like the database: returns a row only when every `where` field matches.
    db.order.findFirst.mockImplementation(async ({ where }: { where: Record<string, string> }) => {
      const match = (row: Record<string, unknown>) =>
        Object.entries(where).every(([key, value]) => row[key] === value);
      return rows.find(match) ?? null;
    });
    const get = async (userId: string, id: string) =>
      getOrder(await call(userId), { params: Promise.resolve({ id }) });

    expect((await get("customer-a", "order-a")).status).toBe(200);
    const stolen = await get("customer-a", "order-b");
    const missing = await get("customer-a", "no-such-order");
    expect(stolen.status).toBe(404);
    expect(await stolen.json()).toEqual(await missing.json());
  });

  it("limits stores to brands they are members of", () => {
    expect(ownedByStore({ userId: "owner-a" })).toEqual({
      brand: { deletedAt: null, members: { some: { userId: "owner-a" } } },
    });
  });
});

describe("login limits", () => {
  const client: ClientInfo = {
    isApp: true,
    appVersion: "1.0.0",
    deviceId: "device-1",
    hasDeviceId: true,
    userAgent: null,
    ip: "ip-0",
  };
  let lastDevice = 0;
  // A new device each time unless given, so that each test meets one limit only.
  const attempt = (phone: string, password: string, ip: string, deviceId?: string) =>
    verifyLogin(
      { phone, password },
      { ...client, ip, deviceId: deviceId ?? `device-${lastDevice++}` },
    ).then(
      () => "OK",
      (error: Error) => error.message,
    );

  it("gives the same answer for an unknown phone and a wrong password", async () => {
    const passwordHash = await hashPassword("right-password");
    db.user.findUnique.mockResolvedValueOnce(null);
    expect(await attempt("0900000001", "x", "ip-1")).toBe("INVALID_CREDENTIALS");
    db.user.findUnique.mockResolvedValueOnce({ ...account, passwordHash });
    expect(await attempt("0900000002", "x", "ip-1")).toBe("INVALID_CREDENTIALS");
  });

  it("stops after 5 failures per phone, from any IP, even with the right password", async () => {
    const passwordHash = await hashPassword("right-password");
    db.user.findUnique.mockResolvedValue({ ...account, passwordHash });
    for (let i = 0; i < 5; i++) {
      expect(await attempt("0900000003", "x", `ip-2${i}`)).toBe("INVALID_CREDENTIALS");
    }
    expect(await attempt("0900000003", "right-password", "ip-29")).toBe("RATE_LIMITED");
  });

  it("stops after 5 failures per device, on any phone and IP", async () => {
    db.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 5; i++) {
      expect(await attempt(`090000002${i}`, "x", `ip-8${i}`, "bad-device")).toBe(
        "INVALID_CREDENTIALS",
      );
    }
    expect(await attempt("0900000029", "x", "ip-89", "bad-device")).toBe("RATE_LIMITED");
    expect(await attempt("0900000029", "x", "ip-89", "good-device")).toBe("INVALID_CREDENTIALS");
  });

  it("stops one IP only after 30 failures", async () => {
    db.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 30; i++) {
      expect(await attempt(`09000001${10 + i}`, "x", "ip-3")).toBe("INVALID_CREDENTIALS");
    }
    expect(await attempt("0900000019", "x", "ip-3")).toBe("RATE_LIMITED");
  });

  it("forgets failures of a phone after a successful sign-in", async () => {
    const passwordHash = await hashPassword("right-password");
    db.user.findUnique.mockResolvedValue({ ...account, passwordHash });
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++) await attempt("0900000004", "x", `ip-4${round}${i}`);
      expect(await attempt("0900000004", "right-password", "ip-49")).toBe("OK");
    }
  });

  describe("admins", () => {
    const admin = async (id: string) => {
      const passwordHash = await hashPassword("right-password");
      db.user.findUnique.mockResolvedValue({ ...account, id, role: "ADMIN", passwordHash });
      return (password: string, ip: string) => attempt("0911000001", password, ip);
    };

    it("locks for 15 minutes after 3 failures, for that IP only, and alerts once", async () => {
      const signIn = await admin("admin-1");
      const now = vi.spyOn(Date, "now");
      const start = performance.timeOrigin + performance.now();
      now.mockReturnValue(start);

      for (let i = 0; i < 3; i++) {
        expect(await signIn("x", "ip-thief")).toBe("INVALID_CREDENTIALS");
      }
      expect(await signIn("right-password", "ip-thief")).toBe("RATE_LIMITED");
      expect(await signIn("right-password", "ip-home")).toBe("OK");
      expect(alertAdmin).toHaveBeenCalledOnce();

      now.mockReturnValue(start + 15 * 60 * 1000 - 1);
      expect(await signIn("right-password", "ip-thief")).toBe("RATE_LIMITED");
      now.mockReturnValue(start + 15 * 60 * 1000 + 1);
      expect(await signIn("right-password", "ip-thief")).toBe("OK");
      now.mockRestore();
    });

    it("alerts once, without any lock, when failures come from several IPs", async () => {
      const signIn = await admin("admin-2");
      await signIn("x", "ip-a");
      await signIn("x", "ip-a");
      await signIn("x", "ip-b");
      expect(alertAdmin).not.toHaveBeenCalled();
      await signIn("x", "ip-c");
      await signIn("x", "ip-d");
      expect(alertAdmin).toHaveBeenCalledOnce();
      for (const ip of ["ip-a", "ip-d", "ip-home"]) {
        expect(await signIn("right-password", ip)).toBe("OK");
      }
    });
  });

  it("tells a banned user only after the right password", async () => {
    const passwordHash = await hashPassword("right-password");
    db.user.findUnique.mockResolvedValue({ ...account, status: "BANNED", passwordHash });
    expect(await attempt("0900000005", "x", "ip-6")).toBe("INVALID_CREDENTIALS");
    expect(await attempt("0900000005", "right-password", "ip-6")).toBe("ACCOUNT_BANNED");
  });
});

describe("refresh token reuse", () => {
  const session = {
    id: "s1",
    userId: "u1",
    deviceId: "d1",
    userAgent: null,
    revokedAt: null as Date | null,
    expiresAt: new Date(Date.now() + 3_600_000),
    user: account,
  };
  const endsDevice = {
    where: { userId: "u1", deviceId: "d1", revokedAt: null },
    data: { revokedAt: expect.any(Date) },
  };

  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);
  /** Answers by token, like the database. */
  const store = (rows: Record<string, typeof session>) =>
    db.session.findUnique.mockImplementation(
      async ({ where }: { where: { refreshTokenHash: string } }) =>
        Object.entries(rows).find(([token]) => hashToken(token) === where.refreshTokenHash)?.[1] ??
        null,
    );

  it("repeats the same pair within 30 seconds", async () => {
    store({ old: { ...session, revokedAt: ago(29) }, [nextRefreshToken("old")]: session });
    const first = await rotateSession("old");
    expect(first.tokens.refreshToken).toBe(nextRefreshToken("old"));
    expect(await rotateSession("old")).toEqual(first);
    expect(db.session.updateMany).not.toHaveBeenCalled();
    expect(db.session.create).not.toHaveBeenCalled();
  });

  it("ends every session of the device after 30 seconds", async () => {
    store({ old: { ...session, revokedAt: ago(31) }, [nextRefreshToken("old")]: session });
    await expect(rotateSession("old")).rejects.toThrow("SESSION_EXPIRED");
    expect(db.session.updateMany).toHaveBeenCalledExactlyOnceWith(endsDevice);
  });

  it("gives the pair that is valid now when the next one was exchanged too", async () => {
    const second = nextRefreshToken("old");
    const third = nextRefreshToken(second);
    store({
      old: { ...session, revokedAt: ago(20) },
      [second]: { ...session, revokedAt: ago(5) },
      [third]: session,
    });
    expect((await rotateSession("old")).tokens.refreshToken).toBe(third);
  });

  it("gives no second chance after a sign-out or to a banned user", async () => {
    store({ old: { ...session, revokedAt: ago(1) } });
    await expect(rotateSession("old")).rejects.toThrow("SESSION_EXPIRED");
    const banned = { ...session, user: { ...account, status: "BANNED" } };
    store({ old: { ...banned, revokedAt: ago(1) }, [nextRefreshToken("old")]: banned });
    await expect(rotateSession("old")).rejects.toThrow("ACCOUNT_BANNED");
  });
});
