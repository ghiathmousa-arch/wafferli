import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getOrder } from "@/app/api/v1/me/orders/[id]/route";
import { verifyLogin } from "./accounts";
import type { ClientInfo } from "./client";
import { requireAuth } from "./guards";
import { ownedByStore } from "./ownership";
import { hashPassword } from "./password";
import { rotateSession } from "./sessions";
import { signAccessToken } from "./tokens";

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
  const token = await signAccessToken(userId);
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
  const rows = [
    { id: "order-a", customerId: "customer-a" },
    { id: "order-b", customerId: "customer-b" },
  ];

  it("never lets a customer read another customer's order", async () => {
    db.user.findUnique.mockResolvedValue(account);
    // Behaves like the database: returns a row only when every `where` field matches.
    db.order.findFirst.mockImplementation(async ({ where }: { where: Record<string, string> }) => {
      const match = (row: Record<string, string>) =>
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
    expect(ownedByStore({ userId: "owner-a", role: "STORE_OWNER" })).toEqual({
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
  const attempt = (phone: string, password: string, ip: string) =>
    verifyLogin({ phone, password }, { ...client, ip }).then(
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

  it("stops after 5 failures per IP, on any phone", async () => {
    db.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 5; i++) {
      expect(await attempt(`090000001${i}`, "x", "ip-3")).toBe("INVALID_CREDENTIALS");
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

  it("locks an admin for 5 minutes after 3 failures and alerts once", async () => {
    const passwordHash = await hashPassword("right-password");
    db.user.findUnique.mockResolvedValue({
      ...account,
      id: "admin-1",
      role: "ADMIN",
      passwordHash,
    });
    const now = vi.spyOn(Date, "now");
    const start = performance.timeOrigin + performance.now();
    now.mockReturnValue(start);

    for (let i = 0; i < 3; i++) {
      expect(await attempt("0911000001", "x", `ip-5${i}`)).toBe("INVALID_CREDENTIALS");
    }
    expect(await attempt("0911000001", "right-password", "ip-59")).toBe("RATE_LIMITED");
    expect(alertAdmin).toHaveBeenCalledOnce();

    now.mockReturnValue(start + 5 * 60 * 1000 + 1);
    expect(await attempt("0911000001", "right-password", "ip-59")).toBe("OK");
    now.mockRestore();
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

  it("ends every session of the device when a used token comes back", async () => {
    db.session.findUnique.mockResolvedValue({ ...session, revokedAt: new Date() });
    await expect(rotateSession("used")).rejects.toThrow("SESSION_EXPIRED");
    expect(db.session.updateMany).toHaveBeenCalledExactlyOnceWith(endsDevice);
  });

  it("treats the loser of two simultaneous refreshes as reuse", async () => {
    db.session.findUnique.mockResolvedValue(session);
    db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) => run(db));
    db.session.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(rotateSession("raced")).rejects.toThrow("SESSION_EXPIRED");
    expect(db.session.create).not.toHaveBeenCalled();
    expect(db.session.updateMany).toHaveBeenLastCalledWith(endsDevice);
  });
});
