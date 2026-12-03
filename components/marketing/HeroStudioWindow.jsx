"use client";

import React, { useState } from "react";
import { motion } from "motion/react";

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

const AGENT_LOGS = [
  { cmd: "anchor – get_selection", detail: "Selected: Northbound (Page, Desktop)" },
  { cmd: "anchor – create_artboard", detail: 'name: "Playlist / Desktop"  1075×649' },
  { cmd: "anchor – write_html", detail: '→ "Agu Seguí · 10 tracks · 46 min" · Header' },
  { cmd: "anchor – write_html", detail: "→ Row 1: Dust on the Needle — The Worn Grooves" },
  { cmd: "anchor – write_html", detail: "→ Row 2: Crackle & Hum — Analog Hearts" },
  { cmd: "anchor – set_text_content", detail: '→ "Vinyl Sundays" · Playlist populated' },
];

const DOC_TABS = ["Log in page", "UI V2", "Brand", "Marketing"];

const LAYER_ROWS = [
  { label: "Desktop / Playlist — Dark", indent: 0, kind: "frame" },
  { label: "Top Bar", indent: 16, kind: "row" },
  { label: "Brand Nav", indent: 32, kind: "row" },
  { label: "Search Bar", indent: 32, kind: "row" },
  { label: "User Menu", indent: 32, kind: "row" },
  { label: "User Avatar", indent: 48, kind: "img" },
  { label: "User Name", indent: 48, kind: "text" },
  { label: "Main Content", indent: 16, kind: "row" },
  { label: "Playlist Content", indent: 32, kind: "row" },
  { label: "Playlist Panel", indent: 48, kind: "frame" },
  { label: "Playlist Header", indent: 64, kind: "frame" },
  { label: "Playlist Meta", indent: 80, kind: "row" },
  { label: "Creator Avatar", indent: 96, kind: "img" },
  { label: "Creator Name", indent: 96, kind: "text" },
  { label: "Playlist Stats", indent: 96, kind: "row" },
  { label: "Track Count", indent: 112, kind: "text" },
];

/**
 * Hero product window replicating an authentic production design canvas
 * tailored strictly to Anchor branding and styling tokens.
 */
