"use client";

import { BRAND_STATUSES } from "@wafferli/shared";
import { cn } from "cn";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Chip } from "@/components/panel/chip";
import { Icon } from "@/components/panel/icon";
import { LogoCircle } from "@/components/panel/picture";
import { ButtonLink } from "@/components/ui/button";
import { STORE_STATUS } from "@/lib/admin/labels";
import { useCategories, useStores, useSummary, type StoreRow } from "@/lib/admin/queries";
import {
  Cell,
  EmptyCard,
  Filters,
  FilterSelect,
  Loaded,
  MoreButton,
  Row,
  SearchBox,
  Table,
} from "./parts";
import { AdminPage } from "./shell";

export const OpenNow = ({ openState }: Pick<StoreRow, "openState">) => {
  const open = openState === "OPEN";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-extrabold",
        open ? "text-success-800" : "text-danger-600",
      )}
    >
      <span className="size-2 rounded-full bg-current" />
      {open ? "مفتوح" : "مسكّر"}
    </span>
  );
};

type Filter = "ALL" | StoreRow["status"];
/** In the order of the design; applications come last. */
const FILTERS = ["ACTIVE", "INACTIVE", "SUSPENDED", "CLOSED", "UNDER_REVIEW", "PENDING"] as const;

export function StoresPage({ search }: { search: string }) {
  const [q, setQ] = useState(search);
  const [status, setStatus] = useState<Filter>("ALL");
  const [categoryId, setCategoryId] = useState("");
  const counts = useSummary().data?.stores;
  const categories = useCategories().data ?? [];
  const query = useStores({
    q: useDeferredValue(q.trim()),
    categoryId,
    status: status === "ALL" ? undefined : status,
  });
  const all = counts && BRAND_STATUSES.reduce((sum, name) => sum + counts[name], 0);
  const total = q.trim() || categoryId ? undefined : status === "ALL" ? all : counts?.[status];

  return (
    <AdminPage title="المحلات">
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox
          label="دوّر على محل بالاسم أو الرقم"
          className="sm:w-[300px]"
          value={q}
          maxLength={60}
          onChange={(event) => setQ(event.target.value)}
        />
        <FilterSelect
          label="التصنيف"
          className="sm:w-[197px]"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">كل التصنيفات</option>
          {categories.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </FilterSelect>
        <ButtonLink size="admin" href="/admin/invites?new=1" className="ms-auto">
          <Icon name="link" size={16} stroke={2.2} />
          رابط دعوة جديد
        </ButtonLink>
      </div>
      <Filters<Filter>
        label="حالة المحل"
        value={status}
        onChange={setStatus}
        options={[
          { value: "ALL", label: "الكل", count: all },
          ...FILTERS.map((value) => ({
            value,
            label: STORE_STATUS[value].label,
            count: counts?.[value],
          })),
        ]}
      />
      <Loaded query={{ ...query, data: query.rows }}>
        {(stores) =>
          stores.length > 0 ? (
            <Table
              label="المحلات"
              minWidth={1000}
              columns={[
                { label: "المحل", width: "minmax(0,1.5fr)" },
                { label: "التصنيف", width: "110px" },
                { label: "المنطقة", width: "100px" },
                { label: "الحالة", width: "140px" },
                { label: "هلأ", width: "90px" },
                { label: "طلبات الأسبوع", width: "110px" },
                { label: "نسبة القبول", width: "100px" },
                { label: "التقييم", width: "70px" },
                { label: "مخالفات 30 يوم", width: "110px" },
              ]}
              footer={
                <p className="px-2.5 pt-3.5 pb-1.5 text-[12px] font-bold text-ink-soft">
                  عرض {stores.length}
                  {total === undefined ? "" : ` من ${total}`} محل
                </p>
              }
            >
              {stores.map((store) => (
                <Row key={store.id} hover>
                  <Cell className="flex items-center gap-2.5">
                    <LogoCircle
                      name={store.name}
                      logoUrl={store.logoUrl}
                      className="size-8 text-[13px]"
                    />
                    <Link
                      href={`/admin/stores/${store.id}`}
                      className="truncate font-extrabold outline-none after:absolute after:inset-0 after:rounded-[8px] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-500"
                    >
                      {store.name}
                    </Link>
                  </Cell>
                  <Cell className="truncate">{store.category.name}</Cell>
                  <Cell className="truncate">{store.area ?? "—"}</Cell>
                  <Cell>
                    <Chip small tone={STORE_STATUS[store.status].tone}>
                      {STORE_STATUS[store.status].label}
                    </Chip>
                  </Cell>
                  <Cell>
                    <OpenNow openState={store.openState} />
                  </Cell>
                  {/* These four come with the orders. */}
                  <Cell className="text-ink-muted">—</Cell>
                  <Cell className="text-ink-muted">—</Cell>
                  <Cell className="text-ink-muted">—</Cell>
                  <Cell className="text-ink-muted">—</Cell>
                </Row>
              ))}
            </Table>
          ) : (
            <EmptyCard
              icon="store"
              title={all === 0 ? "ما في محلات لسا" : "ما لقينا محلات بهالشروط"}
              {...(all === 0 ? { text: "ابعت رابط دعوة لأول محل." } : {})}
            />
          )
        }
      </Loaded>
      <MoreButton query={query} />
    </AdminPage>
  );
}
