import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/admin/coming-soon";
import { SOON, type SoonSection } from "@/components/admin/soon-sections";

type Props = PageProps<"/admin/[section]">;

async function readSection({ params }: Props): Promise<SoonSection> {
  const { section } = await params;
  if (!Object.hasOwn(SOON, section)) notFound();
  return section as SoonSection;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: SOON[await readSection(props)].title };
}

/** Sections of the sidebar that have no API yet. Each gets its own folder in its phase. */
export default async function Page(props: Props) {
  return <ComingSoon section={await readSection(props)} />;
}
