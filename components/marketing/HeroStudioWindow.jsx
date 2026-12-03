"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  DesktopPlaylistArtboard,
  MobileScreensArtboard,
  SHOWCASE_AVATARS,
} from "@/components/marketing/showcase-data";
import {
  AgentAvatarBadge,
  CheckGlyph,
  DashboardGridIcon,
  DownCaretIcon,
  InspectorAngleIcon,
  InspectorArrowIcon,
  InspectorCheckerIcon,
  InspectorCornerLockIcon,
  InspectorDropIcon,
  InspectorExpandIcon,
  InspectorEyeIcon,
  InspectorFlexGapIcon,
  InspectorFlipIcon,
  InspectorFourDotsIcon,
  InspectorPadIcon,
  InspectorSlidersIcon,
  InspectorStrokeWeightIcon,
  InspectorUnlinkIcon,
  LayerKindIcon,
  MinusGlyph,
  PageDocLayerIcon,
  PlusGlyph,
  STUDIO_TOOL_GROUPS,
  SidebarCollapseIcon,
  TabCloseIcon,
  TabPageIcon,
  TerminalPromptArrow,
  TerminalStatusDot,
  TwistyChevronIcon,
} from "@/components/marketing/studio-icons";

const SEQUENCE_STEPS = [
  {
    id: "desktop-build",
    phase: "desktop",
    prompt: "build my playlist screen with real data",
    visibleTracks: 5,
    logs: [
      "anchor - get_selection -> Selected: Northbound (empty)",
      "fetch(\"https://api.northbound.fm/v1/playlists/vinyl-sundays\") -> 200 OK",
      "anchor - create_artboard -> Playlist / Desktop (1075x649)",
      "anchor - write_html -> Cover art + Rows 1-5 written",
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
      "anchor - write_html -> Row 6: Worn Edges - Margot & The Spindles",
      "anchor - write_html -> Row 8: 45 RPM Heart - Vinyl Jones",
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
      "Generating 3 mobile screens at 390x844.",
      "anchor - create_artboard -> Mobile / Home (390x844)",
      "anchor - create_artboard -> Mobile / Playlist (390x844)",
      "anchor - create_artboard -> Mobile / Library (390x844)",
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
  { label: "Desktop / Playlist - Dark", depth: 0, kind: "frame", hasChildren: true },
  { label: "Top Bar", depth: 1, kind: "stack", hasChildren: true },
  { label: "Brand Nav", depth: 2, kind: "stack", hasChildren: true, collapsed: true },
  { label: "Search Bar", depth: 2, kind: "stack", hasChildren: true, collapsed: true },
  { label: "User Avatar", depth: 2, kind: "image", hasChildren: false },
  { label: "User Name", depth: 2, kind: "text", hasChildren: false },
  { label: "Main Content", depth: 1, kind: "stack", hasChildren: true },
  { label: "Playlist Header", depth: 2, kind: "frame", hasChildren: true },
  { label: "Vinyl Artwork", depth: 3, kind: "image", hasChildren: false },
  { label: "Track Count", depth: 3, kind: "text", hasChildren: false },
  { label: "Playlist Tracklist", depth: 2, kind: "stack", hasChildren: false },
  { label: "Transport Bar", depth: 1, kind: "frame", hasChildren: false },
];

/**
 * Animated Anchor Studio window inside the Hero section featuring exact geometric
 * SVG chrome, real editorial album photography, and choreographed Desktop -> Mobile pan.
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
              <DashboardGridIcon className="h-[13px] w-[13px]" />
              <span className="font-medium">Dashboard</span>
            </div>

            <span className="mx-1 h-4 w-px bg-black/10 dark:bg-white/10" />

            <span className="hidden items-center gap-1.5 rounded-[5px] px-2 py-1 text-[#777] sm:inline-flex dark:text-[#8E8E93]">
              <TabPageIcon className="h-[16px] w-[16px]" />
              <span>Log in page</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-white px-2.5 py-1 font-medium text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#25252A] dark:text-[#EFEFE4]">
              <TabPageIcon className="h-[16px] w-[16px] text-[#4C8EEF]" />
              <span>UI V2</span>
              <TabCloseIcon className="ml-0.5 h-[10px] w-[10px] text-[#777] dark:text-[#8E8E93]" />
            </span>
            <span className="hidden items-center gap-1.5 rounded-[5px] px-2 py-1 text-[#777] md:inline-flex dark:text-[#8E8E93]">
              <TabPageIcon className="h-[16px] w-[16px]" />
              <span>Brand</span>
            </span>
            <span className="hidden items-center gap-1.5 rounded-[5px] px-2 py-1 text-[#777] md:inline-flex dark:text-[#8E8E93]">
              <TabPageIcon className="h-[16px] w-[16px]" />
              <span>Marketing</span>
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
          <aside className="hidden w-[228px] shrink-0 flex-col border-r border-black/[0.08] bg-[#F5F5F2] text-[11px] text-[#333] lg:flex dark:border-white/[0.08] dark:bg-[#17171A] dark:text-[#D4D4D8]">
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
              <SidebarCollapseIcon className="h-[11px] w-[14px] text-[#777] dark:text-[#8E8E93]" />
            </div>

            {/* Pages */}
            <div className="border-b border-black/[0.06] px-2.5 py-2 dark:border-white/[0.06]">
              <div className="mb-1.5 flex items-center justify-between px-1 text-[10.5px] font-medium text-[#666] dark:text-[#98989F]">
                <span className="inline-flex items-center gap-1.5">
                  <TwistyChevronIcon />
                  <span>Pages</span>
                </span>
                <PlusGlyph size={9} />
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
                    <span className="inline-flex items-center gap-1.5">
                      <PageDocLayerIcon />
                      <span>{pg.name}</span>
                    </span>
                    {isSelected && <CheckGlyph size={10} />}
                  </button>
                );
              })}
            </div>

            {/* Layers */}
            <div className="flex-1 overflow-hidden px-2 py-2">
              {LAYER_TREE.map((layer, idx) => {
                const isHighlighted = idx === 0 || (isMobile && idx === 7);
                return (
                  <div
                    key={layer.label}
                    className={`flex items-center gap-1.5 rounded-[4px] py-[4px] pr-2 text-[11px] ${
                      isHighlighted
                        ? "bg-[#4C8EEF]/14 text-[#111] dark:text-[#EFEFE4]"
                        : "text-[#555] dark:text-[#A1A1AA]"
                    }`}
                    style={{ paddingLeft: 6 + layer.depth * 11 }}
                  >
                    <span className="inline-flex w-3 shrink-0 justify-center text-[#777] dark:text-[#8E8E93]">
                      {layer.hasChildren ? (
                        <TwistyChevronIcon collapsed={layer.collapsed} />
                      ) : null}
                    </span>
                    <span className="inline-flex shrink-0 text-[#777] dark:text-[#8E8E93]">
                      <LayerKindIcon kind={layer.kind} />
                    </span>
                    <span className="truncate">{layer.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 border-t border-black/[0.06] px-3 py-2 text-[10px] text-[#777] dark:border-white/[0.06] dark:text-[#787880]">
              <span>What&apos;s new</span>
              <span>/</span>
              <span>Feedback</span>
            </div>
          </aside>

          {/* Left Tool Rail with Exact Vector Icons */}
          <div className="hidden w-[40px] shrink-0 flex-col items-center border-r border-black/[0.08] bg-[#F5F5F2] py-1.5 sm:flex dark:border-white/[0.08] dark:bg-[#17171A]">
            {STUDIO_TOOL_GROUPS.map((group, groupIdx) => (
              <React.Fragment key={groupIdx}>
                {groupIdx > 0 && (
                  <div className="my-1.5 h-px w-4 bg-black/[0.09] dark:bg-white/[0.09]" />
                )}
                <div className="flex flex-col gap-0.5">
                  {group.map((tool) => {
                    const isActive = tool.id === "pointer";
                    return (
                      <div
                        key={tool.id}
                        title={tool.label}
                        className={`flex h-8 w-8 items-center justify-center rounded-[6px] ${
                          isActive
                            ? "bg-white text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#27272C] dark:text-[#EFEFE4]"
                            : "text-[#777] dark:text-[#787880]"
                        }`}
                      >
                        {tool.render()}
                      </div>
                    );
                  })}
                </div>
              </React.Fragment>
            ))}
          </div>

          {/* Center Infinite Canvas */}
          <div className="relative min-w-0 flex-1 overflow-hidden bg-[#E5E5E0] dark:bg-[#0D0D10]">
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
                  <span className={!isMobile ? "text-[#4C8EEF]" : "text-[#7A7E87]"}>
                    Playlist / Desktop
                  </span>
                  <span className={!isMobile ? "text-[#4C8EEF]" : "text-[#7A7E87]"}>
                    1075x649
                  </span>
                </div>
                <div
                  className={`aspect-[1075/649] w-full overflow-hidden rounded-[6px] shadow-[0_22px_50px_rgba(0,0,0,0.4)] transition-shadow duration-300 ${
                    !isMobile ? "ring-1 ring-[#4C8EEF]" : "ring-1 ring-white/10"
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

            {/* Floating Live Terminal Overlay */}
            <div className="absolute bottom-4 left-4 z-20 hidden w-[338px] overflow-hidden rounded-[10px] border border-black/[0.1] bg-[#FCFCF9]/95 shadow-[0_14px_34px_rgba(0,0,0,0.28)] backdrop-blur-sm md:block dark:border-white/[0.1] dark:bg-[#111113]/95">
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
                <div className="flex items-start gap-1.5 text-[#111] dark:text-[#EFEFE4]">
                  <TerminalPromptArrow />
                  <span>{step.prompt}</span>
                </div>
                {step.logs.map((line) => (
                  <div
                    key={line}
                    className="flex items-start gap-1.5 text-[#666] dark:text-[#8E8E93]"
                  >
                    <TerminalStatusDot />
                    <span className="truncate">{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Inspector Panel (1:1 architectural inspector chrome) */}
          <aside className="hidden w-[264px] shrink-0 flex-col justify-between overflow-hidden border-l border-black/[0.08] bg-[#F5F5F2] text-[11px] text-[#222] xl:flex dark:border-white/[0.08] dark:bg-[#1C1C1F] dark:text-[#EFEFE4]">
            {/* Collaborators + Zoom + Copy link */}
            <div className="border-b border-black/[0.08] px-3 py-1.5 dark:border-white/[0.08]">
              <div className="flex items-center justify-between py-0.5">
                <div className="flex items-center">
                  {SHOWCASE_AVATARS.map((person, i) => (
                    <img
                      key={person.name}
                      src={person.src}
                      alt={person.name}
                      className={`h-[21px] w-[21px] rounded-full object-cover ring-2 ring-[#F5F5F2] dark:ring-[#1C1C1F] ${
                        i > 0 ? "-ml-1" : ""
                      }`}
                    />
                  ))}
                  <AgentAvatarBadge />
                </div>
                <span className="text-[11px] font-medium text-[#666] dark:text-[#98989F]">
                  71%
                </span>
              </div>

              <div className="mt-1 flex h-[22px] items-center justify-center gap-1.5 rounded-[5px] bg-white font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#27272B] dark:text-[#EFEFE4] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <span>Copy link</span>
                <span className="text-[#888] dark:text-[#8E8E93]">⌘ L</span>
              </div>
            </div>

            {/* Layout + Flex section */}
            <div className="border-b border-black/[0.08] px-3 py-1.5 dark:border-white/[0.08]">
              <div className="mb-1 flex h-[20px] items-center justify-between font-medium">
                <span className="inline-flex items-center gap-1">
                  <span>Layout</span>
                  <DownCaretIcon />
                </span>
                <span className="text-[#666] dark:text-[#A1A1AA]">
                  <InspectorExpandIcon />
                </span>
              </div>

              {/* X / Y / Angle */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-1 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[22px] items-center justify-center font-medium text-[#888] dark:text-[#8E8E93]">
                    X
                  </span>
                  <span className="truncate font-mono text-[11px]">
                    {step.selection.x}
                  </span>
                </div>
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-1 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[22px] items-center justify-center font-medium text-[#888] dark:text-[#8E8E93]">
                    Y
                  </span>
                  <span className="truncate font-mono text-[11px]">
                    {step.selection.y}
                  </span>
                </div>
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-1 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                    <InspectorAngleIcon />
                  </span>
                  <span className="truncate font-mono text-[11px]">0°</span>
                </div>
              </div>

              {/* W / H / Aspect + Flip group */}
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[20px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[20px] items-center justify-center font-medium text-[#888] dark:text-[#8E8E93]">
                    W
                  </span>
                  <span className="truncate font-mono text-[11px]">
                    {step.selection.w}
                  </span>
                  <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                    <DownCaretIcon />
                  </span>
                </div>
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[20px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[20px] items-center justify-center font-medium text-[#888] dark:text-[#8E8E93]">
                    H
                  </span>
                  <span className="truncate font-mono text-[11px]">
                    {step.selection.h}
                  </span>
                  <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                    <DownCaretIcon />
                  </span>
                </div>
                <div className="grid h-[22px] grid-cols-3 divide-x divide-black/[0.08] overflow-hidden rounded-[5px] bg-white text-[#777] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:divide-white/[0.08] dark:bg-[#27272B] dark:text-[#A1A1AA]">
                  <div className="flex items-center justify-center">
                    <InspectorCornerLockIcon />
                  </div>
                  <div className="flex items-center justify-center">
                    <InspectorFlipIcon />
                  </div>
                  <div className="flex items-center justify-center">
                    <InspectorFlipIcon vertical />
                  </div>
                </div>
              </div>

              {/* Flex subsection */}
              <div className="mt-1.5">
                <div className="flex h-[18px] items-center justify-between font-medium">
                  <span>Flex</span>
                  <span className="text-[#666] dark:text-[#A1A1AA]">
                    <MinusGlyph />
                  </span>
                </div>

                <div className="mt-1 grid grid-cols-[1fr_1fr_auto] items-start gap-1.5">
                  {/* Direction + Gap */}
                  <div className="flex flex-col gap-1">
                    <div className="grid h-[22px] grid-cols-2 rounded-[6px] bg-black/[0.06] p-0.5 dark:bg-[#141416]">
                      <div className="flex items-center justify-center rounded-[4px] text-[#777] dark:text-[#787880]">
                        <InspectorArrowIcon />
                      </div>
                      <div className="flex items-center justify-center rounded-[4px] bg-white text-[#111] shadow-xs dark:bg-[#2E2E33] dark:text-[#EFEFE4]">
                        <InspectorArrowIcon vertical />
                      </div>
                    </div>
                    <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                      <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                        <InspectorFlexGapIcon />
                      </span>
                      <span className="font-mono text-[11px]">0</span>
                      <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                        <DownCaretIcon />
                      </span>
                    </div>
                  </div>

                  {/* 3x3 Alignment Matrix */}
                  <div className="grid h-[48px] grid-cols-3 grid-rows-3 rounded-[4px] bg-white p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                    {Array.from({ length: 9 }).map((_, dotIdx) => (
                      <div
                        key={dotIdx}
                        className="flex items-center justify-center"
                      >
                        <span
                          className={`h-[2px] w-[2px] rounded-full ${
                            dotIdx === 0
                              ? "bg-[#4C8EEF]"
                              : "bg-[#888]/65 dark:bg-[#8E8E93]/70"
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Flex sliders toggle */}
                  <div className="flex h-[18px] w-4 items-center justify-center pt-0.5 text-[#777] dark:text-[#A1A1AA]">
                    <InspectorSlidersIcon />
                  </div>
                </div>

                {/* Padding X / Y */}
                <div className="mt-1 grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
                  <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                    <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                      <InspectorPadIcon axis="x" />
                    </span>
                    <span className="font-mono text-[11px]">0</span>
                    <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                      <DownCaretIcon />
                    </span>
                  </div>
                  <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                    <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                      <InspectorPadIcon axis="y" />
                    </span>
                    <span className="font-mono text-[11px]">0</span>
                    <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                      <DownCaretIcon />
                    </span>
                  </div>
                  <div className="flex h-[18px] w-4 items-center justify-center text-[#777] dark:text-[#A1A1AA]">
                    <InspectorPadIcon axis="all" />
                  </div>
                </div>

                {/* Clip content */}
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                  <span className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center rounded-[4px] bg-white text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2E2E33] dark:text-[#EFEFE4]">
                    <CheckGlyph size={9} />
                  </span>
                  <span className="text-[#222] dark:text-[#EFEFE4]">
                    Clip content
                  </span>
                  <span className="text-[#888] dark:text-[#787880]">⌥ C</span>
                </div>
              </div>
            </div>

            {/* Radius */}
            <div className="border-b border-black/[0.08] px-3 py-1.5 dark:border-white/[0.08]">
              <div className="mb-1 flex items-center justify-between font-medium">
                <span>Radius</span>
                <div className="grid grid-cols-2 gap-[2px] opacity-75">
                  <span className="h-[4px] w-[4px] rounded-tl-[2px] border-t border-l border-current" />
                  <span className="h-[4px] w-[4px] rounded-tr-[2px] border-t border-r border-current" />
                  <span className="h-[4px] w-[4px] rounded-bl-[2px] border-b border-l border-current" />
                  <span className="h-[4px] w-[4px] rounded-br-[2px] border-r border-b border-current" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex h-[20px] flex-1 items-center">
                  <div className="h-[10px] w-full rounded-[6px] bg-black/[0.08] dark:bg-[#2A2A2E]" />
                  <div className="absolute left-0 h-[10px] w-[10px] rounded-[6px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.35)]" />
                </div>
                <div className="relative flex h-[22px] w-[72px] items-center rounded-[5px] bg-white px-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="font-mono text-[11px]">0</span>
                  <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                    <DownCaretIcon />
                  </span>
                </div>
              </div>
            </div>

            {/* Blending */}
            <div className="border-b border-black/[0.08] px-3 py-1.5 dark:border-white/[0.08]">
              <div className="mb-1 flex items-center justify-between font-medium">
                <span>Blending</span>
                <span className="text-[#777] dark:text-[#A1A1AA]">
                  <InspectorEyeIcon />
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                    <InspectorCheckerIcon />
                  </span>
                  <span className="font-mono text-[11px]">100%</span>
                </div>
                <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                    <InspectorDropIcon />
                  </span>
                  <span className="truncate text-[11px]">Normal</span>
                  <span className="absolute right-1.5 text-[#888] dark:text-[#8E8E93]">
                    <DownCaretIcon />
                  </span>
                </div>
              </div>
            </div>

            {/* Fill */}
            <div className="border-b border-black/[0.08] px-3 py-1.5 dark:border-white/[0.08]">
              <div className="mb-1 flex items-center justify-between font-medium">
                <span>Fill</span>
                <span className="text-[#666] dark:text-[#A1A1AA]">
                  <PlusGlyph size={9} />
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="grid h-[22px] flex-1 grid-cols-3 rounded-[6px] bg-black/[0.06] p-0.5 text-[10.5px] dark:bg-[#141416]">
                  <span className="flex items-center justify-center rounded-[4px] bg-white font-medium shadow-xs dark:bg-[#2E2E33] dark:text-[#EFEFE4]">
                    Solid
                  </span>
                  <span className="flex items-center justify-center text-[#777] dark:text-[#787880]">
                    Gradient
                  </span>
                  <span className="flex items-center justify-center text-[#777] dark:text-[#787880]">
                    Image
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[#777] dark:text-[#A1A1AA]">
                  <InspectorEyeIcon />
                  <MinusGlyph />
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative flex h-[22px] flex-1 items-center rounded-[5px] bg-white pl-[24px] pr-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-1.5 h-[13px] w-[13px] rounded-[2px] border border-black/15 bg-[#EFEFE4] dark:border-white/20" />
                  <span className="rounded-[4px] border border-black/10 bg-black/[0.05] px-1.5 py-[1px] text-[10.5px] font-medium dark:border-white/12 dark:bg-[#343439]">
                    bg-light
                  </span>
                </div>
                <span className="text-[#777] dark:text-[#A1A1AA]">
                  <InspectorUnlinkIcon />
                </span>
              </div>
            </div>

            {/* Outline */}
            <div className="px-3 py-1.5">
              <div className="mb-1 flex items-center justify-between font-medium">
                <span>Outline</span>
                <span className="text-[#666] dark:text-[#A1A1AA]">
                  <InspectorSlidersIcon />
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                    <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                      <InspectorStrokeWeightIcon />
                    </span>
                    <span className="font-mono text-[11px]">1</span>
                  </div>
                  <div className="relative flex h-[22px] items-center rounded-[5px] bg-white pl-[22px] pr-2 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                    <span className="absolute left-0 flex w-[22px] items-center justify-center text-[#888] dark:text-[#8E8E93]">
                      <InspectorPadIcon axis="all" />
                    </span>
                    <span className="font-mono text-[11px]">0</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[#777] dark:text-[#A1A1AA]">
                  <InspectorEyeIcon />
                  <MinusGlyph />
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative flex h-[22px] flex-1 items-center justify-between rounded-[5px] bg-white pl-[24px] pr-2 font-mono text-[11px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#27272B]">
                  <span className="absolute left-1.5 h-[13px] w-[13px] rounded-[2px] border border-black/15 bg-black dark:border-white/25" />
                  <span>000000</span>
                  <span className="text-[#888] dark:text-[#98989F]">8 %</span>
                </div>
                <span className="text-[#777] dark:text-[#A1A1AA]">
                  <InspectorFourDotsIcon />
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
