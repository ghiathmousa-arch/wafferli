import {
  checkOfferContent,
  normalizeArabic,
  offerChanges,
  offerState,
  type OfferContent,
  type OfferRule,
  type OfferState,
} from "@wafferli/core";
import { getPrisma, type Prisma } from "@wafferli/db";
import type {
  createOfferSchema,
  storeOffersQuerySchema,
  updateOfferSchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { writeAudit } from "@/server/admin/audit";
import { foundOrThrow } from "@/server/auth/ownership";
import { invalidField } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { assertOwnImage } from "@/server/uploads/cloudinary";
import type { CurrentStore } from "./current-store";
import { groupSelect } from "./option-groups";
import {
  contentOf,
  contentSelect,
  NO_PENDING_EDIT,
  pendingData,
  proposedContent,
  readPending,
  replaceOptionGroups,
} from "./pending-edit";

type Tx = Prisma.TransactionClient;

const offerSelect = {
  id: true,
  title: true,
  description: true,
  imageUrl: true,
  kind: true,
  priceBefore: true,
  priceAfter: true,
  currency: true,
  startsAt: true,
  endsAt: true,
  soldOut: true,
  hidden: true,
  reviewStatus: true,
  reviewReason: true,
  reviewNote: true,
  pendingChanges: true,
  pendingAt: true,
  createdAt: true,
  updatedAt: true,
  optionGroups: { orderBy: { sortOrder: "asc" }, select: { group: { select: groupSelect } } },
} satisfies Prisma.OfferSelect;
type OfferRow = Prisma.OfferGetPayload<{ select: typeof offerSelect }>;

/**
 * `pending` is the whole offer as it will be once the admin approves the edit
 * that waits; the other fields are what customers see now.
 */
async function toStoreOffers(rows: OfferRow[], db: Tx = getPrisma()) {
  const edits = new Map(rows.map((row) => [row.id, readPending(row.pendingChanges)]));
  const groupIds = [...edits.values()].flatMap((edit) => edit?.optionGroupIds ?? []);
  const groups = groupIds.length
    ? await db.optionGroup.findMany({ where: { id: { in: groupIds } }, select: groupSelect })
    : [];
  return rows.map((row) => {
    const { optionGroups, pendingChanges, ...offer } = row;
    const live = { ...offer, optionGroups: optionGroups.map(({ group }) => group) };
    const { optionGroupIds, ...edit } = edits.get(row.id) ?? {};
    const pending = pendingChanges && {
      title: live.title,
      description: live.description,
      imageUrl: live.imageUrl,
      kind: live.kind,
      priceBefore: live.priceBefore,
      priceAfter: live.priceAfter,
      startsAt: live.startsAt,
      endsAt: live.endsAt,
      ...edit,
      optionGroups: optionGroupIds
        ? optionGroupIds.flatMap((id) => groups.find((group) => group.id === id) ?? [])
        : live.optionGroups,
    };
    return { ...live, state: offerState(offer, new Date()), pending };
  });
}

async function toStoreOffer(row: OfferRow, db?: Tx) {
  const [offer] = await toStoreOffers([row], db);
  return foundOrThrow(offer ?? null);
}

const MESSAGES: Record<OfferRule, string> = {
  PRICE_TOO_LOW: "اكتب السعر",
  PRICE_BEFORE_REQUIRED: "اكتب السعر قبل الخصم",
  PRICE_BEFORE_NOT_ALLOWED: "السعر الثابت ما إلو سعر قبل الخصم",
  NOT_A_DISCOUNT: "السعر قبل الخصم لازم يكون أكبر من السعر بعده",
  ENDS_BEFORE_START: "العرض لازم يخلص بعد ما يبلّش",
  ALREADY_ENDED: "وقت نهاية العرض مرق",
  IMAGE_REQUIRED: "ضيف صورة للعرض",
};

function assertContent(content: OfferContent): void {
  const broken = checkOfferContent(content, new Date());
  if (broken) throw invalidField(broken.field, MESSAGES[broken.rule]);
}

/** Groups of another store are treated like groups that do not exist. */
async function assertOwnGroups(tx: Tx, brandId: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const known = await tx.optionGroup.count({ where: { brandId, id: { in: [...ids] } } });
  if (known !== ids.length) throw invalidField("optionGroupIds", "في مجموعة خيارات مو من محلك");
}

/**
 * New offers wait for an admin, except those of a trusted store. A store may
 * prepare offers before it is approved itself.
 */
export async function createOffer(
  { auth, brand }: Pick<CurrentStore, "auth" | "brand">,
  input: z.output<typeof createOfferSchema>,
) {
  const brandId = brand.id;
  const { optionGroupIds, hidden, startsAt = new Date(), ...fields } = input;
  assertContent({ ...fields, startsAt, optionGroupIds });
  assertOwnImage(fields.imageUrl, brandId);
  return getPrisma().$transaction(async (tx) => {
    await assertOwnGroups(tx, brandId, optionGroupIds);
    const offer = await tx.offer.create({
      data: {
        brandId,
        ...fields,
        startsAt,
        hidden,
        titleNormalized: normalizeArabic(fields.title),
        reviewStatus: brand.trusted ? "APPROVED" : "PENDING",
        optionGroups: {
          create: optionGroupIds.map((groupId, sortOrder) => ({ groupId, sortOrder })),
        },
      },
      select: offerSelect,
    });
    if (brand.trusted) await auditTrusted(tx, auth.userId, "offer.publish_trusted", offer);
    return toStoreOffer(offer, tx);
  });
}

/** Nobody looks at these before customers do, so they leave a trace. */
const auditTrusted = (
  tx: Tx,
  adminId: string,
  action: "offer.publish_trusted" | "offer.edit_trusted",
  { id, title, priceBefore, priceAfter }: OfferRow,
) =>
  writeAudit(tx, {
    adminId,
    action,
    targetType: "Offer",
    targetId: id,
    meta: { title, priceBefore, priceAfter },
  });

/** The same rules as offerState in core, for the database. */
function whereState(state: OfferState, now: Date): Prisma.OfferWhereInput {
  if (state === "PENDING" || state === "REJECTED") return { reviewStatus: state };
  const visible = { reviewStatus: "APPROVED", hidden: false } as const;
  const running = { ...visible, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
  switch (state) {
    case "HIDDEN":
      return { reviewStatus: "APPROVED", hidden: true };
    case "EXPIRED":
      return { ...visible, endsAt: { lte: now } };
    case "SOLD_OUT":
      return { ...running, soldOut: true };
    case "SCHEDULED":
      return { ...running, soldOut: false, startsAt: { gt: now } };
    case "LIVE":
      return { ...running, soldOut: false, startsAt: { lte: now } };
  }
}

export async function listOffers(brandId: string, query: z.output<typeof storeOffersQuerySchema>) {
  const page = keysetPage("createdAt", "desc", query);
  const filter = query.state ? whereState(query.state, new Date()) : {};
  const rows = await getPrisma().offer.findMany({
    where: { AND: [{ brandId, deletedAt: null }, filter, page.where] },
    ...page.args,
    select: offerSelect,
  });
  const { items, meta } = page.split(rows);
  return { offers: await toStoreOffers(items), meta };
}

/** Takes effect at once and needs no review. */
export async function setSoldOut(brandId: string, id: string, soldOut: boolean) {
  const { count } = await getPrisma().offer.updateMany({
    where: { id, brandId, deletedAt: null },
    data: { soldOut },
  });
  foundOrThrow(count === 1 ? true : null);
  return getOffer(brandId, id);
}

export async function getOffer(brandId: string, id: string) {
  const where = { id, brandId, deletedAt: null };
  return toStoreOffer(
    foundOrThrow(await getPrisma().offer.findFirst({ where, select: offerSelect })),
  );
}

/**
 * A change that customers would see needs a review. An offer that is not
 * published changes at once and waits. A published one stays live as it is, and
 * the change waits beside it. A trusted store skips the review.
 */
export async function updateOffer(
  { auth, brand }: Pick<CurrentStore, "auth" | "brand">,
  id: string,
  input: z.output<typeof updateOfferSchema>,
) {
  const brandId = brand.id;
  const { hidden, ...changes } = input;
  return getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Offer" WHERE "id" = ${id} FOR UPDATE`;
    const row = foundOrThrow(
      await tx.offer.findFirst({ where: { id, brandId, deletedAt: null }, select: contentSelect }),
    );
    const save = (data: Prisma.OfferUpdateInput) =>
      tx.offer.update({ where: { id }, data: { hidden, ...data }, select: offerSelect });

    const live = contentOf(row);
    const before = proposedContent(row);
    const after: OfferContent = { ...before, ...changes };
    if (!offerChanges(before, after)) return toStoreOffer(await save({}), tx);

    assertContent(after);
    if (after.imageUrl && after.imageUrl !== live.imageUrl && after.imageUrl !== before.imageUrl) {
      assertOwnImage(after.imageUrl, brandId);
    }
    if (changes.optionGroupIds) await assertOwnGroups(tx, brandId, changes.optionGroupIds);

    const published = row.reviewStatus === "APPROVED";
    if (published && !brand.trusted) {
      return toStoreOffer(await save(pendingData(live, after)), tx);
    }
    const { optionGroupIds, ...fields } = after;
    await replaceOptionGroups(tx, id, optionGroupIds);
    const offer = await save({
      ...fields,
      titleNormalized: normalizeArabic(fields.title),
      reviewStatus: brand.trusted ? "APPROVED" : "PENDING",
      reviewReason: null,
      reviewNote: null,
      ...NO_PENDING_EDIT,
    });
    if (brand.trusted) {
      const action = published ? "offer.edit_trusted" : "offer.publish_trusted";
      await auditTrusted(tx, auth.userId, action, offer);
    }
    return toStoreOffer(offer, tx);
  });
}

/** Kept in the database, because old orders still point at it. */
export async function deleteOffer(brandId: string, id: string): Promise<void> {
  const { count } = await getPrisma().offer.updateMany({
    where: { id, brandId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  foundOrThrow(count === 1 ? true : null);
}