export default function HeroStudioWindow() {
  const [activeDoc, setActiveDoc] = useState("UI V2");
  const [activeTool, setActiveTool] = useState("select");
  const [flexDir, setFlexDir] = useState("col");
  const [alignIdx, setAlignIdx] = useState(0);
  const [clipContent, setClipContent] = useState(true);
  const [radiusVal, setRadiusVal] = useState(0);
  const [fillMode, setFillMode] = useState("Solid");
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText("https://anchor.uiory.com/canvas");
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.08, ease: EASE }}
      className="relative flex w-full justify-center overflow-visible px-3 sm:px-7 min-[1360px]:px-0 pb-16 lg:pb-24"
    >
      <div
        className="pui-scope flex w-full max-w-[1322px] shrink-0 flex-col overflow-clip rounded-[12px] lg:aspect-[1516/826] border border-[#D7D7D6] dark:border-[#242424] bg-[#ECECE9] dark:bg-[#191919] shadow-[0_0_0_1px_rgba(128,128,128,0.12),0_59px_24px_rgba(0,0,0,0.02),0_33px_20px_rgba(0,0,0,0.06),0_15px_15px_rgba(0,0,0,0.1),0_4px_8px_rgba(0,0,0,0.12)]"
        style={{
          fontSize: "12px",
          fontFamily: "var(--font-sans, Inter, system-ui, sans-serif)",
        }}
      >
        {/* Top Tab Bar (height: 36px) */}
        <div className="flex h-[36px] shrink-0 items-center gap-1 border-b border-[#00000014] dark:border-[#FFFFFF14] bg-[#ECECE9] dark:bg-[#191919] pr-3 overflow-x-auto scrollbar-none">
          {/* macOS Traffic Lights */}
          <div className="flex w-[88px] h-[36px] shrink-0 items-center justify-center gap-[9px]">
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
            <span className="h-[13px] w-[13px] rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
          </div>

          {/* Dashboard Chip */}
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

          {/* Open Document Tabs */}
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
                <svg width="14" height="14" viewBox="13.8 13.4 20 20" fill="none" aria-hidden="true">
                  <path
                    d="M29.583 21.671L24.822 16.911M29.583 21.671V28.446C29.583 29.137 29.021 29.699 28.329 29.699H19.555C18.863 29.699 18.301 29.137 18.301 28.446V18.164C18.301 17.473 18.863 16.911 19.555 16.911H24.822M29.583 21.671H24.822V16.911"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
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
          {/* LEFT SIDEBAR + TOOL RAIL (318px matching exact measurements) */}
          <div className="hidden lg:flex shrink-0 w-[318px] bg-[#F2F2EF] dark:bg-[#191919]">
            {/* Layer Tree Sidebar (276px) */}
            <div className="flex w-[276px] shrink-0 flex-col min-h-0">
              {/* Brand Doc Row */}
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

              {/* Pages List */}
              <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] px-2 py-2">
                <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-[#666666] dark:text-[#999999]">
                  <span>&#9662; Pages</span>
                  <span>+</span>
                </div>
                <div className="mt-1 flex flex-col gap-0.5 text-[12px]">
                  {["UI", "Desktop", "Mobile", "Benchmark"].map((pg) => (
                    <div
                      key={pg}
                      className={`flex h-6 items-center justify-between rounded-[4px] px-2.5 ${
                        pg === "Desktop"
                          ? "text-[#111111] dark:text-[#EDEDED] font-medium"
                          : "text-[#666666] dark:text-[#8E8E93]"
                      }`}
                    >
                      <span>{pg}</span>
                      {pg === "Desktop" && <span className="text-[11px]">&#10003;</span>}
                    </div>
                  ))}
                </div>
              </div>

              {/* Nested Layer Hierarchy */}
              <div className="flex-1 overflow-hidden py-1.5 text-[12px]">
                {LAYER_ROWS.map((row) => (
                  <div
                    key={row.label}
                    style={{ paddingLeft: `${10 + Math.min(row.indent, 84)}px` }}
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

            {/* Vertical Tool Rail (42px) */}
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
                {
                  id: "comment",
                  svg: (
                    <svg width="15" height="15" viewBox="0 0 17 17" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <path d="M8.5 1C12.6 1 16 4.4 16 8.5C16 12.6 12.6 16 8.5 16C4.4 16 1 12.6 1 8.5V1H8.5Z" />
                    </svg>
                  ),
                },
                {
                  id: "image",
                  svg: (
                    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.3">
                      <rect x="2.5" y="3.5" width="15" height="13" rx="1.5" />
                      <path d="M3 14l4-4 3.5 3.5L13.5 10.5 17 14" strokeLinecap="round" strokeLinejoin="round" />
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

          {/* CENTER CANVAS VIEWPORT + ARTBOARD + FLOATING MCP OVERLAY */}
          <div className="relative min-w-0 flex-1 overflow-hidden bg-[#DDDCD6] dark:bg-[#111114] p-4 sm:p-7">
            {/* Scaled Full Product Artboard: Desktop / Playlist */}
            <div
              style={{ borderRadius: `${radiusVal}px` }}
              className={`relative mx-auto flex h-full w-full flex-col border border-[#4C8EEF] bg-[#161B26] text-[#E6EAF2] shadow-[0_24px_60px_rgba(0,0,0,0.45)] transition-[border-radius] ${
                clipContent ? "overflow-hidden" : "overflow-visible"
              }`}
            >
              {/* Selection Dimension Readout Tag */}
              <div className="absolute -top-5 left-0 font-mono text-[10px] text-[#4C8EEF]">
                Playlist / Desktop &nbsp; 1075 &times; 649
              </div>

              {/* Designed App Top Navbar */}
              <div className="flex h-[48px] shrink-0 items-center justify-between border-b border-white/10 bg-[#131824] px-5">
                <div className="flex items-center gap-5">
                  <div className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-white">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-white/80 flex items-center justify-center">
                      <span className="h-1 w-1 rounded-full bg-white" />
                    </span>
                    <span>Northbound</span>
                  </div>
                  <div className="hidden sm:flex items-center gap-1">
                    <span className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-white/10 text-[11px] text-white/70">
                      &lsaquo;
                    </span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-white/10 text-[11px] text-white/70">
                      &rsaquo;
                    </span>
                  </div>
                </div>

                <div className="hidden sm:flex h-[30px] w-[42%] items-center rounded-[7px] border border-white/10 bg-[#1B2232] px-3 text-[11px] text-white/50">
                  Search tracks, artists, albums&hellip;
                </div>

                <div className="h-5 w-5 rounded-full bg-gradient-to-br from-[#679EEE] to-[#2D6FCD]" />
              </div>

              {/* Designed Split Playlist Content */}
              <div className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-[260px_1fr] gap-5 p-5 bg-[#192030]">
                {/* Left Column: Vinyl Sundays Meta + Vinyl Cover Artwork */}
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between text-[11px] text-white/60">
                    <div className="flex items-center gap-2.5">
                      <span>Agu Segu&iacute;</span>
                      <span>10 tracks &middot; 46 min</span>
                    </div>
                    <span>&bull;&bull;&bull;</span>
                  </div>

                  <div className="text-[30px] sm:text-[34px] font-medium tracking-[-0.02em] leading-none text-white">
                    {activeDoc === "Brand"
                      ? "Anchor Palette"
                      : activeDoc === "Marketing"
                      ? "Release Dispatch"
                      : "Vinyl Sundays"}
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <p className="text-[11px] leading-[18px] text-white/65">
                      Warm, nostalgic, lo-fi, analog warmth, lazy weekend mornings.
                      Special for sundays.
                    </p>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#74A6FA] text-[#131824] font-bold text-[12px]">
                      &#9654;
                    </span>
                  </div>

                  {/* Geometric Vinyl Artwork (crisp editorial vector sleeve) */}
                  <div className="relative mt-auto aspect-square w-full max-w-[230px] overflow-hidden bg-[#0F141F] border border-white/10 flex items-center justify-center">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(116,166,250,0.22),transparent_65%)]" />
                    <div className="relative h-[76%] w-[76%] rounded-full border border-white/15 bg-[#090B10] shadow-inner flex items-center justify-center">
                      <div className="h-[68%] w-[68%] rounded-full border border-white/10 flex items-center justify-center">
                        <div className="h-[46%] w-[46%] rounded-full bg-[#E5A952] flex items-center justify-center text-[#131824] text-[9px] font-mono font-bold tracking-wider">
                          33 RPM
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Crisp Tracklist Rows */}
                <div className="flex flex-col min-w-0 overflow-hidden">
                  <div className="grid grid-cols-[20px_1fr_1fr_auto] items-center gap-3 px-2.5 pb-2 text-[10px] font-medium uppercase tracking-[0.06em] text-white/45">
                    <span>#</span>
                    <span>Song</span>
                    <span className="hidden sm:block">Album</span>
                    <span>Time</span>
                  </div>

                  <div className="flex flex-col divide-y divide-white/5 overflow-hidden">
                    {TRACKS.map((track) => (
                      <div
                        key={track.n}
                        className="grid grid-cols-[20px_1fr_1fr_auto] items-center gap-3 px-2.5 py-2 hover:bg-white/[0.04] rounded-[4px]"
                      >
                        <span className="font-mono text-[11px] tabular-nums text-white/55">
                          {track.n}
                        </span>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-7 w-7 shrink-0 rounded-[3px] border border-white/10"
                            style={{ backgroundColor: track.hue }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[12px] text-white/95">
                              {track.title}
                            </div>
                            <div className="truncate text-[10px] text-white/55">
                              {track.artist}
                            </div>
                          </div>
                        </div>
                        <span className="hidden sm:block truncate text-[11px] text-white/60">
                          {track.album}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-white/60">
                          {track.dur}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Player Transport Footer Inside Artboard */}
              <div className="flex h-[54px] shrink-0 items-center justify-between border-t border-white/10 bg-[#131824] px-5">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-8 rounded-[4px] bg-[#2B3A55] border border-white/10" />
                  <div>
                    <div className="text-[12px] font-medium text-white">
                      Dust on the Needle
                    </div>
                    <div className="text-[11px] text-white/55">The Worn Grooves</div>
                  </div>
                </div>
                <div className="hidden sm:flex items-center gap-5 text-[12px] text-white/65">
                  <span>&#8646;</span>
                  <span>&#9198;</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white">
                    ||
                  </span>
                  <span>&#9197;</span>
                  <span>&#8634;</span>
                </div>
                <div className="hidden md:flex items-center gap-2">
                  <div className="h-1 w-24 rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-4/5 bg-white/60" />
                  </div>
                </div>
              </div>
            </div>

            {/* FLOATING ANCHOR TERMINAL WINDOW (exact position bottom-left overlay) */}
            <div className="hidden xl:flex flex-col absolute left-6 bottom-6 z-20 w-[330px] h-[270px] rounded-[12px] border border-[#00000022] dark:border-[#FFFFFF1A] bg-[#FCFCF9]/95 dark:bg-[#111111]/95 shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden">
              <div className="flex h-[30px] shrink-0 items-center gap-2 border-b border-[#00000012] dark:border-[#FFFFFF12] px-3">
                <div className="flex gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                  <span className="h-3 w-3 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                  <span className="h-3 w-3 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                </div>
                <span className="truncate font-mono text-[11px] text-[#111111] dark:text-[#FCFCF9]">
                  ../studio/northbound-app
                </span>
              </div>

              <div className="flex-1 overflow-hidden p-3 font-mono text-[11px] leading-[1.55] flex flex-col gap-2">
                <div className="flex gap-2 text-[#111111] dark:text-[#E5E5E5]">
                  <span className="text-[#10B981] shrink-0">&rsaquo;</span>
                  <span>build my playlist screen with real data</span>
                </div>
                {AGENT_LOGS.map((item, idx) => (
                  <div key={idx} className="text-[#666666] dark:text-[#8E8E93]">
                    <div>
                      <span className="text-[#4C8EEF]">&bull;</span> {item.cmd}
                    </div>
                    <div className="pl-3 text-[#777777] dark:text-[#68686E]">
                      {item.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT INSPECTOR SIDEBAR (281px matching exact proportions & controls) */}
          <div className="hidden md:flex w-[281px] shrink-0 flex-col border-l border-[#00000014] dark:border-[#FFFFFF14] bg-[#F2F2EF] dark:bg-[#191919] text-[#111111] dark:text-[#EDEDED]">
            {/* Collaborators + Copy link */}
            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex -space-x-1">
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#3A6EA5] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    A
                  </span>
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#52796F] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    K
                  </span>
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#8B5CF6] text-[10px] font-medium text-white ring-2 ring-[#F2F2EF] dark:ring-[#191919]">
                    M
                  </span>
                </div>
                <span className="text-[12px] font-medium text-[#666666] dark:text-[#9E9EA6] tabular-nums">
                  71%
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

            {/* Layout + Flex Section */}
            <div className="border-b border-[#00000012] dark:border-[#FFFFFF12] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[12px] font-medium">
                <span>Layout &#9662;</span>
                <span className="text-[#8E8E93] text-[11px]">&#9974;</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                {[
                  { k: "X", v: "500" },
                  { k: "Y", v: "471" },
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
                    <span className="text-[#8E8E93] mr-1.5">W</span>1075
                  </span>
                  <span className="text-[#8E8E93]">&#9662;</span>
                </div>
                <div className="flex h-[24px] items-center justify-between rounded-[5px] bg-[#FFFFFF] dark:bg-[#262628] px-2 shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
                  <span>
                    <span className="text-[#8E8E93] mr-1.5">H</span>649
                  </span>
                  <span className="text-[#8E8E93]">&#9662;</span>
                </div>
              </div>

              {/* Flex Alignment & Direction */}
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

            {/* Radius Slider */}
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

            {/* Blending */}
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

            {/* Fill Mode + Token */}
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
