import { telemetryEventsSchema } from "@wafferli/shared";
import { getClientInfo } from "@/server/auth/client";
import { optionalCustomer } from "@/server/customer/viewer";
import { recordEvents } from "@/server/customer/telemetry";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { enforceRateLimit, RATE_LIMITS } from "@/server/rate-limit";

/** Offer views and clicks, gathered by the app and sent as one batch. */
export const POST = route(async (request) => {
  const client = getClientInfo(request);
  await enforceRateLimit(
    RATE_LIMITS.telemetry,
    client.hasDeviceId ? `device:${client.deviceId}` : `ip:${client.ip}`,
  );
  const viewer = await optionalCustomer(request);
  const input = await parseBody(request, telemetryEventsSchema);
  return ok(await recordEvents(input, viewer?.userId ?? null), { status: 202 });
});
