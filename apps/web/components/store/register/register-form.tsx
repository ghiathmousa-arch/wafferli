"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createStoreSchema,
  registerSchema,
  type AuthResult,
  type ListEntry,
  type UpdateStoreInput,
} from "@wafferli/shared";
import { useRef, useState } from "react";
import {
  Field,
  PasswordInput,
  PhoneInput,
  Select,
  TextArea,
  TextInput,
} from "@/components/panel/field";
import { uploadImage } from "@/components/panel/image-upload";
import { Note } from "@/components/panel/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { errorMessage, fieldErrors, isCode } from "@/lib/api/errors";
import type { StoreSettings } from "@/lib/store/queries";
import { firstErrors, focusFirstError } from "../form-errors";
import { RegisterFrame } from "./frame";
import type { InviteDetails } from "./invite-gate";
import { LogoPicker } from "./logo-picker";

type Props =
  /** A new owner. */
  | { token: string; invite: InviteDetails; onInviteRefused: () => void; account?: undefined }
  /** Registered, but the store was not saved; or it is a draft that needs a correction. */
  | {
      token?: undefined;
      invite?: undefined;
      account: { phone: string };
      store: StoreSettings | null;
    };

const setupUrl = "/store/setup";
/** The field shows +963 itself. */
const localPart = (phone: string | null) => phone?.replace(/^0/, "") ?? "";

const useList = (name: "categories" | "areas") =>
  useQuery({
    queryKey: ["public", name],
    queryFn: ({ signal }) => api<ListEntry[]>(`/public/${name}`, { signal }),
    staleTime: 5 * 60_000,
  });

/** An entry that an admin switched off is not in the public list, but the store may still have it. */
const withCurrent = (list: ListEntry[] | undefined, current?: { id: string; name: string }) => {
  const entries: { id: string; name: string }[] = list ?? [];
  return current && !entries.some(({ id }) => id === current.id) ? [current, ...entries] : entries;
};

