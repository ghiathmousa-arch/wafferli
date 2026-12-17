import { formatDate, inDamascus } from "@/lib/format";

/**
 * The published Android app, as the landing page shows it. Every value is public.
 * TODO(phase 6): read these from the admin settings instead of the environment.
 * Version, size and date are null until they are set, and the page leaves them
 * out instead of showing made-up values. The link falls back to a placeholder
 * until the first signed APK is published.
 */
// Written out in full: Next.js only inlines NEXT_PUBLIC_ variables named this way.
const set = (value: string | undefined): string | null => value?.trim() || null;
const date = set(process.env.NEXT_PUBLIC_APK_DATE);

export const appRelease = {
  version: set(process.env.NEXT_PUBLIC_APK_VERSION),
  sizeMb: set(process.env.NEXT_PUBLIC_APK_SIZE_MB),
  /** "16 كانون الأول 2026"; a date that cannot be read fails the build. */
  updatedAt: date ? `${formatDate(date)} ${inDamascus(date).year}` : null,
  /** Absolute, because the QR code carries it to another device. */
  apkUrl: set(process.env.NEXT_PUBLIC_APK_URL) ?? "https://wafferli.example/wafferli.apk",
};
