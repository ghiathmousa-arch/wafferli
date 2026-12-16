import { optionGroupSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { createOptionGroup, listOptionGroups } from "@/server/store/option-groups";

export const GET = route(async (request) => {
  const { brand } = await requireStore(request);
  const groups = await listOptionGroups(brand.id);
  return ok(groups.map(({ _count, ...group }) => ({ ...group, offerCount: _count.offers })));
});

export const POST = route(async (request) => {
  const { brand } = await requireStore(request);
  const input = await parseBody(request, optionGroupSchema);
  return ok(await createOptionGroup(brand.id, input), { status: 201 });
});
