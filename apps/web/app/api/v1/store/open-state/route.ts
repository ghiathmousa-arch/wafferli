import { openStateSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { getStoreSettings, setOpen } from "@/server/store/settings";

export const POST = route(async (request) => {
  const store = await requireStore(request);
  const { open } = await parseBody(request, openStateSchema);
  await setOpen(store, open);
  const { openState } = await getStoreSettings(await requireStore(request));
  return ok({ openState });
});
