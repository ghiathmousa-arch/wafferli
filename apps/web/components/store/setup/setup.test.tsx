// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PanelProviders } from "@/components/panel/providers";
import type { StoreSettings } from "@/lib/store/queries";
import { InviteGate } from "../register/invite-gate";
import { DeliveryStep } from "./delivery-step";
import { HoursStep, nightHint, startingDays } from "./hours-step";
import { PolicyStep } from "./policy-step";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
}));

type Answer = { status?: number; data?: unknown; code?: string; details?: unknown };
const sent: { path: string; method: string; body: unknown }[] = [];
let answers: Record<string, Answer> = {};

const draft: StoreSettings = {
  id: "b1",
  name: "برغر هاوس",
  logoUrl: null,
  category: { id: "c1", name: "مطاعم" },
  status: "PENDING",
  submittedAt: null,
  reviewNote: null,
  canEditIdentity: true,
  policyText: null,
  acceptedPayments: ["CASH"],
  address: "المزة، الشارع العام",
  area: { id: "a1", name: "المزة" },
  phone: "0944555210",
  minOrder: 0,
  deliveryMode: "PICKUP_ONLY",
  flatDeliveryFee: 0,
  deliveryPaused: false,
  currency: "SYP",
  openState: "STORE_INACTIVE",
  hours: [],
  zones: [],
  missingSteps: ["HOURS", "POLICY"],
};
const areas = ["المزة", "المالكي"].map((name, i) => ({
  id: `a${i + 1}`,
  name,
  sortOrder: i,
  active: true,
}));

beforeEach(() => {
  sent.length = 0;
  push.mockReset();
  localStorage.clear();
  answers = {
    "/public/areas": { data: areas },
    "/public/categories": { data: [{ id: "c1", name: "مطاعم", sortOrder: 0, active: true }] },
  };
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    const path = url.replace("/api/v1", "");
    const method = init.method ?? "GET";
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    if (method !== "GET") sent.push({ path, method, body });
    const { status = 200, data = draft, code, details } = answers[path] ?? {};
    return Promise.resolve(
      new Response(JSON.stringify(code ? { error: { code, details } } : { data }), { status }),
    );
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (page: React.ReactNode) =>
  render(<PanelProviders panel="store">{page}</PanelProviders>);
const next = () => userEvent.click(screen.getByRole("button", { name: /التالي/ }));

describe("hours", () => {
  it("starts from Saturday and keeps what was saved", () => {
    const saved = { weekday: 6, opensAt: "11:00", closesAt: "02:00", isClosed: false };
    const days = startingDays([saved]);
    expect(days.map(({ weekday }) => weekday)).toEqual([6, 0, 1, 2, 3, 4, 5]);
    expect(days[0]).toEqual(saved);
    expect(days[6]?.isClosed).toBe(true);
  });

  it("names the day a shift ends on after midnight", () => {
    const day = { weekday: 6, opensAt: "11:00", closesAt: "02:00", isClosed: false };
    expect(nightHint(day)).toBe("بيسكّر بعد نص الليل، يعني الأحد الساعة 2:00 ص");
    expect(nightHint({ ...day, closesAt: "23:00" })).toBeNull();
    expect(nightHint({ ...day, closesAt: "11:00" })).toBe("فاتح 24 ساعة");
  });

  it("saves the whole week and goes on", async () => {
    show(<HoursStep initialStore={draft} />);
    await next();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/store/setup/2"));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ path: "/store/hours", method: "PUT" });
    expect((sent[0]?.body as { days: unknown[] }).days).toHaveLength(7);
  });

  it("stays when every day is closed", async () => {
    show(<HoursStep initialStore={draft} />);
    for (const toggle of screen.getAllByRole("switch", { name: /دوام يوم/ })) {
      if (toggle.getAttribute("aria-checked") === "true") await userEvent.click(toggle);
    }
    await next();
    expect(screen.getByRole("alert").textContent).toBe("لازم يكون في يوم دوام على الأقل");
    expect(sent).toHaveLength(0);
  });
});

describe("delivery", () => {
  it("asks for a choice, then for the fee of each chosen area", async () => {
    show(<DeliveryStep initialStore={draft} />);
    await next();
    expect(screen.getByRole("alert").textContent).toBe("اختار كيف بتوصّل طلباتك");

    await userEvent.click(screen.getByRole("radio", { name: /بوصّل لمناطق محددة/ }));
    await userEvent.click(await screen.findByRole("checkbox", { name: "المالكي" }));
    await next();
    expect(screen.getByRole("alert").textContent).toBe("اكتب الأجرة");
    expect(sent).toHaveLength(0);

    await userEvent.type(screen.getByLabelText("أجرة التوصيل على المالكي"), "25");
    expect(screen.getByText("= 2,500 ليرة قديمة")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("الحد الأدنى للطلب"), "200");
    await next();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/store/setup/3"));
    expect(sent).toEqual([
      {
        path: "/store/zones",
        method: "PUT",
        body: { deliveryMode: "ZONES", zones: [{ areaId: "a2", fee: 25 }] },
      },
      { path: "/store/settings", method: "PATCH", body: { minOrder: 200 } },
    ]);
  });

  it("remembers that pickup was a choice", async () => {
    const { unmount } = show(<DeliveryStep initialStore={draft} />);
    await userEvent.click(screen.getByRole("radio", { name: /استلام من المحل بس/ }));
    await next();
    await waitFor(() => expect(push).toHaveBeenCalled());
    unmount();
    show(<DeliveryStep initialStore={draft} />);
    expect(
      screen.getByRole<HTMLInputElement>("radio", { name: /استلام من المحل بس/ }).checked,
    ).toBe(true);
  });
});

describe("policy", () => {
  const finish = () => userEvent.click(screen.getByRole("button", { name: /خلصنا/ }));
  const program = {
    active: true,
    everyN: 5,
    rewardType: "PERCENT",
    percent: 10,
    maxDiscount: null,
  } as const;

  it("needs a policy, previews the reward and goes back to a missing step", async () => {
    answers["/store/submit"] = {
      status: 409,
      code: "SETUP_INCOMPLETE",
      details: { missingSteps: ["HOURS"] },
    };
    show(<PolicyStep initialStore={draft} initialLoyalty={null} />);
    await finish();
    expect(screen.getByRole("alert").textContent).toBe("اكتب سياسة التبديل");

    await userEvent.click(screen.getByRole("switch", { name: "مكافأة الزبون الدائم" }));
    expect(screen.getByText("باقي طلب واحد على خصم 20%")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "توصيل مجاني" }));
    expect(screen.getByText("باقي طلب واحد على توصيل مجاني")).toBeTruthy();
    await userEvent.click(screen.getByRole("checkbox", { name: "شام كاش" }));

    await userEvent.click(screen.getByRole("button", { name: "لا إرجاع للأكل" }));
    await finish();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/store/setup/1"));
    expect(sent.map(({ path, method, body }) => [method, path, body])).toEqual([
      [
        "PATCH",
        "/store/settings",
        { policyText: "لا إرجاع للأكل.", acceptedPayments: ["CASH", "SHAM_CASH"] },
      ],
      [
        "PUT",
        "/store/loyalty",
        {
          active: true,
          everyN: 3,
          rewardType: "FREE_DELIVERY",
          percent: null,
          maxDiscount: null,
        },
      ],
      ["POST", "/store/submit", undefined],
    ]);
  });

  it("starts from what the server has and saves nothing until it is valid", async () => {
    const saved = {
      ...draft,
      policyText: "لا إرجاع للأكل.",
      acceptedPayments: ["CASH", "MTN_CASH"],
    };
    show(<PolicyStep initialStore={saved} initialLoyalty={program} />);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "إم تي إن كاش" }).checked).toBe(
      true,
    );
    expect(screen.getByText("باقي طلب واحد على خصم 10%")).toBeTruthy();

    await userEvent.clear(screen.getByLabelText("نسبة الخصم"));
    await finish();
    expect(screen.getByText("اكتب نسبة الخصم")).toBeTruthy();
    expect(sent).toHaveLength(0);
  });

  it("switches a saved program off, even with the percent left empty", async () => {
    show(
      <PolicyStep initialStore={{ ...draft, policyText: "لا إرجاع." }} initialLoyalty={program} />,
    );
    await userEvent.clear(screen.getByLabelText("نسبة الخصم"));
    await userEvent.click(screen.getByRole("switch", { name: "مكافأة الزبون الدائم" }));
    await finish();
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent[1]?.body).toEqual({ ...program, active: false, percent: null });
  });

  it("does not create a program that was never switched on", async () => {
    show(<PolicyStep initialStore={{ ...draft, policyText: "لا إرجاع." }} initialLoyalty={null} />);
    await finish();
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map(({ path }) => path)).toEqual(["/store/settings", "/store/submit"]);
  });
});

