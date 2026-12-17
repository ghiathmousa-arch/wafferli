import { Tabs } from "./parts";

export const ContentTabs = ({
  current,
}: {
  current: "/admin/content" | "/admin/content/areas";
}) => (
  <Tabs
    label="أقسام المحتوى"
    current={current}
    tabs={[
      { label: "التصنيفات", href: "/admin/content" },
      { label: "المناطق", href: "/admin/content/areas" },
      { label: "عرض اليوم" },
      { label: "إشعار عام" },
    ]}
  />
);
