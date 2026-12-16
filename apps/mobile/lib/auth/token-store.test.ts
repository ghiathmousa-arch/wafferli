import * as SecureStore from "expo-secure-store";
import { beforeEach, expect, it, vi } from "vitest";
import { createTokenStore } from "./token-store";

const disk = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async (key: string) => disk.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => void disk.set(key, value)),
  deleteItemAsync: vi.fn(async (key: string) => void disk.delete(key)),
}));

const tokens = { accessToken: "a", refreshToken: "r" };
beforeEach(() => {
  disk.clear();
  vi.clearAllMocks();
});

it("keeps tokens across restarts and reads the disk once", async () => {
  await createTokenStore().set(tokens);
  const afterRestart = createTokenStore();
  expect(await afterRestart.get()).toEqual(tokens);
  expect(await afterRestart.get()).toEqual(tokens);
  expect(SecureStore.getItemAsync).toHaveBeenCalledOnce();
});

it("removes them from the disk", async () => {
  const store = createTokenStore();
  await store.set(tokens);
  await store.clear();
  expect(await store.get()).toBeNull();
  expect(disk.size).toBe(0);
});

it.each(["not json", "{}", '{"accessToken":"a"}', "null"])(
  "ignores damaged data: %s",
  async (text) => {
    disk.set("wafferli.tokens", text);
    expect(await createTokenStore().get()).toBeNull();
  },
);

it("counts as signed out when the secure storage cannot be read", async () => {
  vi.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("key lost"));
  expect(await createTokenStore().get()).toBeNull();
});

it("does not let a slow first read overwrite newer tokens", async () => {
  let finish = (_value: string | null) => {};
  vi.mocked(SecureStore.getItemAsync).mockReturnValueOnce(
    new Promise((resolve) => (finish = resolve)),
  );
  const store = createTokenStore();
  const reading = store.get();
  await store.set(tokens);
  finish(null);
  expect(await reading).toEqual(tokens);
});
