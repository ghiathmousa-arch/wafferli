import { notificationPrefsSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { getNotificationPrefs, updateNotificationPrefs } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

/** Offer notifications only. Order notifications cannot be turned off. */
export const GET = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  return ok(await getNotificationPrefs(userId));
});

export const PATCH = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const input = await parseBody(request, notificationPrefsSchema);
  return ok(await updateNotificationPrefs(userId, input));
});
