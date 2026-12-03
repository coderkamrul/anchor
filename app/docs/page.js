"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Search } from "lucide-react";
import {
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";

const DOC_CATEGORIES = [
  {
    id: "canvas",
    category: "Canvas",
    title: "Frames, layers, and precision layout",
    summary: "Master artboards, nested auto-layout stacks, and alignment guides.",
    body: [
      "Every design document in Anchor opens onto an infinite canvas backed by hardware-accelerated transforms. Create frames with the F key, group nested containers cleanly in the layer tree, and adjust padding or gap directly in the Inspector.",
      "Double-click any frame title to rename an artboard inline, or drag edge handles to test responsive layouts side by side without switching windows.",
    ],
    codeLabel: "Canvas Frame Anatomy",
    code: `artboard: "Hero Section" (1440 x 900)
  ├── stack: Header (61px fixed)
  ├── stack: Editorial Copy (max 600px, 24px gap)
  └── frame: Product Window (aspect 1516/826)`,
  },
  {
    id: "export",
    category: "Export",
    title: "HTML, CSS, SVG, and PNG output",
    summary: "Export production-ready vector assets and clean stylesheet tokens.",
    body: [
      "Anchor maps canvas frames onto semantic HTML & CSS primitives rather than opaque bitmap layers. Copy structured CSS custom properties or export crisp lossless SVG and PNG deliverables directly from your active artboard.",
      "Light and Dark surface definitions stay paired so components export with consistent border hairlines and accessible text contrast.",
    ],
    codeLabel: "tokens.css",
    code: `:root {
  --surface-canvas: #080808;
  --surface-frame: #181818;
  --ink-primary: #efefe4;
  --border-hairline: #222222;
}`,
  },
  {
    id: "tokens",
    category: "Tokens",
    title: "Tokens and appearance modes",
    summary: "Maintain warm Cream light surfaces and Obsidian dark themes.",
    body: [
      "Switch workspace chrome between Dark (#000000 / #181818) and Light (#FCFCF9 / #EFEFE4) using the header toggle or Settings page. Canvas artboards preserve their explicit document colors independent of chrome appearance.",
      "Standardize radius steps (4px controls, 8px rows, 12px windows) and spacing multiples of 4px across shared components.",
    ],
    codeLabel: "Theme Persistence Key",
    code: `localStorage.getItem("canvastool:theme")
// Accepted values: "dark" | "light" | "system"
// Default fallback when unset: "dark"`,
  },
  {
    id: "shortcuts",
    category: "Shortcuts",
    title: "Keyboard shortcuts & workflow",
    summary: "Single-key tool switching, panning, zoom commands, and snapshots.",
    body: [
      "Press V for Select, F for Frame, R for Rectangle, O for Ellipse, and T for Text. Hold Space and drag anywhere on the canvas to pan without losing your active selection.",
      "Press Cmd+Z / Ctrl+Z to undo, or save named snapshot checkpoints from the top inspector bar (up to 10 snapshots per file on Free and 30 on Pro).",
    ],
    codeLabel: "Core Shortcuts",
    code: `V / F / R / T     Select / Frame / Rectangle / Text
Space + Drag      Pan across infinite canvas
Cmd/Ctrl + +/-    Zoom canvas viewport
Cmd/Ctrl + S      Sync immediate cloud checkpoint`,
  },
  {
    id: "billing",
    category: "Billing",
    title: "Anchor Pro & Whop checkout",
    summary: "Managing plan upgrades, intervals, and account deletion.",
    body: [
      "Anchor Free includes up to 5 cloud files, 10 checkpoints per file, and 5 AI generations daily. Upgrading to Pro via Monthly ($15/mo) or Annual ($12/mo) checkout in Whop activates unlimited files and AI capacity automatically upon webhook confirmation.",
      "You can delete your workspace account permanently at any time inside Dashboard -> Settings.",
    ],
    codeLabel: "Webhook Endpoint",
    code: `POST /api/billing/whop/checkout   // Creates authenticated Whop checkout session
POST /api/billing/whop/webhook    // Syncs Pro entitlement state automatically`,
  },
  {
    id: "support",
    category: "Support",
    title: "FAQ & Troubleshooting",
    summary: "Authentication, Google OAuth, and browser tips.",
    body: [
      "Sign in with either Google OAuth or one-time email verification codes delivered directly to your inbox. If you open an external share link without signing in, view-only access loads immediately.",
      "For best pointer accuracy on zoom/pan gestures, ensure hardware acceleration is enabled in Chrome, Safari, Edge, or Firefox.",
    ],
    codeLabel: "Direct Contact",
    code: `Email: hello@anchor.uiory.com
App URL: https://anchor.uiory.com`,
  },
];

export default function DocsPage() {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState(DOC_CATEGORIES[0].id);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_CATEGORIES;
    return DOC_CATEGORIES.filter(
      (item) =>
        item.category.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.body.some((p) => p.toLowerCase().includes(q))
    );
  }, [query]);

  const activeDoc =
    DOC_CATEGORIES.find((d) => d.id === activeId) || DOC_CATEGORIES[0];

  const handleSelectTopic = (id) => {
    setActiveId(id);
    const reader = document.getElementById("docs-reader");
    if (reader) {
      reader.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const copyBlock = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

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
            {/* Bottom-aligned Header Box matching paper.design/docs */}
            <div className="relative flex min-h-[240px] lg:min-h-[340px] flex-col justify-end gap-8 p-8 sm:p-12 lg:p-14 border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />

              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                  Anchor Docs
                  <br />
                  <span className="text-[#909090]">how to use Anchor</span>
                </h1>

                <div className="relative w-full lg:w-[300px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#909090] stroke-[1.5]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search documentation"
                    aria-label="Search documentation"
                    className="h-10 w-full rounded-[4px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#111111] pl-9 pr-3 text-[14px] text-[#010101] dark:text-[#EFEFE4] placeholder:text-[#909090] focus:border-[#2D6FCD] dark:focus:border-[#81ADEC] focus:outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* 2-Column Documentation Topics Grid matching paper.design/docs */}
            <div className="relative border-x border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <div className="grid grid-cols-1 lg:grid-cols-2">
                {filtered.length === 0 ? (
                  <div className="lg:col-span-2 p-12 border-b border-[#D7D7D6] dark:border-[#222222]">
                    <p className="text-[15px] text-[#909090]">
                      No documentation topics matched &ldquo;{query}&rdquo;.
                    </p>
                  </div>
                ) : (
                  filtered.map((item) => {
                    const isSelected = item.id === activeDoc.id;
                    return (
                      <div
                        key={item.id}
                        id={item.id}
                        className="flex min-h-[260px] flex-col items-start justify-between gap-8 p-8 sm:p-12 border-b border-[#D7D7D6] dark:border-[#222222] lg:odd:border-r transition-colors"
                      >
                        <div className="flex flex-col gap-2.5">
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

                        <button
                          type="button"
                          onClick={() => handleSelectTopic(item.id)}
                          className={`inline-flex items-center gap-1.5 rounded-[4px] px-3.5 py-1.5 text-[14px] font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
                            isSelected
                              ? "bg-[#010101] text-[#FCFCF9] dark:bg-[#EFEFE4] dark:text-[#181818]"
                              : "bg-[#EAEAE7] text-[#010101] hover:bg-[#D7D7D6] dark:bg-[#181818] dark:text-[#EFEFE4] dark:hover:bg-[#222222]"
                          }`}
                        >
                          <span>{isSelected ? "reading" : "read more"}</span>
                          <span aria-hidden="true">&rarr;</span>
                        </button>
                      </div>
                    );
                  })
                )}

                {/* Active Topic Reader Panel inside the grid */}
                <div
                  id="docs-reader"
                  className="relative lg:col-span-2 p-8 sm:p-12 lg:p-14 border-b border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#0B0B0B]"
                >
                  <VertexHandles topLeft={false} topRight={false} />
                  <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-8 lg:gap-12">
                    <nav aria-label="Documentation topics" className="flex flex-col gap-1">
                      <div className="mb-2 text-[12px] font-mono text-[#909090]">
                        Index
                      </div>
                      {DOC_CATEGORIES.map((item) => {
                        const active = item.id === activeDoc.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveId(item.id)}
                            className={`flex items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[14px] transition-colors cursor-pointer ${
                              active
                                ? "bg-[#FCFCF9] text-[#010101] font-medium dark:bg-[#181818] dark:text-[#EFEFE4]"
                                : "text-[#5B5B5B] hover:text-[#010101] dark:text-[#909090] dark:hover:text-[#EFEFE4]"
                            }`}
                          >
                            <span>{item.category}</span>
                            {active && (
                              <span className="h-1.5 w-1.5 rounded-[1px] bg-[#2D6FCD] dark:bg-[#81ADEC]" />
                            )}
                          </button>
                        );
                      })}
                    </nav>

                    <article className="flex flex-col gap-5 max-w-[720px]">
                      <div className="text-[13px] font-mono text-[#909090]">
                        {activeDoc.category} / Reference
                      </div>
                      <h3 className="text-[24px] sm:text-[28px] font-light tracking-[-0.02em] text-[#010101] dark:text-[#EFEFE4]">
                        {activeDoc.title}
                      </h3>
                      {activeDoc.body.map((paragraph, i) => (
                        <p
                          key={i}
                          className="text-[15px] leading-[26px] text-[#010101]/80 dark:text-[#EFEFE4]/80"
                        >
                          {paragraph}
                        </p>
                      ))}

                      <div className="mt-2 overflow-hidden rounded-[6px] border border-[#D7D7D6] dark:border-[#242424] bg-[#FCFCF9] dark:bg-[#050505]">
                        <div className="flex items-center justify-between border-b border-[#D7D7D6] dark:border-[#222222] px-4 py-2 text-[12px] font-mono text-[#909090]">
                          <span>{activeDoc.codeLabel}</span>
                          <button
                            type="button"
                            onClick={copyBlock}
                            className="inline-flex items-center gap-1.5 hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors cursor-pointer"
                          >
                            {copiedCode ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-[1.65] text-[#010101] dark:text-[#EFEFE4]">
                          <code>{activeDoc.code}</code>
                        </pre>
                      </div>
                    </article>
                  </div>
                </div>

                {/* Full-span Contact cell matching paper.design/docs */}
                <div className="relative lg:col-span-2 flex min-h-[240px] flex-col items-start justify-between gap-8 p-8 sm:p-12 border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                  <VertexHandles topLeft={false} topRight={false} />
                  <div className="flex flex-col gap-2">
                    <span className="text-[15px] text-[#909090]">Contact</span>
                    <h2 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                      Have more questions?
                    </h2>
                    <p className="text-[15px] text-[#909090]">
                      Reach out to the team and we will get back to you
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-6">
                    <button
                      type="button"
                      onClick={copyTeamEmail}
                      className="text-[15px] text-[#909090] hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors cursor-pointer"
                    >
                      {copiedEmail
                        ? "copied hello@anchor.uiory.com"
                        : "hello@anchor.uiory.com"}
                    </button>
                    <Link
                      href="/dashboard"
                      className="text-[15px] text-[#010101] hover:text-[#2D6FCD] dark:text-[#EFEFE4] dark:hover:text-[#81ADEC] transition-colors"
                    >
                      open workspace &rarr;
                    </Link>
                  </div>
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
