import { supportUrl } from "@/lib/support";

export const SECTIONS = [
  { href: "#how", label: "كيف بيشتغل" },
  { href: "#install", label: "التثبيت" },
  { href: "#faq", label: "الأسئلة الشائعة" },
  { href: "#stores", label: "للمحلات" },
];

// TODO(phase 6): these pages do not exist yet.
export const LEGAL = [
  { href: "/terms", label: "الشروط والأحكام" },
  { href: "/privacy", label: "سياسة الخصوصية" },
  { href: "/policy", label: "سياسة المشاكل والشكاوى" },
];

// TODO: the real pages and their logos, once the accounts exist.
export const SOCIAL = [
  { href: "#", label: "فيسبوك" },
  { href: "#", label: "إنستغرام" },
  { href: "#", label: "تيليغرام" },
];

const digits = supportUrl?.replace(/\D/g, "");
/** "963944000000" → "+963 944 000 000"; null until the number is set. */
export const supportPhone = digits
  ? `+${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`
  : null;
