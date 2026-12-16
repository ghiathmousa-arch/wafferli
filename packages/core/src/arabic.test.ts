import { describe, expect, it } from "vitest";
import { normalizeArabic } from "./arabic";

describe("normalizeArabic", () => {
  it.each([
    ["أإآا", "اااا"],
    ["شاورمة", "شاورمه"],
    ["مشوى", "مشوي"],
    ["لؤلؤ", "لولو"],
    ["بائع", "بايع"],
    ["شَاوِرْمَا", "شاورما"],
    ["مُدَرِّسٌ", "مدرس"],
    ["عـــرض", "عرض"],
    ["  عرض \t  اليوم\n ", "عرض اليوم"],
    ["Burger 2x1", "Burger 2x1"],
    ["", ""],
  ])("%j -> %j", (input, expected) => {
    expect(normalizeArabic(input)).toBe(expected);
  });

  it("treats composed and decomposed hamza the same", () => {
    expect(normalizeArabic("أ")).toBe(normalizeArabic("أ"));
    expect(normalizeArabic("ؤ")).toBe(normalizeArabic("ؤ"));
  });

  it("is idempotent", () => {
    const once = normalizeArabic("أَكْلة  شعبيّة مؤقّتة");
    expect(normalizeArabic(once)).toBe(once);
  });
});
