/** Widths the API asks Cloudinary for, so a weak network never downloads the 1600px original. */
export const IMAGE_WIDTHS = {
  card: 400,
  details: 800,
  logo: 160,
} as const;

const UPLOAD = "/image/upload/";

/**
 * The same Cloudinary image at `width` pixels, in the best format and quality
 * for the device (WebP on Android). Other addresses come back unchanged.
 */
export function sizedImageUrl(url: string | null, width: number): string | null {
  if (!url) return null;
  if (!url.startsWith("https://res.cloudinary.com/")) return url;
  const at = url.indexOf(UPLOAD);
  if (at < 0) return url;
  const head = url.slice(0, at + UPLOAD.length);
  return `${head}f_auto,q_auto,c_limit,w_${width}/${url.slice(head.length)}`;
}
