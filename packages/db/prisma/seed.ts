// Development data. Safe to run again: every row has a fixed id and is upserted.
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { normalizeArabic } from "@wafferli/core";
import { SETTINGS } from "@wafferli/shared";
import { createPrismaClient } from "../src/create-client";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DIRECT_URL is not set. See .env.example.");
if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") {
  throw new Error("The seed contains test accounts and must never run in production.");
}

const prisma = createPrismaClient(url);

const CATEGORY_ICONS = {
  مطاعم: "bag",
  حلويات: "star",
  "قهوة ومشروبات": "heart",
  سوبرماركت: "store",
  ألبسة: "tag",
  إلكترونيات: "image",
  "تجميل وعناية": "file",
  خدمات: "cog",
};
const CATEGORIES = Object.keys(CATEGORY_ICONS);

const AREAS = [
  "المزة",
  "أبو رمانة",
  "المالكي",
  "الشعلان",
  "المهاجرين",
  "ركن الدين",
  "الميدان",
  "باب توما",
  "القصاع",
  "التجارة",
  "كفرسوسة",
  "البرامكة",
  "الصالحية",
  "المزرعة",
  "دمر",
  "مشروع دمر",
  "برزة",
  "القدم",
];

/** Public samples of Cloudinary's own demo account, so the seed needs no keys. */
const sampleImage = (file: string) => `https://res.cloudinary.com/demo/image/upload/${file}`;
const IMAGES = {
  pizza: sampleImage("pizza.jpg"),
  meal: sampleImage("samples/food/pot-mussels.jpg"),
  grill: sampleImage("samples/food/fish-vegetables.jpg"),
  sweets: sampleImage("samples/food/dessert.jpg"),
};

const categoryId = (name: string) => `seed-category-${CATEGORIES.indexOf(name) + 1}`;
const areaId = (name: string) => `seed-area-${AREAS.indexOf(name) + 1}`;

interface SeedOffer {
  title: string;
  description: string;
  image: string;
  priceBefore?: number;
  priceAfter: number;
  days: number | null;
  groups?: number[];
}

interface SeedStore {
  key: string;
  ownerPhone: string;
  ownerName: string;
  name: string;
  category: string;
  area: string;
  address: string;
  opensAt: string;
  closesAt: string;
  /** Empty = delivers to all of Damascus for the flat fee. */
  zones: Record<string, number>;
  flatFee: number;
  minOrder: number;
  groups: {
    name: string;
    required: boolean;
    min: number;
    max: number;
    values: [string, number][];
  }[];
  offers: SeedOffer[];
}

