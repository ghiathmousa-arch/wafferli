import type { UserRole } from "@wafferli/shared";

const PANELS = [
  { home: "/admin", login: "/admin/login", role: "ADMIN", open: [] },
  // The invite link opens /store/register for somebody who has no account yet.
  { home: "/store", login: "/store/login", role: "STORE_OWNER", open: ["/store/register"] },
] as const;

/**
 * Where to send a visitor of a panel page, or null to let them in. It only
 * decides which page opens: the API checks the role again on every request.
 *
 * `next` is the page they wanted. The login page must accept it only when it
 * starts with its own panel's path, and should try POST /auth/refresh first,
 * because the access cookie lasts 15 minutes and the session 30 days.
 */
export function panelRedirect(
  pathname: string,
  search: string,
  role: UserRole | null,
): string | null {
  const panel = PANELS.find(({ home }) => pathname === home || pathname.startsWith(`${home}/`));
  if (!panel) return null;

  if (pathname === panel.login) return role === panel.role ? panel.home : null;
  if (panel.open.some((path) => path === pathname) || role === panel.role) return null;
  if (role === null) {
    return `${panel.login}?${new URLSearchParams({ next: pathname + search })}`;
  }
  // Signed in with another role: its own panel, or the landing page for customers.
  return PANELS.find((other) => other.role === role)?.home ?? "/";
}
