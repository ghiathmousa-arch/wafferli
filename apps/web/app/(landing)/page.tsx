import type { Metadata } from "next";
import { HowItWorks, Screens, Trust } from "@/components/landing/about";
import { Faq } from "@/components/landing/faq";
import { Footer, ForStores } from "@/components/landing/footer";
import { Header } from "@/components/landing/header";
import { DownloadBar, Hero } from "@/components/landing/hero";
import { Install } from "@/components/landing/install";

const title = "وفرلي · كل عروض الشام بمكان واحد";
const description =
  "اكتشف عروض وخصومات محلات دمشق، من المطاعم للألبسة والسوبرماركت. اطلب العرض من التطبيق، والمحل بيوصّلك ياه لباب البيت.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "وفرلي", locale: "ar_SY", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function LandingPage() {
  return (
    // "clip", because "hidden" would stop the sticky header and download bar.
    <div className="overflow-x-clip">
      <Header />
      <main>
        <Hero />
        <HowItWorks />
        <Screens />
        <Install />
        <Trust />
        <Faq />
        <ForStores />
      </main>
      <Footer />
      <DownloadBar />
    </div>
  );
}
