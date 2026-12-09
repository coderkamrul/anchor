import React from "react";
import { MarketingFooter, MarketingHeader } from "@/components/marketing/MarketingChrome";
import ShowcaseGallery from "@/components/ShowcaseGallery";

export default async function ShowcaseUserProfilePage({ params }) {
  const resolved = await params;
  const userId = resolved?.userId ? decodeURIComponent(String(resolved.userId)) : null;

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#FCFCF9] text-[#010101] dark:bg-[#000000] dark:text-[#EFEFE4] flex flex-col">
      <MarketingHeader />
      <main className="relative w-full flex-1 pt-[84px] pb-16">
        <ShowcaseGallery userId={userId} />
      </main>
      <MarketingFooter />
    </div>
  );
}
