import { idSchema, updateAddressSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { deleteAddress, updateAddress } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

type Context = RouteContext<"/api/v1/me/addresses/[id]">;

export const PATCH = route(async (request, context: Context) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const id = idSchema.parse((await context.params).id);
  const input = await parseBody(request, updateAddressSchema);
  return ok(await updateAddress(userId, id, input));
});

export const DELETE = route(async (request, context: Context) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  await deleteAddress(userId, idSchema.parse((await context.params).id));
  return ok(null);
});
