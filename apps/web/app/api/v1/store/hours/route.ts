import { hoursSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { getStoreSettings, replaceHours } from "@/server/store/settings";

export const PUT = route(async (request) => {
  const store = await requireStore(request);
  await replaceHours(store, await parseBody(request, hoursSchema));
  return ok(await getStoreSettings(await requireStore(request)));
});
