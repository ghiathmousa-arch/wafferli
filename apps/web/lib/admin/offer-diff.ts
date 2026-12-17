import { discountPercent, formatClock, formatDay, formatMoney } from "@/lib/format";
import type { ReviewOffer } from "./queries";

type Content = NonNullable<ReviewOffer["current"]>;
type Group = Content["optionGroups"][number];

export interface DiffRow {
  label: string;
  /** What would be published. */
  now: string;
  /** What customers see today, when it differs. */
  was?: string;
}

const formatWhen = (date: string) => `${formatDay(date)} · ${formatClock(date)}`;

const rule = ({ required, minSelect, maxSelect }: Group) =>
  `${required ? "إجباري" : "اختياري"}، ${
    maxSelect === 1 ? "وحدة" : minSelect > 1 ? `${minSelect} لحد ${maxSelect}` : `لحد ${maxSelect}`
  }`;
const value = ({ name, extraPrice }: Group["values"][number]) =>
  extraPrice > 0 ? `${name} +${formatMoney(extraPrice)}` : name;
const describeGroup = (group: Group) =>
  `${group.name} (${rule(group)}): ${group.values.map(value).join(" · ")}`;

const FIELDS: { label: string; read: (offer: Content) => string | null }[] = [
  {
    label: "السعر قبل",
    read: ({ kind, priceBefore }) =>
      kind === "FIXED" ? "سعر ثابت بلا خصم" : formatMoney(priceBefore ?? 0),
  },
  { label: "السعر بعد", read: ({ priceAfter }) => formatMoney(priceAfter) },
  {
    label: "الخصم",
    read: ({ kind, priceBefore, priceAfter }) =>
      kind === "FIXED" ? null : `${discountPercent(priceBefore ?? 0, priceAfter)}%`,
  },
  { label: "حد الكمية", read: () => "بلا حد (العروض محكومة بالوقت بس)" },
  { label: "يبلّش", read: ({ startsAt }) => formatWhen(startsAt) },
  { label: "بيخلص", read: ({ endsAt }) => (endsAt ? formatWhen(endsAt) : "بلا تاريخ نهاية") },
];

/** Only the parts of the groups that differ, so that one new price is easy to spot. */
function diffGroups(before: Group[], after: Group[]): Pick<DiffRow, "now" | "was"> {
  const lines = (groups: Group[]) =>
    groups.flatMap((group) => [
      `${group.name} (${rule(group)})`,
      ...group.values.map((item) => `${group.name}: ${value(item)}`),
    ]);
  const [old, next] = [lines(before), lines(after)];
  const removed = old.filter((line) => !next.includes(line));
  const added = next.filter((line) => !old.includes(line));
  if (removed.length + added.length === 0) {
    const now = after.map(describeGroup).join("\n") || "ما في";
    const reordered = before.map(describeGroup).join("\n") !== after.map(describeGroup).join("\n");
    return reordered ? { now: "تغيّر الترتيب", was: "الترتيب القديم" } : { now };
  }
  return { now: added.join(" · ") || "انشالت", was: removed.join(" · ") || "ما في" };
}

/** The rows an admin reads before deciding. For an edit, the changed ones carry `was`. */
export function reviewRows(offer: ReviewOffer): DiffRow[] {
  const { current } = offer;
  const rows = FIELDS.flatMap(({ label, read }): DiffRow[] => {
    const now = read(offer);
    const was = current ? read(current) : now;
    if (now === null && was === null) return [];
    return [{ label, now: now ?? "ما في", ...(now === was ? {} : { was: was ?? "ما في" }) }];
  });
  const title =
    current && current.title !== offer.title
      ? [{ label: "الاسم", now: offer.title, was: current.title }]
      : [];
  const changedText = current && current.description !== offer.description;
  const description =
    offer.description || changedText
      ? [
          {
            label: "الوصف",
            now: offer.description ?? "بلا وصف",
            ...(changedText ? { was: current.description ?? "بلا وصف" } : {}),
          },
        ]
      : [];
  return [
    ...title,
    ...rows,
    ...description,
    current
      ? { label: "مجموعات الخيارات", ...diffGroups(current.optionGroups, offer.optionGroups) }
      : {
          label: "مجموعات الخيارات",
          now: offer.optionGroups.map(describeGroup).join("\n") || "ما في",
        },
    ...(current
      ? [
          {
            label: "الصورة",
            now: current.imageUrl === offer.imageUrl ? "ما تغيّرت" : "تغيّرت",
            ...(current.imageUrl === offer.imageUrl ? {} : { was: "الصورة القديمة" }),
          },
        ]
      : [{ label: "التصنيف", now: offer.brand.category.name }]),
  ];
}