const STORES: SeedStore[] = [
  {
    key: "sham",
    ownerPhone: "0933000001",
    ownerName: "سامر",
    name: "مطعم الشام",
    category: "مطاعم",
    area: "المزة",
    address: "المزة، أوتوستراد المزة، جنب الحديقة",
    opensAt: "11:00",
    closesAt: "02:00", // past midnight on purpose
    zones: { المزة: 50, كفرسوسة: 75, البرامكة: 75, المالكي: 100 },
    flatFee: 0,
    minOrder: 200,
    groups: [
      {
        name: "الحجم",
        required: true,
        min: 1,
        max: 1,
        values: [
          ["وسط", 0],
          ["كبير", 150],
        ],
      },
      {
        name: "إضافات",
        required: false,
        min: 0,
        max: 3,
        values: [
          ["جبنة زيادة", 50],
          ["بطاطا", 75],
          ["مخلل", 0],
        ],
      },
    ],
    offers: [
      {
        title: "بيتزا مارغريتا",
        description: "عجينة طازة وجبنة موزاريلا.",
        image: IMAGES.pizza,
        priceBefore: 550,
        priceAfter: 400,
        days: 7,
        groups: [0, 1],
      },
      {
        title: "وجبة شاورما دجاج",
        description: "سندويشة عربي مع بطاطا ومخلل.",
        image: IMAGES.meal,
        priceBefore: 450,
        priceAfter: 350,
        days: 3,
        groups: [1],
      },
      {
        title: "فروج مشوي كامل",
        description: "مع بطاطا وكبيس وتوم.",
        image: IMAGES.grill,
        priceBefore: 1500,
        priceAfter: 1250,
        days: 5,
      },
      {
        title: "وجبة عائلية",
        description: "فروجين ومقبلات لأربع أشخاص.",
        image: IMAGES.meal,
        priceAfter: 2800,
        days: null,
      },
      {
        title: "كبة مشوية",
        description: "4 قطع.",
        image: IMAGES.grill,
        priceBefore: 600,
        priceAfter: 480,
        days: 1,
      },
    ],
  },
  {
    key: "yasmin",
    ownerPhone: "0933000002",
    ownerName: "رنا",
    name: "حلويات الياسمين",
    category: "حلويات",
    area: "الميدان",
    address: "الميدان، الجزماتية",
    opensAt: "09:00",
    closesAt: "23:00",
    zones: {},
    flatFee: 100,
    minOrder: 0,
    groups: [
      {
        name: "الوزن",
        required: true,
        min: 1,
        max: 1,
        values: [
          ["نص كيلو", 0],
          ["كيلو", 450],
        ],
      },
    ],
    offers: [
      {
        title: "بقلاوة مشكلة",
        description: "بالفستق الحلبي.",
        image: IMAGES.sweets,
        priceBefore: 600,
        priceAfter: 500,
        days: 10,
        groups: [0],
      },
      {
        title: "كنافة نابلسية",
        description: "صحن لشخصين.",
        image: IMAGES.sweets,
        priceBefore: 300,
        priceAfter: 220,
        days: 2,
      },
      {
        title: "معمول بالتمر",
        description: "علبة 12 قطعة.",
        image: IMAGES.sweets,
        priceAfter: 350,
        days: null,
      },
      {
        title: "حلاوة الجبن",
        description: "مع قشطة وقطر.",
        image: IMAGES.sweets,
        priceBefore: 400,
        priceAfter: 320,
        days: 4,
        groups: [0],
      },
      {
        title: "كاتو شوكولا",
        description: "قالب لثمن أشخاص.",
        image: IMAGES.sweets,
        priceBefore: 1200,
        priceAfter: 950,
        days: 6,
      },
    ],
  },
];

const CUSTOMERS: [string, string, string][] = [
  ["0944000001", "ليلى", "المزة"],
  ["0944000002", "عمر", "الميدان"],
  ["0944000003", "هبة", "باب توما"],
];

/** With lc_ctype "C", pg_trgm silently ignores Arabic letters and search finds nothing. */
async function checkArabicSearch() {
  const [row] = await prisma.$queryRaw<
    { trigrams: string[] }[]
  >`SELECT show_trgm(${"شاورما"}) AS trigrams`;
  if (!row?.trigrams.length) {
    console.warn("WARNING: this database cannot search Arabic. Create it with a UTF-8 LC_CTYPE.");
  }
}

