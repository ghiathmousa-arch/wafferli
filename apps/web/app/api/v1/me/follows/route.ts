import { requireAuth } from "@/server/auth/guards";
import { listFollowedStores } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

/** "المحلات يلي بتتابعها" */
export const GET = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  return ok(await listFollowedStores(userId, new Date()));
});
