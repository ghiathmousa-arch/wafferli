import { formatDate, inDamascus } from "@/lib/format";

/**
 * The published Android app, as the landing page shows it. Every value is public.
 * TODO(phase 6): read these from the admin settings instead of the environment.
 * The fallbacks are placeholders until the first signed APK is published.
 */
const date = process.env.NEXT_PUBLIC_APK_DATE || "2026-12-16";

export const appRelease = {
  version: process.env.NEXT_PUBLIC_APK_VERSION || "1.0.0",
  sizeMb: process.env.NEXT_PUBLIC_APK_SIZE_MB || "24",
  /** "16 كانون الأول 2026"; a date that cannot be read fails the build. */
  updatedAt: `${formatDate(date)} ${inDamascus(date).year}`,
  /** Absolute, because the QR code carries it to another device. */
  apkUrl: process.env.NEXT_PUBLIC_APK_URL || "https://wafferli.example/wafferli.apk",
};
