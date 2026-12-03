"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  DesktopPlaylistArtboard,
  MobileScreensArtboard,
  SHOWCASE_AVATARS,
} from "@/components/marketing/showcase-data";

const SEQUENCE_STEPS = [
  {
    id: "desktop-build",
    phase: "desktop",
    prompt: "build my playlist screen with real data",
    visibleTracks: 5,
    logs: [
      "anchor - get_selection -> Selected: Northbound (empty)",
      "fetch(\"https://api.northbound.fm/v1/playlists/vinyl-sundays\") -> 200 OK · 10 tracks",
      "anchor - create_artboard -> Playlist / Desktop (1075×649)",
      "anchor - write_html -> Cover art + Rows 1–5 written",
    ],
    selection: {
      name: "Desktop / Playlist",
      x: "500",
      y: "471",
      w: "1075",
      h: "649",
    },
  },
  {
    id: "desktop-full",
    phase: "desktop",
    prompt: "populate remaining rows & player bar",
    visibleTracks: 10,
    logs: [
      "anchor - write_html -> Row 6: Worn Edges — Margot & The Spindles",
      "anchor - write_html -> Row 8: 45 RPM Heart — Vinyl Jones",
      "anchor - write_html -> Row 10: Last Track Home + Transport bar",
      "Playlist screen written, populated from Northbound catalog.",
    ],
    selection: {
      name: "Playlist / Vinyl Sundays",
      x: "500",
      y: "471",
      w: "1075",
      h: "649",
    },
  },
  {
    id: "mobile-generate",
    phase: "mobile",
    prompt: "now generate the mobile screens",
    visibleTracks: 10,
    logs: [
      "Generating 3 mobile screens at 390×844.",
      "anchor - create_artboard -> Mobile / Home (390×844)",
      "anchor - create_artboard -> Mobile / Playlist (390×844)",
      "anchor - create_artboard -> Mobile / Library (390×844)",
    ],
    selection: {
      name: "Mobile / Playlist",
      x: "940",
      y: "1280",
      w: "390",
      h: "844",
    },
  },
];

const LAYER_TREE = [
  { label: "Desktop / Playlist — Dark", depth: 0, kind: "frame" },
  { label: "Top Bar", depth: 1, kind: "stack" },
  { label: "Brand Nav", depth: 2, kind: "stack" },
  { label: "Search Bar", depth: 2, kind: "stack" },
  { label: "User Avatar", depth: 2, kind: "image" },
  { label: "Main Content", depth: 1, kind: "stack" },
  { label: "Playlist Header", depth: 2, kind: "stack" },
  { label: "Vinyl Artwork", depth: 3, kind: "image" },
  { label: "Playlist Tracklist", depth: 2, kind: "stack" },
  { label: "Transport Bar", depth: 1, kind: "frame" },
];

/**
 * Animated Anchor Studio window inside the Hero section featuring real editorial
 * album/artist photography, live agent logs, and choreographed Desktop -> Mobile canvas panning.
 */
