import type { z } from "zod";

/** One message per field, the first. Named by the first part of the path. */
export function firstErrors(error: z.ZodError | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { path, message } of error?.issues ?? [])
    errors[String(path[0] ?? "form")] ??= message;
  return errors;
}

/** After React has drawn the errors. */
export function focusFirstError(form: HTMLElement | null): void {
  requestAnimationFrame(() =>
    form?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error] input')?.focus(),
  );
}
