import { createAddressSchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { createAddress, listAddresses } from "@/server/customer/account";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";

export const GET = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  return ok(await listAddresses(userId));
});

export const POST = route(async (request) => {
  const { userId } = await requireAuth(request, ["CUSTOMER"]);
  const input = await parseBody(request, createAddressSchema);
  return ok(await createAddress(userId, input), { status: 201 });
});
