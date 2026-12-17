import { getPrisma } from "@wafferli/db";
import type { loyaltySchema } from "@wafferli/shared";
import type { z } from "zod";
import type { CurrentStore } from "./current-store";

const FIELDS = {
  active: true,
  everyN: true,
  rewardType: true,
  percent: true,
  maxDiscount: true,
} as const;

/** The store's program, or null when it never set one up (same as switched off). */
export async function getLoyalty(brandId: string) {
  return getPrisma().loyaltyProgram.findUnique({ where: { brandId }, select: FIELDS });
}

/** Replaces the whole program. Orders already placed keep the reward they got. */
export async function saveLoyalty(
  { brand }: Pick<CurrentStore, "brand">,
  input: z.output<typeof loyaltySchema>,
) {
  return getPrisma().loyaltyProgram.upsert({
    where: { brandId: brand.id },
    create: { brandId: brand.id, ...input },
    update: input,
    select: FIELDS,
  });
}