export function RegisterForm(props: Props) {
  const store = props.account ? props.store : null;
  const [values, setValues] = useState({
    name: store?.name ?? props.invite?.storeName ?? "",
    firstName: "",
    phone: localPart(props.invite?.phone ?? null),
    password: "",
    categoryId: store?.category.id ?? "",
    areaId: store?.area.id ?? "",
    address: store?.address ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  const [logoProblem, setLogoProblem] = useState<{ text: string; canRetry: boolean } | null>(null);
  /** Set as soon as the account exists, so that another try does not register again. */
  const [account, setAccount] = useState(props.account ?? null);
  const form = useRef<HTMLFormElement>(null);
  const categories = useList("categories");
  const areas = useList("areas");

  const set =
    (name: keyof typeof values) =>
    ({ target }: { target: { value: string } }) => {
      setValues({ ...values, [name]: target.value });
      setErrors({ ...errors, [name]: "" });
    };

  function fail(found: Record<string, string>) {
    setErrors(found);
    focusFirstError(form.current);
  }

  async function saveLogo(file: File) {
    setBusy(true);
    setLogoProblem(null);
    try {
      const logoUrl = await uploadImage(file);
      await api("/store/settings", { method: "PATCH", body: { logoUrl } });
      window.location.replace(setupUrl);
    } catch (error) {
      setBusy(false);
      setLogoProblem({
        text: errorMessage(error),
        canRetry: !isCode(error, "UPLOADS_NOT_CONFIGURED"),
      });
    }
  }

  async function submit() {
    const { firstName, phone, password, ...details } = values;
    const person = account
      ? null
      : registerSchema.safeParse({ firstName, phone, password, inviteToken: props.token });
    const contact = account?.phone ?? person?.data?.phone;
    // Without a valid mobile number its own field says so; "0000000000" only fills the gap here.
    const shop = createStoreSchema.safeParse({ ...details, phone: contact ?? "0000000000" });
    const found = { ...firstErrors(shop.error), ...firstErrors(person?.error) };
    if (!details.categoryId) found.categoryId = "اختار تصنيف محلك";
    if (!details.areaId) found.areaId = "اختار منطقة محلك";
    if (Object.keys(found).length > 0 || !shop.success) return fail(found);

    setBusy(true);
    setProblem(null);
    setErrors({});
    try {
      if (person?.data) {
        const { user } = await api<AuthResult>("/auth/register", {
          method: "POST",
          body: person.data,
        });
        setAccount({ phone: user.phone });
      }
      if (store) {
        // The store's phone may be another one than the owner's, so it stays as it is.
        const { name, categoryId, areaId, address } = shop.data;
        const changes: UpdateStoreInput = { name, categoryId, areaId, address };
        await api("/store/settings", { method: "PATCH", body: changes });
      } else {
        await api("/store/settings", { method: "POST", body: shop.data }).catch((error) => {
          // An earlier try did arrive, only its answer was lost.
          if (!isCode(error, "STORE_ALREADY_EXISTS")) throw error;
        });
      }
    } catch (error) {
      setBusy(false);
      if (isCode(error, "INVITE_INVALID") && !props.account) return props.onInviteRefused();
      if (isCode(error, "PHONE_TAKEN")) return fail({ phone: errorMessage(error) });
      setProblem(errorMessage(error));
      return fail(fieldErrors(error));
    }
    if (logo) return saveLogo(logo);
    window.location.replace(setupUrl);
  }

  const listError = categories.error ?? areas.error;
  const locked = busy || logoProblem !== null;
  return (
    <RegisterFrame invited={!props.account}>
      <form
        ref={form}
        noValidate
        className="flex flex-col gap-4 px-5 py-6 md:px-9 md:py-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (!locked) void submit();
        }}
      >
        <Field label="اسم المحل" error={errors.name}>
          <TextInput
            name="store-name"
            autoComplete="organization"
            placeholder="مثلاً: برغر هاوس"
            value={values.name}
            onChange={set("name")}
            disabled={locked}
          />
        </Field>
        {account ? null : (
          <>
            <Field label="اسم صاحب المحل" error={errors.firstName}>
              <TextInput
                name="name"
                autoComplete="name"
                placeholder="الاسم الكامل"
                value={values.firstName}
                onChange={set("firstName")}
                disabled={locked}
              />
            </Field>
            <Field
              label="رقم الموبايل"
              hint="بنستخدمه لتسجيل الدخول وليتواصل معك الزباين."
              error={errors.phone}
            >
              <PhoneInput
                name="phone"
                value={values.phone}
                onChange={set("phone")}
                disabled={locked}
              />
            </Field>
            <Field label="كلمة السر" error={errors.password}>
              <PasswordInput
                name="password"
                autoComplete="new-password"
                placeholder="اختار كلمة سر"
                value={values.password}
                onChange={set("password")}
                disabled={locked}
              />
            </Field>
          </>
        )}
        <Field label="التصنيف" error={errors.categoryId}>
          <Select
            className="font-normal"
            value={values.categoryId}
            onChange={set("categoryId")}
            disabled={locked}
          >
            <option value="" hidden>
              اختار تصنيف محلك
            </option>
            {withCurrent(categories.data, store?.category).map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="المنطقة" error={errors.areaId}>
          <Select
            className="font-normal"
            value={values.areaId}
            onChange={set("areaId")}
            disabled={locked}
          >
            <option value="" hidden>
              اختار منطقة محلك
            </option>
            {withCurrent(areas.data, store?.area).map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        {listError ? (
          <Note tone="danger">
            <span className="flex flex-wrap items-center justify-between gap-2">
              {errorMessage(listError)}
              <button
                type="button"
                className="focus-ring min-h-11 rounded-lg px-2 underline"
                onClick={() => {
                  if (categories.isError) void categories.refetch();
                  if (areas.isError) void areas.refetch();
                }}
              >
                إعادة المحاولة
              </button>
            </span>
          </Note>
        ) : null}
        <Field label="عنوان المحل" error={errors.address}>
          <TextArea
            rows={2}
            name="address"
            autoComplete="street-address"
            placeholder="المنطقة، الشارع، أقرب معلم"
            value={values.address}
            onChange={set("address")}
            disabled={locked}
          />
        </Field>
        <LogoPicker current={store?.logoUrl ?? null} onPick={setLogo} disabled={locked} />

        {problem ? (
          <Note tone="danger">
            {problem}
            {account && !props.account ? " حسابك جاهز، بس معلومات المحل لسا ما انحفظت." : null}
          </Note>
        ) : null}
        {logoProblem ? (
          <div className="flex flex-col gap-3">
            <Note tone="warning">
              {logoProblem.text}. معلومات محلك انحفظت، وفيك تكمّل هلأ وتضيف اللوغو بعدين.
            </Note>
            <Button size="lg" block onClick={() => window.location.replace(setupUrl)}>
              كمّل بلا لوغو
            </Button>
            {logoProblem.canRetry && logo ? (
              <Button variant="secondary" size="lg" block onClick={() => void saveLogo(logo)}>
                جرّب مرة تانية
              </Button>
            ) : null}
          </div>
        ) : (
          <Button type="submit" size="lg" block loading={busy} className="mt-1">
            {store ? "حفظ التغييرات" : "إرسال الطلب"}
          </Button>
        )}
        {account ? null : (
          // These two become links when their pages exist.
          <p className="text-center text-[13px] leading-[21px] text-ink-muted">
            بإرسال الطلب بتوافق على <b className="text-brand-500">الشروط</b> و
            <b className="text-brand-500">سياسة المشاكل والشكاوى</b>.
          </p>
        )}
      </form>
    </RegisterFrame>
  );
}
