import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { hashToken, randomToken, signAccessToken, verifyAccessToken } from "./tokens";

const CUSTOMER = { userId: "u1", role: "CUSTOMER" } as const;
const SECRET = "test-secret-that-is-at-least-32-characters";
beforeEach(() => void vi.stubEnv("JWT_SECRET", SECRET));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("passwords", () => {
  it("uses Argon2id with a fresh salt and verifies", async () => {
    const [a, b] = await Promise.all([hashPassword("كلمة سر قوية"), hashPassword("كلمة سر قوية")]);
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, "كلمة سر قوية")).toBe(true);
    expect(await verifyPassword(a, "غلط")).toBe(false);
  });

  it("refuses everything for an unknown account", async () => {
    expect(await verifyPassword(null, "no such user")).toBe(false);
  });
});

describe("access tokens", () => {
  it("works for 15 minutes", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-17T10:00:00Z") });
    const token = await signAccessToken(CUSTOMER);
    vi.setSystemTime(new Date("2026-12-17T10:14:59Z"));
    expect(await verifyAccessToken(token)).toEqual(CUSTOMER);
    vi.setSystemTime(new Date("2026-12-17T10:15:01Z"));
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("refuses tokens signed with another key, unsigned, changed or without expiry", async () => {
    const key = (text: string) => new TextEncoder().encode(text);
    const jwt = () => new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject("u1");
    const foreign = await jwt()
      .setIssuer("wafferli")
      .setExpirationTime("5m")
      .sign(key("another-secret-that-is-32-characters!!"));
    const eternal = await jwt().setIssuer("wafferli").sign(key(SECRET));
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${encode({ alg: "none" })}.${encode({ sub: "u1", iss: "wafferli", exp: 9e9 })}.`;
    const [header, , signature] = (await signAccessToken(CUSTOMER)).split(".");
    const changed = `${header}.${encode({ sub: "admin", iss: "wafferli", exp: 9e9 })}.${signature}`;
    for (const token of [foreign, eternal, unsigned, changed, "", "abc"]) {
      expect(await verifyAccessToken(token)).toBeNull();
    }
  });

  it.each(["", "short"])("fails clearly when JWT_SECRET is %j", async (secret) => {
    vi.stubEnv("JWT_SECRET", secret);
    await expect(async () => signAccessToken(CUSTOMER)).rejects.toThrow("JWT_SECRET");
  });
});

it("makes long random tokens and stores only a hash", () => {
  const token = randomToken();
  expect(token).toMatch(/^[\w-]{43}$/);
  expect(randomToken()).not.toBe(token);
  expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
});
