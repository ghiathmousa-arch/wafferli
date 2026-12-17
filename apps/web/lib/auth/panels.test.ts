import { expect, it } from "vitest";
import { safeNext } from "./panels";

it.each([
  [null, "/store"],
  ["", "/store"],
  ["/store", "/store"],
  ["/store/offers?tab=review", "/store/offers?tab=review"],
  ["/store/login?next=/store", "/store"],
  ["/admin", "/store"],
  ["/storefront", "/store"],
  ["/store/../admin", "/store"],
  ["/store/%2e%2e/admin", "/store"],
  ["//evil.example/store", "/store"],
  ["/\\evil.example/store", "/store"],
  ["https://evil.example/store", "/store"],
  ["javascript:alert(1)", "/store"],
])("after signing in to the store panel, %s opens %s", (next, target) => {
  expect(safeNext(next, "store")).toBe(target);
});
