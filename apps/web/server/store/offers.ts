import {
  checkOfferContent,
  normalizeArabic,
  offerNeedsReview,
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
import { foundOrThrow } from "@/server/auth/ownership";
import { invalidField } from "@/server/http/api-error";
import { keysetPage } from "@/server/http/paging";
import { assertOwnImage } from "@/server/uploads/cloudinary";
import { groupSelect } from "./option-groups";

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
  createdAt: true,
  updatedAt: true,
  optionGroups: { orderBy: { sortOrder: "asc" }, select: { group: { select: groupSelect } } },
} satisfies Prisma.OfferSelect;
type OfferRow = Prisma.OfferGetPayload<{ select: typeof offerSelect }>;

const toStoreOffer = ({ optionGroups, ...offer }: OfferRow) => ({
  ...offer,
  state: offerState(offer, new Date()),
  optionGroups: optionGroups.map(({ group }) => group),
});

const MESSAGES: Record<OfferRule, string> = {
  PRICE_TOO_LOW: "اكتب السعر",
  PRICE_BEFORE_REQUIRED: "اكتب السعر قبل الخصم",
  PRICE_BEFORE_NOT_ALLOWED: "السعر الثابت ما إلو سعر قبل الخصم",
  NOT_A_DISCOUNT: "السعر قبل الخصم لازم يكون أكبر من السعر بعده",
  ENDS_BEFORE_START: "العرض لازم يخلص بعد ما يبلّش",
  ALREADY_ENDED: "وقت نهاية العرض مرق",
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

const groupRows = (ids: readonly string[]) =>
  ids.map((groupId, sortOrder) => ({ groupId, sortOrder }));

/** New offers always wait for an admin. A store may prepare offers before it is approved itself. */
export async function createOffer(brandId: string, input: z.output<typeof createOfferSchema>) {
  const { optionGroupIds, hidden, startsAt = new Date(), ...fields } = input;
  assertContent({ ...fields, startsAt, optionGroupIds });
  if (fields.imageUrl) assertOwnImage(fields.imageUrl, brandId);
  const offer = await getPrisma().$transaction(async (tx) => {
    await assertOwnGroups(tx, brandId, optionGroupIds);
    return tx.offer.create({
      data: {
        brandId,
        ...fields,
        startsAt,
        hidden,
        titleNormalized: normalizeArabic(fields.title),
        optionGroups: { create: groupRows(optionGroupIds) },
      },
      select: offerSelect,
    });
  });
  return toStoreOffer(offer);
}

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
  return { offers: items.map(toStoreOffer), meta };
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

/** A change that customers would see sends the offer back to review, and off the app until then. */
export async function updateOffer(
  brandId: string,
  id: string,
  input: z.output<typeof updateOfferSchema>,
) {
  const { hidden, ...changes } = input;
  const offer = await getPrisma().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Offer" WHERE "id" = ${id} FOR UPDATE`;
    const row = foundOrThrow(
      await tx.offer.findFirst({ where: { id, brandId, deletedAt: null }, select: offerSelect }),
    );
    const before: OfferContent = {
      title: row.title,
      description: row.description,
      imageUrl: row.imageUrl,
      kind: row.kind,
      priceBefore: row.priceBefore,
      priceAfter: row.priceAfter,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      optionGroupIds: row.optionGroups.map(({ group }) => group.id),
    };
    const after: OfferContent = { ...before, ...changes };
    if (!offerNeedsReview(before, after)) {
      return tx.offer.update({ where: { id }, data: { hidden }, select: offerSelect });
    }

    assertContent(after);
    if (after.imageUrl && after.imageUrl !== before.imageUrl) {
      assertOwnImage(after.imageUrl, brandId);
    }
    const { optionGroupIds, ...fields } = after;
    if (changes.optionGroupIds) {
      await assertOwnGroups(tx, brandId, optionGroupIds);
      await tx.offerOptionGroup.deleteMany({ where: { offerId: id } });
      await tx.offerOptionGroup.createMany({
        data: groupRows(optionGroupIds).map((group) => ({ offerId: id, ...group })),
      });
    }
    return tx.offer.update({
      where: { id },
      data: {
        ...fields,
        hidden,
        titleNormalized: normalizeArabic(fields.title),
        reviewStatus: "PENDING",
        reviewReason: null,
        reviewNote: null,
      },
      select: offerSelect,
    });
  });
  return toStoreOffer(offer);
}

/** Kept in the database, because old orders still point at it. */
export async function deleteOffer(brandId: string, id: string): Promise<void> {
  const { count } = await getPrisma().offer.updateMany({
    where: { id, brandId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  foundOrThrow(count === 1 ? true : null);
}
