"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Check,
  Copy,
  Frame,
  Layers,
  MousePointer,
  Plus,
  Square,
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
    id: "landing",
    name: "Landing V2",
    layers: [
      { id: "hero", label: "Hero Container", kind: "frame", w: 680, h: 360, x: 48, y: 40 },
      { id: "title", label: "Display Headline", kind: "text", w: 420, h: 56, x: 76, y: 76 },
      { id: "cta", label: "Action Row", kind: "frame", w: 220, h: 38, x: 76, y: 184 },
      { id: "meta", label: "Grid Coordinates", kind: "rect", w: 520, h: 96, x: 76, y: 248 },
    ],
  },
  {
    id: "tokens",
    name: "Tokens",
    layers: [
      { id: "hero", label: "Surface Scale", kind: "frame", w: 680, h: 360, x: 48, y: 40 },
      { id: "title", label: "Cream #EFEFE4", kind: "rect", w: 320, h: 64, x: 76, y: 76 },
      { id: "cta", label: "Blue #4C8EEF", kind: "rect", w: 240, h: 40, x: 76, y: 164 },
      { id: "meta", label: "Hairline #222222", kind: "text", w: 460, h: 80, x: 76, y: 232 },
    ],
  },
  {
    id: "mobile",
    name: "Mobile 390",
    layers: [
      { id: "hero", label: "iPhone Frame", kind: "frame", w: 320, h: 390, x: 200, y: 24 },
      { id: "title", label: "Compact Title", kind: "text", w: 240, h: 48, x: 240, y: 68 },
      { id: "cta", label: "Bottom Bar", kind: "frame", w: 240, h: 42, x: 240, y: 310 },
      { id: "meta", label: "List Row", kind: "rect", w: 240, h: 92, x: 240, y: 152 },
    ],
  },
];

const SHORTCUTS = [
  { key: "V", label: "Select" },
  { key: "F", label: "Frame" },
  { key: "R", label: "Rectangle" },
  { key: "T", label: "Text" },
  { key: "Space", label: "Pan Canvas" },
];

const ACCENTS = [
  { id: "blue", label: "Anchor Blue", value: "#4C8EEF" },
  { id: "cream", label: "Warm Cream", value: "#EFEFE4" },
  { id: "emerald", label: "Emerald", value: "#10B981" },
];

