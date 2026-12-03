"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1];

const TRACKS = [
  { n: 1, title: "Dust on the Needle", artist: "The Worn Grooves", album: "Sunday Spins", dur: "4:12", hue: "#2B3A55" },
  { n: 2, title: "Crackle & Hum", artist: "Analog Hearts", album: "Pressed Memories", dur: "3:48", hue: "#3F2E3E" },
  { n: 3, title: "Breakfast in Mono", artist: "Oliver Felt", album: "Kitchen Window Light", dur: "5:01", hue: "#2C3E35" },
  { n: 4, title: "Turntable Daydream", artist: "Spinning Room", album: "Wax Poetic", dur: "4:33", hue: "#42392C" },
  { n: 5, title: "Linen Sleeves", artist: "The Collectors", album: "Secondhand Gold", dur: "3:56", hue: "#2E3846" },
  { n: 6, title: "Worn Edges", artist: "Margot & The Spindles", album: "Thrift Store Finds", dur: "4:22", hue: "#3B3242" },
  { n: 7, title: "Static Lullaby", artist: "Hiss & Warmth", album: "Analog Sundays", dur: "6:14", hue: "#24373D" },
];

const SEQUENCE_STEPS = [
  {
    phase: "desktop",
    prompt: "build my playlist screen with real data",
    lines: [
      { tag: "anchor – get_selection", sub: "Selected: Northbound (Page, empty)" },
      { tag: "anchor – create_artboard", sub: 'name: "Playlist / Desktop"  1075×649' },
      { tag: "anchor – write_html", sub: '→ Navbar + "Vinyl Sundays" Header' },
    ],
  },
  {
    phase: "desktop",
    prompt: "populate tracks from studio catalog",
    lines: [
      { tag: 'fetch("api.northbound.fm/sundays")', sub: '200 OK · 10 tracks · "Vinyl Sundays"' },
      { tag: "anchor – write_html", sub: "→ Row 1..7 rendered with cover art" },
      { tag: "anchor – write_html", sub: "→ Bottom player transport docked" },
    ],
  },
  {
    phase: "mobile",
    prompt: "now generate the mobile screens",
    lines: [
      { tag: "Generating 3 mobile screens at 390×844.", sub: "" },
      { tag: "anchor – create_artboard", sub: 'name: "Mobile / Home"  390×844' },
      { tag: "anchor – create_artboard", sub: 'name: "Mobile / Playlist"  390×844' },
      { tag: "anchor – create_artboard", sub: 'name: "Mobile / Library"  390×844' },
    ],
  },
];

const DOC_TABS = ["Log in page", "UI V2", "Brand", "Marketing"];

const LAYER_ROWS = [
  { label: "Desktop / Playlist — Dark", indent: 0, kind: "frame" },
  { label: "Top Bar", indent: 16, kind: "row" },
  { label: "Brand Nav", indent: 32, kind: "row" },
  { label: "Search Bar", indent: 32, kind: "row" },
  { label: "User Menu", indent: 32, kind: "row" },
  { label: "User Avatar", indent: 48, kind: "img" },
  { label: "Main Content", indent: 16, kind: "row" },
  { label: "Playlist Header", indent: 32, kind: "frame" },
  { label: "Vinyl Artwork", indent: 48, kind: "img" },
  { label: "Tracklist Stack", indent: 32, kind: "frame" },
  { label: "Transport Bar", indent: 16, kind: "row" },
];

/**
 * Vinyl turntable SVG illustration used inside the canvas artwork card.
 */
