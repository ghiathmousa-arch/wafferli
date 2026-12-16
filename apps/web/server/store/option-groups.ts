import { checkOptionGroup, type OptionGroupRule } from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type { optionGroupSchema } from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow } from "@/server/auth/ownership";
import { ApiError, invalidField } from "@/server/http/api-error";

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
  const { values, ...group } = input;
  return getPrisma().optionGroup.create({
    data: {
      brandId,
      ...group,
      values: {
        create: values.map(({ name, extraPrice }, sortOrder) => ({ name, extraPrice, sortOrder })),
      },
    },
    select: groupSelect,
  });
}

/** Every offer that shows this group changes with it, so all of them are reviewed again. */
export function updateOptionGroup(brandId: string, id: string, input: GroupInput) {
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

    await tx.optionValue.deleteMany({ where: { groupId: id, id: { notIn: keptIds } } });
    for (const [sortOrder, { id: valueId, name, extraPrice }] of values.entries()) {
      const data = { name, extraPrice, sortOrder };
      if (valueId) await tx.optionValue.update({ where: { id: valueId }, data });
      else await tx.optionValue.create({ data: { groupId: id, ...data } });
    }
    await tx.offer.updateMany({
      where: { deletedAt: null, optionGroups: { some: { groupId: id } } },
      data: { reviewStatus: "PENDING", reviewReason: null, reviewNote: null },
    });
    return tx.optionGroup.update({ where: { id }, data: group, select: groupSelect });
  });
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
    const { count } = await tx.optionGroup.deleteMany({
      where: { id, brandId, offers: { none: { offer: { deletedAt: null } } } },
    });
    if (count === 1) return;
    foundOrThrow(await tx.optionGroup.findFirst({ where: { id, brandId } }));
    throw new ApiError("IN_USE");
  });
}
