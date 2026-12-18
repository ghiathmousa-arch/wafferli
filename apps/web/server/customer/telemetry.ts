import { getPrisma } from "@wafferli/db";
import type { telemetryEventsSchema } from "@wafferli/shared";
import type { z } from "zod";

/**
 * Stores a batch of views and clicks. Offers that do not exist are dropped
 * quietly: the app may hold ids of offers deleted meanwhile, and an error
 * would only make it send the batch again. Times are the server's own.
 */
export async function recordEvents(
  input: z.output<typeof telemetryEventsSchema>,
  userId: string | null,
): Promise<{ accepted: number }> {
  const prisma = getPrisma();
  const offerIds = [...new Set(input.events.map((event) => event.offerId))];
  const offers = await prisma.offer.findMany({
    where: { id: { in: offerIds } },
    select: { id: true, brandId: true },
  });
  const brandOf = new Map(offers.map((offer) => [offer.id, offer.brandId]));
  const data = input.events.flatMap((event) => {
    const brandId = brandOf.get(event.offerId);
    return brandId ? [{ type: event.type, offerId: event.offerId, brandId, userId }] : [];
  });
  if (data.length > 0) await prisma.analyticsEvent.createMany({ data });
  return { accepted: data.length };
}
