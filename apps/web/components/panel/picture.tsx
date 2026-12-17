import { cn } from "cn";
import { Icon } from "./icon";

/**
 * Pictures of stores and offers. They come already small from Cloudinary, so
 * Next's image optimizer, which is paid per picture on Vercel, is not used.
 */
export function Picture({
  src,
  alt = "",
  className,
}: {
  src: string | null;
  alt?: string;
  className?: string;
}) {
  if (!src) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center bg-brand-50 text-line-strong",
          className,
        )}
      >
        <Icon name="image" size={22} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- see above
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={cn("block shrink-0 bg-brand-50 object-cover", className)}
    />
  );
}

/** The store's logo, or the first letter of its name. Set the size with a class. */
export function LogoCircle({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl: string | null;
  className?: string;
}) {
  if (logoUrl) return <Picture src={logoUrl} className={cn("rounded-full", className)} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-accent-100 font-extrabold text-accent-ink",
        className,
      )}
    >
      {name.trim().charAt(0)}
    </span>
  );
}
