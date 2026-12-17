import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./auth";
import { ERRORS, isErrorCode } from "./errors";
import { normalizePhone, phoneSchema } from "./fields";
import { createOrderSchema, storeTransitionSchema } from "./orders";
import { describeReason, REJECT_REASONS, STORE_CANCEL_REASONS } from "./reasons";

describe("phone", () => {
  it.each([
    "0933123456",
    "+963933123456",
    "00963933123456",
    "+963 0933 123 456",
    "0933-123-456",
    "933 123 456",
    "٠٩٣٣١٢٣٤٥٦",
    "۰۹۳۳۱۲۳۴۵۶",
  ])("%s becomes 0933123456", (input) => {
    expect(normalizePhone(input)).toBe("0933123456");
  });

  it.each(["", "833123456", "0111234567", "09331234567", "093312345", "09abcdefgh"])(
    "refuses %j",
    (input) => {
      expect(phoneSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("register and login", () => {
  const valid = { firstName: " ليلى ", phone: "+963944000001", password: "12345678" };

  it("trims and normalizes", () => {
    expect(registerSchema.parse(valid)).toEqual({
      firstName: "ليلى",
      phone: "0944000001",
      password: "12345678",
    });
  });

  it("drops fields the client must not control", () => {
    expect(registerSchema.parse({ ...valid, role: "ADMIN" })).not.toHaveProperty("role");
  });

  it("refuses a 7 character password on register but not on login", () => {
    expect(registerSchema.safeParse({ ...valid, password: "1234567" }).success).toBe(false);
    expect(loginSchema.safeParse({ phone: valid.phone, password: "1234567" }).success).toBe(true);
  });
});

describe("create order", () => {
  const order = {
    branchId: "b1",
    items: [{ offerId: "o1", quantity: 1 }],
    expectedTotal: 400,
  };

  it("needs an address for delivery only", () => {
    expect(createOrderSchema.safeParse({ ...order, fulfillment: "PICKUP" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...order, fulfillment: "DELIVERY" }).success).toBe(false);
    expect(
      createOrderSchema.safeParse({ ...order, fulfillment: "DELIVERY", addressId: "a1" }).success,
    ).toBe(true);
  });

  it.each([0, -1, 1.5, 51])("refuses quantity %s", (quantity) => {
    const input = { ...order, fulfillment: "PICKUP", items: [{ offerId: "o1", quantity }] };
    expect(createOrderSchema.safeParse(input).success).toBe(false);
  });

  it("limits notes to 300 characters", () => {
    const input = { ...order, fulfillment: "PICKUP", notes: "ا".repeat(301) };
    expect(createOrderSchema.safeParse(input).success).toBe(false);
  });
});

describe("store transitions", () => {
  const ok = (input: unknown) => storeTransitionSchema.safeParse(input).success;

  it("needs a reason to reject or cancel", () => {
    expect(ok({ to: "ACCEPTED" })).toBe(true);
    expect(ok({ to: "REJECTED" })).toBe(false);
    expect(ok({ to: "REJECTED", reason: "SOLD_OUT" })).toBe(true);
    expect(ok({ to: "CANCELLED_BY_STORE" })).toBe(false);
    expect(ok({ to: "CANCELLED_BY_STORE", reason: "OUT_OF_STOCK" })).toBe(true);
  });

  it("keeps the two reason lists apart", () => {
    expect(ok({ to: "REJECTED", reason: "CUSTOMER_REQUEST" })).toBe(false);
  });

  it("needs a note for OTHER", () => {
    expect(ok({ to: "REJECTED", reason: "OTHER" })).toBe(false);
    expect(ok({ to: "REJECTED", reason: "OTHER", note: "  " })).toBe(false);
    expect(ok({ to: "REJECTED", reason: "OTHER", note: "انقطعت الكهربا" })).toBe(true);
  });

  it("refuses statuses a store cannot set", () => {
    expect(ok({ to: "CONFIRMED" })).toBe(false);
    expect(ok({ to: "AUTO_CANCELLED" })).toBe(false);
  });
});

describe("reasons", () => {
  it("blames the customer only where Ghiath's list says so", () => {
    const blamed = [...Object.entries(REJECT_REASONS), ...Object.entries(STORE_CANCEL_REASONS)]
      .filter(([, reason]) => reason.responsibility === "CUSTOMER")
      .map(([code]) => code);
    expect(blamed).toEqual(["BAD_CUSTOMER_INFO", "CUSTOMER_REQUEST", "CUSTOMER_UNREACHABLE"]);
  });

  it("puts the note next to the label", () => {
    expect(describeReason(REJECT_REASONS.OTHER, "عطل")).toEqual({
      reason: "غير هيك: عطل",
      responsibility: "NONE",
    });
  });
});

describe("errors", () => {
  it("has an Arabic message and an error status for every code", () => {
    for (const { status, message } of Object.values(ERRORS)) {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(message).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("recognizes only known codes", () => {
    expect(isErrorCode("OFFER_EXPIRED")).toBe(true);
    expect(isErrorCode("toString")).toBe(false);
  });
});
