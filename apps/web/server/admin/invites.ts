import { getPrisma, type Prisma } from "@wafferli/db";
import type {
  AdminInvite,
  adminInvitesQuerySchema,
  CreatedInvite,
  createInviteSchema,
  InviteDetails,
  InviteStatus,
} from "@wafferli/shared";
import type { z } from "zod";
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

/** The same rule as inviteStatus, for the database. */
export function whereInvite(status: InviteStatus, now: Date): Prisma.InviteWhereInput {
  const unused = { usedAt: null };
  switch (status) {
    case "USED":
      return { usedAt: { not: null } };
    case "REVOKED":
      return { ...unused, revokedAt: { not: null } };
    case "EXPIRED":
      return { ...unused, revokedAt: null, expiresAt: { lte: now } };
    case "ACTIVE":
      return { ...unused, revokedAt: null, expiresAt: { gt: now } };
  }
}

export async function listInvites(query: z.output<typeof adminInvitesQuerySchema>) {
  const now = new Date();
  const page = keysetPage("createdAt", "desc", query);
  const rows = await getPrisma().invite.findMany({
    where: { AND: [query.status ? whereInvite(query.status, now) : {}, page.where] },
    ...page.args,
    select: {
      id: true,
      storeName: true,
      phone: true,
      note: true,
      createdAt: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
      createdBy: { select: { firstName: true } },
      usedBy: { select: { id: true, firstName: true, phone: true } },
    },
  });
  const { items, meta } = page.split(rows);
  const invites = items.map(({ createdBy, ...invite }): AdminInvite => ({
    ...invite,
    status: inviteStatus(invite, now),
    createdBy: createdBy.firstName,
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
    usedAt: invite.usedAt?.toISOString() ?? null,
    revokedAt: invite.revokedAt?.toISOString() ?? null,
  }));
  return { invites, meta };
}

export async function createInvite(
  adminId: string,
  { hours, ...input }: z.output<typeof createInviteSchema>,
): Promise<CreatedInvite> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  const { id } = await getPrisma().$transaction(async (tx) => {
    const invite = await tx.invite.create({
      data: { tokenHash: hashToken(token), createdById: adminId, expiresAt, ...input },
    });
    await writeAudit(tx, {
      adminId,
      action: "invite.create",
      targetType: "Invite",
      targetId: invite.id,
      meta: { storeName: input.storeName, hours },
    });
    return invite;
  });
  return { id, token, expiresAt: expiresAt.toISOString() };
}

/** For the registration page: who the link is for, as long as it still works. */
export async function readInvite(token: string): Promise<InviteDetails> {
  const invite = await getPrisma().invite.findFirst({
    where: { tokenHash: hashToken(token), ...whereInvite("ACTIVE", new Date()) },
    select: { storeName: true, phone: true, expiresAt: true },
  });
  if (!invite) throw new ApiError("INVITE_INVALID");
  return { ...invite, expiresAt: invite.expiresAt.toISOString() };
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
