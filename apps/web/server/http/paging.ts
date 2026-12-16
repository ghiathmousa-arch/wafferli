import type { PageQuery } from "@wafferli/shared";
import { z } from "zod";
import { ApiError } from "./api-error";

const cursorSchema = z.tuple([z.iso.datetime(), z.string().min(1).max(64)]);

const encode = (at: Date, id: string) =>
  Buffer.from(JSON.stringify([at.toISOString(), id])).toString("base64url");

function decode(cursor: string): { at: Date; id: string } {
  try {
    const [at, id] = cursorSchema.parse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
    return { at: new Date(at), id };
  } catch {
    throw new ApiError("VALIDATION_ERROR", { fields: { cursor: ["المؤشر غلط"] } });
  }
}

/**
 * Keyset paging over a date column, with the id to settle ties. Nothing is
 * skipped or repeated when rows are added or removed between two pages.
 *
 *   const page = keysetPage("createdAt", "desc", query);
 *   const rows = await db.x.findMany({ where: { AND: [filter, page.where] }, ...page.args });
 *   return page.respond(rows, toItem)
 */
export function keysetPage<F extends string>(
  field: F,
  direction: "asc" | "desc",
  { cursor, limit }: PageQuery,
) {
  const after = cursor ? decode(cursor) : null;
  const beyond = direction === "asc" ? "gt" : "lt";
  // The computed key keeps its name, which TypeScript would widen to string.
  const by = <T>(value: T) => ({ [field]: value }) as Record<F, T>;
  return {
    where: after
      ? { OR: [by({ [beyond]: after.at }), { ...by(after.at), id: { [beyond]: after.id } }] }
      : {},
    args: {
      orderBy: [by(direction), { id: direction }],
      take: limit + 1, // one more tells whether another page exists
    },
    /** Call with the rows of that query. */
    split<R extends { id: string } & Record<F, Date | null>>(rows: R[]) {
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      const at = last?.[field];
      return {
        items,
        meta: { nextCursor: rows.length > limit && last && at ? encode(at, last.id) : null },
      };
    },
  };
}
