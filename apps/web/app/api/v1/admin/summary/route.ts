import { getSummary } from "@/server/admin/summary";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const GET = route(async (request) => {
  await requireAuth(request, ["ADMIN"]);
  return ok(await getSummary());
});