async function main() {
  // Random unless given, so no known password ever lands on a shared database.
  const password = process.env.SEED_PASSWORD ?? randomBytes(9).toString("base64url");
  const passwordHash = await hash(password);

  await prisma.$transaction(
    async (tx) => {
      for (const [i, [name, icon]] of Object.entries(CATEGORY_ICONS).entries()) {
        const id = categoryId(name);
        await tx.category.upsert({
          where: { id },
          update: { name, icon, sortOrder: i },
          create: { id, name, icon, sortOrder: i },
        });
      }
      for (const [i, name] of AREAS.entries()) {
        const id = areaId(name);
        await tx.area.upsert({
          where: { id },
          update: { name, sortOrder: i },
          create: { id, name, sortOrder: i },
        });
      }
      for (const [key, setting] of Object.entries(SETTINGS)) {
        // Never overwrite a value an admin has changed.
        await tx.setting.upsert({
          where: { key },
          update: {},
          create: { key, value: setting.default },
        });
      }

      await tx.user.upsert({
        where: { id: "seed-admin" },
        update: { passwordHash },
        create: {
          id: "seed-admin",
          phone: "0911000001",
          firstName: "غياث",
          role: "ADMIN",
          passwordHash,
          adminProfile: { create: { adminRole: "OWNER" } },
        },
      });

      for (const store of STORES) {
        const ownerId = `seed-owner-${store.key}`;
        const brandId = `seed-brand-${store.key}`;
        const branchId = `seed-branch-${store.key}`;
        await tx.user.upsert({
          where: { id: ownerId },
          update: { passwordHash },
          create: {
            id: ownerId,
            phone: store.ownerPhone,
            firstName: store.ownerName,
            role: "STORE_OWNER",
            passwordHash,
          },
        });
        const brand = {
          name: store.name,
          nameNormalized: normalizeArabic(store.name),
          categoryId: categoryId(store.category),
          status: "ACTIVE" as const,
        };
        await tx.brand.upsert({
          where: { id: brandId },
          update: brand,
          create: { id: brandId, ...brand, members: { create: { userId: ownerId } } },
        });
        const branch = {
          address: store.address,
          areaId: areaId(store.area),
          phone: store.ownerPhone,
          deliveryMode:
            Object.keys(store.zones).length > 0 ? ("ZONES" as const) : ("ALL_DAMASCUS" as const),
          flatDeliveryFee: store.flatFee,
          minOrder: store.minOrder,
        };
        await tx.branch.upsert({
          where: { id: branchId },
          update: branch,
          create: { id: branchId, brandId, ...branch },
        });
        for (let weekday = 0; weekday < 7; weekday++) {
          const id = `${branchId}-day-${weekday}`;
          const hours = { opensAt: store.opensAt, closesAt: store.closesAt };
          await tx.branchHours.upsert({
            where: { id },
            update: hours,
            create: { id, branchId, weekday, ...hours },
          });
        }
        for (const [area, fee] of Object.entries(store.zones)) {
          const key = { branchId, areaId: areaId(area) };
          await tx.branchDeliveryZone.upsert({
            where: { branchId_areaId: key },
            update: { fee },
            create: { ...key, fee },
          });
        }
        for (const [g, group] of store.groups.entries()) {
          const id = `seed-group-${store.key}-${g + 1}`;
          const data = {
            name: group.name,
            required: group.required,
            minSelect: group.min,
            maxSelect: group.max,
          };
          await tx.optionGroup.upsert({
            where: { id },
            update: data,
            create: { id, brandId, ...data },
          });
          for (const [v, [name, extraPrice]] of group.values.entries()) {
            const valueId = `${id}-value-${v + 1}`;
            const value = { name, extraPrice, sortOrder: v };
            await tx.optionValue.upsert({
              where: { id: valueId },
              update: value,
              create: { id: valueId, groupId: id, ...value },
            });
          }
        }
        for (const [o, offer] of store.offers.entries()) {
          const id = `seed-offer-${store.key}-${o + 1}`;
          const data = {
            title: offer.title,
            titleNormalized: normalizeArabic(offer.title),
            description: offer.description,
            imageUrl: offer.image,
            kind: offer.priceBefore ? ("DISCOUNT" as const) : ("FIXED" as const),
            priceBefore: offer.priceBefore ?? null,
            priceAfter: offer.priceAfter,
            endsAt: offer.days === null ? null : new Date(Date.now() + offer.days * 86_400_000),
            reviewStatus: "APPROVED" as const,
          };
          await tx.offer.upsert({
            where: { id },
            update: data,
            create: { id, brandId, ...data },
          });
          for (const [sortOrder, g] of (offer.groups ?? []).entries()) {
            const key = { offerId: id, groupId: `seed-group-${store.key}-${g + 1}` };
            await tx.offerOptionGroup.upsert({
              where: { offerId_groupId: key },
              update: { sortOrder },
              create: { ...key, sortOrder },
            });
          }
        }
      }

      for (const [i, [phone, firstName, area]] of CUSTOMERS.entries()) {
        const id = `seed-customer-${i + 1}`;
        await tx.user.upsert({
          where: { id },
          update: { passwordHash },
          create: {
            id,
            phone,
            firstName,
            passwordHash,
            notificationPref: { create: {} },
            addresses: {
              create: { areaId: areaId(area), details: "بناء 5، طابق 2", landmark: "جنب الفرن" },
            },
          },
        });
      }
    },
    { timeout: 120_000 },
  );

  await checkArabicSearch();
  console.log(`Seed done. Admin 0911000001, stores 0933000001-2, customers 0944000001-3.`);
  console.log(
    process.env.SEED_PASSWORD ? "Password: SEED_PASSWORD" : `Password for all: ${password}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
