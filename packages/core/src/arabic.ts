// Arabic diacritics (tashkeel), superscript alef, Quranic marks, and tatweel.
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۤۧۨ-ۭـ]/g;

/**
 * Canonical form for search. Apply it both when saving (titleNormalized,
 * nameNormalized) and to the customer's search term.
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(MARKS, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/\s+/g, " ")
    .trim();
}