describe("registration", () => {
  const token = "t".repeat(43);
  const invite = { storeName: "برغر هاوس", phone: "0944555210", expiresAt: "2026-12-20T00:00:00Z" };

  it.each([
    [token, "INVITE_INVALID"],
    ["short", "VALIDATION_ERROR"],
    [null, null],
  ])("explains a link that does not work (%s)", async (value, code) => {
    if (code) answers["/auth/invite"] = { status: 400, code };
    show(<InviteGate token={value} hasSession={false} />);
    expect(await screen.findByText("رابط الدعوة ما عاد يشتغل")).toBeTruthy();
    // No number in NEXT_PUBLIC_SUPPORT_WHATSAPP here.
    expect(screen.queryByText("تواصل مع الإدارة")).toBeNull();
  });

  it("registers once, also when saving the store fails the first time", async () => {
    answers["/auth/invite"] = { data: invite };
    answers["/auth/register"] = { status: 201, data: { user: { phone: "0944555210" } } };
    answers["/store/settings"] = { status: 500, code: "INTERNAL_ERROR" };
    show(<InviteGate token={token} hasSession={false} />);
    expect((await screen.findByLabelText<HTMLInputElement>("اسم المحل")).value).toBe("برغر هاوس");
    const submit = () => userEvent.click(screen.getByRole("button", { name: "إرسال الطلب" }));
    await submit();
    expect(screen.getByText("اختار تصنيف محلك", { selector: "p" })).toBeTruthy();
    expect(sent.filter(({ path }) => path === "/auth/register")).toHaveLength(0);

    await userEvent.type(screen.getByLabelText("اسم صاحب المحل"), "سامر");
    await userEvent.type(screen.getByLabelText("كلمة السر"), "longenough");
    await userEvent.selectOptions(screen.getByLabelText("التصنيف"), "c1");
    await userEvent.selectOptions(screen.getByLabelText("المنطقة"), "a1");
    await userEvent.type(screen.getByLabelText("عنوان المحل"), "المزة، الشارع العام");
    await submit();
    expect(await screen.findByText(/حسابك جاهز/)).toBeTruthy();
    await submit();
    await waitFor(() =>
      expect(sent.filter(({ path }) => path === "/store/settings")).toHaveLength(2),
    );
    const registered = sent.filter(({ path }) => path === "/auth/register");
    expect(registered.map(({ body }) => body)).toEqual([
      { firstName: "سامر", phone: "0944555210", password: "longenough", inviteToken: token },
    ]);
    expect(sent.at(-1)?.body).toMatchObject({ areaId: "a1", phone: "0944555210" });
  });
});
