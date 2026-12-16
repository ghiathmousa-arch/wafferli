import { z } from "zod";

/** Query string of every list that pages. Send back `meta.nextCursor` to get the next part. */
export const pageSchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PageQuery = z.output<typeof pageSchema>;
