// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminLogin } from "@/components/admin/login-form";
import { ChangePasswordForm } from "./change-password-form";
import { Segmented, Toggle } from "./controls";
import { Modal } from "./dialog";
import { Field, NumberInput, TextInput } from "./field";
import { ToastProvider, useToast } from "./toast";

const fetchMock = vi.fn<typeof fetch>();
const answer = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("fields", () => {
  it("ties the label and the error to the control", () => {
    render(
      <Field label="اسم المحل" error="اكتب اسم المحل" hint="x">
        <TextInput />
      </Field>,
    );
    const input = screen.getByLabelText("اسم المحل");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const note = document.getElementById(input.getAttribute("aria-describedby") ?? "");
    expect(note?.textContent).toBe("اكتب اسم المحل");
  });

  it("reads whole liras, also in Arabic digits", async () => {
    function Price() {
      const [value, setValue] = useState<number | null>(null);
      return (
        <Field label={`السعر ${value}`}>
          <NumberInput value={value} onValue={setValue} unit="ل.س" />
        </Field>
      );
    }
    render(<Price />);
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await userEvent.type(input, "٥٥٠٠0");
    expect(input.value).toBe("55,000");
    expect(screen.getByLabelText("السعر 55000")).toBe(input);
    await userEvent.clear(input);
    expect(screen.getByLabelText("السعر null")).toBe(input);
  });
});

it("toggles and choices tell their state", async () => {
  const onToggle = vi.fn();
  const onChoose = vi.fn();
  const options = [
    { value: "a", label: "أول" },
    { value: "b", label: "تاني" },
  ];
  render(
    <>
      <Toggle label="نفد مؤقتاً" checked={false} onChange={onToggle} />
      <Segmented label="النوع" value="a" options={options} onChange={onChoose} />
    </>,
  );
  await userEvent.click(screen.getByRole("switch", { name: "نفد مؤقتاً", checked: false }));
  expect(onToggle).toHaveBeenCalledWith(true);
  expect(screen.getByRole("radio", { name: "أول", checked: true })).toBeTruthy();
  await userEvent.click(screen.getByRole("radio", { name: "تاني" }));
  expect(onChoose).toHaveBeenCalledWith("b");
});

it("a modal closes with Escape and has a name", async () => {
  const onClose = vi.fn();
  render(
    <Modal open title="رفض الطلب" onClose={onClose}>
      <p>نص</p>
    </Modal>,
  );
  expect(await screen.findByRole("dialog", { name: "رفض الطلب" })).toBeTruthy();
  await userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledOnce();
});

it("a toast offers to undo, once", async () => {
  const undo = vi.fn();
  function Page() {
    const toast = useToast();
    return <button onClick={() => toast.done("انحذف", { label: "تراجع", run: undo })}>احذف</button>;
  }
  render(
    <ToastProvider>
      <Page />
    </ToastProvider>,
  );
  await userEvent.click(screen.getByText("احذف"));
  await userEvent.click(screen.getByRole("button", { name: "تراجع" }));
  expect(undo).toHaveBeenCalledOnce();
  expect(screen.queryByText("انحذف")).toBeNull();
});

describe("change password", () => {
  const fill = async (current: string, next: string, repeat: string) => {
    for (const [label, text] of [
      ["كلمة السر الحالية", current],
      ["كلمة السر الجديدة", next],
      ["أكّد كلمة السر الجديدة", repeat],
    ] as const) {
      const input = screen.getByLabelText(label);
      await userEvent.clear(input);
      await userEvent.type(input, text);
    }
    await userEvent.click(screen.getByText("حفظ"));
  };

  it("checks the new password here and the old one on the server", async () => {
    const onDone = vi.fn();
    render(
      <ChangePasswordForm id="f" onBusy={() => undefined} onDone={onDone}>
        <button type="submit">حفظ</button>
      </ChangePasswordForm>,
    );
    await fill("old-password", "short", "other");
    expect(await screen.findByText("كلمة السر لازم تكون 8 أحرف على الأقل")).toBeTruthy();
    expect(screen.getByText("الكلمتين مو متل بعض")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(answer(400, { error: { code: "WRONG_PASSWORD" } }));
    await fill("wrong-password", "new-password-1", "new-password-1");
    expect(await screen.findByText("كلمة السر الحالية غلط")).toBeTruthy();

    fetchMock.mockResolvedValueOnce(answer(200, { data: { user: {} } }));
    await fill("old-password", "new-password-1", "new-password-1");
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });
});

it("the admin login counts the attempts and shows the lock", async () => {
  render(<AdminLogin next={null} hasSession={false} />);
  const submit = () => userEvent.click(screen.getByRole("button", { name: "دخول" }));
  await submit();
  expect(screen.getByText("رقم الموبايل لازم يكون متل 09xxxxxxxx")).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();

  await userEvent.type(screen.getByLabelText("رقم الموبايل"), "911 000 001");
  await userEvent.type(screen.getByLabelText("كلمة السر"), "nope");
  fetchMock.mockImplementation(async () => answer(401, { error: { code: "INVALID_CREDENTIALS" } }));
  await submit();
  expect(await screen.findByText(/باقيلك محاولتين/)).toBeTruthy();
  await submit();
  expect(await screen.findByText(/باقيلك محاولة وحدة/)).toBeTruthy();

  fetchMock.mockImplementation(async () =>
    answer(429, { error: { code: "RATE_LIMITED" } }, { "Retry-After": "900" }),
  );
  await submit();
  expect(await screen.findByText("15:00")).toBeTruthy();
  expect(screen.getByRole("button", { name: "دخول" }).hasAttribute("disabled")).toBe(true);
});
