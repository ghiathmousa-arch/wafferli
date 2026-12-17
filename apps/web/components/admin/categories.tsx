"use client";

import { CATEGORY_ICONS, createCategorySchema, type CategoryIcon } from "@wafferli/shared";
import { cn } from "cn";
import { useState, type KeyboardEvent } from "react";
import { Toggle } from "@/components/panel/controls";
import { Modal } from "@/components/panel/dialog";
import { Field, TextInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button } from "@/components/ui/button";
import { useAdminAction, useCategories, type AdminCategory } from "@/lib/admin/queries";
import { fieldErrors, isCode } from "@/lib/api/errors";
import { count } from "@/lib/format";
import { parseForm } from "@/lib/forms";
import { ContentTabs } from "./content-tabs";
import { cardClass, EmptyCard, Loaded, SwitchRow } from "./parts";
import { AdminPage } from "./shell";

const ICON_NAMES: Record<CategoryIcon, string> = {
  bag: "كيس",
  heart: "قلب",
  store: "محل",
  tag: "بطاقة سعر",
  truck: "شاحنة",
  star: "نجمة",
  cash: "مصاري",
  image: "صورة",
  home: "بيت",
  cog: "مسنّن",
  file: "ورقة",
  clock: "ساعة",
};

interface Change {
  id?: string;
  body: { name?: string; icon?: CategoryIcon; active?: boolean };
}
const useSaveCategory = () =>
  useAdminAction<Change>(({ id, body }) =>
    id
      ? { path: `/admin/categories/${id}`, method: "PATCH", body }
      : { path: "/admin/categories", method: "POST", body },
  );

function CategoryModal({ category, onClose }: { category?: AdminCategory; onClose: () => void }) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState<CategoryIcon>(category?.icon ?? "bag");
  const [active, setActive] = useState(category?.active ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveCategory();
  const toast = useToast();

  function submit() {
    const { data, errors: wrong } = parseForm(createCategorySchema, { name, icon, active });
    setErrors(wrong ?? {});
    if (!data) return;
    save.mutate(
      { ...(category ? { id: category.id } : {}), body: data },
      {
        onSuccess: () => {
          toast.done(category ? "انحفظ التصنيف" : "انضاف التصنيف");
          onClose();
        },
        onError: (error) => {
          if (isCode(error, "NAME_TAKEN")) setErrors({ name: "هالاسم موجود من قبل" });
          else if (isCode(error, "VALIDATION_ERROR")) setErrors(fieldErrors(error));
          else toast.failed(error);
        },
      },
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? "تعديل تصنيف" : "إضافة تصنيف"}
      footer={
        <>
          <Button size="admin-lg" loading={save.isPending} onClick={submit}>
            حفظ التصنيف
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            إلغاء
          </Button>
        </>
      }
    >
      <Field compact required label="الاسم" error={errors.name}>
        <TextInput
          value={name}
          maxLength={40}
          onChange={(event) => {
            setName(event.target.value);
            setErrors({});
          }}
          onKeyDown={(event) => event.key === "Enter" && submit()}
        />
      </Field>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-extrabold">الأيقونة</legend>
        <div className="grid grid-cols-6 gap-2">
          {CATEGORY_ICONS.map((option) => (
            <label
              key={option}
              className={cn(
                "focus-ring-within relative inline-flex h-[52px] items-center justify-center rounded-[12px] border-2",
                option === icon
                  ? "border-brand-500 bg-brand-100 text-brand-500"
                  : "border-line bg-white text-ink-soft hover:bg-brand-50",
              )}
            >
              <input
                type="radio"
                name="icon"
                className="sr-only"
                aria-label={ICON_NAMES[option]}
                checked={option === icon}
                onChange={() => setIcon(option)}
              />
              <Icon name={option} size={22} />
            </label>
          ))}
        </div>
      </fieldset>
      <SwitchRow title="يطلع بالتطبيق فوراً">
        <Toggle small checked={active} onChange={setActive} label="يطلع بالتطبيق فوراً" />
      </SwitchRow>
      <Note tone="tint">خلّيه مطفي لحتى يصير فيه 3 محلات على الأقل، ليبان التطبيق مليان.</Note>
    </Modal>
  );
}

const columns =
  "grid grid-cols-[28px_28px_44px_minmax(120px,1fr)_100px_70px_84px] items-center gap-2.5 px-3 lg:grid-cols-[28px_28px_44px_minmax(0,1fr)_140px_90px_90px]";

/** The list in an order that may not be saved yet. */
function useOrder(categories: AdminCategory[]) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const toast = useToast();
  const save = useAdminAction<string[]>((ids) => ({
    path: "/admin/categories/order",
    method: "PUT",
    body: { ids },
  }));
  const rows = draft
    ? draft.flatMap((id) => categories.find((row) => row.id === id) ?? [])
    : categories;
  return {
    rows,
    /** Shows `id` at the place of `target`, without saving. */
    move: (id: string, target: number) => {
      const ids = rows.map((row) => row.id).filter((other) => other !== id);
      ids.splice(target, 0, id);
      setDraft(ids);
      return ids;
    },
    commit: (ids = draft) => {
      if (!ids) return;
      save.mutate(ids, { onError: toast.failed, onSettled: () => setDraft(null) });
    },
    reset: () => setDraft(null),
  };
}

