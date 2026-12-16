import { getPrisma, isDatabaseConfigured } from "@wafferli/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { logError } from "./log-error";
import { redact } from "./redact";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@wafferli/db", () => ({
  isDatabaseConfigured: vi.fn(() => true),
  getPrisma: vi.fn(() => ({ errorLog: { create } })),
}));
const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue({});
});

describe("redact", () => {
  it.each([
    ["phone 0933123456", "phone 0933****56"],
    ["+963933123456", "+96393****56"],
    ['passwordHash: "abc"', 'passwordHash: "[hidden]"'],
    ["$argon2id$v=19$m=1,t=1$abc$def", "[hash]"],
    ["Bearer abc.def", "Bearer [token]"],
    ["postgresql://user:pw@host/db", "postgresql://[credentials]@host/db"],
    ["order 1234567 failed", "order 1234567 failed"],
  ])("%s", (input, output) => {
    expect(redact(input)).toBe(output);
  });
});

describe("logError", () => {
  it("writes a redacted row", async () => {
    await logError(new Error("no user 0933123456"), { source: "API", requestId: "r1" });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: "API",
        requestId: "r1",
        message: "Error: no user 0933****56",
      }),
    });
  });

  it("never throws, even when the database is down", async () => {
    create.mockRejectedValue(new Error("down"));
    await expect(logError("x", { source: "API" })).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalledTimes(2);
  });

  it("only uses the server log without a database", async () => {
    vi.mocked(isDatabaseConfigured).mockReturnValueOnce(false);
    await logError("x", { source: "API" });
    expect(getPrisma).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledOnce();
  });
});
