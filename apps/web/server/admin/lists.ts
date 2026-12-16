import { getPrisma, type Prisma } from "@wafferli/db";
import type { createListEntrySchema, ListEntry, updateListEntrySchema } from "@wafferli/shared";
import type { z } from "zod";
import { isForeignKeyViolation, isUniqueViolation } from "@/server/db-errors";
import { ApiError } from "@/server/http/api-error";
import { foundOrThrow } from "@/server/auth/ownership";
import { writeAudit } from "./audit";

/** The two lists that admins manage. Their tables have the same columns. */
export type ListName = "Category" | "Area";

const ACTION = { Category: "category", Area: "area" } as const;
const select = { id: true, name: true, sortOrder: true, active: true } as const;

/** Prisma gives each table its own types, so Area is treated as its twin. */
const tableOf = (db: Prisma.TransactionClient, list: ListName) =>
  list === "Category" ? db.category : (db.area as unknown as Prisma.TransactionClient["category"]);

/** Not paged: these are short lists that the panels show whole. */
export function listEntries(list: ListName, options: { activeOnly?: boolean } = {}) {
  return tableOf(getPrisma(), list).findMany({
    where: options.activeOnly ? { active: true } : {},
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select,
  });
}

export function createEntry(
  list: ListName,
  adminId: string,
  input: z.output<typeof createListEntrySchema>,
): Promise<ListEntry> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const last = await table.aggregate({ _max: { sortOrder: true } });
      const entry = await table.create({
        data: { sortOrder: (last._max.sortOrder ?? -1) + 1, ...input },
        select,
      });
      await writeAudit(tx, {
        adminId,
        action: `${ACTION[list]}.create`,
        targetType: list,
        targetId: entry.id,
        meta: { name: entry.name },
      });
      return entry;
    })
    .catch(explain);
}

export function updateEntry(
  list: ListName,
  adminId: string,
  id: string,
  input: z.output<typeof updateListEntrySchema>,
): Promise<ListEntry> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const before = foundOrThrow(await table.findUnique({ where: { id }, select }));
      const after = await table.update({ where: { id }, data: input, select });
      await writeAudit(tx, {
        adminId,
        action: `${ACTION[list]}.update`,
        targetType: list,
        targetId: id,
        meta: { before: { ...before }, after: { ...after } },
      });
      return after;
    })
    .catch(explain);
}

/** Only for entries that nothing uses; the others can be made inactive. */
export function deleteEntry(list: ListName, adminId: string, id: string): Promise<void> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const { name } = foundOrThrow(await table.findUnique({ where: { id }, select }));
      await table.delete({ where: { id } });
      await writeAudit(tx, {
        adminId,
        action: `${ACTION[list]}.delete`,
        targetType: list,
        targetId: id,
        meta: { name },
      });
    })
    .catch(explain);
}

function explain(error: unknown): never {
  if (isUniqueViolation(error)) throw new ApiError("NAME_TAKEN");
  if (isForeignKeyViolation(error)) throw new ApiError("IN_USE");
  throw error;
}
