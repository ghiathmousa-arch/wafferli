import { listEntries } from "@/server/admin/lists";
import { getClientIp } from "@/server/auth/client";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

export const GET = route(async (request) => {
  await enforceRateLimit(RATE_LIMITS.publicIp, getClientIp(request));
  return ok(await listEntries("Category", { activeOnly: true }));
});
