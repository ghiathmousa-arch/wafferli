import { getPrisma, type Prisma } from "@wafferli/db";
import {
  MAX_ADDRESSES,
  type AddressView,
  type createAddressSchema,
  type NotificationPrefsView,
  type notificationPrefsSchema,
  type ProfileView,
  type StoreCard,
  type updateAddressSchema,
} from "@wafferli/shared";
import type { z } from "zod";
import { foundOrThrow, ownedByCustomer } from "@/server/auth/ownership";
import { toStoreCard } from "@/server/catalog/cards";
import { countOffersByStore } from "@/server/catalog/offer-query";
import { loadStoreContexts } from "@/server/catalog/store-context";
import { visibleBrandWhere } from "@/server/catalog/visibility";
import { ApiError, invalidField } from "@/server/http/api-error";
import { getSetting } from "@/server/settings";

// ── Profile ──

export async function getProfile(userId: string): Promise<ProfileView> {
  const user = await getPrisma().user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      firstName: true,
      phone: true,
      _count: {
        select: { follows: { where: { brand: visibleBrandWhere } }, addresses: true },
      },
    },
  });
  return {
    id: user.id,
    firstName: user.firstName,
    phone: user.phone,
    followCount: user._count.follows,
    addressCount: user._count.addresses,
  };
}

export async function updateProfile(userId: string, firstName: string): Promise<ProfileView> {
  await getPrisma().user.update({ where: { id: userId }, data: { firstName } });
  return getProfile(userId);
}

// ── Addresses ──

const addressSelect = {
  id: true,
  label: true,
  details: true,
  landmark: true,
  contactPhone: true,
  lat: true,
  lng: true,
  area: { select: { id: true, name: true } },
} satisfies Prisma.AddressSelect;

type AddressRow = Prisma.AddressGetPayload<{ select: typeof addressSelect }>;
const toAddressView = ({ area, ...row }: AddressRow): AddressView => ({ ...row, area });

async function assertArea(areaId: string): Promise<void> {
  const area = await getPrisma().area.findFirst({ where: { id: areaId, active: true } });
  if (!area) throw invalidField("areaId", "اختار منطقة من القائمة");
}

export async function listAddresses(userId: string): Promise<AddressView[]> {
  const rows = await getPrisma().address.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: addressSelect,
  });
  return rows.map(toAddressView);
}

export async function createAddress(
  userId: string,
  input: z.output<typeof createAddressSchema>,
): Promise<AddressView> {
  await assertArea(input.areaId);
  return getPrisma().$transaction(async (tx) => {
    // Two requests at once must not pass the limit together.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    if ((await tx.address.count({ where: { userId } })) >= MAX_ADDRESSES) {
      throw new ApiError("TOO_MANY_ADDRESSES", { max: MAX_ADDRESSES });
    }
    return toAddressView(
      await tx.address.create({ data: { ...input, userId }, select: addressSelect }),
    );
  });
}

/** Somebody else's address answers NOT_FOUND, exactly like one that does not exist. */
export async function updateAddress(
  userId: string,
  id: string,
  input: z.output<typeof updateAddressSchema>,
): Promise<AddressView> {
  if (input.areaId !== undefined) await assertArea(input.areaId);
  const { count } = await getPrisma().address.updateMany({
    where: { id, userId },
    data: input,
  });
  if (count === 0) throw new ApiError("NOT_FOUND");
  const row = await getPrisma().address.findFirst({
    where: { id, userId },
    select: addressSelect,
  });
  return toAddressView(foundOrThrow(row));
}

/** Orders keep a copy of the address, so deleting it never changes an old order. */
export async function deleteAddress(userId: string, id: string): Promise<void> {
  const { count } = await getPrisma().address.deleteMany({ where: { id, userId } });
  if (count === 0) throw new ApiError("NOT_FOUND");
}

// ── Notification preferences ──

export async function getNotificationPrefs(userId: string): Promise<NotificationPrefsView> {
  const [row, dailyMarketingLimit] = await Promise.all([
    getPrisma().notificationPref.findUnique({ where: { userId } }),
    getSetting("dailyMarketingNotifications"),
  ]);
  // No row yet means the defaults of the table: everything on.
  return {
    followedStores: row?.followedStores ?? true,
    dailyDeal: row?.dailyDeal ?? true,
    strongOffers: row?.strongOffers ?? true,
    orders: true,
    dailyMarketingLimit,
  };
}

export async function updateNotificationPrefs(
  userId: string,
  input: z.output<typeof notificationPrefsSchema>,
): Promise<NotificationPrefsView> {
  await getPrisma().notificationPref.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
  });
  return getNotificationPrefs(userId);
}

// ── Follows ──

/** Following twice is the same as once. Only stores a customer can see may be followed. */
export async function follow(userId: string, brandId: string): Promise<void> {
  const prisma = getPrisma();
  foundOrThrow(
    await prisma.brand.findFirst({
      where: { id: brandId, ...visibleBrandWhere },
      select: { id: true },
    }),
  );
  await prisma.follow.upsert({
    where: { customerId_brandId: { customerId: userId, brandId } },
    update: {},
    create: { customerId: userId, brandId },
  });
}

export async function unfollow(userId: string, brandId: string): Promise<void> {
  await getPrisma().follow.deleteMany({ where: { ...ownedByCustomer({ userId }), brandId } });
}

/** "المحلات يلي بتتابعها", most recently followed first. */
export async function listFollowedStores(userId: string, now: Date): Promise<StoreCard[]> {
  const rows = await getPrisma().follow.findMany({
    where: { customerId: userId, brand: visibleBrandWhere },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
    select: { brandId: true },
  });
  const ids = rows.map((row) => row.brandId);
  const [contexts, counts] = await Promise.all([
    loadStoreContexts(ids, now),
    countOffersByStore(ids, now),
  ]);
  return ids.flatMap((id) => {
    const store = contexts.get(id);
    return store ? [toStoreCard(store, counts.get(id) ?? 0, true)] : [];
  });
}
