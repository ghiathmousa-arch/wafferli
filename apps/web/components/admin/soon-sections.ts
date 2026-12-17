import type { IconName } from "@/components/panel/icon";

/** In the sidebar already, built in a later phase. */
export const SOON = {
  orders: { title: "الطلبات المباشرة", icon: "receipt" },
  customers: { title: "الزبائن", icon: "users" },
  complaints: { title: "الشكاوى", icon: "alert" },
  stats: { title: "الإحصائيات", icon: "chart" },
  settings: { title: "الإعدادات", icon: "cog" },
  logs: { title: "السجلات", icon: "list" },
} as const satisfies Record<string, { title: string; icon: IconName }>;
export type SoonSection = keyof typeof SOON;
