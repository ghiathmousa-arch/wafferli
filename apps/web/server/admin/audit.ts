import type { Prisma } from "@wafferli/db";

export type AuditAction =
  | `${"category" | "area"}.${"create" | "update" | "delete" | "reorder"}`
  | "invite.create"
  | "invite.revoke"
  | "store.approve"
  | "store.request_changes"
  | "store.reject"
  | "offer.approve"
  | "offer.reject"
  | "offer.approve_edit"
  | "offer.reject_edit"
  | "store.trust"
  | "store.untrust"
  // By the store itself: changes that customers see without a review.
  | "offer.bulk_price"
  | "offer.publish_trusted"
  | "offer.edit_trusted"
  | "option_group.edit_trusted";

interface AuditEntry {
  /** Who did it: an admin, or a store owner for the last group above. */
  adminId: string;
  action: AuditAction;
  targetType: "Category" | "Area" | "Invite" | "Brand" | "Offer" | "OptionGroup";
  targetId: string;
  meta?: Prisma.InputJsonObject;
}

/** Takes the transaction of the action, so that neither is ever saved without the other. */
export async function writeAudit(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
  await tx.adminAuditLog.create({ data: entry });
}
