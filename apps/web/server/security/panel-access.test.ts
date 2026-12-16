import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { signAccessToken } from "@/server/auth/tokens";
import { panelRedirect } from "./panel-access";

describe("panelRedirect", () => {
  it.each([
    // Visitors go to the login page of that panel and come back afterwards.
    ["/admin", null, "/admin/login?next=%2Fadmin"],
    ["/store/offers", null, "/store/login?next=%2Fstore%2Foffers"],
    ["/admin/login", null, null],
    ["/store/login", null, null],
    ["/store/register", null, null],
    // The right role comes in, and has no business on the login page.
    ["/admin/areas", "ADMIN", null],
    ["/store/offers", "STORE_OWNER", null],
    ["/admin/login", "ADMIN", "/admin"],
    ["/store/login", "STORE_OWNER", "/store"],
    // Every other role is sent home.
    ["/admin", "STORE_OWNER", "/store"],
    ["/store", "ADMIN", "/admin"],
    ["/admin", "CUSTOMER", "/"],
    ["/store/offers", "COURIER", "/"],
    // Only exact names are open.
    ["/admin/login/x", null, "/admin/login?next=%2Fadmin%2Flogin%2Fx"],
    ["/storefront", null, null],
  ] as const)("%s as %s goes to %s", (path, role, target) => {
    expect(panelRedirect(path, "", role)).toBe(target);
  });

  it("keeps the query string of the wanted page", () => {
    const target = panelRedirect("/store/orders", "?status=NEW&x=1", null) ?? "";
    expect(new URL(target, "http://x").searchParams.get("next")).toBe(
      "/store/orders?status=NEW&x=1",
    );
  });
});

describe("proxy", () => {
  beforeEach(() => void vi.stubEnv("JWT_SECRET", "test-secret-that-is-at-least-32-characters"));
  const visit = (path: string, token?: string) => {
    const request = new NextRequest(`http://localhost${path}`);
    if (token) request.cookies.set("wf_access", token);
    return proxy(request);
  };

  it("trusts only a signed token", async () => {
    const admin = await signAccessToken({ userId: "a1", role: "ADMIN" });
    expect((await visit("/admin", admin)).headers.get("location")).toBeNull();
    for (const token of [undefined, "forged", `${admin}x`]) {
      expect((await visit("/admin", token)).headers.get("location")).toContain("/admin/login");
    }
    const expired = await signAccessToken({ userId: "a1", role: "ADMIN" }, new Date(0));
    expect((await visit("/admin", expired)).headers.get("location")).toContain("/admin/login");
  });

  it("sends a strict policy with a new nonce each time", async () => {
    const policy = async () =>
      (await visit("/store/login")).headers.get("Content-Security-Policy") ?? "";
    const first = await policy();
    const scripts = /script-src ([^;]+)/.exec(first)?.[1];
    expect(scripts).toMatch(/'nonce-[\w-]{36}' 'strict-dynamic'/);
    expect(scripts).not.toContain("unsafe");
    expect(await policy()).not.toBe(first);
  });
});
