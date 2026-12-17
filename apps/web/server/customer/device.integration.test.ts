import { getPrisma } from "@wafferli/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as register } from "@/app/api/v1/auth/register/route";
import { call, databaseUrl, TestWorld } from "@/server/testing/api";

const alertAdmin = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/server/notify/telegram", () => ({ alertAdmin }));

describe.skipIf(!databaseUrl)("device of the customer", () => {
  let world: TestWorld;
  beforeAll(() => {
    world = new TestWorld();
  });
  beforeEach(() => alertAdmin.mockClear());
  afterAll(() => world.cleanUp());

  const app = (deviceId: string) => ({ "x-app-version": "1.0.0", "x-device-id": deviceId });

  it("is recorded at sign-up and sign-in, and a second account on it alerts the admin", async () => {
    const deviceId = `phone-${world.tag}-shared`;
    const first = await call(register, {
      headers: app(deviceId),
      body: { firstName: "ريم", phone: world.newPhone(), password: "12345678" },
    });
    expect(first.status).toBe(201);
    const firstId = (await world.adopt(first.data.user.id)).id;
    expect(alertAdmin).not.toHaveBeenCalled();

    // Signing in again on the same device is not a new account.
    const phone = first.data.user.phone;
    expect(
      (await call(login, { headers: app(deviceId), body: { phone, password: "12345678" } })).status,
    ).toBe(200);
    expect(alertAdmin).not.toHaveBeenCalled();

    const second = await call(register, {
      headers: app(deviceId),
      body: { firstName: "سامي", phone: world.newPhone(), password: "12345678" },
    });
    expect(second.status).toBe(201);
    await world.adopt(second.data.user.id);
    expect(alertAdmin).toHaveBeenCalledTimes(1);
    expect(alertAdmin).toHaveBeenCalledWith(expect.stringContaining("2 حسابات على نفس الجهاز"));

    const devices = await getPrisma().device.findMany({ where: { deviceId } });
    expect(devices.map((device) => device.userId).sort()).toEqual(
      [firstId, second.data.user.id].sort(),
    );
    expect(devices.every((device) => device.appVersion === "1.0.0")).toBe(true);
  });

  it("does not record browsers, which send no device id", async () => {
    const answer = await call(register, {
      headers: { origin: "http://localhost" },
      body: { firstName: "ريم", phone: world.newPhone(), password: "12345678" },
    });
    expect(answer.status).toBe(201);
    await world.adopt(answer.data.user.id);
    expect(await getPrisma().device.count({ where: { userId: answer.data.user.id } })).toBe(0);
  });
});