function VinylSleeveArt() {
  return (
    <svg viewBox="0 0 240 240" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="vinylGrooves" cx="45%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#263147" />
          <stop offset="55%" stopColor="#0E131D" />
          <stop offset="100%" stopColor="#07090F" />
        </radialGradient>
      </defs>
      <rect width="240" height="240" fill="url(#vinylGrooves)" />
      <circle cx="116" cy="122" r="88" fill="#0B0E14" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1" />
      <circle cx="116" cy="122" r="70" fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1" />
      <circle cx="116" cy="122" r="52" fill="none" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1" />
      <circle cx="116" cy="122" r="34" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1" />
      <circle cx="116" cy="122" r="26" fill="#D99B4E" />
      <circle cx="116" cy="122" r="5" fill="#0B0E14" />
      {/* Subtle tonearm geometry */}
      <line x1="196" y1="36" x2="152" y2="148" stroke="#D5DCE8" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      <circle cx="196" cy="36" r="10" fill="#1E2534" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1" />
      <rect x="145" y="144" width="12" height="18" rx="2" transform="rotate(20 145 144)" fill="#E2E8F0" fillOpacity="0.7" />
    </svg>
  );
}

/**
 * Animated Anchor Studio product window mirroring Paper's live choreographed
 * Desktop -> Mobile canvas pan synced with the floating CLI terminal.
 */
