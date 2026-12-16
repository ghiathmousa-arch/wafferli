import { createStoreSchema, updateStoreSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { createStore, getStoreSettings, updateStore } from "@/server/store/settings";

export const GET = route(async (request) =>
  ok(await getStoreSettings(await requireStore(request))),
);

/** First setup step, right after registering with an invite. */
export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["STORE_OWNER"]);
  await createStore(userId, await parseBody(request, createStoreSchema));
  return ok(await getStoreSettings(await requireStore(request)), { status: 201 });
});

export const PATCH = route(async (request) => {
  const store = await requireStore(request);
  await updateStore(store, await parseBody(request, updateStoreSchema));
  return ok(await getStoreSettings(await requireStore(request)));
});
