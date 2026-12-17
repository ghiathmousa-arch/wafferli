import { idSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { follow, unfollow } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

type Context = RouteContext<"/api/v1/me/follows/[storeId]">;

/** Both are safe to repeat: the answer is the state afterwards. */
export const POST = route(async (request, context: Context) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  await follow(userId, idSchema.parse((await context.params).storeId));
  return ok({ following: true });
});

export const DELETE = route(async (request, context: Context) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  await unfollow(userId, idSchema.parse((await context.params).storeId));
  return ok({ following: false });
});
