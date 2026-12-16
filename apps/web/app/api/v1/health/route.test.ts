import { getPrisma, isDatabaseConfigured } from "@wafferli/db";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { GET } from "./route";

const $queryRaw = vi.fn();
vi.mock("@wafferli/db", () => ({ isDatabaseConfigured: vi.fn(), getPrisma: vi.fn() }));
vi.mock("@/server/errors/log-error", () => ({ logError: vi.fn() }));
vi.spyOn(console, "info").mockImplementation(() => {});

const get = async () => {
  const response = await GET(new NextRequest("http://localhost/api/v1/health"), {});
  return [response.status, (await response.json()).data.db];
};

it("reports the database state", async () => {
  vi.mocked(getPrisma).mockReturnValue({ $queryRaw } as never);

  vi.mocked(isDatabaseConfigured).mockReturnValue(false);
  expect(await get()).toEqual([200, "not_configured"]);

  vi.mocked(isDatabaseConfigured).mockReturnValue(true);
  $queryRaw.mockResolvedValueOnce([]);
  expect(await get()).toEqual([200, "ok"]);

  $queryRaw.mockRejectedValueOnce(new Error("down"));
  expect(await get()).toEqual([503, "error"]);
});
