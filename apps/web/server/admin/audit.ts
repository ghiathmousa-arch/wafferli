import type { Prisma } from "@wafferli/db";

export type AuditAction =
  | `${"category" | "area"}.${"create" | "update" | "delete"}`
  | "invite.create"
  | "invite.revoke"
  | "store.approve"
  | "store.request_changes"
  | "store.reject"
  | "offer.approve"
  | "offer.reject";

interface AuditEntry {
  adminId: string;
  action: AuditAction;
  targetType: "Category" | "Area" | "Invite" | "Brand" | "Offer";
  targetId: string;
  meta?: Prisma.InputJsonObject;
}

/** Takes the transaction of the action, so that neither is ever saved without the other. */
export async function writeAudit(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
  await tx.adminAuditLog.create({ data: entry });
}
