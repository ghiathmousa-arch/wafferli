import { getPrisma, isDatabaseConfigured } from "@wafferli/db";
import { logError } from "@/server/errors/log-error";
import { ok } from "@/server/http/respond";
import { route } from "@/server/http/route";

export const GET = route(async (_request, _context, { requestId }) => {
  if (!isDatabaseConfigured()) return ok({ status: "ok", db: "not_configured" });
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return ok({ status: "ok", db: "ok" });
  } catch (error) {
    await logError(error, { source: "API", requestId });
    return ok({ status: "degraded", db: "error" }, { status: 503 });
  }
});
