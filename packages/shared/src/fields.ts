import { z } from "zod";

/** Eastern Arabic and Persian digits to ASCII; Arabic keyboards produce them. */
export function toAsciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** One canonical form, "09XXXXXXXX", so a number cannot register twice. */
export function normalizePhone(input: string): string {
  return toAsciiDigits(input)
    .replace(/[\s\-().\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/^(?:\+|00)963(?:0)?/, "0");
}

export const phoneSchema = z
  .string()
  .max(40)
  .transform(normalizePhone)
  .pipe(z.string().regex(/^09\d{8}$/, "رقم الموبايل لازم يكون متل 09xxxxxxxx"));

/** The upper limit stops huge inputs from tying up the password hash. */
export const passwordSchema = z
  .string()
  .min(8, "كلمة السر لازم تكون 8 أحرف على الأقل")
  .max(128, "كلمة السر طويلة كتير");

export const firstNameSchema = z.string().trim().min(2, "اكتب اسمك").max(40, "الاسم طويل كتير");

export const idSchema = z.string().min(1).max(64);

/** One line of text: trimmed, with line breaks and repeated spaces collapsed. */
export const lineSchema = (min: number, max: number, missing = "في خانة فاضية") =>
  z
    .string(missing)
    .max(max * 4)
    .transform((text) => text.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(min, missing).max(max, `النص أطول من ${max} حرف`));

/** Order notes and reason notes. */
export const noteSchema = z.string().trim().max(300, "النص أطول من 300 حرف");
