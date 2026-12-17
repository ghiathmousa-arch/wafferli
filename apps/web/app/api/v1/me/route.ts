import { updateProfileSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { getProfile, updateProfile } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

/** The account screen. */
export const GET = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  return ok(await getProfile(userId));
});

export const PATCH = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const { firstName } = await parseBody(request, updateProfileSchema);
  return ok(await updateProfile(userId, firstName));
});
