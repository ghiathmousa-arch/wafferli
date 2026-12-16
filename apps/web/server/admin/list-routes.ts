import { createListEntrySchema, updateListEntrySchema } from "@wafferli/shared";
import { requireAuth } from "@/server/auth/guards";
import { ok } from "@/server/http/respond";
import { parseBody, route } from "@/server/http/route";
import { createEntry, deleteEntry, listEntries, updateEntry, type ListName } from "./lists";

type WithId = { params: Promise<{ id: string }> };

/** Handlers for /admin/categories and /admin/areas. */
export const collectionRoutes = (list: ListName) => ({
  GET: route(async (request) => {
    await requireAuth(request, ["ADMIN"]);
    return ok(await listEntries(list));
  }),
  POST: route(async (request) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, createListEntrySchema);
    return ok(await createEntry(list, userId, input), { status: 201 });
  }),
});

export const entryRoutes = (list: ListName) => ({
  PATCH: route<WithId>(async (request, { params }) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    const input = await parseBody(request, updateListEntrySchema);
    return ok(await updateEntry(list, userId, (await params).id, input));
  }),
  DELETE: route<WithId>(async (request, { params }) => {
    const { userId } = await requireAuth(request, ["ADMIN"]);
    await deleteEntry(list, userId, (await params).id);
    return ok(null);
  }),
});
