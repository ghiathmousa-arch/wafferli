export const PANELS = {
  store: {
    home: "/store",
    login: "/store/login",
    password: "/store/change-password",
    role: "STORE_OWNER",
  },
  admin: {
    home: "/admin",
    login: "/admin/login",
    password: "/admin/change-password",
    role: "ADMIN",
  },
} as const;
export type PanelName = keyof typeof PANELS;

/**
 * Where to go after signing in. `next` comes from the address bar, so only a page
 * of the same panel is accepted; anything else opens the panel's home.
 */
export function safeNext(next: string | null | undefined, panel: PanelName): string {
  const { home, login } = PANELS[panel];
  if (!next || !next.startsWith("/")) return home;
  let url: URL;
  try {
    // Resolves "/store/../admin" and "//evil.example" the way the browser would.
    url = new URL(next, "http://panel.invalid");
  } catch {
    return home;
  }
  const { pathname, search } = url;
  const inside = pathname === home || pathname.startsWith(`${home}/`);
  if (url.host !== "panel.invalid" || !inside || pathname === login) return home;
  return pathname + search;
}
