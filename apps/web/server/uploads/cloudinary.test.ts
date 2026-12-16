import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertOwnImage, signUpload } from "./cloudinary";

beforeEach(() => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
  vi.stubEnv("CLOUDINARY_API_KEY", "key-1");
  vi.stubEnv("CLOUDINARY_API_SECRET", "secret-1");
});
afterEach(() => void vi.unstubAllEnvs());

describe("signUpload", () => {
  it("signs one image in the store's own folder", () => {
    const { uploadUrl, fields, maxBytes } = signUpload("brand-1");
    expect(uploadUrl).toBe("https://api.cloudinary.com/v1_1/demo/image/upload");
    expect(maxBytes).toBe(5 * 1024 * 1024);
    expect(fields.public_id).toMatch(/^wafferli\/stores\/brand-1\/[0-9a-f-]{36}$/);
    expect(fields.allowed_formats).toBe("jpg,png,webp");
    expect(fields.overwrite).toBe("false");
    expect(JSON.stringify(fields)).not.toContain("secret-1");
    expect(signUpload("brand-1").fields.public_id).not.toBe(fields.public_id);
  });

  it("follows Cloudinary's documented signature: sorted fields, then the secret, SHA-1", () => {
    const { signature, ...fields } = signUpload("brand-1").fields;
    const text = Object.entries(fields)
      .filter(([key]) => key !== "api_key")
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, value]) => `${key}=${value}`)
      .join("&");
    expect(signature).toBe(createHash("sha1").update(`${text}secret-1`).digest("hex"));
  });

  it.each(["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"])(
    "says so when %s is missing",
    (name) => {
      vi.stubEnv(name, "");
      expect(() => signUpload("brand-1")).toThrow("UPLOADS_NOT_CONFIGURED");
    },
  );
});

describe("assertOwnImage", () => {
  const id = "0b0e7a51-3c5c-4a3e-9d0e-0123456789ab";
  const base = "https://res.cloudinary.com/demo/image/upload";
  const good = `${base}/v1766000000/wafferli/stores/brand-1/${id}.webp`;

  it("accepts the address of an upload we signed", () => {
    expect(() => assertOwnImage(good, "brand-1")).not.toThrow();
  });

  it.each([
    ["another store", good.replace("brand-1", "brand-2")],
    ["another account", good.replace("/demo/", "/other/")],
    ["another site", good.replace("res.cloudinary.com", "evil.test")],
    ["a look-alike host", good.replace("res.cloudinary.com/", "res.cloudinary.com@evil.test/")],
    ["plain http", good.replace("https:", "http:")],
    ["another type", good.replace(".webp", ".svg")],
    ["a transformation", good.replace("/v1766000000/", "/l_fetch:aHR0cA==/v1766000000/")],
    ["a path trick", good.replace("stores/brand-1", "stores/brand-2/../brand-1")],
    ["a query string", `${good}?x=1`],
    ["a wrapped url", `https://evil.test/?u=${good}`],
  ])("refuses %s", (_name, url) => {
    expect(() => assertOwnImage(url, "brand-1")).toThrow("INVALID_IMAGE");
  });
});