export default function HeroStudioWindow() {
  const reduced = useReducedMotion();
  const [activeDoc, setActiveDoc] = useState("UI V2");
  const [seqIndex, setSeqIndex] = useState(0);
  const [manualView, setManualView] = useState(null);
  const [paused, setPaused] = useState(false);
  const [activeTool, setActiveTool] = useState("select");
  const [flexDir, setFlexDir] = useState("col");
  const [alignIdx, setAlignIdx] = useState(0);
  const [clipContent, setClipContent] = useState(true);
  const [radiusVal, setRadiusVal] = useState(0);
  const [fillMode, setFillMode] = useState("Solid");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (reduced || paused || manualView) return undefined;
    const id = setInterval(() => {
      setSeqIndex((prev) => (prev + 1) % SEQUENCE_STEPS.length);
    }, 4200);
    return () => clearInterval(id);
  }, [reduced, paused, manualView]);

  const currentStep = SEQUENCE_STEPS[seqIndex];
  const viewMode = manualView || currentStep.phase;
  const isMobilePhase = viewMode === "mobile";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText("https://anchor.uiory.com/canvas");
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative flex w-full justify-center overflow-visible px-3 sm:px-7 min-[1360px]:px-0 pb-16 lg:pb-24"
    >
      <div
        className="flex w-full max-w-[1322px] shrink-0 flex-col overflow-clip rounded-[12px] lg:aspect-[1516/826] border border-[#D7D7D6] dark:border-[#242424] bg-[#ECECE9] dark:bg-[#191919] shadow-[0_0_0_1px_rgba(128,128,128,0.12),0_59px_24px_rgba(0,0,0,0.02),0_33px_20px_rgba(0,0,0,0.06),0_15px_15px_rgba(0,0,0,0.1),0_4px_8px_rgba(0,0,0,0.12)]"
        style={{
          fontSize: "12px",
          fontFamily: "var(--font-sans, Inter, system-ui, sans-serif)",
        }}
      >
        {/* Top 36px macOS Tab Chrome */}
        <div className="flex h-[36px] shrink-0 items-center gap-1 border-b border-[#00000014] dark:border-[#FFFFFF14] bg-[#ECECE9] dark:bg-[#191919] pr-3 overflow-x-auto scrollbar-none">
          <div className="flex w-[88px] h-[36px] shrink-0 items-center justify-center gap-[9px]">
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
          </div>

          <div className="flex h-[28px] shrink-0 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[#1A1A1A] dark:text-[#EDEDED] font-medium">
            <svg width="14" height="14" viewBox="0 0 15 15" fill="none" aria-hidden="true">
              <rect x="1.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" strokeOpacity="0.65" />
              <rect x="8.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" strokeOpacity="0.65" />
              <rect x="1.5" y="8.5" width="5" height="5" rx="1" stroke="currentColor" strokeOpacity="0.65" />
              <rect x="8.5" y="8.5" width="5" height="5" rx="1" stroke="currentColor" strokeOpacity="0.65" />
            </svg>
            <span>Dashboard</span>
          </div>

          <span className="mx-1 h-[16px] w-[1px] bg-[#00000018] dark:bg-[#FFFFFF18] shrink-0" />

          {DOC_TABS.map((tab) => {
            const active = tab === activeDoc;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveDoc(tab)}
                className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded-[5px] px-2.5 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "bg-[#FFFFFF] text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:bg-[#2A2A2A] dark:text-[#FFFFFF]"
                    : "text-[#666666] hover:text-[#111111] dark:text-[#8E8E93] dark:hover:text-[#FFFFFF]"
                }`}
              >
                <span>{tab}</span>
                {active && (
                  <span className="ml-0.5 opacity-55 text-[11px]" aria-hidden="true">
                    &times;
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main 3-Pane Editor Body */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {/* LEFT SIDEBAR + TOOL RAIL (318px) */}
          <div className="hidden lg:flex shrink-0 w-[318px] bg-[#F2F2EF] dark:bg-[#191919]">
            <div className="flex w-[276px] shrink-0 flex-col min-h-0">
              <div className="flex items-center justify-between border-b border-[#00000012] dark:border-[#FFFFFF12] px-3 py-2">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand-logo-dark.png"
                    alt=""
                    width={16}
                    height={16}
                    className="hidden dark:block rounded-[3px] object-cover"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand-logo-light.png"
                    alt=""
                    width={16}
                    height={16}
                    className="block dark:hidden rounded-[3px] object-cover"
                  />
                  <span className="text-[13px] font-medium text-[#111111] dark:text-[#EDEDED]">
                    {activeDoc}
                  </span>
                </div>
                <span className="text-[#888888] text-[12px]">&#9635;</span>
              </div>

              {/* Pages Switcher: Clicking Desktop or Mobile jumps the canvas camera cleanly */}
              <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] px-2 py-2">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-[#666666] dark:text-[#999999]">
                  <span>Pages</span>
                  <button
                    type="button"
                    onClick={() => setManualView(null)}
                    className="text-[10px] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                  >
                    {manualView ? "Auto" : "+"}
                  </button>
                </div>
                <div className="mt-1 flex flex-col gap-0.5 text-[12px]">
                  {[
                    { name: "UI", mode: "desktop" },
                    { name: "Desktop", mode: "desktop" },
                    { name: "Mobile", mode: "mobile" },
                    { name: "Benchmark", mode: "desktop" },
                  ].map((pg) => {
                    const selected =
                      (pg.name === "Desktop" && !isMobilePhase) ||
                      (pg.name === "Mobile" && isMobilePhase);
                    return (
                      <button
                        key={pg.name}
                        type="button"
                        onClick={() => setManualView(pg.mode)}
                        className={`flex h-6 items-center justify-between rounded-[4px] px-2.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? "text-[#111111] dark:text-[#EDEDED] font-medium bg-black/5 dark:bg-white/5"
                            : "text-[#666666] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white"
                        }`}
                      >
                        <span>{pg.name}</span>
                        {selected && <span className="text-[11px]">&#10003;</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Layer Tree */}
              <div className="flex-1 overflow-hidden py-1.5 text-[12px]">
                {LAYER_ROWS.map((row) => (
                  <div
                    key={row.label}
                    style={{ paddingLeft: `${10 + Math.min(row.indent, 64)}px` }}
                    className="flex h-[26px] items-center gap-2 pr-3 text-[#444444] dark:text-[#9E9EA6] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <span className="text-[10px] opacity-60 shrink-0 w-3 text-center">
                      {row.kind === "text" ? "Aa" : row.kind === "img" ? "▣" : "▭"}
                    </span>
                    <span className="truncate">{row.label}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 px-4 py-2.5 text-[11px] text-[#777777] dark:text-[#7C7C82] border-t border-[#00000010] dark:border-[#FFFFFF10]">
                <span>What&rsquo;s new</span>
                <span>&bull;</span>
                <span>Feedback</span>
              </div>
            </div>

            {/* Vertical Hairline SVG Tool Rail */}
            <div className="flex w-[42px] shrink-0 flex-col items-center gap-1 border-x border-[#00000012] dark:border-[#FFFFFF12] bg-[#ECECE9] dark:bg-[#191919] py-2">
              {[
                {
                  id: "select",
                  svg: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M6.5 20.263V3.741L18.329 15.5H11.5L6.5 20.263Z" strokeLinejoin="round" />
                    </svg>
                  ),
                },
                {
                  id: "hand",
                  svg: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8" />
                      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
                    </svg>
                  ),
                },
                {
                  id: "frame",
                  svg: (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" d="M4 10V4H10V5H5V10H4ZM20 10V4H14V5H19V10H20ZM20 14H19V19H14V20H20V14ZM10 20V19H5V14H4V20H10Z" />
                    </svg>
                  ),
                },
                {
                  id: "rect",
                  svg: (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <rect x="1.5" y="1.5" width="13" height="13" />
                    </svg>
                  ),
                },
                {
                  id: "pen",
                  svg: (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                      <path d="M12 19l7-7 3 3-7 7-3-3z" />
                      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                    </svg>
                  ),
                },
                {
                  id: "text",
                  svg: (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                      <path d="M4 7V5h16v2M9 20h6M12 5v15" />
                    </svg>
                  ),
                },
              ].map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  aria-label={tool.id}
                  onClick={() => setActiveTool(tool.id)}
                  className={`flex h-8 w-8 items-center justify-center rounded-[7px] transition-colors cursor-pointer ${
                    activeTool === tool.id
                      ? "bg-[#FFFFFF] text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.1)] dark:bg-[#2C2C2E] dark:text-[#FFFFFF]"
                      : "text-[#666666] hover:text-[#111111] dark:text-[#8E8E93] dark:hover:text-[#FFFFFF]"
                  }`}
                >
                  {tool.svg}
                </button>
              ))}
            </div>
          </div>

          {/* CENTER PANNING INFINITE CANVAS */}
          <div className="relative min-w-0 flex-1 overflow-hidden bg-[#DDDCD6] dark:bg-[#111114] p-4 sm:p-7">
            {/* Animated Vertical Pan Container (Desktop -> Mobile Artboards) */}
            <motion.div
              animate={{
                y: isMobilePhase ? "-54%" : "0%",
              }}
              transition={{ duration: 0.9, ease: EASE }}
              className="flex flex-col gap-12"
            >
              {/* ARTBOARD 1: DESKTOP PLAYLIST */}
              <div
                style={{ borderRadius: `${radiusVal}px` }}
                className={`relative mx-auto flex w-full flex-col border border-[#4C8EEF] bg-[#161B26] text-[#E6EAF2] shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition-[border-radius] ${
                  clipContent ? "overflow-hidden" : "overflow-visible"
                }`}
              >
                <div className="flex h-[48px] shrink-0 items-center justify-between border-b border-white/10 bg-[#131824] px-5">
                  <div className="flex items-center gap-3 font-semibold text-white">
                    <span className="h-3 w-3 rounded-full border-2 border-white/80" />
                    <span>Northbound</span>
                  </div>
                  <div className="hidden sm:flex h-[28px] w-[42%] items-center rounded-[7px] border border-white/10 bg-[#1B2232] px-3 text-[11px] text-white/45">
                    Search tracks, artists, albums&hellip;
                  </div>
                  <span className="h-5 w-5 rounded-full bg-[#4C8EEF]" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-[245px_1fr] gap-5 p-5 bg-[#192030]">
                  <div className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between text-[11px] text-white/60">
                      <span>Agu Segu&iacute; &middot; 10 tracks</span>
                      <span>46 min</span>
                    </div>
                    <div className="text-[30px] font-medium tracking-[-0.02em] leading-none text-white">
                      Vinyl Sundays
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[11px] leading-[17px] text-white/65">
                        Warm, nostalgic lo-fi, analog warmth, lazy weekend mornings.
                      </p>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#74A6FA] text-[#131824] text-[11px]">
                        &#9654;
                      </span>
                    </div>
                    <div className="mt-1 aspect-square w-full max-w-[215px] overflow-hidden border border-white/10">
                      <VinylSleeveArt />
                    </div>
                  </div>

                  <div className="flex flex-col min-w-0">
                    <div className="grid grid-cols-[20px_1fr_1fr_auto] gap-3 px-2 pb-2 text-[10px] font-mono uppercase tracking-[0.06em] text-white/45">
                      <span>#</span>
                      <span>Song</span>
                      <span className="hidden sm:block">Album</span>
                      <span>Time</span>
                    </div>
                    <div className="flex flex-col divide-y divide-white/5">
                      {TRACKS.map((track) => (
                        <div
                          key={track.n}
                          className="grid grid-cols-[20px_1fr_1fr_auto] items-center gap-3 px-2 py-2"
                        >
                          <span className="font-mono text-[11px] text-white/50">{track.n}</span>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="h-7 w-7 shrink-0 rounded-[3px] border border-white/10"
                              style={{ backgroundColor: track.hue }}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[12px] text-white/95">{track.title}</div>
                              <div className="truncate text-[10px] text-white/50">{track.artist}</div>
                            </div>
                          </div>
                          <span className="hidden sm:block truncate text-[11px] text-white/55">
                            {track.album}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-white/55">
                            {track.dur}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex h-[50px] shrink-0 items-center justify-between border-t border-white/10 bg-[#131824] px-5">
                  <div className="flex items-center gap-2.5">
                    <span className="h-7 w-7 rounded-[4px] bg-[#2B3A55]" />
                    <div className="text-[11px]">
                      <div className="font-medium text-white">Dust on the Needle</div>
                      <div className="text-white/50">The Worn Grooves</div>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-4 text-[11px] text-white/60">
                    <span>&#9198;</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-white">||</span>
                    <span>&#9197;</span>
                  </div>
                  <div className="hidden md:block h-1 w-20 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-3/4 bg-white/65" />
                  </div>
                </div>
              </div>

              {/* ARTBOARD 2..4: THREE 390x844 MOBILE SCREENS PANNED IN SYNC */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pb-12">
                {/* Mobile / Home */}
                <div className="rounded-[12px] border border-white/15 bg-[#161B26] p-4 shadow-xl text-white">
                  <div className="mb-3 flex justify-between font-mono text-[10px] text-white/45">
                    <span>Mobile / Home</span>
                    <span>390&times;844</span>
                  </div>
                  <div className="text-[14px] font-semibold mb-3">Recently played</div>
                  <div className="grid grid-cols-2 gap-2.5 mb-4">
                    <div className="rounded-[6px] bg-[#1F2737] p-2 border border-white/10">
                      <div className="aspect-square rounded-[4px] overflow-hidden mb-1.5">
                        <VinylSleeveArt />
                      </div>
                      <div className="text-[11px] font-medium truncate">Vinyl Sundays</div>
                    </div>
                    <div className="rounded-[6px] bg-[#1F2737] p-2 border border-white/10">
                      <div className="aspect-square rounded-[4px] bg-[#2C3E35] mb-1.5" />
                      <div className="text-[11px] font-medium truncate">Quiet Village</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-white/60">Harbour Lights &middot; Now playing</div>
                </div>

                {/* Mobile / Playlist (Selected) */}
                <div className="rounded-[12px] border border-[#4C8EEF] bg-[#192030] p-4 shadow-2xl text-white">
                  <div className="mb-3 flex justify-between font-mono text-[10px] text-[#81ADEC]">
                    <span>Mobile / Playlist</span>
                    <span>390&times;844</span>
                  </div>
                  <div className="mx-auto w-28 aspect-square overflow-hidden border border-white/15 mb-3">
                    <VinylSleeveArt />
                  </div>
                  <div className="text-center mb-3">
                    <div className="text-[16px] font-medium">Vinyl Sundays</div>
                    <div className="text-[10px] text-white/55">10 tracks &middot; 46 min</div>
                  </div>
                  <div className="divide-y divide-white/5 text-[11px]">
                    {TRACKS.slice(0, 3).map((t) => (
                      <div key={t.n} className="flex justify-between py-1.5 text-white/85">
                        <span className="truncate">{t.title}</span>
                        <span className="font-mono text-white/45">{t.dur}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mobile / Library */}
                <div className="rounded-[12px] border border-white/15 bg-[#161B26] p-4 shadow-xl text-white">
                  <div className="mb-3 flex justify-between font-mono text-[10px] text-white/45">
                    <span>Mobile / Library</span>
                    <span>390&times;844</span>
                  </div>
                  <div className="text-[14px] font-semibold mb-3">Library</div>
                  <div className="flex flex-col divide-y divide-white/5 text-[11px]">
                    {[
                      { name: "Vinyl Sundays", tracks: "10 songs" },
                      { name: "Golden Hour", tracks: "20 songs" },
                      { name: "Wildflower Days", tracks: "15 songs" },
                      { name: "Cassette Dreams", tracks: "9 songs" },
                    ].map((pl) => (
                      <div key={pl.name} className="flex items-center gap-2.5 py-2">
                        <span className="h-7 w-7 rounded-[4px] bg-[#2B3A55] shrink-0" />
                        <div>
                          <div className="font-medium">{pl.name}</div>
                          <div className="text-[10px] text-white/50">{pl.tracks}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* FLOATING ANCHOR TERMINAL OVERLAY (Syncs live with Desktop -> Mobile sequence) */}
            <div className="hidden xl:flex flex-col absolute left-6 bottom-6 z-20 w-[330px] rounded-[12px] border border-[#00000022] dark:border-[#FFFFFF1A] bg-[#FCFCF9]/95 dark:bg-[#111111]/95 shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden">
              <div className="flex h-[30px] shrink-0 items-center justify-between border-b border-[#00000012] dark:border-[#FFFFFF12] px-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex gap-1.5 shrink-0">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                  </div>
                  <span className="truncate font-mono text-[11px] text-[#111111] dark:text-[#FCFCF9]">
                    ../studio/northbound-app
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#909090]">
                  {isMobilePhase ? "2/2" : "1/2"}
                </span>
              </div>

              <motion.div
                key={seqIndex}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: EASE }}
                className="p-3.5 font-mono text-[11px] leading-[1.55] flex flex-col gap-2"
              >
                <div className="flex gap-2 text-[#111111] dark:text-[#E5E5E5]">
                  <span className="text-[#10B981] shrink-0">&rsaquo;</span>
                  <span>{currentStep.prompt}</span>
                </div>
                {currentStep.lines.map((item, idx) => (
                  <div key={idx} className="text-[#666666] dark:text-[#8E8E93]">
                    <div>
                      <span className="text-[#4C8EEF]">&bull;</span> {item.tag}
                    </div>
                    {item.sub && (
                      <div className="pl-3 text-[#777777] dark:text-[#68686E]">
                        {item.sub}
                      </div>
                    )}
                  </div>
                ))}
              </motion.div>
            </div>
          </div>

          {/* RIGHT INSPECTOR SIDEBAR (281px, live updates W/H across sequence!) */}
          <div className="hidden md:flex w-[281px] shrink-0 flex-col border-l border-[#00000014] dark:border-[#FFFFFF14] bg-[#F2F2EF] dark:bg-[#191919] text-[#111111] dark:text-[#EDEDED]">
            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex -space-x-1">
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#3A6EA5] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    A
                  </span>
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#52796F] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    K
                  </span>
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#4C8EEF] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    M
                  </span>
                </div>
                <span className="text-[12px] font-medium text-[#666666] dark:text-[#9E9EA6] tabular-nums">
                  {isMobilePhase ? "100%" : "71%"}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex h-[26px] w-full items-center justify-center gap-1.5 rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] shadow-[0_1px_1px_rgba(0,0,0,0.08)] text-[12px] font-medium cursor-pointer"
              >
                <span>{copiedLink ? "Copied" : "Copy link"}</span>
                <span className="text-[#8E8E93] text-[11px]">⌘ L</span>
              </button>
            </div>

            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] font-medium">
                <span>Layout &#9662;</span>
                <span className="text-[#8E8E93] text-[11px]">&#9974;</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                {[
                  { k: "X", v: isMobilePhase ? "940" : "500" },
                  { k: "Y", v: isMobilePhase ? "1280" : "471" },
                  { k: "∠", v: "0°" },
                ].map((f) => (
                  <div
                    key={f.k}
                    className="flex h-[24px] items-center gap-1.5 rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 shadow-[0_1px_1px_rgba(0,0,0,0.06)]"
                  >
                    <span className="text-[#8E8E93]">{f.k}</span>
                    <span>{f.v}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] tabular-nums">
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                  <span>
                    <span className="text-[#8E8E93] mr-1.5">W</span>
                    {isMobilePhase ? "390" : "1075"}
                  </span>
                  <span className="text-[#8E8E93]">&#9662;</span>
                </div>
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                  <span>
                    <span className="text-[#8E8E93] mr-1.5">H</span>
                    {isMobilePhase ? "844" : "649"}
                  </span>
                  <span className="text-[#8E8E93]">&#9662;</span>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between text-[12px] font-medium">
                <span>Flex</span>
                <span className="text-[#8E8E93]">&minus;</span>
              </div>
              <div className="grid grid-cols-[1fr_72px] gap-2">
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 rounded-[6px] bg-[#E3E3E0] dark:bg-[#222224] p-0.5">
                    {["row", "col"].map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setFlexDir(dir)}
                        className={`h-[22px] rounded-[4px] text-[11px] cursor-pointer ${
                          flexDir === dir
                            ? "bg-[#FFFFFF] dark:bg-[#323236] shadow-sm font-medium"
                            : "text-[#8E8E93]"
                        }`}
                      >
                        {dir === "row" ? "→" : "↓"}
                      </button>
                    ))}
                  </div>
                  <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 font-mono text-[11px]">
                    <span className="text-[#8E8E93]">Gap</span>
                    <span>0</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] p-1.5 shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setAlignIdx(idx)}
                      aria-label={`Align cell ${idx + 1}`}
                      className="flex items-center justify-center rounded-[2px] cursor-pointer"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          alignIdx === idx
                            ? "bg-[#4C8EEF]"
                            : "bg-[#C7C7C4] dark:bg-[#48484D]"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setClipContent((v) => !v)}
                className="mt-1 flex items-center gap-2 text-[11px] cursor-pointer"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-[3px] bg-[#FFFFFF] dark:bg-[#2C2C2E] shadow-sm text-[10px]">
                  {clipContent ? "✓" : ""}
                </span>
                <span>Clip content</span>
                <span className="text-[#8E8E93]">⌥ C</span>
              </button>
            </div>

            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] font-medium">
                <span>Radius</span>
                <span className="font-mono text-[11px] tabular-nums">{radiusVal}</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={radiusVal}
                onChange={(e) => setRadiusVal(Number(e.target.value))}
                aria-label="Corner radius"
                className="h-2 w-full cursor-pointer accent-[#4C8EEF]"
              />
            </div>

            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2">
              <div className="text-[12px] font-medium">Blending</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2">
                  <span>100%</span>
                </div>
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2">
                  <span>Normal</span>
                  <span className="text-[#8E8E93]">&#9662;</span>
                </div>
              </div>
            </div>

            <div className="p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] font-medium">
                <span>Fill</span>
                <span className="text-[#8E8E93]">+</span>
              </div>
              <div className="grid grid-cols-3 rounded-[6px] bg-[#E3E3E0] dark:bg-[#222224] p-0.5 text-[11px]">
                {["Solid", "Gradient", "Image"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFillMode(mode)}
                    className={`h-[22px] rounded-[4px] cursor-pointer ${
                      fillMode === mode
                        ? "bg-[#FFFFFF] dark:bg-[#323236] shadow-sm font-medium"
                        : "text-[#8E8E93]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="flex h-[26px] items-center gap-2 rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 text-[11px]">
                <span className="h-3.5 w-3.5 rounded-[2px] border border-black/15 bg-[#EFEFE4]" />
                <span className="rounded-[4px] bg-[#EAEAE6] dark:bg-[#343438] px-1.5 py-0.5 font-mono text-[10px]">
                  bg-light
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
