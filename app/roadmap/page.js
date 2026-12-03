"use client";

import React from "react";
import Link from "next/link";
import {
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";

const ROADMAP_SECTIONS = [
  {
    id: "production",
    heading: "from Anchor to production",
    items: [
      {
        title: "Use your code components",
        status: "In Progress",
        body: "Compose flows with one shared component model so your canvas matches the exact code your users interact with.",
      },
      {
        title: "Native Tailwind & CSS export",
        status: "Shipped",
        body: "Render auto-layout properties cleanly and inspect CSS variables or utility rules right alongside your artboard.",
      },
      {
        title: "CSS Grid & Flexbox layouts",
        status: "Shipped",
        body: "Responsive frame sizing built directly on web layout rules so design choices hold up cleanly in production.",
      },
      {
        title: "Themes and semantic tokens",
        status: "Shipped",
        body: "Switch cleanly between warm light and obsidian dark palettes with real variable definitions and accessible contrast.",
      },
    ],
  },
  {
    id: "connected",
    heading: "an open, connected design tool",
    items: [
      {
        title: "Connected workspace persistence",
        status: "Shipped",
        body: "Cloud SQL documents and asset storage keep artboards, layers, and snapshots available across sessions.",
      },
      {
        title: "Version checkpoints per file",
        status: "Shipped",
        body: "Save and restore up to 10 snapshots per file on Free and 30 checkpoints per file on Anchor Pro.",
      },
      {
        title: "Direct cloud image hosting",
        status: "Shipped",
        body: "Upload and embed images onto infinite artboards backed directly by global object storage.",
      },
      {
        title: "Browser-native & desktop parity",
        status: "Planned",
        body: "Open the same canvas directly in Chrome or desktop without proprietary binary plugins.",
      },
    ],
  },
  {
    id: "pro-tools",
    heading: "everything you expect from a pro tool",
    items: [
      {
        title: "Full sharing controls",
        status: "Shipped",
        body: "Publish read-only review links for teammates or stakeholders with zero extra viewer seat fees.",
      },
      {
        title: "Pen tool & vector editing",
        status: "Shipped",
        body: "Edit vector paths, crisp strokes, corners, and grouped artboards directly with keyboard shortcuts.",
      },
      {
        title: "Mindful generation on canvas",
        status: "Shipped",
        body: "Explore fast layout variations and starter concepts right in your workspace without boilerplate clutter.",
      },
      {
        title: "Nested folders & quick command palette",
        status: "In Progress",
        body: "Jump between documents, recents, and settings from any screen in a couple of keystrokes.",
      },
    ],
  },
];

export default function RoadmapPage() {
  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#FCFCF9] text-[#010101] dark:bg-[#000000] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-hidden">
        <DraftingRulers />

        <div className="relative z-10 pt-[100px] lg:pt-[120px] pb-24 lg:pb-36">
          <div className="mx-auto w-full max-w-[1080px] min-[1360px]:max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
            {/* Hero architectural box */}
            <div className="relative flex min-h-[240px] lg:min-h-[340px] flex-col justify-end gap-4 p-8 sm:p-12 lg:p-14 border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />
              <p className="text-[14px] font-mono text-[#909090]">
                designing the future &mdash; 2026
              </p>
              <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                Anchor Roadmap
                <br />
                <span className="text-[#909090]">building the open canvas</span>
              </h1>
            </div>

            {/* Categorized Roadmap Sections */}
            <div className="border-x border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              {ROADMAP_SECTIONS.map((section) => (
                <div key={section.id} className="relative border-b border-[#D7D7D6] dark:border-[#222222]">
                  <VertexHandles topLeft={false} topRight={false} />

                  <div className="px-8 sm:px-12 py-8 border-b border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#090909]">
                    <h2 className="text-[22px] sm:text-[26px] font-light tracking-[-0.02em] text-[#010101] dark:text-[#EFEFE4]">
                      {section.heading}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2">
                    {section.items.map((item, idx) => (
                      <div
                        key={item.title}
                        className={`flex flex-col justify-between gap-4 p-8 sm:p-12 border-[#D7D7D6] dark:border-[#222222] lg:odd:border-r ${
                          idx < section.items.length - 2
                            ? "border-b"
                            : "border-b lg:border-b-0"
                        }`}
                      >
                        <div>
                          <div className="mb-3 flex items-center justify-between gap-4">
                            <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                              {item.title}
                            </h3>
                            <span
                              className={`shrink-0 rounded-[4px] border px-2 py-0.5 text-[11px] font-mono ${
                                item.status === "Shipped"
                                  ? "border-[#10B981]/40 text-[#10B981]"
                                  : item.status === "In Progress"
                                  ? "border-[#81ADEC]/40 text-[#2D6FCD] dark:text-[#81ADEC]"
                                  : "border-[#D7D7D6] dark:border-[#262626] text-[#909090]"
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <p className="text-[15px] leading-[25px] text-[#5B5B5B] dark:text-[#909090]">
                            {item.body}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Closing architectural box */}
              <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-6 p-8 sm:p-12 border-b border-[#D7D7D6] dark:border-[#222222]">
                <VertexHandles topLeft={false} topRight={false} />
                <div>
                  <h2 className="text-[18px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Have a feature request for Anchor?
                  </h2>
                  <p className="mt-1 text-[15px] text-[#909090]">
                    Reach out anytime at hello@anchor.uiory.com or start building in the
                    editor today.
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[14px] font-medium text-[#FCFCF9] transition-colors hover:bg-[#181818] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                  >
                    open Anchor
                  </Link>
                  <Link
                    href="/docs"
                    className="text-[14px] text-[#010101]/75 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4]"
                  >
                    docs &rarr;
                  </Link>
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
