import { optionGroupSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { deleteOptionGroup, updateOptionGroup } from "@/server/store/option-groups";

type Context = RouteContext<"/api/v1/store/option-groups/[id]">;

/** Replaces the whole group. The answer may be a copy with another id: see updateOptionGroup. */
export const PUT = route(async (request, context: Context) => {
  const store = await requireStore(request);
  const input = await parseBody(request, optionGroupSchema);
  return ok(await updateOptionGroup(store, (await context.params).id, input));
});

export const DELETE = route(async (request, context: Context) => {
  const { brand } = await requireStore(request);
  await deleteOptionGroup(brand.id, (await context.params).id);
  return ok(null);
});
