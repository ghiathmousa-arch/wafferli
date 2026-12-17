import {
  createAreaSchema,
  createCategorySchema,
  reorderSchema,
  updateAreaSchema,
  updateCategorySchema,
} from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import {
  createEntry,
  deleteEntry,
  listAreas,
  listCategories,
  reorderEntries,
  updateEntry,
  type ListName,
} from "./lists";

type WithId = { params: Promise<{ id: string }> };

const READ = { Category: listCategories, Area: listAreas };
const CREATE = { Category: createCategorySchema, Area: createAreaSchema };
const UPDATE = { Category: updateCategorySchema, Area: updateAreaSchema };

/** Handlers for /admin/categories and /admin/areas. */
export const collectionRoutes = (list: ListName) => ({
  GET: route(async (request) => {
    await requireAuth(request, ["ADMIN"]);
    return ok(await READ[list]());
  }),
  POST: route(async (request) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, CREATE[list]);
    return ok(await createEntry(list, userId, input), { status: 201 });
  }),
});

export const orderRoutes = (list: ListName) => ({
  PUT: route(async (request) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const { ids } = await parseBody(request, reorderSchema);
    await reorderEntries(list, userId, ids);
    return ok(null);
  }),
});

export const entryRoutes = (list: ListName) => ({
  PATCH: route<WithId>(async (request, { params }) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, UPDATE[list]);
    return ok(await updateEntry(list, userId, (await params).id, input));
  }),
  DELETE: route<WithId>(async (request, { params }) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    await deleteEntry(list, userId, (await params).id);
    return ok(null);
  }),
});