function CategoryList({
  categories,
  onEdit,
  onDelete,
}: {
  categories: AdminCategory[];
  onEdit: (category: AdminCategory) => void;
  onDelete: (category: AdminCategory) => void;
}) {
  const { rows, move, commit, reset } = useOrder(categories);
  const [dragged, setDragged] = useState<string | null>(null);
  const save = useSaveCategory();
  const toast = useToast();

  function onKey(event: KeyboardEvent, id: string, index: number) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const target = index + (step ?? 0);
    if (!step || target < 0 || target >= rows.length) return;
    event.preventDefault();
    commit(move(id, target));
  }

  return (
    <section className={cn(cardClass, "overflow-x-auto px-1.5 py-2")}>
      <div className="min-w-[560px]">
        <div
          aria-hidden="true"
          className={cn(columns, "h-9 text-[12px] font-extrabold text-ink-soft")}
        >
          <span />
          <span>#</span>
          <span>أيقونة</span>
          <span>الاسم</span>
          <span>المحلات</span>
          <span>فعّال</span>
        </div>
        <ul aria-label="التصنيفات">
          {rows.map((category, index) => {
            const { id, name, icon, active, stores } = category;
            return (
              <li
                key={id}
                draggable={dragged === id}
                onDragEnter={() => dragged && dragged !== id && move(dragged, index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  commit();
                }}
                onDragEnd={(event) => {
                  setDragged(null);
                  if (event.dataTransfer.dropEffect === "none") reset();
                }}
                className={cn(
                  columns,
                  "min-h-[61px] border-t border-[#f1edf8] bg-white",
                  dragged === id && "bg-brand-50 opacity-70",
                )}
              >
                <button
                  type="button"
                  aria-label={`ترتيب ${name}: استعمل السهمين فوق وتحت`}
                  onPointerDown={() => setDragged(id)}
                  onPointerUp={() => setDragged(null)}
                  onKeyDown={(event) => onKey(event, id, index)}
                  className="focus-ring inline-flex h-11 w-7 cursor-grab items-center justify-center rounded-[8px] text-line-strong"
                >
                  <Icon name="drag" size={18} stroke={1} />
                </button>
                <span className="text-[13px] font-extrabold text-ink-soft">{index + 1}</span>
                <span
                  className={cn(
                    "inline-flex size-10 items-center justify-center rounded-[12px]",
                    active ? "bg-brand-100 text-brand-500" : "bg-brand-50 text-line-strong",
                  )}
                >
                  <Icon name={icon} />
                </span>
                <strong
                  className={cn(
                    "truncate text-[15px] font-extrabold",
                    active ? "text-ink" : "text-ink-muted",
                  )}
                >
                  {name}
                </strong>
                <span className="text-[13px] font-bold text-ink-soft">{stores} محل</span>
                <Toggle
                  small
                  checked={active}
                  label={`تفعيل ${name}`}
                  disabled={save.isPending && save.variables?.id === id}
                  onChange={(next) =>
                    save.mutate({ id, body: { active: next } }, { onError: toast.failed })
                  }
                />
                <span className="flex gap-1.5">
                  <button
                    type="button"
                    aria-label={`تعديل ${name}`}
                    onClick={() => onEdit(category)}
                    className="focus-ring relative inline-flex size-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand-700 before:absolute before:-inset-y-1 before:inset-x-0 hover:bg-brand-100"
                  >
                    <Icon name="edit" size={16} stroke={2.2} />
                  </button>
                  {stores === 0 ? (
                    <button
                      type="button"
                      aria-label={`حذف ${name}`}
                      onClick={() => onDelete(category)}
                      className="focus-ring relative inline-flex size-9 items-center justify-center rounded-[10px] bg-brand-50 text-brand-700 before:absolute before:-inset-y-1 before:inset-x-0 hover:bg-danger-100 hover:text-danger-600"
                    >
                      <Icon name="trash" size={16} stroke={2.2} />
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function DeleteModal({ category, onClose }: { category: AdminCategory; onClose: () => void }) {
  const remove = useAdminAction<string>((id) => ({
    path: `/admin/categories/${id}`,
    method: "DELETE",
  }));
  const toast = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title={`حذف "${category.name}"`}
      footer={
        <>
          <Button
            variant="danger"
            size="admin-lg"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate(category.id, {
                onSuccess: () => toast.done("انحذف التصنيف"),
                onError: toast.failed,
                onSettled: onClose,
              })
            }
          >
            تأكيد الحذف
          </Button>
          <Button variant="secondary" size="admin-lg" onClick={onClose}>
            رجوع
          </Button>
        </>
      }
    >
      <p className="text-[14px] leading-6 font-semibold text-ink-soft">
        ما في ولا محل بهالتصنيف، فحذفه ما بيأثّر على حدا.
      </p>
    </Modal>
  );
}

export function CategoriesPage() {
  const query = useCategories();
  const [open, setOpen] = useState<"new" | AdminCategory | null>(null);
  const [removing, setRemoving] = useState<AdminCategory | null>(null);
  const add = (
    <Button size="admin" onClick={() => setOpen("new")}>
      <Icon name="plus" size={16} stroke={2.6} />
      إضافة تصنيف
    </Button>
  );
  return (
    <AdminPage title="المحتوى">
      <ContentTabs current="/admin/content" />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-[13px] font-bold text-ink-soft">
          اسحب لتغيّر ترتيب التصنيفات بشريط التطبيق. التصنيف المطفي بيختفي عند الزبون.
        </p>
        {add}
      </div>
      <Loaded query={query}>
        {(categories) =>
          categories.length > 0 ? (
            <CategoryList categories={categories} onEdit={setOpen} onDelete={setRemoving} />
          ) : (
            <EmptyCard icon="grid" title="ما في تصنيفات لسا">
              {add}
            </EmptyCard>
          )
        }
      </Loaded>
      {open ? (
        <CategoryModal
          {...(open === "new" ? {} : { category: open })}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {removing ? <DeleteModal category={removing} onClose={() => setRemoving(null)} /> : null}
      <span className="sr-only" aria-live="polite">
        {query.data ? `${count(query.data.length, "item")} بالقائمة` : ""}
      </span>
    </AdminPage>
  );
}
