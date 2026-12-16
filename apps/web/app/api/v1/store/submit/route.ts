import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { getStoreSettings, submitStore } from "@/server/store/settings";

export const POST = route(async (request) => {
  await submitStore(await requireStore(request));
  return ok(await getStoreSettings(await requireStore(request)));
});