export default function HomePage() {
  const [activeTabId, setActiveTabId] = useState("landing");
  const [selectedLayerId, setSelectedLayerId] = useState("hero");
  const [artboardRadius, setArtboardRadius] = useState(8);
  const [artboardAccent, setArtboardAccent] = useState("#4C8EEF");
  const [tokenTheme, setTokenTheme] = useState("obsidian");
  const [copiedCode, setCopiedCode] = useState(false);

  const activeTab = DOC_TABS.find((t) => t.id === activeTabId) || DOC_TABS[0];
  const selectedLayer =
    activeTab.layers.find((l) => l.id === selectedLayerId) || activeTab.layers[0];

  const tokenCss =
    tokenTheme === "obsidian"
      ? `:root {\n  --surface-canvas: #080808;\n  --surface-frame: #181818;\n  --ink-primary: #efefe4;\n  --border-hairline: #222222;\n  --accent-focus: ${artboardAccent};\n  --radius-frame: ${artboardRadius}px;\n}`
      : `:root {\n  --surface-canvas: #fcfcf9;\n  --surface-frame: #efefe4;\n  --ink-primary: #010101;\n  --border-hairline: #d7d7d6;\n  --accent-focus: #2d6fcd;\n  --radius-frame: ${artboardRadius}px;\n}`;

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(tokenCss);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#EFEFE4] text-[#010101] dark:bg-[#181818] dark:text-[#EFEFE4]">
      <MarketingHeader />

      {/* Diagonal Paper Architectural Planes Behind Main Canvas */}
      <main className="relative w-full overflow-clip">
        <DraftingRulers />

        {/* Upper-left triangular architectural fold (#000000 dark / #FCFCF9 light) */}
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

        {/* Lower diagonal fold for alternating architectural contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 z-[1] hidden lg:block"
          style={{
            top: "2720px",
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
          {/* HERO COPY */}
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
                    <div className="flex max-w-[540px] flex-col lg:max-w-none">
                      <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                        design incredible
                      </h1>
                      <h2 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#909090]">
                        <span className="block">the connected canvas for</span>
                        <span className="block">teams shipping with agents</span>
                      </h2>
                    </div>
                    <p className="max-w-[580px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Anchor connects your teams, agents, code, and real data on a single
                      design space built on web standards, so nothing gets lost in
                      translation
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
                      className="text-[15px] text-[#010101]/70 transition-opacity duration-150 hover:text-[#010101] dark:text-[#EFEFE4]/70 dark:hover:text-[#EFEFE4]"
                    >
                      view pricing <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </motion.div>
              </div>
            </div>

            {/* HERO PRODUCT WINDOW (Authentic Anchor Studio Viewport) */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE }}
              className="mx-auto w-full max-w-[1322px] px-3 sm:px-7 min-[1360px]:px-0 pb-16 lg:pb-24"
            >
              <div className="flex w-full flex-col overflow-hidden rounded-[12px] border border-[#D7D7D6] dark:border-[#242424] bg-[#EAEAE7] dark:bg-[#141414] shadow-[0_32px_64px_rgba(0,0,0,0.22)]">
                {/* Application Window Chrome (matching Paper top bar structure) */}
                <div className="flex h-10 shrink-0 items-center gap-2 border-b border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#181818] px-3 overflow-x-auto scrollbar-none">
                  <div className="flex shrink-0 items-center gap-2 pr-3">
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#323232]" />
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#323232]" />
                    <span className="h-3 w-3 rounded-full bg-[#D7D7D6] dark:bg-[#323232]" />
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
                    Anchor Studio
                  </span>

                  <span className="text-[#909090]/50">/</span>

                  <div className="flex items-center gap-1" role="tablist" aria-label="Canvas documents">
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
                              ? "bg-[#FCFCF9] text-[#010101] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:text-[#EFEFE4]"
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
                    <span>100%</span>
                    <Link
                      href="/canvas"
                      className="rounded-[4px] bg-[#010101] px-2.5 py-1 font-sans text-[11px] font-medium text-[#FCFCF9] dark:bg-[#EFEFE4] dark:text-[#181818]"
                    >
                      Open Editor
                    </Link>
                  </div>
                </div>

                {/* Editor Body */}
                <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr_240px] min-h-[460px] lg:min-h-[560px]">
                  {/* Left: Pages & Layers Tree */}
                  <aside className="hidden lg:flex flex-col border-r border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#141414] p-3 text-[12px]">
                    <div className="mb-3 flex items-center justify-between px-1.5 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 stroke-[1.5]" />
                        Layers
                      </span>
                      <Plus className="h-3.5 w-3.5 stroke-[1.5]" />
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

                    <div className="mt-auto border-t border-[#D7D7D6] dark:border-[#242424] pt-3 flex items-center justify-between px-1.5 text-[11px] text-[#909090]">
                      <span>Tools</span>
                      <div className="flex items-center gap-1.5">
                        <MousePointer className="h-3.5 w-3.5 text-[#010101] dark:text-[#EFEFE4]" />
                        <Frame className="h-3.5 w-3.5" />
                        <Square className="h-3.5 w-3.5" />
                        <Type className="h-3.5 w-3.5" />
                      </div>
                    </div>
                  </aside>

                  {/* Center: Tool Rail + Interactive Drafting Canvas Surface */}
                  <div className="relative flex overflow-hidden bg-[#EAEAE7] dark:bg-[#0B0B0B]">
                    {/* Vertical Tool Rail matching Paper UI */}
                    <div className="hidden sm:flex w-10 shrink-0 flex-col items-center gap-2 border-r border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#141414] py-3 text-[#5B5B5B] dark:text-[#909090]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-[#FCFCF9] text-[#010101] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#242424] dark:text-[#EFEFE4]">
                        <MousePointer className="h-3.5 w-3.5 stroke-[1.5]" />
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
                    </div>

                    <div className="relative flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 paper-grid-10 opacity-70"
                      />

                      {/* Outer Artboard on Canvas */}
                      <motion.div
                        key={activeTabId}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: EASE }}
                        className="relative z-10 w-full max-w-[600px]"
                      >
                        <div className="mb-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#5B5B5B] dark:text-[#909090]">
                          <span>{activeTab.name} / Artboard</span>
                          <span>
                            {selectedLayer.w} x {selectedLayer.h}
                          </span>
                        </div>

                        <div
                          style={{ borderRadius: `${artboardRadius}px` }}
                          onClick={() => setSelectedLayerId(activeTab.layers[0].id)}
                          className={`relative border p-6 sm:p-8 transition-[border-color,border-radius] duration-150 cursor-pointer ${
                            selectedLayer.id === activeTab.layers[0].id
                              ? "border-[#4C8EEF]"
                              : "border-[#D7D7D6] dark:border-[#2A2A2A]"
                          } bg-[#FCFCF9] dark:bg-[#141414]`}
                        >
                          {/* Corner vector handles on active selection */}
                          {selectedLayer.id === activeTab.layers[0].id && (
                            <>
                              <span className="absolute -top-1 -left-1 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#000]" />
                              <span className="absolute -top-1 -right-1 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#000]" />
                              <span className="absolute -bottom-1 -left-1 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#000]" />
                              <span className="absolute -bottom-1 -right-1 h-2 w-2 border border-[#4C8EEF] bg-[#FCFCF9] dark:bg-[#000]" />
                            </>
                          )}

                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLayerId(activeTab.layers[1].id);
                            }}
                            className={`mb-5 rounded-[4px] border p-3 transition-colors cursor-pointer ${
                              selectedLayer.id === activeTab.layers[1].id
                                ? "border-[#4C8EEF] bg-[#4C8EEF]/5"
                                : "border-transparent hover:border-[#D7D7D6] dark:hover:border-[#2A2A2A]"
                            }`}
                          >
                            <div className="text-[11px] font-mono text-[#909090] mb-1">
                              01 / Header System
                            </div>
                            <div className="text-[22px] sm:text-[26px] font-light tracking-[-0.02em] text-[#010101] dark:text-[#EFEFE4]">
                              {activeTab.id === "tokens"
                                ? "Semantic Neutral Palette"
                                : activeTab.id === "mobile"
                                ? "Anchor Mobile Frame"
                                : "Precision Canvas Layout"}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLayerId(activeTab.layers[2].id);
                              }}
                              style={{ borderRadius: `${Math.max(4, artboardRadius - 2)}px` }}
                              className={`border p-4 transition-colors cursor-pointer ${
                                selectedLayer.id === activeTab.layers[2].id
                                  ? "border-[#4C8EEF] bg-[#4C8EEF]/5"
                                  : "border-[#D7D7D6] dark:border-[#262626]"
                              }`}
                            >
                              <div className="mb-3 flex items-center justify-between">
                                <span className="text-[12px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                                  Primary Token
                                </span>
                                <span
                                  className="h-3 w-3 rounded-[2px]"
                                  style={{ backgroundColor: artboardAccent }}
                                />
                              </div>
                              <div className="text-[12px] font-mono tabular-nums text-[#909090]">
                                fill: {artboardAccent}
                              </div>
                            </div>

                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedLayerId(activeTab.layers[3].id);
                              }}
                              style={{ borderRadius: `${Math.max(4, artboardRadius - 2)}px` }}
                              className={`border p-4 transition-colors cursor-pointer ${
                                selectedLayer.id === activeTab.layers[3].id
                                  ? "border-[#4C8EEF] bg-[#4C8EEF]/5"
                                  : "border-[#D7D7D6] dark:border-[#262626]"
                              }`}
                            >
                              <div className="mb-3 flex items-center justify-between">
                                <span className="text-[12px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                                  Radius &amp; Snap
                                </span>
                                <span className="text-[11px] font-mono tabular-nums text-[#909090]">
                                  {artboardRadius}px
                                </span>
                              </div>
                              <div className="text-[12px] font-mono tabular-nums text-[#909090]">
                                auto-layout: 16px gap
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>

                      {/* Floating Code Sync Card echoing Paper Desktop window */}
                      <div className="hidden md:block absolute bottom-4 left-4 z-20 w-[268px] rounded-[8px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9]/95 dark:bg-[#111111]/95 shadow-[0_16px_36px_rgba(0,0,0,0.35)] overflow-hidden">
                        <div className="flex items-center gap-1.5 border-b border-[#D7D7D6] dark:border-[#222222] px-3 py-2 text-[11px] font-mono text-[#909090]">
                          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                          <span>anchor / live-sync</span>
                        </div>
                        <div className="p-3 font-mono text-[11px] leading-[1.6] text-[#5B5B5B] dark:text-[#A8A8A8]">
                          <div className="text-[#010101] dark:text-[#EFEFE4]">
                            frame: &ldquo;{selectedLayer.label}&rdquo;
                          </div>
                          <div>radius: {artboardRadius}px</div>
                          <div>accent: {artboardAccent}</div>
                          <div className="text-[#2D6FCD] dark:text-[#81ADEC]">
                            &rarr; exported cleanly
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Inspector */}
                  <aside className="flex flex-col gap-5 border-t lg:border-t-0 lg:border-l border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#141414] p-4 text-[12px]">
                    <div>
                      <div className="mb-2 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        Selection
                      </div>
                      <div className="rounded-[6px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#181818] px-2.5 py-2">
                        <div className="font-medium text-[#010101] dark:text-[#EFEFE4]">
                          {selectedLayer.label}
                        </div>
                        <div className="mt-1.5 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums text-[#909090]">
                          <span>X {selectedLayer.x}</span>
                          <span>Y {selectedLayer.y}</span>
                          <span>W {selectedLayer.w}</span>
                          <span>H {selectedLayer.h}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        <span>Corner Radius</span>
                        <span className="font-mono tabular-nums">{artboardRadius}px</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[4, 8, 16].map((r) => (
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
                            {r}px
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090]">
                        Accent Swatch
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
                        className="flex h-8 w-full items-center justify-center rounded-[4px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#1C1C1C] font-medium text-[#010101] dark:text-[#EFEFE4] hover:border-[#909090] transition-colors"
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
              {/* CELL 1: Production Strip + Anchor Studio Workflow */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-transparent">
                <VertexHandles />
                <div className="flex flex-col items-center pt-16 pb-12 px-6 text-center">
                  <p className="mb-8 text-[15px] font-medium text-[#909090]">
                    built for modern design and product engineering workflows
                  </p>
                  <div className="w-full max-w-[960px]">
                    <CapabilityMarquee />
                  </div>
                </div>

                {/* Introducing Anchor Studio with geometric drafting compass arc */}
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
                      r="260"
                      stroke="currentColor"
                      strokeDasharray="4 6"
                      className="text-[#909090]"
                    />
                    <circle
                      cx="400"
                      cy="320"
                      r="175"
                      stroke="currentColor"
                      className="text-[#909090]"
                    />
                    <line
                      x1="0"
                      y1="319"
                      x2="800"
                      y2="319"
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
                    <h2 className="text-[30px] sm:text-[40px] lg:text-[48px] font-light leading-[1.06] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      Introducing Anchor Workspace
                      <span className="block text-[#909090]">
                        a connected canvas, a faster workflow
                      </span>
                    </h2>
                    <p className="max-w-[560px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Organize multi-page design files, version snapshots, and export
                      specs from a browser workspace backed by cloud persistence
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      {SHORTCUTS.map((sc) => (
                        <span
                          key={sc.key}
                          className="inline-flex items-center gap-2 rounded-[6px] border border-[#D7D7D6] dark:border-[#242424] bg-[#FCFCF9] dark:bg-[#0D0D0D] px-3 py-1.5 text-[12px]"
                        >
                          <kbd className="rounded-[3px] border border-[#D7D7D6] dark:border-[#2A2A2A] px-1.5 py-0.5 font-mono text-[11px] text-[#010101] dark:text-[#EFEFE4]">
                            {sc.key}
                          </kbd>
                          <span className="text-[#5B5B5B] dark:text-[#909090]">
                            {sc.label}
                          </span>
                        </span>
                      ))}
                    </div>

                    <Link
                      href="/dashboard"
                      className="mt-2 inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[14px] font-medium text-[#FCFCF9] transition-colors hover:bg-[#181818] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                    >
                      open Anchor workspace
                    </Link>
                  </motion.div>
                </div>
              </div>

              {/* CELL 2: Design to code and back */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="flex flex-col items-center px-6 py-16 md:py-24 text-center">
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
                      Sync semantic color palettes, radii, and layout geometry directly
                      to clean CSS variables with zero hand-off drift
                    </p>
                  </motion.div>
                </div>
              </div>

              {/* CELL 3: Interactive Live Code & Token Loop */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-6 sm:p-10 lg:p-14">
                <VertexHandles />
                <div className="grid grid-cols-1 lg:grid-cols-2 border border-[#D7D7D6] dark:border-[#222222] rounded-[8px] overflow-hidden">
                  {/* Left: Visual Token Proof */}
                  <div
                    className={`flex flex-col justify-between p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222] transition-colors ${
                      tokenTheme === "obsidian"
                        ? "bg-[#080808] text-[#EFEFE4]"
                        : "bg-[#FCFCF9] text-[#010101]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-mono text-[#909090]">
                        Token Preview
                      </span>
                      <div className="flex items-center rounded-[4px] border border-[#D7D7D6]/40 dark:border-[#262626] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setTokenTheme("obsidian")}
                          className={`rounded-[3px] px-2.5 py-1 cursor-pointer transition-colors ${
                            tokenTheme === "obsidian"
                              ? "bg-[#222222] text-[#EFEFE4]"
                              : "text-[#909090]"
                          }`}
                        >
                          Obsidian
                        </button>
                        <button
                          type="button"
                          onClick={() => setTokenTheme("cream")}
                          className={`rounded-[3px] px-2.5 py-1 cursor-pointer transition-colors ${
                            tokenTheme === "cream"
                              ? "bg-[#EFEFE4] text-[#010101]"
                              : "text-[#909090]"
                          }`}
                        >
                          Cream
                        </button>
                      </div>
                    </div>

                    <div
                      style={{ borderRadius: `${artboardRadius}px` }}
                      className={`my-8 border p-6 transition-[border-radius,border-color] ${
                        tokenTheme === "obsidian"
                          ? "border-[#262626] bg-[#181818]"
                          : "border-[#D7D7D6] bg-[#EFEFE4]"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-[15px] font-medium">
                          Checkout Summary
                        </span>
                        <span
                          className="h-2.5 w-2.5 rounded-[2px]"
                          style={{ backgroundColor: artboardAccent }}
                        />
                      </div>
                      <div className="flex items-baseline justify-between border-t border-current/10 pt-4 font-mono text-[13px] tabular-nums">
                        <span className="opacity-60">Anchor Pro (Yearly)</span>
                        <span>$12.00 / mo</span>
                      </div>
                    </div>

                    <div className="text-[12px] font-mono text-[#909090]">
                      changes sync immediately across CSS output
                    </div>
                  </div>

                  {/* Right: Live Generated CSS */}
                  <div className="flex flex-col justify-between bg-[#F5F5F2] dark:bg-[#0B0B0B] p-6 sm:p-8">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-mono text-[#909090]">
                        tokens.css
                      </span>
                      <button
                        type="button"
                        onClick={copySnippet}
                        className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#D7D7D6] dark:border-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#5B5B5B] dark:text-[#909090] hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors cursor-pointer"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3 w-3 text-[#10B981]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy CSS
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="my-6 overflow-x-auto font-mono text-[13px] leading-[1.7] text-[#010101] dark:text-[#EFEFE4]">
                      <code>{tokenCss}</code>
                    </pre>
                    <div className="text-[12px] text-[#909090]">
                      Ready for Tailwind CSS v4 or standard stylesheets
                    </div>
                  </div>
                </div>
              </div>

              {/* CELL 4 & 5: Two side-by-side detail cards */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  clean token export
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Inspect exact spacing, fill colors, and radii on any selected frame
                  and copy CSS variables directly into your codebase
                </p>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  design and web, one language
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Built on DOM and vector web primitives so exported artboards match
                  what browsers actually render
                </p>
              </div>

              {/* CELL 6: Anti-slop Blueprint Grid Block */}
              <div className="relative md:col-span-2 overflow-hidden border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#0E0E0E]">
                <VertexHandles />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 paper-grid-10 opacity-75"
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
                      Compare desktop, tablet, and mobile artboards side by side with
                      crisp alignment guides, without visual clutter getting in your way
                    </p>
                  </motion.div>

                  {/* Multi-Artboard Scale Strip */}
                  <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      { name: "Desktop 1440", dims: "1440 x 900", cols: "grid-cols-3" },
                      { name: "Tablet 768", dims: "768 x 1024", cols: "grid-cols-2" },
                      { name: "Mobile 390", dims: "390 x 844", cols: "grid-cols-1" },
                    ].map((bp) => (
                      <div
                        key={bp.name}
                        className="rounded-[6px] border border-[#D7D7D6] dark:border-[#262626] bg-[#FCFCF9] dark:bg-[#050505] p-4"
                      >
                        <div className="mb-3 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#909090]">
                          <span>{bp.name}</span>
                          <span>{bp.dims}</span>
                        </div>
                        <div className={`grid ${bp.cols} gap-2`}>
                          <div className="h-12 rounded-[3px] border border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#141414]" />
                          <div className="h-12 rounded-[3px] border border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#141414]" />
                          <div className="h-12 rounded-[3px] border border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#141414]" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* CELL 7 & 8: Precision + History */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  multi-artboard precision
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Work across breakpoints in one continuous infinite document without
                  tab switching
                </p>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  snapshots per file
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Restore up to 10 checkpoints on Free and 30 on Pro, synced cleanly to
                  cloud storage
                </p>
              </div>

              {/* CELL 9: Closing CTA Cell */}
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

              {/* CELL 10 & 11: Bottom navigation cards */}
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
