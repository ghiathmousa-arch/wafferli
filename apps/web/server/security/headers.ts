// Used by next.config.ts and proxy.ts, so it must stay free of server imports.

const CLOUDINARY_IMAGES = "https://res.cloudinary.com";
const CLOUDINARY_UPLOADS = "https://api.cloudinary.com";

const isDev = process.env.NODE_ENV === "development";

/**
 * The panels pass a fresh nonce per request, which blocks every script that the
 * server did not send. Static pages are built once and cannot carry a nonce, so
 * they allow inline scripts; they show no user's data.
 *
 * Inline styles stay allowed: React style attributes and shadcn/ui need them.
 */
export function contentSecurityPolicy(nonce?: string): string {
  const scripts = nonce
    ? ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'"]
    : ["'self'", "'unsafe-inline'"];
  // React's development build uses eval, and hot reloading uses a web socket.
  if (isDev) scripts.push("'unsafe-eval'");
  return [
    "default-src 'self'",
    `script-src ${scripts.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${CLOUDINARY_IMAGES}`,
    "font-src 'self'",
    `connect-src 'self' ${CLOUDINARY_UPLOADS}${isDev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** JSON only: nothing in an answer may ever run or be framed. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'";

/** Sent with every response. */
export const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];
