"use client";

import { EmptyCard } from "./parts";
import { AdminPage } from "./shell";
import { SOON, type SoonSection } from "./soon-sections";

export function ComingSoon({ section }: { section: SoonSection }) {
  const { title, icon } = SOON[section];
  return (
    <AdminPage title={title}>
      <EmptyCard icon={icon} title="قريباً" />
    </AdminPage>
  );
}
