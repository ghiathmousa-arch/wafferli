import { getPrisma, type Prisma } from "@wafferli/db";
import type {
  AdminArea,
  AdminCategory,
  Area,
  Category,
  CategoryIcon,
  updateAreaSchema,
  updateCategorySchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { isForeignKeyViolation, isUniqueViolation } from "@/server/db-errors";
import { ApiError } from "@/server/http/api-error";
import { foundOrThrow } from "@/server/auth/ownership";
import { writeAudit } from "./audit";

/** The two lists that admins manage. */
interface Lists {
  Category: { entry: Category; input: z.output<typeof updateCategorySchema> };
  Area: { entry: Area; input: z.output<typeof updateAreaSchema> };
}
export type ListName = keyof Lists;
type Entry<L extends ListName> = Lists[L]["entry"];
type Input<L extends ListName> = Lists[L]["input"];

const ACTION = { Category: "category", Area: "area" } as const;
const common = { id: true, name: true, sortOrder: true, active: true } as const;
const SELECT = {
  Category: { ...common, icon: true },
  Area: { ...common, aliases: true },
} as const;
const orderBy = [{ sortOrder: "asc" }, { name: "asc" }] satisfies unknown[];

/** The few calls below, which both tables take. Prisma gives each table types of its own. */
interface Table<L extends ListName> {
  findMany(args: object): Promise<Entry<L>[]>;
  findUnique(args: object): Promise<Entry<L> | null>;
  create(args: object): Promise<Entry<L>>;
  update(args: object): Promise<Entry<L>>;
  delete(args: object): Promise<unknown>;
  aggregate(args: object): Promise<{ _max: { sortOrder: number | null } }>;
}
const tableOf = <L extends ListName>(db: Prisma.TransactionClient, list: L) =>
  (list === "Category" ? db.category : db.area) as unknown as Table<L>;

/** What can be chosen now. Not paged: these are short lists that are shown whole. */
export const listActive = <L extends ListName>(list: L): Promise<Entry<L>[]> =>
  tableOf(getPrisma(), list).findMany({ where: { active: true }, orderBy, select: SELECT[list] });

const openStore = { deletedAt: null, status: { not: "CLOSED" } } satisfies Prisma.BrandWhereInput;

export async function listCategories(): Promise<AdminCategory[]> {
  const rows = await getPrisma().category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { ...SELECT.Category, _count: { select: { brands: { where: openStore } } } },
  });
  return rows.map(({ _count, icon, ...row }) => ({
    ...row,
    icon: icon as CategoryIcon,
    stores: _count.brands,
  }));
}

export async function listAreas(): Promise<AdminArea[]> {
  const prisma = getPrisma();
  const branch = { deletedAt: null, brand: openStore } satisfies Prisma.BranchWhereInput;
  const [rows, everywhere, customers] = await Promise.all([
    prisma.area.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        ...SELECT.Area,
        _count: {
          select: {
            branches: { where: branch },
            deliveryZones: { where: { branch: { ...branch, deliveryMode: "ZONES" } } },
          },
        },
      },
    }),
    prisma.branch.count({ where: { ...branch, deliveryMode: "ALL_DAMASCUS" } }),
    prisma.address.groupBy({ by: ["areaId", "userId"] }),
  ]);
  const customersIn = new Map<string, number>();
  for (const { areaId } of customers) customersIn.set(areaId, (customersIn.get(areaId) ?? 0) + 1);
  return rows.map(({ _count, ...row }) => ({
    ...row,
    stores: _count.branches,
    deliveringStores: _count.deliveryZones + everywhere,
    customers: customersIn.get(row.id) ?? 0,
  }));
}

export function createEntry<L extends ListName>(
  list: L,
  adminId: string,
  input: Input<L> & { name: string },
): Promise<Entry<L>> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const last = await table.aggregate({ _max: { sortOrder: true } });
      const entry = await table.create({
        data: { sortOrder: (last._max.sortOrder ?? -1) + 1, ...input },
        select: SELECT[list],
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

export function updateEntry<L extends ListName>(
  list: L,
  adminId: string,
  id: string,
  input: Input<L>,
): Promise<Entry<L>> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const select = SELECT[list];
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

/** Takes the whole list, so that a list somebody else just changed is not put in a wrong order. */
export async function reorderEntries(
  list: ListName,
  adminId: string,
  ids: string[],
): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const table = tableOf(tx, list);
    const known = new Set((await table.findMany({ select: { id: true } })).map(({ id }) => id));
    const isWholeList = ids.length === known.size && new Set(ids).size === known.size;
    if (!isWholeList || !ids.every((id) => known.has(id))) throw new ApiError("CONFLICT");
    for (const [sortOrder, id] of ids.entries()) {
      await table.update({ where: { id }, data: { sortOrder } });
    }
    await writeAudit(tx, {
      adminId,
      action: `${ACTION[list]}.reorder`,
      targetType: list,
      targetId: "all",
      meta: { ids },
    });
  });
}

/** Only for entries that nothing uses; the others can be made inactive. */
export function deleteEntry(list: ListName, adminId: string, id: string): Promise<void> {
  return getPrisma()
    .$transaction(async (tx) => {
      const table = tableOf(tx, list);
      const { name } = foundOrThrow(
        await table.findUnique({ where: { id }, select: SELECT[list] }),
      );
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
