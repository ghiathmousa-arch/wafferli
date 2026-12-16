import { getPrisma } from "@wafferli/db";
import { ApiError } from "@/server/http/api-error";
import type { Auth } from "./guards";

type Caller = Pick<Auth, "userId">;

/**
 * Put these in the `where` of every query, so that rows of other people are
 * never loaded. Somebody else's row then answers NOT_FOUND, exactly like a row
 * that does not exist.
 */
export const ownedByCustomer = (auth: Caller) => ({ customerId: auth.userId });

/** For anything with a `brand` relation: Offer, Order, Branch, OptionGroup... */
export const ownedByStore = (auth: Caller) => ({
  brand: { deletedAt: null, members: { some: { userId: auth.userId } } },
});

export function foundOrThrow<T>(row: T | null): T {
  if (row === null) throw new ApiError("NOT_FOUND");
  return row;
}

/** For creating rows under a brand id sent by the client. */
export async function requireBrandMember(auth: Caller, brandId: string): Promise<void> {
  const member = await getPrisma().storeMember.findFirst({
    where: { userId: auth.userId, brandId, brand: { deletedAt: null } },
    select: { id: true },
  });
  foundOrThrow(member);
}
