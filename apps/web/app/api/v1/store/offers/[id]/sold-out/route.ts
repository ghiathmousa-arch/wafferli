import { soldOutSchema } from "@wafferli/shared";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { requireStore } from "@/server/store/current-store";
import { setSoldOut } from "@/server/store/offers";

export const POST = route(
  async (request, context: RouteContext<"/api/v1/store/offers/[id]/sold-out">) => {
    const { brand } = await requireStore(request);
    const { soldOut } = await parseBody(request, soldOutSchema);
    return ok(await setSoldOut(brand.id, (await context.params).id, soldOut));
  },
);