export default function HeroStudioWindow() {
  const [stepIdx, setStepIdx] = useState(0);
  const [manualPhase, setManualPhase] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % SEQUENCE_STEPS.length);
    }, 3600);
    return () => clearInterval(timer);
  }, []);

  const step = SEQUENCE_STEPS[stepIdx];
  const activePhase = manualPhase || step.phase;
  const isMobile = activePhase === "mobile";

  return (
    <div className="relative mx-auto w-full max-w-[1260px]">
      <div className="flex aspect-[1516/826] w-full flex-col overflow-hidden rounded-[12px] border border-[#010101]/12 bg-[#EDEDE9] shadow-[0_33px_60px_rgba(0,0,0,0.16),0_4px_12px_rgba(0,0,0,0.08)] dark:border-white/[0.12] dark:bg-[#0D0D0F] dark:shadow-[0_40px_90px_rgba(0,0,0,0.75)]">
        {/* Top macOS Chrome & Document Tabs */}
        <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-black/[0.08] bg-[#F5F5F2] pr-3 text-[12px] dark:border-white/[0.08] dark:bg-[#17171A]">
          <div className="flex items-center gap-1">
            {/* Traffic dots */}
            <div className="flex w-[76px] shrink-0 items-center justify-center gap-[8px]">
              <span className="h-[12px] w-[12px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
              <span className="h-[12px] w-[12px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
              <span className="h-[12px] w-[12px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
            </div>

            <div className="flex h-[26px] items-center gap-1.5 rounded-[6px] px-2 text-[#444] dark:text-[#C8C8C4]">
              <svg width="13" height="13" viewBox="0 0 15 15" fill="none">
                <rect x="1.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                <rect x="8.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                <rect x="1.5" y="8.5" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
                <rect x="8.5" y="8.5" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.2" />
              </svg>
              <span className="font-medium">Dashboard</span>
            </div>

            <span className="mx-1 h-4 w-px bg-black/10 dark:bg-white/10" />

            <span className="hidden rounded-[5px] px-2 py-1 text-[#777] sm:inline-block dark:text-[#8E8E93]">
              Log in page
            </span>
            <span className="flex items-center gap-2 rounded-[5px] bg-white px-2.5 py-1 font-medium text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#25252A] dark:text-[#EFEFE4]">
              <span>UI V2</span>
              <span className="text-[10px] opacity-60">×</span>
            </span>
            <span className="hidden rounded-[5px] px-2 py-1 text-[#777] md:inline-block dark:text-[#8E8E93]">
              Brand
            </span>
            <span className="hidden rounded-[5px] px-2 py-1 text-[#777] md:inline-block dark:text-[#8E8E93]">
              Marketing
            </span>
          </div>

          <div className="hidden items-center gap-2 font-mono text-[10px] sm:flex">
            {["desktop", "mobile"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  setManualPhase((prev) => (prev === mode ? null : mode))
                }
                className={`rounded-[4px] px-2 py-0.5 uppercase transition-colors ${
                  activePhase === mode
                    ? "bg-[#111] text-white dark:bg-[#EFEFE4] dark:text-[#111]"
                    : "text-[#777] hover:text-[#111] dark:text-[#8E8E93] dark:hover:text-white"
                }`}
              >
                {mode}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setManualPhase(null)}
              className={`rounded-[4px] px-2 py-0.5 transition-colors ${
                manualPhase === null
                  ? "text-[#4C8EEF]"
                  : "text-[#777] hover:text-[#111] dark:text-[#8E8E93]"
              }`}
            >
              auto
            </button>
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* Left Panel: Pages & Layers */}
          <aside className="hidden w-[226px] shrink-0 flex-col border-r border-black/[0.08] bg-[#F5F5F2] text-[11px] text-[#333] lg:flex dark:border-white/[0.08] dark:bg-[#17171A] dark:text-[#D4D4D8]">
            <div className="flex items-center justify-between border-b border-black/[0.06] px-3 py-2 dark:border-white/[0.06]">
              <div className="flex items-center gap-2">
                <img
                  src="/brand-logo-light.png"
                  alt="Anchor"
                  className="h-4 w-4 rounded-[3px] object-contain dark:hidden"
                />
                <img
                  src="/brand-logo-dark.png"
                  alt="Anchor"
                  className="hidden h-4 w-4 rounded-[3px] object-contain dark:block"
                />
                <span className="font-medium text-[#111] dark:text-[#EFEFE4]">
                  UI V2
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#888]">⌘K</span>
            </div>

            {/* Pages */}
            <div className="border-b border-black/[0.06] px-3 py-2 dark:border-white/[0.06]">
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-medium text-[#777] dark:text-[#8E8E93]">
                <span>Pages</span>
                <span>+</span>
              </div>
              {[
                { name: "UI", key: "ui" },
                { name: "Desktop", key: "desktop" },
                { name: "Mobile", key: "mobile" },
                { name: "Benchmark", key: "bench" },
              ].map((pg) => {
                const isSelected =
                  (pg.key === "desktop" && !isMobile) ||
                  (pg.key === "mobile" && isMobile);
                return (
                  <button
                    key={pg.key}
                    type="button"
                    onClick={() => {
                      if (pg.key === "desktop" || pg.key === "mobile") {
                        setManualPhase(pg.key);
                      }
                    }}
                    className={`flex w-full items-center justify-between rounded-[4px] px-2 py-1 text-left transition-colors ${
                      isSelected
                        ? "bg-black/[0.06] font-medium text-[#111] dark:bg-white/[0.08] dark:text-[#EFEFE4]"
                        : "text-[#666] hover:bg-black/[0.03] dark:text-[#98989F] dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span>{pg.name}</span>
                    {isSelected && <span className="text-[10px]">✓</span>}
                  </button>
                );
              })}
            </div>

            {/* Layers */}
            <div className="flex-1 overflow-hidden px-2 py-2">
              {LAYER_TREE.map((layer, idx) => (
                <div
                  key={layer.label}
                  className={`flex items-center gap-1.5 rounded-[4px] py-[4px] pr-2 text-[11px] ${
                    idx === 0 || (isMobile && idx === 6)
                      ? "bg-[#4C8EEF]/14 text-[#111] dark:text-[#EFEFE4]"
                      : "text-[#555] dark:text-[#A1A1AA]"
                  }`}
                  style={{ paddingLeft: 8 + layer.depth * 10 }}
                >
                  <span className="text-[8px] opacity-60">
                    {layer.kind === "image" ? "◫" : "⌗"}
                  </span>
                  <span className="truncate">{layer.label}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-black/[0.06] px-3 py-2 text-[10px] text-[#777] dark:border-white/[0.06] dark:text-[#787880]">
              What&apos;s new • Feedback
            </div>
          </aside>

          {/* Left Tool Rail */}
          <div className="hidden w-[36px] shrink-0 flex-col items-center gap-2 border-r border-black/[0.08] bg-[#F5F5F2] py-2 sm:flex dark:border-white/[0.08] dark:bg-[#17171A]">
            {["↖", "✋", "⌗", "□", "✒", "Aa", "+"].map((glyph, idx) => (
              <div
                key={glyph}
                className={`flex h-7 w-7 items-center justify-center rounded-[5px] text-[12px] ${
                  idx === 0
                    ? "bg-white text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#27272C] dark:text-[#EFEFE4]"
                    : "text-[#777] dark:text-[#8E8E93]"
                }`}
              >
                {glyph}
              </div>
            ))}
          </div>

          {/* Center Infinite Canvas */}
          <div className="relative min-w-0 flex-1 overflow-hidden bg-[#E5E5E0] dark:bg-[#0D0D10]">
            {/* Subtle drafting grid inside studio viewport */}
            <div
              className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-25"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(128,128,128,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.14) 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            />

            {/* Choreographed vertical pan across Desktop artboard & Mobile screens */}
            <motion.div
              animate={{ y: isMobile ? -495 : 0 }}
              transition={{ duration: 0.95, ease: [0.4, 0, 0.1, 1] }}
              className="relative mx-auto flex w-full max-w-[760px] flex-col items-center px-5 pt-5"
            >
              {/* Artboard 1: Desktop Playlist */}
              <div className="w-full">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                  <span
                    className={!isMobile ? "text-[#4C8EEF]" : "text-[#7A7E87]"}
                  >
                    Playlist / Desktop
                  </span>
                  <span
                    className={!isMobile ? "text-[#4C8EEF]" : "text-[#7A7E87]"}
                  >
                    1075×649
                  </span>
                </div>
                <div
                  className={`aspect-[1075/649] w-full overflow-hidden rounded-[6px] shadow-[0_22px_50px_rgba(0,0,0,0.4)] transition-shadow duration-300 ${
                    !isMobile
                      ? "ring-1 ring-[#4C8EEF]"
                      : "ring-1 ring-white/10"
                  }`}
                >
                  <DesktopPlaylistArtboard
                    visibleTracks={step.visibleTracks}
                    playingIndex={0}
                  />
                </div>
              </div>

              {/* Artboard 2: 3 Mobile Screens below the desktop frame */}
              <div className="mt-16 w-full pb-12">
                <MobileScreensArtboard
                  activeIndex={1}
                  showSelection={isMobile}
                  cardWidth={206}
                />
              </div>
            </motion.div>

            {/* Floating Live Terminal Overlay (left-bottom like Paper) */}
            <div className="absolute bottom-4 left-4 z-20 hidden w-[332px] overflow-hidden rounded-[10px] border border-black/[0.1] bg-[#FCFCF9]/95 shadow-[0_14px_34px_rgba(0,0,0,0.28)] backdrop-blur-sm md:block dark:border-white/[0.1] dark:bg-[#111113]/95">
              <div className="flex h-[28px] items-center justify-between border-b border-black/[0.07] px-2.5 dark:border-white/[0.08]">
                <div className="flex items-center gap-1.5">
                  <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
                  <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
                  <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
                  <span className="ml-2 font-mono text-[11px] text-[#222] dark:text-[#EFEFE4]">
                    ../studio/northbound-app
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#777] dark:text-[#787880]">
                  {stepIdx + 1}/{SEQUENCE_STEPS.length}
                </span>
              </div>

              <div className="flex flex-col gap-1.5 p-3 font-mono text-[11px] leading-[1.45]">
                <div className="flex gap-1.5 text-[#111] dark:text-[#EFEFE4]">
                  <span className="text-[#4CC38A]">❯</span>
                  <span>{step.prompt}</span>
                </div>
                {step.logs.map((line) => (
                  <div
                    key={line}
                    className="flex gap-1.5 text-[#666] dark:text-[#8E8E93]"
                  >
                    <span className="shrink-0 text-[#4C8EEF]">●</span>
                    <span className="truncate">{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Inspector Panel */}
          <aside className="hidden w-[240px] shrink-0 flex-col border-l border-black/[0.08] bg-[#F5F5F2] text-[11px] text-[#222] xl:flex dark:border-white/[0.08] dark:bg-[#17171A] dark:text-[#E5E5EA]">
            {/* Collaborators + Zoom + Copy link */}
            <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  {SHOWCASE_AVATARS.map((person, i) => (
                    <img
                      key={person.name}
                      src={person.src}
                      alt={person.name}
                      className={`h-[22px] w-[22px] rounded-full object-cover ring-2 ring-[#F5F5F2] dark:ring-[#17171A] ${
                        i > 0 ? "-ml-1.5" : ""
                      }`}
                    />
                  ))}
                  <div
                    aria-label="Agent collaborator"
                    className="-ml-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#4C8EEF] text-[10px] font-semibold text-white ring-2 ring-[#F5F5F2] dark:ring-[#17171A]"
                  >
                    A
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#666] dark:text-[#8E8E93]">
                  71%
                </span>
              </div>

              <div className="mt-2 flex h-[24px] items-center justify-center gap-1.5 rounded-[5px] bg-white font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#232328] dark:text-[#EFEFE4]">
                <span>Copy link</span>
                <span className="text-[#888] dark:text-[#8E8E93]">⌘ L</span>
              </div>
            </div>

            {/* Layout coords */}
            <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.06]">
              <div className="mb-2 flex items-center justify-between font-medium">
                <span>Layout</span>
                <span className="truncate font-mono text-[10px] text-[#4C8EEF]">
                  {step.selection.name}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { prefix: "X", val: step.selection.x },
                  { prefix: "Y", val: step.selection.y },
                  { prefix: "∠", val: "0°" },
                ].map((cell) => (
                  <div
                    key={cell.prefix}
                    className="flex h-[24px] items-center gap-1.5 rounded-[5px] bg-white px-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]"
                  >
                    <span className="text-[#888]">{cell.prefix}</span>
                    <span>{cell.val}</span>
                  </div>
                ))}
              </div>

              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {[
                  { prefix: "W", val: step.selection.w },
                  { prefix: "H", val: step.selection.h },
                ].map((cell) => (
                  <div
                    key={cell.prefix}
                    className="flex h-[24px] items-center gap-1.5 rounded-[5px] bg-white px-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]"
                  >
                    <span className="text-[#888]">{cell.prefix}</span>
                    <span>{cell.val}</span>
                  </div>
                ))}
              </div>

              <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#666] dark:text-[#98989F]">
                <span>✓ Clip content</span>
                <span className="font-mono text-[10px]">⌥ C</span>
              </div>
            </div>

            {/* Radius */}
            <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.06]">
              <div className="mb-2 font-medium">Radius</div>
              <div className="flex items-center gap-2">
                <div className="relative h-2 flex-1 rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                  <div className="h-2 w-0 rounded-full bg-[#4C8EEF]" />
                </div>
                <div className="flex h-[22px] w-14 items-center justify-between rounded-[5px] bg-white px-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]">
                  <span>0</span>
                  <span className="text-[9px] text-[#888]">⌄</span>
                </div>
              </div>
            </div>

            {/* Blending */}
            <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.06]">
              <div className="mb-2 font-medium">Blending</div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex h-[24px] items-center rounded-[5px] bg-white px-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]">
                  100%
                </div>
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-white px-2 text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]">
                  <span>Normal</span>
                  <span className="text-[9px] text-[#888]">⌄</span>
                </div>
              </div>
            </div>

            {/* Fill */}
            <div className="border-b border-black/[0.06] px-3 py-2.5 dark:border-white/[0.06]">
              <div className="mb-2 flex items-center justify-between font-medium">
                <span>Fill</span>
                <span>+</span>
              </div>
              <div className="grid grid-cols-3 rounded-[5px] bg-black/[0.06] p-0.5 text-[10.5px] dark:bg-white/[0.06]">
                <span className="rounded-[4px] bg-white py-0.5 text-center font-medium shadow-xs dark:bg-[#27272C]">
                  Solid
                </span>
                <span className="py-0.5 text-center text-[#777]">Gradient</span>
                <span className="py-0.5 text-center text-[#777]">Image</span>
              </div>
              <div className="mt-2 flex h-[24px] items-center gap-2 rounded-[5px] bg-white px-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]">
                <span className="h-3.5 w-3.5 rounded-[2px] border border-white/20 bg-[#12161F]" />
                <span className="rounded-[3px] bg-black/[0.06] px-1.5 py-0.5 font-mono text-[10px] dark:bg-white/[0.08]">
                  bg-surface
                </span>
              </div>
            </div>

            {/* Outline */}
            <div className="px-3 py-2.5">
              <div className="mb-2 font-medium">Outline</div>
              <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-white px-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#232328]">
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 rounded-[2px] border border-black/15 bg-black" />
                  <span>000000</span>
                </div>
                <span className="text-[#888]">8 %</span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
