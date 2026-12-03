"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  Code2,
  Copy,
  Database,
  FileCode2,
  Frame,
  Hand,
  Layers,
  MessageSquare,
  MousePointer,
  Play,
  Plus,
  Square,
  Terminal,
  Type,
} from "lucide-react";
import {
  CapabilityMarquee,
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";

const EASE = [0.22, 1, 0.36, 1];

const DOC_TABS = [
  {
    id: "studio",
    name: "Studio Player",
    layers: [
      { id: "hero", label: "Playlist / Desktop", kind: "frame", w: 1075, h: 649, x: 500, y: 471 },
      { id: "cover", label: "Vinyl Artwork", kind: "rect", w: 320, h: 320, x: 540, y: 520 },
      { id: "title", label: "Vinyl Sundays", kind: "text", w: 460, h: 52, x: 896, y: 556 },
      { id: "tracks", label: "Tracklist Stack", kind: "frame", w: 680, h: 240, x: 540, y: 868 },
    ],
  },
  {
    id: "system",
    name: "Design System",
    layers: [
      { id: "hero", label: "Token Sheet / Web", kind: "frame", w: 1200, h: 720, x: 360, y: 310 },
      { id: "cover", label: "Neutral Swatches", kind: "rect", w: 420, h: 160, x: 400, y: 380 },
      { id: "title", label: "Type Scale 56px", kind: "text", w: 540, h: 64, x: 400, y: 580 },
      { id: "tracks", label: "Component Grid", kind: "frame", w: 640, h: 260, x: 400, y: 690 },
    ],
  },
  {
    id: "mobile",
    name: "Mobile V2",
    layers: [
      { id: "hero", label: "Player / Mobile 390", kind: "frame", w: 390, h: 844, x: 640, y: 180 },
      { id: "cover", label: "Compact Cover", kind: "rect", w: 326, h: 240, x: 672, y: 244 },
      { id: "title", label: "Session Header", kind: "text", w: 290, h: 42, x: 672, y: 510 },
      { id: "tracks", label: "Queue Drawer", kind: "frame", w: 326, h: 210, x: 672, y: 580 },
    ],
  },
];

const ACCENTS = [
  { id: "blue", label: "Cobalt", value: "#4C8EEF" },
  { id: "cream", label: "Cream", value: "#EFEFE4" },
  { id: "emerald", label: "Emerald", value: "#10B981" },
];

const DATA_FEEDS = [
  {
    id: "catalog",
    label: "Studio Releases",
    source: "postgres://anchor/releases",
    rows: [
      { title: "Dust on the Needle", sub: "The Worn Grooves", col3: "2024 Vinyl", time: "04:12" },
      { title: "Late Night Tape", sub: "Static & Brass", col3: "Master Take", time: "03:48" },
      { title: "Analog Drift", sub: "North Harbor Trio", col3: "Mono Cut", time: "05:04" },
      { title: "Quiet Frequency", sub: "Studio Room B", col3: "Ambient Press", time: "04:36" },
    ],
  },
  {
    id: "metrics",
    label: "Workspace Metrics",
    source: "api.anchor.uiory.com/metrics",
    rows: [
      { title: "Design Tokens", sub: "Semantic CSS vars", col3: "Synced", time: "14ms" },
      { title: "Vector Artboards", sub: "Active workspace", col3: "Unlimited", time: "60fps" },
      { title: "Cloud Snapshots", sub: "R2 delta storage", col3: "Verified", time: "30 cap" },
      { title: "Share Links", sub: "Read-only CDN", col3: "Public", time: "0ms" },
    ],
  },
];

export default function HomePage() {
  const [activeTabId, setActiveTabId] = useState("studio");
  const [selectedLayerId, setSelectedLayerId] = useState("hero");
  const [artboardRadius, setArtboardRadius] = useState(8);
  const [artboardAccent, setArtboardAccent] = useState("#4C8EEF");
  const [fillTab, setFillTab] = useState("Solid");
  const [codeMode, setCodeMode] = useState("split");
  const [dataFeedId, setDataFeedId] = useState("catalog");
  const [copiedCode, setCopiedCode] = useState(false);

  const activeTab = DOC_TABS.find((t) => t.id === activeTabId) || DOC_TABS[0];
  const selectedLayer =
    activeTab.layers.find((l) => l.id === selectedLayerId) || activeTab.layers[0];
  const activeFeed = DATA_FEEDS.find((f) => f.id === dataFeedId) || DATA_FEEDS[0];

  const liveReactCode = `export function FeatureFrame() {
  return (
    <section
      className="border border-[#222] bg-[#0B0B0B] p-6"
      style={{
        borderRadius: "${artboardRadius}px",
        accentColor: "${artboardAccent}",
      }}
    >
      <header className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-[#EFEFE4]">
          ${selectedLayer.label}
        </span>
        <span className="font-mono text-[11px] text-[#909090]">
          ${selectedLayer.w} x ${selectedLayer.h}
        </span>
      </header>
    </section>
  );
}`;

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(liveReactCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#EFEFE4] text-[#010101] dark:bg-[#181818] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-clip">
        <DraftingRulers />

        {/* Architectural Diagonal Fold #1 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-[1] hidden lg:block"
          style={{ width: "calc(50vw + 960px)", height: "calc(50vw + 960px)" }}
        >
          <div
            className="h-full w-full bg-[#FCFCF9] dark:bg-[#000000]"
            style={{ clipPath: "polygon(0 0, 100% 0, 0 100%)" }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            <line
              x1="100"
              y1="0"
              x2="0"
              y2="100"
              stroke="currentColor"
              className="text-[#D7D7D6] dark:text-[#222222]"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        {/* Architectural Diagonal Fold #2 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 z-[1] hidden lg:block"
          style={{
            top: "2900px",
            width: "calc(50vw + 960px)",
            height: "calc(50vw + 960px)",
          }}
        >
          <div
            className="h-full w-full bg-[#FCFCF9] dark:bg-[#000000]"
            style={{ clipPath: "polygon(0 0, 0 100%, 100% 100%)" }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            <line
              x1="0"
              y1="0"
              x2="100"
              y2="100"
              stroke="currentColor"
              className="text-[#D7D7D6] dark:text-[#222222]"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="relative z-10 pt-[61px]">
          {/* HERO SECTION */}
          <section className="flex w-full flex-col items-center">
            <div className="mx-auto w-full max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
              <div className="flex flex-col py-12 md:py-20 lg:py-24">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className="flex flex-col gap-7"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex max-w-[560px] flex-col lg:max-w-none">
                      <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                        design incredible
                      </h1>
                      <h2 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#909090]">
                        <span className="block">the connected canvas for</span>
                        <span className="block">teams shipping with agents</span>
                      </h2>
                    </div>
                    <p className="max-w-[580px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Anchor connects your teams, agents, code, and real data on a
                      single design space built on web standards, so nothing gets lost
                      in translation
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[15px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 ease-out hover:bg-[#181818] active:scale-[0.97] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                    >
                      open Anchor
                    </Link>
                    <Link
                      href="/pricing"
                      className="text-[15px] text-[#010101]/75 transition-opacity duration-150 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4]"
                    >
                      view pricing <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </motion.div>
              </div>
            </div>

            {/* HERO APPLICATION WINDOW (Real designed artboard + inspector + floating MCP overlay) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE }}
              className="mx-auto w-full max-w-[1322px] px-3 sm:px-7 min-[1360px]:px-0 pb-16 lg:pb-24"
            >
              <div className="flex w-full flex-col overflow-hidden rounded-[12px] border border-[#D7D7D6] dark:border-[#242424] bg-[#EAEAE7] dark:bg-[#141414] shadow-[0_32px_64px_rgba(0,0,0,0.3)]">
                {/* Window Chrome */}
                <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#1B1B1B] px-3 overflow-x-auto scrollbar-none">
                  <div className="flex shrink-0 items-center gap-2 pr-3">
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#3A3A3A]" />
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#3A3A3A]" />
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#3A3A3A]" />
                  </div>

                  <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-[5px] px-2 py-1 text-[12px] font-medium text-[#010101]/80 dark:text-[#EFEFE4]/80">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/brand-logo-dark.png"
                      alt=""
                      width={14}
                      height={14}
                      className="hidden dark:block rounded-[3px] object-cover"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/brand-logo-light.png"
                      alt=""
                      width={14}
                      height={14}
                      className="block dark:hidden rounded-[3px] object-cover"
                    />
                    Dashboard
                  </span>

                  <span className="text-[#909090]/50">/</span>

                  <div className="flex items-center gap-1" role="tablist" aria-label="Workspace tabs">
                    {DOC_TABS.map((tab) => {
                      const active = tab.id === activeTabId;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setActiveTabId(tab.id);
                            setSelectedLayerId(tab.layers[0].id);
                          }}
                          className={`rounded-[5px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? "bg-[#FCFCF9] text-[#010101] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2A2A2A] dark:text-[#EFEFE4]"
                              : "text-[#5B5B5B] hover:text-[#010101] dark:text-[#909090] dark:hover:text-[#EFEFE4]"
                          }`}
                        >
                          {tab.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="ml-auto hidden sm:flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#5B5B5B] dark:text-[#909090]">
                    <span>Saved</span>
                    <span>71%</span>
                    <Link
                      href="/canvas"
                      className="rounded-[4px] bg-[#010101] px-2.5 py-1 font-sans text-[11px] font-medium text-[#FCFCF9] dark:bg-[#EFEFE4] dark:text-[#181818]"
                    >
                      Open Editor
                    </Link>
                  </div>
                </div>

                {/* Main Editor Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-[210px_1fr_258px] min-h-[520px] lg:min-h-[600px]">
                  {/* Left: Pages + Layers */}
                  <aside className="hidden lg:flex flex-col border-r border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#171717] p-3 text-[12px]">
                    <div className="mb-3 flex items-center justify-between px-1.5 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                      <span>Pages</span>
                      <Plus className="h-3.5 w-3.5 stroke-[1.5]" />
                    </div>
                    <div className="mb-4 flex flex-col gap-0.5 text-[#5B5B5B] dark:text-[#909090]">
                      <div className="flex h-6 items-center justify-between rounded-[4px] px-2 text-[#010101] dark:text-[#EFEFE4] bg-black/5 dark:bg-white/5">
                        <span>Desktop</span>
                        <Check className="h-3 w-3" />
                      </div>
                      <div className="flex h-6 items-center rounded-[4px] px-2">Mobile</div>
                      <div className="flex h-6 items-center rounded-[4px] px-2">Benchmark</div>
                    </div>

                    <div className="mb-2 flex items-center justify-between px-1.5 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 stroke-[1.5]" />
                        Layers
                      </span>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {activeTab.layers.map((layer, index) => {
                        const isSel = layer.id === selectedLayer.id;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => setSelectedLayerId(layer.id)}
                            style={{ paddingLeft: index === 0 ? 8 : 20 }}
                            className={`flex h-7 items-center gap-2 rounded-[5px] pr-2 text-left transition-colors cursor-pointer ${
                              isSel
                                ? "bg-[#4C8EEF]/15 text-[#2D6FCD] dark:text-[#81ADEC]"
                                : "text-[#010101]/75 hover:bg-black/5 dark:text-[#EFEFE4]/75 dark:hover:bg-white/5"
                            }`}
                          >
                            {layer.kind === "frame" ? (
                              <Frame className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
                            ) : layer.kind === "text" ? (
                              <Type className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
                            ) : (
                              <Square className="h-3.5 w-3.5 shrink-0 stroke-[1.5]" />
                            )}
                            <span className="truncate">{layer.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-auto border-t border-[#D7D7D6] dark:border-[#242424] pt-2.5 flex items-center justify-between px-1.5 text-[11px] text-[#909090]">
                      <span>What&apos;s new</span>
                      <span>v2.4</span>
                    </div>
                  </aside>

                  {/* Center: Tool Rail + REAL Designed Canvas Artboard */}
                  <div className="relative flex overflow-hidden bg-[#E5E5E1] dark:bg-[#0D0D0D]">
                    {/* Vertical Tool Rail */}
                    <div className="hidden sm:flex w-10 shrink-0 flex-col items-center gap-2 border-r border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#171717] py-3 text-[#5B5B5B] dark:text-[#909090]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-[#FCFCF9] text-[#010101] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2A2A2A] dark:text-[#EFEFE4]">
                        <MousePointer className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px]">
                        <Hand className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px]">
                        <Frame className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px]">
                        <Square className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px]">
                        <Type className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px]">
                        <MessageSquare className="h-3.5 w-3.5 stroke-[1.5]" />
                      </span>
                    </div>

                    <div className="relative flex flex-1 items-center justify-center p-5 sm:p-8 lg:p-10">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 paper-grid-10 opacity-45"
                      />

                      {/* REAL Designed Product Artboard (Rich Media Studio UI, zero grey boxes!) */}
                      <motion.div
                        key={activeTabId}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="relative z-10 w-full max-w-[660px]"
                      >
                        <div className="mb-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#5B5B5B] dark:text-[#909090]">
                          <span>{selectedLayer.label}</span>
                          <span>
                            {selectedLayer.w} x {selectedLayer.h}
                          </span>
                        </div>

                        {/* Designed Artboard inside vector selection */}
                        <div
                          onClick={() => setSelectedLayerId(activeTab.layers[0].id)}
                          style={{ borderRadius: `${artboardRadius}px` }}
                          className={`relative border bg-[#0E131F] text-[#EFEFE4] shadow-[0_24px_48px_rgba(0,0,0,0.45)] transition-[border-radius,border-color] cursor-pointer overflow-hidden ${
                            selectedLayer.id === activeTab.layers[0].id
                              ? "border-[#4C8EEF]"
                              : "border-[#2B3345]"
                          }`}
                        >
                          {selectedLayer.id === activeTab.layers[0].id && (
                            <>
                              <span className="absolute -top-1 -left-1 z-20 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9]" />
                              <span className="absolute -top-1 -right-1 z-20 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9]" />
                              <span className="absolute -bottom-1 -left-1 z-20 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9]" />
                              <span className="absolute -bottom-1 -right-1 z-20 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9]" />
                            </>
                          )}

                          {/* Simulated designed Web App Header */}
                          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-[12px]">
                            <div className="flex items-center gap-2 font-medium">
                              <span className="h-2.5 w-2.5 rounded-full bg-white" />
                              <span>Northbound</span>
                            </div>
                            <div className="rounded-full bg-white/10 px-3 py-1 text-[11px] text-white/70">
                              Search tracks...
                            </div>
                          </div>

                          {/* Simulated Album / Playlist Hero inside Artboard */}
                          <div className="flex flex-col sm:flex-row gap-5 p-6 bg-gradient-to-b from-[#172136] to-[#0E131F]">
                            {/* Vinyl sleeve graphic (pure CSS geometric vinyl record craft) */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLayerId(activeTab.layers[1].id);
                              }}
                              style={{ borderRadius: `${Math.max(4, artboardRadius - 2)}px` }}
                              className={`relative flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden bg-[#1D283A] border transition-colors ${
                                selectedLayer.id === activeTab.layers[1].id
                                  ? "border-[#4C8EEF]"
                                  : "border-white/15"
                              }`}
                            >
                              <div className="h-24 w-24 rounded-full border border-white/15 bg-[#090C12] flex items-center justify-center">
                                <div className="h-14 w-14 rounded-full border border-white/10 flex items-center justify-center">
                                  <div
                                    className="h-5 w-5 rounded-full"
                                    style={{ backgroundColor: artboardAccent }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-1 flex-col justify-between gap-3">
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedLayerId(activeTab.layers[2].id);
                                }}
                                className={`rounded-[4px] border p-1.5 -m-1.5 transition-colors ${
                                  selectedLayer.id === activeTab.layers[2].id
                                    ? "border-[#4C8EEF] bg-[#4C8EEF]/10"
                                    : "border-transparent"
                                }`}
                              >
                                <div className="text-[11px] font-mono text-white/60">
                                  Agu Segui &middot; 10 tracks &middot; 46 min
                                </div>
                                <div className="mt-1 text-[28px] sm:text-[32px] font-light tracking-[-0.02em] leading-none text-white">
                                  {activeTab.id === "system"
                                    ? "Semantic Color Scale"
                                    : activeTab.id === "mobile"
                                    ? "Late Night Mix"
                                    : "Vinyl Sundays"}
                                </div>
                                <p className="mt-2 text-[12px] text-white/65 leading-[1.4]">
                                  Warm, nostalgic lo-fi and ambient guitar pressed for
                                  quiet weekend mornings.
                                </p>
                              </div>

                              <div className="flex items-center gap-2.5 pt-1">
                                <button
                                  type="button"
                                  style={{
                                    backgroundColor: artboardAccent,
                                    color:
                                      artboardAccent === "#EFEFE4" ? "#010101" : "#FFFFFF",
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-medium"
                                >
                                  <Play className="h-3 w-3 fill-current" />
                                  Play session
                                </button>
                                <span className="rounded-full border border-white/15 px-3 py-1.5 text-[11px] text-white/75">
                                  Follow
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Real Tracklist Table inside Artboard */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLayerId(activeTab.layers[3].id);
                            }}
                            className={`border-t border-white/10 px-6 py-4 transition-colors ${
                              selectedLayer.id === activeTab.layers[3].id
                                ? "bg-[#4C8EEF]/10"
                                : "bg-[#0B0F1A]"
                            }`}
                          >
                            <div className="mb-2 grid grid-cols-[24px_1fr_auto] text-[10px] font-mono text-white/40">
                              <span>#</span>
                              <span>TITLE</span>
                              <span>TIME</span>
                            </div>
                            {[
                              { n: "1", title: "Dust on the Needle", artist: "The Worn Grooves", dur: "04:12" },
                              { n: "2", title: "Midnight Tape", artist: "Static & Brass", dur: "03:48" },
                              { n: "3", title: "Analog Drift", artist: "North Harbor", dur: "05:04" },
                            ].map((row) => (
                              <div
                                key={row.n}
                                className="grid grid-cols-[24px_1fr_auto] items-center py-1.5 text-[12px] border-t border-white/5"
                              >
                                <span className="font-mono text-[11px] text-white/45">
                                  {row.n}
                                </span>
                                <span className="truncate text-white/90">
                                  {row.title}{" "}
                                  <span className="text-white/45">&mdash; {row.artist}</span>
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-white/50">
                                  {row.dur}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>

                      {/* Floating Studio Command Window (echoing editorial workflow card) */}
                      <div className="hidden md:block absolute bottom-4 left-4 z-20 w-[290px] rounded-[8px] border border-[#2C2C2C] bg-[#121212]/95 text-[#EFEFE4] shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden">
                        <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2 text-[11px] font-mono text-[#909090]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#333]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#333]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#333]" />
                          <span className="ml-1.5 text-[#A8A8A8]">
                            ../studio/northbound-app
                          </span>
                        </div>
                        <div className="p-3.5 font-mono text-[11px] leading-[1.65] text-[#909090]">
                          <div className="text-[#4C8EEF]">
                            &bull; anchor.create_artboard(&ldquo;{selectedLayer.label}&rdquo;)
                          </div>
                          <div>
                            &nbsp;&nbsp;size: {selectedLayer.w}&times;{selectedLayer.h} &middot; radius {artboardRadius}px
                          </div>
                          <div className="text-[#10B981]">
                            &bull; anchor.write_html(&ldquo;Vinyl Sundays&rdquo;)
                          </div>
                          <div>&nbsp;&nbsp;accent: {artboardAccent} &middot; synced</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Inspector (Authentic Dense Canvas Controls) */}
                  <aside className="flex flex-col gap-4 border-t lg:border-t-0 lg:border-l border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#171717] p-4 text-[12px]">
                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-1.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#F5F5F2] dark:border-[#171717] bg-[#4C8EEF] text-[10px] font-medium text-white">
                          K
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#F5F5F2] dark:border-[#171717] bg-[#10B981] text-[10px] font-medium text-white">
                          A
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={copySnippet}
                        className="rounded-[4px] border border-[#D7D7D6] dark:border-[#2C2C2C] bg-[#FCFCF9] dark:bg-[#222222] px-2.5 py-1 text-[11px] font-medium text-[#010101] dark:text-[#EFEFE4] cursor-pointer"
                      >
                        {copiedCode ? "Copied code" : "Copy link"}
                      </button>
                    </div>

                    <div className="border-t border-[#D7D7D6] dark:border-[#242424] pt-3">
                      <div className="mb-2 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        Layout
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums">
                        <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] px-2 py-1">
                          <span className="text-[#909090]">X</span>
                          <span>{selectedLayer.x}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] px-2 py-1">
                          <span className="text-[#909090]">Y</span>
                          <span>{selectedLayer.y}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] px-2 py-1">
                          <span className="text-[#909090]">W</span>
                          <span>{selectedLayer.w}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] px-2 py-1">
                          <span className="text-[#909090]">H</span>
                          <span>{selectedLayer.h}</span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#D7D7D6] dark:border-[#242424] pt-3">
                      <div className="mb-2 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        Flex
                      </div>
                      <div className="grid grid-cols-[1fr_72px] gap-2 items-center">
                        <div className="flex flex-col gap-1.5">
                          <div className="grid grid-cols-2 gap-1">
                            <span className="flex h-6 items-center justify-center rounded-[4px] border border-[#D7D7D6] dark:border-[#2A2A2A] bg-[#FCFCF9] dark:bg-[#222222] text-[11px] font-mono">
                              &rarr;
                            </span>
                            <span className="flex h-6 items-center justify-center rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] text-[11px] font-mono text-[#909090]">
                              &darr;
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] px-2 py-1 font-mono text-[10px] tabular-nums">
                            <span className="text-[#909090]">Gap</span>
                            <span>16</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] p-2">
                          {Array.from({ length: 9 }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 w-1.5 rounded-full mx-auto ${
                                idx === 0
                                  ? "bg-[#4C8EEF]"
                                  : "bg-[#D7D7D6] dark:bg-[#444444]"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#D7D7D6] dark:border-[#242424] pt-3">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        <span>Radius</span>
                        <span className="font-mono tabular-nums">{artboardRadius}px</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[0, 8, 16].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setArtboardRadius(r)}
                            className={`h-7 rounded-[4px] border font-mono text-[11px] tabular-nums transition-colors cursor-pointer ${
                              artboardRadius === r
                                ? "border-[#4C8EEF] bg-[#4C8EEF]/10 text-[#2D6FCD] dark:text-[#81ADEC]"
                                : "border-[#D7D7D6] dark:border-[#262626] text-[#5B5B5B] dark:text-[#909090]"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[#D7D7D6] dark:border-[#242424] pt-3">
                      <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        <span>Fill</span>
                        <div className="flex gap-2 text-[10px]">
                          {["Solid", "Gradient"].map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setFillTab(mode)}
                              className={`cursor-pointer ${
                                fillTab === mode
                                  ? "text-[#010101] dark:text-[#EFEFE4]"
                                  : "text-[#909090]"
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {ACCENTS.map((sw) => (
                          <button
                            key={sw.id}
                            type="button"
                            aria-label={sw.label}
                            onClick={() => setArtboardAccent(sw.value)}
                            className={`h-7 flex-1 rounded-[4px] border transition-transform active:scale-[0.97] cursor-pointer ${
                              artboardAccent === sw.value
                                ? "border-[#4C8EEF] ring-1 ring-[#4C8EEF]"
                                : "border-[#D7D7D6] dark:border-[#262626]"
                            }`}
                            style={{ backgroundColor: sw.value }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="mt-auto border-t border-[#D7D7D6] dark:border-[#242424] pt-3">
                      <Link
                        href="/canvas"
                        className="flex h-8 w-full items-center justify-center rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1E1E1E] font-medium text-[#010101] dark:text-[#EFEFE4] hover:border-[#909090] transition-colors"
                      >
                        Try live canvas &rarr;
                      </Link>
                    </div>
                  </aside>
                </div>
              </div>
            </motion.div>
          </section>

          {/* ARCHITECTURAL BLUEPRINT GRID */}
          <section className="mx-auto w-full max-w-[1080px] min-[1360px]:max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0 pb-24 lg:pb-32">
            <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-[#D7D7D6] dark:border-[#222222]">
              {/* CELL 1: Capabilities Strip + Introducing Anchor Desktop */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-transparent">
                <VertexHandles />
                <div className="flex flex-col items-center pt-16 pb-10 px-6 text-center">
                  <p className="mb-8 text-[15px] font-medium text-[#909090]">
                    built for teams shipping production design systems
                  </p>
                  <div className="w-full max-w-[960px]">
                    <CapabilityMarquee />
                  </div>
                </div>

                {/* Introducing Anchor Desktop */}
                <div className="relative overflow-hidden px-6 py-16 md:py-24 flex flex-col items-center text-center">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 320"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-25 dark:opacity-20"
                    fill="none"
                  >
                    <circle
                      cx="400"
                      cy="320"
                      r="270"
                      stroke="currentColor"
                      strokeDasharray="4 6"
                      className="text-[#909090]"
                    />
                    <circle
                      cx="400"
                      cy="320"
                      r="180"
                      stroke="currentColor"
                      className="text-[#909090]"
                    />
                  </svg>

                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="relative z-10 flex flex-col items-center gap-6"
                  >
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[48px] font-light leading-[1.05] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      Introducing Anchor Desktop
                      <span className="block text-[#909090]">
                        a fully connected canvas, a whole new workflow
                      </span>
                    </h2>
                    <p className="max-w-[560px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Anchor Desktop unlocks a connected design workflow that links your
                      visual artboards with your apps, agents, and repositories
                    </p>

                    {/* Clean Tool Tile Strip echoing desktop workflow dock */}
                    <div className="flex items-center gap-2 rounded-[14px] border border-[#D7D7D6] dark:border-[#242424] bg-[#FCFCF9] dark:bg-[#0D0D0D] p-2">
                      {[
                        { icon: Frame, label: "Frames" },
                        { icon: Code2, label: "Tokens" },
                        { icon: Terminal, label: "CLI Sync" },
                        { icon: Database, label: "Live Data" },
                      ].map((tool, i) => {
                        const Icon = tool.icon;
                        return (
                          <span
                            key={tool.label}
                            title={tool.label}
                            className={`flex h-11 w-11 items-center justify-center rounded-[10px] border transition-colors ${
                              i === 1
                                ? "border-[#4C8EEF] bg-[#4C8EEF]/15 text-[#2D6FCD] dark:text-[#81ADEC]"
                                : "border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#171717] text-[#010101] dark:text-[#EFEFE4]"
                            }`}
                          >
                            <Icon className="h-5 w-5 stroke-[1.5]" />
                          </span>
                        );
                      })}
                    </div>

                    <Link
                      href="/dashboard"
                      className="mt-1 inline-flex items-center justify-center rounded-[4px] bg-[#2D6FCD] px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-[#4C8EEF]"
                    >
                      open Anchor workspace
                    </Link>
                  </motion.div>
                </div>
              </div>

              {/* CELL 2: Design to code and back */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="flex flex-col items-center px-6 py-16 md:py-20 text-center">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col items-center gap-5"
                  >
                    <p className="text-[15px] text-[#909090]">
                      design to code and back
                    </p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      finally a continuous loop,
                      <br />
                      from Anchor to code and back
                    </h2>
                    <p className="max-w-[580px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Sync design tokens, styles, and layout components between your
                      codebase and your canvas &mdash; one source of truth, always
                      current
                    </p>
                  </motion.div>
                </div>

                {/* FULL IDE + CANVAS SYNC STAGE (No flat grey boxes) */}
                <div className="px-4 sm:px-10 pb-12 lg:pb-16">
                  <div className="relative overflow-hidden rounded-[10px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#0E0E0E] shadow-[0_24px_48px_rgba(0,0,0,0.28)]">
                    {/* Top IDE + Canvas Mode Strip */}
                    <div className="flex items-center justify-between border-b border-[#D7D7D6] dark:border-[#222222] bg-[#EAEAE7] dark:bg-[#171717] px-4 py-2.5">
                      <div className="flex items-center gap-2 text-[12px] font-mono text-[#5B5B5B] dark:text-[#909090]">
                        <FileCode2 className="h-3.5 w-3.5 text-[#4C8EEF]" />
                        <span>components/FeatureFrame.tsx</span>
                      </div>
                      <div className="flex items-center gap-1 rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] p-0.5 text-[11px]">
                        {[
                          { id: "split", label: "Canvas + Code" },
                          { id: "code", label: "Code Only" },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setCodeMode(m.id)}
                            className={`rounded-[3px] px-2.5 py-1 transition-colors cursor-pointer ${
                              codeMode === m.id
                                ? "bg-[#FCFCF9] text-[#010101] dark:bg-[#262626] dark:text-[#EFEFE4]"
                                : "text-[#909090]"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[380px]">
                      {codeMode === "split" && (
                        <div className="relative flex flex-col justify-between p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222] bg-[#EAEAE7] dark:bg-[#0B0B0B]">
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 paper-grid-10 opacity-50"
                          />
                          <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#909090]">
                            <span>Live Canvas Target</span>
                            <span>{selectedLayer.w} x {selectedLayer.h}</span>
                          </div>
                          <div
                            style={{ borderRadius: `${artboardRadius}px` }}
                            className="relative z-10 my-6 border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#141414] p-6"
                          >
                            <div className="flex items-center justify-between mb-4">
                              <span className="text-[15px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                                {selectedLayer.label}
                              </span>
                              <span
                                className="h-2.5 w-2.5 rounded-[2px]"
                                style={{ backgroundColor: artboardAccent }}
                              />
                            </div>
                            <p className="text-[13px] leading-[22px] text-[#5B5B5B] dark:text-[#909090]">
                              Rendered natively in HTML &amp; CSS. Every layout prop
                              stays synchronized with the component file on the right.
                            </p>
                          </div>
                          <div className="relative z-10 flex items-center gap-2 text-[11px] font-mono text-[#10B981]">
                            <span>&bull; bi-directional sync active</span>
                          </div>
                        </div>
                      )}

                      <div
                        className={`flex flex-col justify-between bg-[#080808] p-6 sm:p-8 text-[#EFEFE4] ${
                          codeMode === "code" ? "lg:col-span-2" : ""
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-mono text-[#909090]">
                            FeatureFrame.tsx
                          </span>
                          <button
                            type="button"
                            onClick={copySnippet}
                            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#242424] px-2.5 py-1 text-[11px] text-[#909090] hover:text-[#EFEFE4] transition-colors cursor-pointer"
                          >
                            {copiedCode ? (
                              <>
                                <Check className="h-3 w-3 text-[#10B981]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy TSX
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="my-5 overflow-x-auto font-mono text-[13px] leading-[1.65] text-[#EFEFE4]/90">
                          <code>{liveReactCode}</code>
                        </pre>
                        <div className="text-[11px] font-mono text-[#909090]">
                          Edit radius or accent in the Hero inspector above to update live
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* CELL 3 & 4 */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  connect any workflow to your canvas
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Work in a shared layer that moves fluidly from vector frames to
                  clean stylesheet code and back
                </p>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  design and code, one language
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Web-native canvas semantics mean exported CSS variables and SVG
                  geometry match what browsers actually render
                </p>
              </div>

              {/* CELL 5: GOOD BYE LOREM IPSUM — Connected to real content */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="px-6 py-16 md:px-14 md:pt-20 md:pb-12">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col gap-5 max-w-[680px]"
                  >
                    <p className="text-[15px] text-[#909090]">good bye lorem ipsum</p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      connected to real content,
                      <br />
                      real data, from anywhere
                    </h2>
                    <p className="text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Design directly with structured records and live tables instead of
                      repeated placeholder copy
                    </p>
                  </motion.div>

                  {/* Interactive Real Data Canvas Window */}
                  <div className="mt-10 overflow-hidden rounded-[10px] border border-[#D7D7D6] dark:border-[#242424] bg-[#FCFCF9] dark:bg-[#0C0C0C]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#161616] px-4 py-2.5">
                      <span className="font-mono text-[12px] text-[#909090]">
                        {activeFeed.source}
                      </span>
                      <div className="flex items-center gap-1 rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] p-0.5 text-[11px]">
                        {DATA_FEEDS.map((feed) => (
                          <button
                            key={feed.id}
                            type="button"
                            onClick={() => setDataFeedId(feed.id)}
                            className={`rounded-[3px] px-2.5 py-1 transition-colors cursor-pointer ${
                              feed.id === dataFeedId
                                ? "bg-[#FCFCF9] text-[#010101] dark:bg-[#262626] dark:text-[#EFEFE4]"
                                : "text-[#909090]"
                            }`}
                          >
                            {feed.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="divide-y divide-[#D7D7D6] dark:divide-[#1E1E1E]">
                      {activeFeed.rows.map((row) => (
                        <div
                          key={row.title}
                          className="grid grid-cols-[1fr_auto] sm:grid-cols-[2fr_1.5fr_1fr_auto] items-center gap-4 px-5 py-3.5 text-[14px]"
                        >
                          <span className="font-medium text-[#010101] dark:text-[#EFEFE4]">
                            {row.title}
                          </span>
                          <span className="hidden sm:block text-[#5B5B5B] dark:text-[#909090]">
                            {row.sub}
                          </span>
                          <span className="hidden sm:block text-[#909090]">
                            {row.col3}
                          </span>
                          <span className="font-mono text-[12px] tabular-nums text-[#2D6FCD] dark:text-[#81ADEC]">
                            {row.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* CELL 6: ANTI-SLOP — Real Multi-Breakpoint Production Screens (ZERO grey wireframe boxes!) */}
              <div className="relative md:col-span-2 overflow-hidden border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#0D0D0D]">
                <VertexHandles />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 paper-grid-10 opacity-45"
                />
                <div className="relative z-10 px-6 py-16 md:px-14 md:py-24">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col gap-5 max-w-[680px]"
                  >
                    <p className="text-[15px] text-[#909090]">anti-slop</p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      hand off boilerplate work,
                      <br />
                      focus on the human touch
                    </h2>
                    <p className="text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Compare real desktop, tablet, and mobile screens side by side on
                      one canvas with live typography and selection measurements
                    </p>
                  </motion.div>

                  {/* Real Designed Breakpoint Artboards (Desktop + Tablet + Mobile with actual content) */}
                  <div className="mt-12 grid grid-cols-1 lg:grid-cols-[1.55fr_1fr_0.75fr] gap-5 items-end">
                    {/* Desktop 1440 Real Designed Artboard */}
                    <div className="rounded-[8px] border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#111111] p-5 shadow-[0_18px_40px_rgba(0,0,0,0.2)]">
                      <div className="mb-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#4C8EEF]">
                        <span>Desktop / 1440px</span>
                        <span>gap 16</span>
                      </div>
                      <div className="rounded-[6px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#080808] p-4">
                        <div className="flex items-center justify-between border-b border-[#D7D7D6] dark:border-[#222222] pb-2.5 text-[11px]">
                          <span className="font-medium text-[#010101] dark:text-[#EFEFE4]">
                            Studio Overview
                          </span>
                          <span className="font-mono text-[#909090]">v2.4</span>
                        </div>
                        <div className="mt-3 grid grid-cols-3 gap-2.5">
                          <div className="rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] p-2.5">
                            <div className="text-[10px] text-[#909090]">Components</div>
                            <div className="mt-1 font-mono text-[16px] tabular-nums font-medium text-[#010101] dark:text-[#EFEFE4]">
                              128
                            </div>
                          </div>
                          <div className="rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] p-2.5">
                            <div className="text-[10px] text-[#909090]">Tokens</div>
                            <div className="mt-1 font-mono text-[16px] tabular-nums font-medium text-[#2D6FCD] dark:text-[#81ADEC]">
                              42
                            </div>
                          </div>
                          <div className="rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] p-2.5">
                            <div className="text-[10px] text-[#909090]">Sync</div>
                            <div className="mt-1 font-mono text-[16px] tabular-nums font-medium text-[#10B981]">
                              14ms
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Tablet 768 Real Designed Artboard */}
                    <div className="rounded-[8px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#111111] p-4">
                      <div className="mb-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#909090]">
                        <span>Tablet / 768px</span>
                        <span>2 cols</span>
                      </div>
                      <div className="rounded-[6px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#080808] p-3.5">
                        <div className="text-[12px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                          Studio Overview
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <div className="rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] p-2">
                            <div className="text-[10px] text-[#909090]">Components</div>
                            <div className="font-mono text-[14px] tabular-nums">128</div>
                          </div>
                          <div className="rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] p-2">
                            <div className="text-[10px] text-[#909090]">Tokens</div>
                            <div className="font-mono text-[14px] tabular-nums text-[#81ADEC]">
                              42
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mobile 390 Real Designed Artboard */}
                    <div className="rounded-[8px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#111111] p-4">
                      <div className="mb-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#909090]">
                        <span>Mobile / 390px</span>
                        <span>stack</span>
                      </div>
                      <div className="rounded-[6px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#080808] p-3">
                        <div className="text-[11px] font-medium text-[#010101] dark:text-[#EFEFE4] mb-2">
                          Studio
                        </div>
                        <div className="flex items-center justify-between rounded-[4px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#141414] px-2.5 py-2 text-[11px]">
                          <span className="text-[#909090]">Components</span>
                          <span className="font-mono tabular-nums">128</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* CELL 7: Closing CTA Cell */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] px-6 py-20 md:py-28 text-center">
                <VertexHandles />
                <div className="mx-auto flex max-w-[680px] flex-col items-center gap-5">
                  <p className="text-[15px] text-[#909090]">close the gap</p>
                  <h2 className="text-[32px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                    the full-circle workflow for
                    <br />
                    humans and production code
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-6">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[15px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 hover:bg-[#181818] active:scale-[0.97] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                    >
                      open Anchor
                    </Link>
                    <Link
                      href="/roadmap"
                      className="text-[15px] text-[#010101]/75 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4]"
                    >
                      view roadmap <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* CELL 8 & 9: Bottom Navigation Cards */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12 flex flex-col justify-between gap-6">
                <VertexHandles />
                <div>
                  <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Anchor Roadmap
                  </h3>
                  <p className="mt-2 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                    Take a peek at what is coming next across CSS layouts, design
                    tokens, and vector tooling.
                  </p>
                </div>
                <Link
                  href="/roadmap"
                  className="text-[14px] font-medium text-[#010101] hover:text-[#2D6FCD] dark:text-[#EFEFE4] dark:hover:text-[#81ADEC] transition-colors"
                >
                  view the roadmap &rarr;
                </Link>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12 flex flex-col justify-between gap-6">
                <VertexHandles />
                <div>
                  <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Documentation &amp; Guides
                  </h3>
                  <p className="mt-2 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                    Learn keyboard shortcuts, token structure, SVG export, and account
                    billing details.
                  </p>
                </div>
                <Link
                  href="/docs"
                  className="text-[14px] font-medium text-[#010101] hover:text-[#2D6FCD] dark:text-[#EFEFE4] dark:hover:text-[#81ADEC] transition-colors"
                >
                  explore docs &rarr;
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
