// Real database, real routes. Runs only when TEST_DATABASE_URL points to a
// migrated and seeded database; it removes what it creates.
import { getPrisma } from "@wafferli/db";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as changePassword } from "@/app/api/v1/auth/change-password/route";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import { POST as register } from "@/app/api/v1/auth/register/route";
import { GET as getOrder } from "@/app/api/v1/me/orders/[id]/route";
import { ownedByStore, requireBrandMember } from "./ownership";
import { hashPassword } from "./password";
import { hashToken, randomToken } from "./tokens";

const databaseUrl = process.env.TEST_DATABASE_URL;
const PASSWORD = "integration-password";

describe.skipIf(!databaseUrl)("auth against a real database", () => {
  const createdPhones: string[] = [];
  let lastIp = 0;
  // Crypto-free randomness is fine here; it only avoids clashes between runs.
  const newPhone = () => {
    const phone = `099${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
    createdPhones.push(phone);
    return phone;
  };

  const request = (path: string, body: unknown, headers: Record<string, string>) =>
    new NextRequest(`http://localhost/api/v1/${path}`, {
      method: "POST",
      body: JSON.stringify(body),
      // A fresh IP each time, so that rate limits do not mix tests up.
      headers: { host: "localhost", "x-real-ip": `10.0.0.${++lastIp}`, ...headers },
    });
  const app = (path: string, body: unknown, deviceId = "device-aaaa") =>
    request(path, body, { "X-App-Version": "1.0.0", "X-Device-Id": deviceId });
  const web = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    request(path, body, { origin: "http://localhost", ...headers });

  const registerApp = async (deviceId?: string) => {
    const phone = newPhone();
    const response = await register(
      app("auth/register", { firstName: "تجربة", phone, password: PASSWORD }, deviceId),
      {},
    );
    expect(response.status).toBe(201);
    const { user, tokens } = (await response.json()).data;
    return { phone, user, tokens } as {
      phone: string;
      user: { id: string; role: string };
      tokens: { accessToken: string; refreshToken: string };
    };
  };
  const refreshApp = async (refreshToken: string) => {
    const response = await refresh(app("auth/refresh", { refreshToken }), {});
    return { status: response.status, body: await response.json() };
  };

  beforeAll(() => {
    vi.stubEnv("DATABASE_URL", databaseUrl);
    vi.stubEnv("JWT_SECRET", randomToken());
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterAll(async () => {
    const prisma = getPrisma();
    const mine = { phone: { in: createdPhones } };
    await prisma.order.deleteMany({ where: { customer: mine } });
    await prisma.invite.deleteMany({ where: { createdBy: mine } });
    await prisma.user.deleteMany({ where: mine });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  it("registers a customer, hides the password and refuses the same phone twice", async () => {
    const { phone, user } = await registerApp("device-reg1");
    expect(user.role).toBe("CUSTOMER");
    const row = await getPrisma().user.findUniqueOrThrow({
      where: { phone },
      include: { sessions: true, devices: true },
    });
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.devices).toMatchObject([{ deviceId: "device-reg1", appVersion: "1.0.0" }]);

    const again = await register(
      app("auth/register", {
        firstName: "تجربة",
        phone: `+963${phone.slice(1)}`,
        password: PASSWORD,
      }),
      {},
    );
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe("PHONE_TAKEN");
  });

  it("signs in all three roles", async () => {
    for (const role of ["CUSTOMER", "STORE_OWNER", "ADMIN"] as const) {
      const phone = newPhone();
      const passwordHash = await hashPassword(PASSWORD);
      await getPrisma().user.create({ data: { phone, firstName: "تجربة", role, passwordHash } });
      const response = await login(app("auth/login", { phone, password: PASSWORD }), {});
      expect((await response.json()).data.user.role).toBe(role);
    }
  });

  it("rotates refresh tokens and ends only that device when one is reused", async () => {
    const { phone, tokens } = await registerApp("device-rot1");
    const other = await login(
      app("auth/login", { phone, password: PASSWORD }, "device-rot2"),
      {},
    ).then((response) => response.json());

    const second = await refreshApp(tokens.refreshToken);
    expect(second.status).toBe(200);
    expect(second.body.data.tokens.refreshToken).not.toBe(tokens.refreshToken);

    // A lost answer: the same request again gives the same pair.
    const repeated = await refreshApp(tokens.refreshToken);
    expect(repeated.body.data.tokens).toEqual(second.body.data.tokens);

    // 31 seconds later it can only be a copy.
    await getPrisma().session.update({
      where: { refreshTokenHash: hashToken(tokens.refreshToken) },
      data: { revokedAt: new Date(Date.now() - 31_000) },
    });
    expect((await refreshApp(tokens.refreshToken)).body.error.code).toBe("SESSION_EXPIRED");
    expect((await refreshApp(second.body.data.tokens.refreshToken)).status).toBe(401);
    expect((await refreshApp(other.data.tokens.refreshToken)).status).toBe(200);
  });

  it("gives two simultaneous refreshes the same pair and one session", async () => {
    const { user, tokens } = await registerApp("device-race");
    const results = await Promise.all([
      refreshApp(tokens.refreshToken),
      refreshApp(tokens.refreshToken),
    ]);
    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    expect(results[0]?.body.data.tokens).toEqual(results[1]?.body.data.tokens);
    const active = { userId: user.id, revokedAt: null };
    expect(await getPrisma().session.count({ where: active })).toBe(1);
  });

  describe("change-password", () => {
    const NEW_PASSWORD = "another-password";
    const change = async (accessToken: string, currentPassword: string, newPassword: string) => {
      const body = { currentPassword, newPassword };
      const call = app("auth/change-password", body, "device-chg1");
      call.headers.set("authorization", `Bearer ${accessToken}`);
      const response = await changePassword(call, {});
      return { status: response.status, body: await response.json() };
    };

    it("is the way out of a temporary password and ends all other sessions", async () => {
      const { user, phone, tokens } = await registerApp("device-chg1");
      const prisma = getPrisma();
      await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });

      const changed = await change(tokens.accessToken, PASSWORD, NEW_PASSWORD);
      expect(changed.status).toBe(200);
      expect(changed.body.data.user.mustChangePassword).toBe(false);

      expect((await refreshApp(changed.body.data.tokens.refreshToken)).status).toBe(200);
      expect((await refreshApp(tokens.refreshToken)).status).toBe(401);
      const signIn = async (password: string) =>
        (await login(app("auth/login", { phone, password }), {})).status;
      expect(await signIn(PASSWORD)).toBe(401);
      expect(await signIn(NEW_PASSWORD)).toBe(200);
    });

    it("refuses a wrong, repeated or short password and limits guesses", async () => {
      const { tokens } = await registerApp("device-chg2");
      const code = async (current: string, next: string) =>
        (await change(tokens.accessToken, current, next)).body.error?.code;
      expect(await code(PASSWORD, PASSWORD)).toBe("VALIDATION_ERROR");
      expect(await code(PASSWORD, "short")).toBe("VALIDATION_ERROR");
      for (let i = 0; i < 5; i++) expect(await code("x", NEW_PASSWORD)).toBe("WRONG_PASSWORD");
      expect(await code(PASSWORD, NEW_PASSWORD)).toBe("RATE_LIMITED");
    });
  });

  it("ends the session in the database on sign-out", async () => {
    const { tokens } = await registerApp("device-out1");
    const { refreshToken } = tokens;
    expect((await logout(app("auth/logout", { refreshToken }), {})).status).toBe(200);
    expect((await refreshApp(refreshToken)).status).toBe(401);
  });

  it("gives browsers HttpOnly cookies, never tokens, and checks CSRF", async () => {
    const { phone } = await registerApp("device-web1");
    const credentials = { phone, password: PASSWORD };
    const foreign = await login(web("auth/login", credentials, { origin: "http://evil.test" }), {});
    expect(foreign.status).toBe(403);

    const response = await login(web("auth/login", credentials), {});
    expect((await response.json()).data).not.toHaveProperty("tokens");
    const setCookies = response.headers.getSetCookie();
    for (const name of ["wf_access", "wf_refresh"]) {
      const cookie = setCookies.find((value) => value.startsWith(`${name}=`));
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=lax/i);
    }
    const value = (name: string) => response.cookies.get(name)?.value ?? "";
    const cookie = ["wf_access", "wf_refresh", "wf_csrf"]
      .map((name) => `${name}=${value(name)}`)
      .join("; ");

    const withoutToken = await refresh(web("auth/refresh", {}, { cookie }), {});
    expect((await withoutToken.json()).error.code).toBe("CSRF_FAILED");
    const good = await refresh(
      web("auth/refresh", {}, { cookie, "X-CSRF-Token": value("wf_csrf") }),
      {},
    );
    expect(good.status).toBe(200);
    expect((await good.json()).data).not.toHaveProperty("tokens");
    expect(good.cookies.get("wf_refresh")?.value).not.toBe(value("wf_refresh"));

    const changed = await changePassword(
      web(
        "auth/change-password",
        { currentPassword: PASSWORD, newPassword: "another-password" },
        // An app header must not turn the cookie into readable tokens.
        { cookie, "X-CSRF-Token": value("wf_csrf"), "X-App-Version": "1.0.0" },
      ),
      {},
    );
    expect(changed.status).toBe(200);
    expect((await changed.json()).data).not.toHaveProperty("tokens");
    expect(changed.cookies.get("wf_refresh")?.value).toBeTruthy();
  });

  it("uses an invite once, and not when expired", async () => {
    const { user } = await registerApp("device-inv1");
    const makeInvite = async (expiresAt: Date) => {
      const token = randomToken();
      await getPrisma().invite.create({
        data: { tokenHash: hashToken(token), createdById: user.id, expiresAt },
      });
      return token;
    };
    let n = 0;
    const join = async (inviteToken: string) => {
      const body = { firstName: "محل", phone: newPhone(), password: PASSWORD, inviteToken };
      const response = await register(app("auth/register", body, `device-join${n++}`), {});
      return response.json();
    };
    const valid = await makeInvite(new Date(Date.now() + 60_000));
    expect((await join(valid)).data.user.role).toBe("STORE_OWNER");
    expect((await join(valid)).error.code).toBe("INVITE_INVALID");
    expect((await join(await makeInvite(new Date(0)))).error.code).toBe("INVITE_INVALID");
    expect((await join(randomToken())).error.code).toBe("INVITE_INVALID");
  });

  it("makes outdated apps update", async () => {
    const old = request("auth/login", {}, { "X-App-Version": "0.0.1" });
    const response = await login(old, {});
    expect(response.status).toBe(426);
    expect((await response.json()).error.code).toBe("APP_UPDATE_REQUIRED");
  });

  it("shows an order to its customer only, and to its store only", async () => {
    const [alice, bob] = [await registerApp("device-own1"), await registerApp("device-own2")];
    const prisma = getPrisma();
    const order = await prisma.order.create({
      data: {
        customerId: alice.user.id,
        brandId: "seed-brand-sham",
        branchId: "seed-branch-sham",
        fulfillment: "PICKUP",
        subtotal: 400,
        deliveryFee: 0,
        total: 400,
        idempotencyKey: randomToken(),
      },
    });
    const read = (accessToken: string) =>
      getOrder(
        new NextRequest(`http://localhost/api/v1/me/orders/${order.id}`, {
          headers: { authorization: `Bearer ${accessToken}` },
        }),
        { params: Promise.resolve({ id: order.id }) },
      );
    const own = await read(alice.tokens.accessToken);
    expect(own.status).toBe(200);
    expect((await own.json()).data.total).toBe(400);
    expect((await read(bob.tokens.accessToken)).status).toBe(404);

    const asStore = (userId: string) => {
      return prisma.order.findFirst({ where: { id: order.id, ...ownedByStore({ userId }) } });
    };
    expect(await asStore("seed-owner-sham")).not.toBeNull();
    expect(await asStore("seed-owner-yasmin")).toBeNull();
    const yasmin = { userId: "seed-owner-yasmin" };
    await expect(requireBrandMember(yasmin, "seed-brand-yasmin")).resolves.toBeUndefined();
    await expect(requireBrandMember(yasmin, "seed-brand-sham")).rejects.toThrow("NOT_FOUND");
  });

  it("blocks a banned user at once, although the token is still valid", async () => {
    const { user, tokens } = await registerApp("device-ban1");
    await getPrisma().user.update({ where: { id: user.id }, data: { status: "BANNED" } });
    const response = await getOrder(
      new NextRequest("http://localhost/api/v1/me/orders/x", {
        headers: { authorization: `Bearer ${tokens.accessToken}` },
      }),
      { params: Promise.resolve({ id: "x" }) },
    );
    expect((await response.json()).error.code).toBe("ACCOUNT_BANNED");
    expect((await refreshApp(tokens.refreshToken)).body.error.code).toBe("ACCOUNT_BANNED");
  });
});
