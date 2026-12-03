"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";
import { DOC_TOPICS } from "@/lib/docs-content";

export default function DocsPage() {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const copyTeamEmail = async () => {
    try {
      await navigator.clipboard.writeText("hello@anchor.uiory.com");
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      window.location.href = "mailto:hello@anchor.uiory.com";
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#FCFCF9] text-[#010101] dark:bg-[#000000] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-hidden">
        <DraftingRulers />

        <div className="relative z-10 pt-[100px] lg:pt-[120px] pb-24 lg:pb-36">
          <div className="mx-auto w-full max-w-[1080px] min-[1360px]:max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
            {/* Architectural Bottom-Aligned Header Box (1-to-1 clean minimal structure) */}
            <div className="relative flex min-h-[240px] lg:min-h-[340px] flex-col justify-end p-8 sm:p-12 lg:p-14 border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />
              <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                Anchor Docs
                <br />
                <span className="text-[#909090]">how to use Anchor</span>
              </h1>
            </div>

            {/* 2-Column Clean Topic Cards Grid + Contact Span Cell */}
            <div className="relative border-x border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />
              <div className="grid grid-cols-1 lg:grid-cols-2">
                {DOC_TOPICS.map((item) => (
                  <div
                    key={item.slug}
                    className="flex min-h-[280px] lg:min-h-[300px] flex-col items-start justify-between gap-10 p-8 sm:p-12 border-b border-[#D7D7D6] dark:border-[#222222] lg:odd:border-r"
                  >
                    <div className="flex flex-col gap-2">
                      <span className="text-[15px] text-[#909090]">
                        {item.category}
                      </span>
                      <h2 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                        {item.title}
                      </h2>
                      <p className="text-[15px] leading-[24px] text-[#909090]">
                        {item.summary}
                      </p>
                    </div>

                    <Link
                      href={`/docs/${item.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#EAEAE7] px-4 py-2 text-[14px] font-medium text-[#010101] transition-[background-color,transform] duration-150 hover:bg-[#D7D7D6] active:scale-[0.97] dark:bg-[#181818] dark:text-[#EFEFE4] dark:hover:bg-[#222222]"
                    >
                      <span>read more</span>
                      <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                ))}

                {/* Full-Span Contact Card */}
                <div className="relative lg:col-span-2 flex min-h-[280px] flex-col items-start justify-between gap-10 p-8 sm:p-12 border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                  <VertexHandles topLeft={false} topRight={false} />
                  <div className="flex flex-col gap-2">
                    <span className="text-[15px] text-[#909090]">Contact</span>
                    <h2 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                      Have more questions?
                    </h2>
                    <p className="text-[15px] text-[#909090]">
                      Reach out to the team and we&rsquo;ll get back to you
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={copyTeamEmail}
                    className="text-[15px] text-[#909090] hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors cursor-pointer"
                  >
                    {copiedEmail
                      ? "copied hello@anchor.uiory.com"
                      : "hello@anchor.uiory.com"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
