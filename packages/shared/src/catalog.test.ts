import { describe, expect, it } from "vitest";
import { offerListQuerySchema, searchQuerySchema, storeListQuerySchema } from "./catalog";
import {
  createAddressSchema,
  notificationPrefsSchema,
  telemetryEventsSchema,
  updateAddressSchema,
} from "./customer";
import { sizedImageUrl } from "./images";

describe("sizedImageUrl", () => {
  it("asks Cloudinary for a small WebP-friendly copy", () => {
    expect(
      sizedImageUrl("https://res.cloudinary.com/demo/image/upload/v1/wafferli/stores/b/x.jpg", 400),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_400/v1/wafferli/stores/b/x.jpg",
    );
  });

  it("leaves other addresses and empty values alone", () => {
    expect(sizedImageUrl("https://example.com/a.jpg", 400)).toBe("https://example.com/a.jpg");
    expect(sizedImageUrl("https://res.cloudinary.com/demo/video/upload/a.mp4", 400)).toBe(
      "https://res.cloudinary.com/demo/video/upload/a.mp4",
    );
    expect(sizedImageUrl(null, 400)).toBeNull();
    expect(sizedImageUrl("", 400)).toBeNull();
  });
});

describe("catalog queries", () => {
  it("reads the search filters from the query string", () => {
    expect(
      searchQuerySchema.parse({
        q: "  وجبة ",
        minDiscount: "40",
        delivery: "true",
        maxPrice: "1500",
      }),
    ).toEqual({
      q: "وجبة",
      type: "offers",
      sort: "relevance",
      minDiscount: 40,
      delivery: true,
      maxPrice: 1500,
      limit: 20,
    });
  });

  it.each([{ q: "" }, { q: "   " }, { q: "x", minDiscount: "30" }, { q: "x", delivery: "yes" }])(
    "refuses %j",
    (query) => {
      expect(searchQuerySchema.safeParse(query).success).toBe(false);
    },
  );

  it("defaults the offer list to all sections", () => {
    expect(offerListQuerySchema.parse({})).toEqual({ section: "all", limit: 20 });
    expect(storeListQuerySchema.parse({ openNow: "1" })).toEqual({ openNow: true, limit: 20 });
  });
});

describe("addresses", () => {
  const valid = { areaId: "a1", details: "  شارع الفردوس،  بناء 12 " };

  it("fills the optional fields with null", () => {
    expect(createAddressSchema.parse({ ...valid, contactPhone: "944 123 456" })).toEqual({
      areaId: "a1",
      details: "شارع الفردوس، بناء 12",
      label: null,
      landmark: null,
      contactPhone: "0944123456",
      lat: null,
      lng: null,
    });
  });

  it("refuses short details and bad phones", () => {
    expect(createAddressSchema.safeParse({ ...valid, details: "abc" }).success).toBe(false);
    expect(createAddressSchema.safeParse({ ...valid, contactPhone: "123" }).success).toBe(false);
  });

  it("an update changes only what it names, and must name something", () => {
    expect(updateAddressSchema.parse({ landmark: null })).toEqual({ landmark: null });
    expect(updateAddressSchema.safeParse({}).success).toBe(false);
  });
});

describe("notification preferences and telemetry", () => {
  it("accepts any of the three switches, not the order ones", () => {
    expect(notificationPrefsSchema.parse({ dailyDeal: false })).toEqual({ dailyDeal: false });
    expect(notificationPrefsSchema.safeParse({}).success).toBe(false);
    expect(notificationPrefsSchema.parse({ orders: false, dailyDeal: true })).toEqual({
      dailyDeal: true,
    });
  });

  it("takes small batches of views and clicks", () => {
    const event = { type: "VIEW", offerId: "o1" };
    expect(telemetryEventsSchema.safeParse({ events: [event] }).success).toBe(true);
    expect(telemetryEventsSchema.safeParse({ events: [] }).success).toBe(false);
    expect(
      telemetryEventsSchema.safeParse({ events: Array.from({ length: 101 }, () => event) }).success,
    ).toBe(false);
    expect(
      telemetryEventsSchema.safeParse({ events: [{ type: "ORDER", offerId: "o1" }] }).success,
    ).toBe(false);
  });
});
