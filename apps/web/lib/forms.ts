import type { z } from "zod";

type Parsed<T> = { data: T; errors: null } | { data: null; errors: Record<string, string> };

/** The same rules as the server, checked before sending. One message per field, the first. */
export function parseForm<S extends z.ZodType>(schema: S, values: unknown): Parsed<z.output<S>> {
  const result = schema.safeParse(values);
  if (result.success) return { data: result.data, errors: null };
  const errors: Record<string, string> = {};
  for (const { path, message } of result.error.issues)
    errors[String(path[0] ?? "form")] ??= message;
  return { data: null, errors };
}
