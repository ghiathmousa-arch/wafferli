import { Prisma } from "@wafferli/db";

const hasCode = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** A unique index already holds this value. */
export const isUniqueViolation = (error: unknown) => hasCode(error, "P2002");
/** Other rows still point at the one being deleted, or the one pointed at is missing. */
export const isForeignKeyViolation = (error: unknown) => hasCode(error, "P2003");
