"use client";

import { normalizeArabic } from "@wafferli/core";
import { createAreaSchema } from "@wafferli/shared";
import { cn } from "cn";
import { useState } from "react";
import { Toggle } from "@/components/panel/controls";
import { Modal } from "@/components/panel/dialog";
import { Field, TextInput } from "@/components/panel/field";
import { Icon } from "@/components/panel/icon";
import { Note } from "@/components/panel/states";
import { useToast } from "@/components/panel/toast";
import { Button } from "@/components/ui/button";
import { useAdminAction, useAreas, type AdminArea } from "@/lib/admin/queries";
import { fieldErrors, isCode } from "@/lib/api/errors";
import { count, formatNumber } from "@/lib/format";
import { parseForm } from "@/lib/forms";
import { ContentTabs } from "./content-tabs";
import { Cell, EmptyCard, Loaded, Row, SearchBox, SwitchRow, Table } from "./parts";
import { AdminPage } from "./shell";

interface Change {
  id?: string;
  body: { name?: string; aliases?: string[]; active?: boolean };
}
const useSaveArea = () =>
  useAdminAction<Change>(({ id, body }) =>
    id
      ? { path: `/admin/areas/${id}`, method: "PATCH", body }
      : { path: "/admin/areas", method: "POST", body },
  );

function AreaModal({ area, onClose }: { area?: AdminArea; onClose: () => void }) {
  const [name, setName] = useState(area?.name ?? "");
  const [aliases, setAliases] = useState(area?.aliases.join("، ") ?? "");
  const [active, setActive] = useState(area?.active ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveArea();
  const toast = useToast();

  function submit() {
    const names = aliases.split(/[،,]/).filter((text) => text.trim());
    const { data, errors: wrong } = parseForm(createAreaSchema, { name, active, aliases: names });
    setErrors(wrong ?? {});
    if (!data) return;
    save.mutate(
      { ...(area ? { id: area.id } : {}), body: data },
      {
        onSuccess: () => {
          toast.done(area ? "انحفظت المنطقة" : "انضافت المنطقة");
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
      title={area ? "تعديل منطقة" : "إضافة منطقة"}
      footer={
        <>
          <Button size="admin-lg" loading={save.isPending} onClick={submit}>
            حفظ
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
      <Field compact label="أسماء تانية للبحث" error={errors.aliases}>
        <TextInput
          value={aliases}
          placeholder="افصل بفاصلة"
          onChange={(event) => {
            setAliases(event.target.value);
            setErrors({});
          }}
        />
      </Field>
      <SwitchRow title="فعّالة" text="بتطلع للزبون بالعناوين وللمحل بمناطق التوصيل">
        <Toggle small checked={active} onChange={setActive} label="فعّالة" />
      </SwitchRow>
      <Note tone="warning">
        إطفاء المنطقة ما بيمسح العناوين القديمة، بس بيوقف اختيارها بعناوين جديدة.
      </Note>
    </Modal>
  );
}

function AreaRow({ area, onEdit }: { area: AdminArea; onEdit: () => void }) {
  const save = useSaveArea();
  const toast = useToast();
  return (
    <Row>
      <Cell>
        <strong className={area.active ? "text-ink" : "text-ink-muted"}>{area.name}</strong>
      </Cell>
      <Cell className="font-bold">{area.stores}</Cell>
      <Cell className="font-bold">
        {area.deliveringStores > 2
          ? count(area.deliveringStores, "store")
          : `${area.deliveringStores} محلات`}
      </Cell>
      <Cell className="font-bold">{formatNumber(area.customers)}</Cell>
      <Cell className="flex items-center">
        <Toggle
          small
          checked={area.active}
          label={`تفعيل ${area.name}`}
          disabled={save.isPending}
          onChange={(active) =>
            save.mutate({ id: area.id, body: { active } }, { onError: toast.failed })
          }
        />
      </Cell>
      <Cell>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`تعديل ${area.name}`}
          className={cn(
            "focus-ring relative inline-flex h-8 items-center gap-1.5 rounded-[12px] border-[1.5px] border-[#d9d1ea] bg-white px-3.5 text-[14px] font-extrabold text-brand-700",
            "before:absolute before:-inset-y-1.5 before:inset-x-0 hover:bg-brand-50",
          )}
        >
          <Icon name="edit" size={14} stroke={2.2} />
          تعديل
        </button>
      </Cell>
    </Row>
  );
}

export function AreasPage() {
  const query = useAreas();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<"new" | AdminArea | null>(null);
  const areas = query.data ?? [];
  const wanted = normalizeArabic(search);
  const shown = areas.filter((area) =>
    [area.name, ...area.aliases].some((name) => normalizeArabic(name).includes(wanted)),
  );
  const add = (
    <Button size="admin" onClick={() => setOpen("new")} className="ms-auto">
      <Icon name="plus" size={16} stroke={2.6} />
      إضافة منطقة
    </Button>
  );
  return (
    <AdminPage title="المحتوى">
      <ContentTabs current="/admin/content/areas" />
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          label="دوّر على منطقة"
          className="sm:w-[260px]"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {query.data ? (
          <span className="text-[13px] font-bold text-ink-soft">
            {areas.length} منطقة · {areas.filter(({ active }) => active).length} فعّالة
          </span>
        ) : null}
        {add}
      </div>
      <Loaded query={query}>
        {() =>
          shown.length > 0 ? (
            <Table
              label="المناطق"
              minWidth={760}
              columns={[
                { label: "المنطقة", width: "minmax(0,1.2fr)" },
                { label: "محلات فيها", width: "120px" },
                { label: "محلات بتوصّلها", width: "170px" },
                { label: "زبائن", width: "120px" },
                { label: "فعّالة", width: "90px" },
                { label: "تعديل", width: "120px", hidden: true },
              ]}
            >
              {shown.map((area) => (
                <AreaRow key={area.id} area={area} onEdit={() => setOpen(area)} />
              ))}
            </Table>
          ) : (
            <EmptyCard icon="pin" title={search ? "ما لقينا منطقة بهالاسم" : "ما في مناطق لسا"} />
          )
        }
      </Loaded>
      {open ? (
        <AreaModal {...(open === "new" ? {} : { area: open })} onClose={() => setOpen(null)} />
      ) : null}
    </AdminPage>
  );
}
