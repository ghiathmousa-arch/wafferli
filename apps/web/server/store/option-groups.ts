import { checkOptionGroup, type OptionGroupRule } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type { optionGroupSchema } from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { writeAudit } from "@/server/admin/audit";
import { ApiError, invalidField } from "@/server/http/api-error";
import type { CurrentStore } from "./current-store";
import {
  contentOf,
  contentSelect,
  pendingData,
  proposedContent,
  whereUsesGroup,
} from "./pending-edit";

type GroupInput = z.output<typeof optionGroupSchema>;

export const groupSelect = {
  id: true,
  name: true,
  required: true,
  minSelect: true,
  maxSelect: true,
  values: {
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, extraPrice: true },
  },
} satisfies Prisma.OptionGroupSelect;

const RULES: Record<OptionGroupRule, [field: string, message: string]> = {
  REQUIRED_NEEDS_MIN: ["minSelect", "المجموعة الإجبارية بدها خيار واحد على الأقل"],
  MIN_ABOVE_MAX: ["minSelect", "الحد الأدنى أكبر من الحد الأقصى"],
  MAX_ABOVE_VALUES: ["maxSelect", "الحد الأقصى أكبر من عدد الخيارات"],
};

function assertRules(input: GroupInput): void {
  const broken = checkOptionGroup({ ...input, valueCount: input.values.length });
  if (broken) throw invalidField(...RULES[broken]);
}

/** Groups belong to the store, so that several offers can share one. */
export function listOptionGroups(brandId: string) {
  return getPrisma().optionGroup.findMany({
    where: { brandId },
    orderBy: { createdAt: "asc" },
    select: {
      ...groupSelect,
      _count: { select: { offers: { where: { offer: { deletedAt: null } } } } },
    },
  });
}

export function createOptionGroup(brandId: string, input: GroupInput) {
  assertRules(input);
  return insertGroup(getPrisma(), brandId, input);
}

const insertGroup = (
  db: Prisma.TransactionClient,
  brandId: string,
  { values, ...group }: GroupInput,
) =>
  db.optionGroup.create({
    data: {
      brandId,
      ...group,
      values: {
        create: values.map(({ name, extraPrice }, sortOrder) => ({ name, extraPrice, sortOrder })),
      },
    },
    select: groupSelect,
  });

/**
 * Every offer that shows this group changes with it. Offers that are not
 * published change at once and wait for a review. For published ones the old
 * group has to stay live, so the edit becomes a new group (with a new id) and
 * each of those offers gets a pending edit that swaps the two.
 */
export function updateOptionGroup(
  { auth, brand }: Pick<CurrentStore, "auth" | "brand">,
  id: string,
  input: GroupInput,
) {
  const brandId = brand.id;
  assertRules(input);
  const { values, ...group } = input;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "OptionGroup" WHERE "id" = ${id} FOR UPDATE`;
    const before = foundOrThrow(
      await tx.optionGroup.findFirst({ where: { id, brandId }, select: groupSelect }),
    );
    const known = new Set(before.values.map((value) => value.id));
    const keptIds = values.flatMap((value) => value.id ?? []);
    if (new Set(keptIds).size !== keptIds.length || keptIds.some((value) => !known.has(value))) {
      throw invalidField("values", "في خيار مو من هالمجموعة");
    }
    const after = { id, ...group, values };
    if (sameGroup(before, after)) return before;

    const using = { deletedAt: null, optionGroups: { some: { groupId: id } } };
    const published = { ...using, reviewStatus: "APPROVED" } as const;
    const isLive = (await tx.offer.count({ where: published })) > 0;
    if (isLive && !brand.trusted) {
      const copy = await insertGroup(tx, brandId, input);
      await swapGroup(tx, brandId, id, copy.id);
      return copy;
    }

    await tx.optionValue.deleteMany({ where: { groupId: id, id: { notIn: keptIds } } });
    for (const [sortOrder, { id: valueId, name, extraPrice }] of values.entries()) {
      const data = { name, extraPrice, sortOrder };
      if (valueId) await tx.optionValue.update({ where: { id: valueId }, data });
      else await tx.optionValue.create({ data: { groupId: id, ...data } });
    }
    if (isLive) {
      await writeAudit(tx, {
        adminId: auth.userId,
        action: "option_group.edit_trusted",
        targetType: "OptionGroup",
        targetId: id,
        meta: { name: group.name },
      });
    }
    await tx.offer.updateMany({
      where: { ...using, reviewStatus: { not: "APPROVED" } },
      data: { reviewStatus: "PENDING", reviewReason: null, reviewNote: null },
    });
    // Pending edits that show this group: an admin must not approve an older version of it.
    await tx.offer.updateMany({
      where: whereUsesGroup(brandId, id),
      data: { updatedAt: new Date() },
    });
    return tx.optionGroup.update({ where: { id }, data: group, select: groupSelect });
  });
}

/** Replaces one group by another wherever it is used: at once, or as a pending edit. */
async function swapGroup(
  tx: Prisma.TransactionClient,
  brandId: string,
  oldId: string,
  newId: string,
): Promise<void> {
  const usesOld = {
    OR: [{ optionGroups: { some: { groupId: oldId } } }, whereUsesGroup(brandId, oldId)],
  };
  const offers = await tx.offer.findMany({
    where: { brandId, deletedAt: null, ...usesOld },
    select: contentSelect,
  });
  for (const row of offers) {
    const where = { id: row.id };
    if (row.reviewStatus === "APPROVED") {
      const proposed = proposedContent(row);
      const optionGroupIds = proposed.optionGroupIds.map((id) => (id === oldId ? newId : id));
      const data = pendingData(contentOf(row), { ...proposed, optionGroupIds });
      await tx.offer.update({ where, data });
    } else {
      await tx.offerOptionGroup.updateMany({
        where: { offerId: row.id, groupId: oldId },
        data: { groupId: newId },
      });
      const data = { reviewStatus: "PENDING", reviewReason: null, reviewNote: null } as const;
      await tx.offer.update({ where, data });
    }
  }
}

type Comparable = Omit<GroupInput, "values"> & {
  values: { id?: string | undefined; name: string; extraPrice: number }[];
};
function sameGroup(a: Comparable, b: Comparable): boolean {
  const key = ({ name, required, minSelect, maxSelect, values }: Comparable) =>
    JSON.stringify([
      name,
      required,
      minSelect,
      maxSelect,
      values.map((value) => [value.id, value.name, value.extraPrice]),
    ]);
  return key(a) === key(b);
}

export async function deleteOptionGroup(brandId: string, id: string): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    if (await tx.offer.count({ where: whereUsesGroup(brandId, id) })) throw new ApiError("IN_USE");
    const { count } = await tx.optionGroup.deleteMany({
      where: { id, brandId, offers: { none: { offer: { deletedAt: null } } } },
    });
    if (count === 1) return;
    foundOrThrow(await tx.optionGroup.findFirst({ where: { id, brandId } }));
    throw new ApiError("IN_USE");
  });
}
