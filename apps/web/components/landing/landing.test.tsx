// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The release is read when the module loads, so every test loads it again. */
const open = async () => {
  vi.resetModules();
  const { default: LandingPage } = await import("@/app/(landing)/page");
  return render(<LandingPage />).container;
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_APK_URL", "https://example.com/app.apk");
  vi.stubEnv("NEXT_PUBLIC_APK_VERSION", "2.3.4");
  vi.stubEnv("NEXT_PUBLIC_APK_SIZE_MB", "31");
  vi.stubEnv("NEXT_PUBLIC_APK_DATE", "2027-01-05");
  vi.stubEnv("NEXT_PUBLIC_SUPPORT_WHATSAPP", "963944000000");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("landing page", () => {
  it("shows the release from the environment and links to its APK", async () => {
    const page = await open();
    expect(page.textContent).toContain("2.3.4");
    expect(page.textContent).toContain("31 ميغابايت");
    expect(page.textContent).toContain("5 كانون التاني 2027");
    expect(page.querySelectorAll('a[href="https://example.com/app.apk"]')).toHaveLength(2);
  });

  it("leaves out version, size and date until they are set", async () => {
    for (const name of ["VERSION", "SIZE_MB", "DATE"]) vi.stubEnv(`NEXT_PUBLIC_APK_${name}`, "");
    const page = await open();
    expect(page.textContent).not.toMatch(/الإصدار|ميغابايت|آخر تحديث/);
    expect(page.querySelectorAll('a[href="https://example.com/app.apk"]')).toHaveLength(2);

    cleanup();
    vi.stubEnv("NEXT_PUBLIC_APK_VERSION", "2.3.4");
    const partial = await open();
    expect(partial.textContent).toContain("الإصدار 2.3.4");
    expect(partial.textContent).not.toMatch(/ميغابايت|آخر تحديث/);
  });

  it("never shows a file hash or the Google Play question", async () => {
    const page = await open();
    expect(page.textContent).not.toMatch(/SHA|بصمة|Google Play؟/i);
  });

  it("sends stores to WhatsApp, and leaves the links out without a number", async () => {
    await open();
    const contact = screen.getByRole("link", { name: "تواصل معنا" });
    expect(contact.getAttribute("href")).toBe("https://wa.me/963944000000");
    expect(screen.getByText("+963 944 000 000")).toBeTruthy();

    cleanup();
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_WHATSAPP", "");
    await open();
    expect(screen.queryByRole("link", { name: "تواصل معنا" })).toBeNull();
  });
});
