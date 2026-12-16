import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { assertCsrf } from "./csrf";

const request = (headers: Record<string, string>) =>
  new NextRequest("https://wafferli.test/api/v1/x", {
    method: "POST",
    headers: { host: "wafferli.test", ...headers },
  });

const good = {
  origin: "https://wafferli.test",
  cookie: "wf_csrf=token-a",
  "x-csrf-token": "token-a",
};

it("accepts the same origin with a matching token", () => {
  expect(() => assertCsrf(request(good))).not.toThrow();
});

it.each([
  ["another origin", { ...good, origin: "https://evil.test" }],
  ["a null origin", { ...good, origin: "null" }],
  ["no origin", { cookie: good.cookie, "x-csrf-token": "token-a" }],
  ["no header", { origin: good.origin, cookie: good.cookie }],
  ["no cookie", { origin: good.origin, "x-csrf-token": "token-a" }],
  ["no token at all", { origin: good.origin }],
  ["a wrong token", { ...good, "x-csrf-token": "token-b" }],
  ["a token of another length", { ...good, "x-csrf-token": "token-aa" }],
])("refuses %s", (_name, headers) => {
  expect(() => assertCsrf(request(headers))).toThrow("CSRF_FAILED");
});
