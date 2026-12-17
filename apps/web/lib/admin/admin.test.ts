import { describe, expect, it } from "vitest";
import { formatUntil, summarizeDelivery, summarizeHours } from "./labels";
import { reviewRows } from "./offer-diff";
import type { ReviewOffer } from "./queries";

const size = {
  id: "g1",
  name: "الحجم",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  values: [
    { id: "v1", name: "وسط", extraPrice: 0 },
    { id: "v2", name: "كبير", extraPrice: 50 },
  ],
};
const live = {
  id: "o1",
  title: "بيتزا خضار",
  description: null,
  imageUrl: null,
  kind: "DISCOUNT",
  priceBefore: 320,
  priceAfter: 260,
  currency: "SYP",
  startsAt: "2026-12-10T09:00:00.000Z",
  endsAt: "2026-12-18T20:59:00.000Z",
  hidden: false,
  createdAt: "2026-12-10T09:00:00.000Z",
  updatedAt: "2026-12-10T09:00:00.000Z",
  optionGroups: [size],
} as const;
const base = {
  ...live,
  brand: {
    id: "b1",
    name: "بيتزا الشام",
    status: "ACTIVE",
    trusted: false,
    area: "المزة",
    category: { name: "مطاعم" },
  },
  waitingSince: "2026-12-15T09:00:00.000Z",
  current: null,
} as unknown as ReviewOffer;

const row = (offer: ReviewOffer, label: string) =>
  reviewRows(offer).find((line) => line.label === label);

describe("reviewRows", () => {
  it("shows a new offer without any comparison", () => {
    expect(reviewRows(base).filter(({ was }) => was !== undefined)).toEqual([]);
    expect(row(base, "مجموعات الخيارات")?.now).toBe("الحجم (إجباري، وحدة): وسط · كبير +50 ل.س");
    expect(row(base, "التصنيف")?.now).toBe("مطاعم");
  });

  it("compares an edit with what customers see", () => {
    const edit = {
      ...base,
      priceAfter: 240,
      optionGroups: [
        { ...size, values: [size.values[0], { id: "v3", name: "كبير", extraPrice: 60 }] },
      ],
      current: live,
    } as unknown as ReviewOffer;
    const changed = reviewRows(edit).filter(({ was }) => was !== undefined);
    expect(changed).toEqual([
      { label: "السعر بعد", now: "240 ل.س", was: "260 ل.س" },
      { label: "الخصم", now: "25%", was: "18%" },
      { label: "مجموعات الخيارات", now: "الحجم: كبير +60 ل.س", was: "الحجم: كبير +50 ل.س" },
    ]);
    expect(row(edit, "الصورة")?.now).toBe("ما تغيّرت");
  });

  it("handles an offer that becomes a fixed price", () => {
    const edit = {
      ...base,
      kind: "FIXED",
      priceBefore: null,
      current: live,
    } as unknown as ReviewOffer;
    expect(row(edit, "الخصم")).toEqual({ label: "الخصم", now: "ما في", was: "18%" });
  });
});

describe("labels", () => {
  const day = (weekday: number, change = {}) => ({
    weekday,
    opensAt: "11:00",
    closesAt: "21:00",
    isClosed: false,
    ...change,
  });
  it("says the usual hours once, then the exceptions", () => {
    const week = [0, 1, 2, 3, 4, 6].map((weekday) => day(weekday));
    expect(summarizeHours([...week, day(5, { isClosed: true })])).toBe(
      "كل يوم 11:00 ص – 9:00 م، الجمعة مسكّر",
    );
  });
  it("words the delivery and the time left", () => {
    const zones = [{ fee: 20, area: { name: "المزة" } }];
    expect(summarizeDelivery({ deliveryMode: "ZONES", flatDeliveryFee: 0, zones })).toBe(
      "مناطق محددة: المزة 20",
    );
    const now = Date.parse("2026-12-17T00:00:00Z");
    expect(formatUntil("2026-12-18T22:30:00Z", now)).toBe("بعد 46 ساعة");
    expect(formatUntil("2026-12-24T00:00:00Z", now)).toBe("بعد أسبوع");
  });
});
