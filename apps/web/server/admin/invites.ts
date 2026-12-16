import { getPrisma } from "@wafferli/db";
import {
  INVITE_DAYS,
  type AdminInvite,
  type CreatedInvite,
  type InviteStatus,
  type PageQuery,
} from "@wafferli/shared";
import { foundOrThrow } from "@/server/auth/ownership";
import { hashToken, randomToken } from "@/server/auth/tokens";
import { ApiError } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { writeAudit } from "./audit";

interface InviteDates {
  usedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}

export function inviteStatus(invite: InviteDates, now: Date): InviteStatus {
  if (invite.usedAt) return "USED";
  if (invite.revokedAt) return "REVOKED";
  return invite.expiresAt <= now ? "EXPIRED" : "ACTIVE";
}

export async function listInvites(query: PageQuery) {
  const page = keysetPage("createdAt", "desc", query);
  const rows = await getPrisma().invite.findMany({
    where: page.where,
    ...page.args,
    select: {
      id: true,
      note: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
      usedBy: { select: { id: true, firstName: true, phone: true } },
    },
  });
  const { items, meta } = page.split(rows);
  const now = new Date();
  const invites = items.map((invite): AdminInvite => ({
    id: invite.id,
    status: inviteStatus(invite, now),
    note: invite.note,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
    usedAt: invite.usedAt?.toISOString() ?? null,
    usedBy: invite.usedBy,
  }));
  return { invites, meta };
}

export async function createInvite(adminId: string, note?: string): Promise<CreatedInvite> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  const { id } = await getPrisma().$transaction(async (tx) => {
    const invite = await tx.invite.create({
      data: { tokenHash: hashToken(token), createdById: adminId, expiresAt, note },
    });
    await writeAudit(tx, {
      adminId,
      action: "invite.create",
      targetType: "Invite",
      targetId: invite.id,
      ...(note ? { meta: { note } } : {}),
    });
    return invite;
  });
  return { id, token, expiresAt: expiresAt.toISOString() };
}

/** A used invite already became an account, so there is nothing left to revoke. */
export async function revokeInvite(adminId: string, id: string): Promise<void> {
  const prisma = getPrisma();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.invite.updateMany({
      where: { id, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 1) {
      await writeAudit(tx, {
        adminId,
        action: "invite.revoke",
        targetType: "Invite",
        targetId: id,
      });
      return;
    }
    const invite = foundOrThrow(await tx.invite.findUnique({ where: { id } }));
    if (invite.usedAt) throw new ApiError("CONFLICT");
  });
}
