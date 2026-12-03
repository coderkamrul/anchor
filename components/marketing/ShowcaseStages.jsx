"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE = [0.22, 1, 0.36, 1];

const SYNC_CODE = `export function VinylHeader({ title }: Props) {
  return (
    <section className="flex items-start gap-6 bg-[#192030] p-6">
      <AlbumCover src="/covers/vinyl-sundays.png" />
      <div className="flex flex-col gap-2">
        <span className="text-[11px] text-[#98A4BD]">
          Agu Seguí · 10 tracks · 46 min
        </span>
        <h2 className="text-[32px] font-medium tracking-[-0.02em]">
          {title}
        </h2>
      </div>
    </section>
  );
}`;

const PLAYLIST_ROWS = [
  { n: 1, song: "Dust on the Needle", artist: "The Worn Grooves", album: "Sunday Spins", time: "4:12", hue: "#2B3A55" },
  { n: 2, song: "Crackle & Hum", artist: "Analog Hearts", album: "Pressed Memories", time: "3:48", hue: "#3F2E3E" },
  { n: 3, song: "Breakfast in Mono", artist: "Oliver Felt", album: "Kitchen Window Light", time: "5:01", hue: "#2C3E35" },
  { n: 4, song: "Turntable Daydream", artist: "Spinning Room", album: "Wax Poetic", time: "4:33", hue: "#42392C" },
  { n: 5, song: "Linen Sleeves", artist: "The Collectors", album: "Secondhand Gold", time: "3:56", hue: "#2E3846" },
  { n: 6, song: "Worn Edges", artist: "Margot & The Spindles", album: "Thrift Store Finds", time: "4:22", hue: "#3B3242" },
];

/**
 * Unified macOS Anchor Desktop showcase frame with centered 5-icon dock
 * that toggles the overlaid Terminal & Code editor windows cleanly.
 */
function AnchorDesktopFrame({
  tabName,
  showTerminal,
  showCode,
  onToggleTerminal,
  onToggleCode,
  terminalTitle,
  terminalLines,
  children,
}) {
  const reduced = useReducedMotion();

  return (
    <div className="relative flex min-h-[520px] flex-col overflow-hidden rounded-[12px] border border-[#D7D7D6] dark:border-[#242424] bg-[#ECECE9] dark:bg-[#191919] shadow-[0_0_0_1px_rgba(128,128,128,0.08),0_28px_56px_rgba(0,0,0,0.35)]">
      {/* Shared 36px macOS Window Top Chrome */}
      <div className="flex h-[36px] shrink-0 items-center gap-2 border-b border-[#00000014] dark:border-[#FFFFFF14] bg-[#ECECE9] dark:bg-[#191919] px-3 text-[12px]">
        <div className="flex gap-2 pr-2">
          <span className="h-3 w-3 rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
          <span className="h-3 w-3 rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
          <span className="h-3 w-3 rounded-full bg-[#D0D0CE] dark:bg-[#333333]" />
        </div>
        <span className="text-[#666666] dark:text-[#8E8E93]">Dashboard</span>
        <span className="text-[#999999]/50">/</span>
        <span className="rounded-[5px] bg-[#FFFFFF] dark:bg-[#2A2A2A] px-2.5 py-0.5 font-medium text-[#111111] dark:text-[#FFFFFF] shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
          {tabName}
        </span>
      </div>

      {/* Main Editor Stage */}
      <div className="relative flex flex-1 items-start justify-center overflow-hidden bg-[#DDDCD6] dark:bg-[#121215] px-4 pt-6 pb-20 sm:px-8">
        {children}

        {/* Floating Anchor Terminal Overlay */}
        {showTerminal && (
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="hidden md:flex flex-col absolute left-6 bottom-20 z-20 w-[330px] rounded-[12px] border border-[#00000022] dark:border-[#FFFFFF1A] bg-[#FCFCF9]/95 dark:bg-[#111111]/95 shadow-[0_16px_38px_rgba(0,0,0,0.45)] overflow-hidden"
          >
            <div className="flex h-[30px] shrink-0 items-center gap-2 border-b border-[#00000012] dark:border-[#FFFFFF12] px-3">
              <div className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#C1C1C0] dark:bg-[#444444]" />
              </div>
              <span className="truncate font-mono text-[11px] text-[#111111] dark:text-[#EFEFE4]">
                {terminalTitle}
              </span>
            </div>
            <div className="p-3.5 font-mono text-[11px] leading-[1.6] text-[#5B5B5B] dark:text-[#9E9EA6] space-y-2">
              {terminalLines.map((line, i) => (
                <div key={i} className={line.prompt ? "text-[#111111] dark:text-[#EFEFE4]" : ""}>
                  {line.prompt && <span className="text-[#10B981] mr-1.5">&rsaquo;</span>}
                  {!line.prompt && line.dot && <span className="text-[#4C8EEF] mr-1.5">&bull;</span>}
                  <span>{line.text}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Floating IDE Code Editor Overlay */}
        {showCode && (
          <motion.div
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="hidden lg:flex flex-col absolute right-6 top-10 bottom-20 z-20 w-[400px] rounded-[12px] border border-[#00000022] dark:border-[#FFFFFF1A] bg-[#0B0C0F]/95 text-[#EDEDED] shadow-[0_20px_44px_rgba(0,0,0,0.5)] overflow-hidden"
          >
            <div className="flex h-[30px] shrink-0 items-center justify-between border-b border-white/10 px-3 font-mono text-[11px] text-[#909090]">
              <span>components/VinylHeader.tsx</span>
              <span>TSX</span>
            </div>
            <pre className="p-4 overflow-hidden font-mono text-[11px] leading-[1.6] text-[#E4E7EF]">
              <code>{SYNC_CODE}</code>
            </pre>
          </motion.div>
        )}

        {/* Centered 5-Icon macOS App Dock */}
        <div className="absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[16px] border border-black/10 dark:border-white/10 bg-[#F5F5F2]/90 dark:bg-[#1E1E20]/90 px-2.5 py-2 backdrop-blur-md shadow-[0_10px_28px_rgba(0,0,0,0.28)]">
          <button
            type="button"
            onClick={onToggleTerminal}
            title="Toggle Terminal"
            className={`flex h-9 w-9 items-center justify-center rounded-[10px] border transition-transform hover:-translate-y-0.5 cursor-pointer ${
              showTerminal
                ? "border-[#4C8EEF] bg-[#161922] text-[#EFEFE4]"
                : "border-black/10 dark:border-white/10 bg-[#FFFFFF] dark:bg-[#2A2A2D] text-[#666666] dark:text-[#A8A8A8]"
            }`}
          >
            <span className="font-mono text-[11px] font-semibold">&gt;_</span>
          </button>

          <button
            type="button"
            onClick={() => {}}
            title="Anchor Studio"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-black/10 dark:border-white/15 bg-[#111318] transition-transform hover:-translate-y-0.5 cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand-logo-dark.png"
              alt="Anchor"
              width={20}
              height={20}
              className="rounded-[4px] object-cover"
            />
          </button>

          <button
            type="button"
            onClick={onToggleCode}
            title="Toggle IDE Editor"
            className={`flex h-9 w-9 items-center justify-center rounded-[10px] border transition-transform hover:-translate-y-0.5 cursor-pointer ${
              showCode
                ? "border-[#4C8EEF] bg-[#161922] text-[#81ADEC]"
                : "border-black/10 dark:border-white/10 bg-[#FFFFFF] dark:bg-[#2A2A2D] text-[#666666] dark:text-[#A8A8A8]"
            }`}
          >
            <span className="font-mono text-[11px] font-medium">&lt;/&gt;</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Showcase 1: Continuous loop between Anchor canvas and IDE code.
 */
export function ContinuousLoopStage() {
  const [showTerminal, setShowTerminal] = useState(true);
  const [showCode, setShowCode] = useState(true);

  return (
    <AnchorDesktopFrame
      tabName="UI V2"
      showTerminal={showTerminal}
      showCode={showCode}
      onToggleTerminal={() => setShowTerminal((v) => !v)}
      onToggleCode={() => setShowCode((v) => !v)}
      terminalTitle="../studio/northbound-app"
      terminalLines={[
        { prompt: true, text: "sync VinylHeader to codebase" },
        { dot: true, text: "anchor – get_selection (Playlist / Header)" },
        { dot: true, text: "anchor – write_code → VinylHeader.tsx" },
        { dot: true, text: "Design tokens synced cleanly" },
      ]}
    >
      <div className="w-full max-w-[920px] rounded-[8px] border border-[#4C8EEF]/70 bg-[#192030] p-6 text-[#E6EAF2] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 text-[12px]">
          <span className="font-semibold text-white">Northbound</span>
          <span className="font-mono text-[11px] text-white/50">1075 &times; 649</span>
        </div>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6">
          <div>
            <div className="text-[11px] text-white/55">Agu Segu&iacute; &middot; 10 tracks &middot; 46 min</div>
            <div className="mt-1 text-[28px] font-medium tracking-[-0.02em] text-white">
              Vinyl Sundays
            </div>
            <p className="mt-2 text-[11px] leading-[17px] text-white/60">
              Warm, nostalgic, lo-fi, analog warmth, lazy weekend mornings.
            </p>
          </div>
          <div className="divide-y divide-white/5">
            {PLAYLIST_ROWS.slice(0, 4).map((r) => (
              <div key={r.n} className="flex items-center justify-between py-2 text-[12px]">
                <span className="text-white/85">{r.song}</span>
                <span className="font-mono text-[11px] text-white/45">{r.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AnchorDesktopFrame>
  );
}

/**
 * Showcase 2: Connected to real content — sequential row population inside canvas.
 */
export function RealDataStage() {
  const reduced = useReducedMotion();
  const [visibleCount, setVisibleCount] = useState(PLAYLIST_ROWS.length);
  const [showTerminal, setShowTerminal] = useState(true);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    if (reduced) return undefined;
    let count = 2;
    setVisibleCount(count);
    const id = setInterval(() => {
      count = count >= PLAYLIST_ROWS.length ? 2 : count + 1;
      setVisibleCount(count);
    }, 1400);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <AnchorDesktopFrame
      tabName="Catalog Sync"
      showTerminal={showTerminal}
      showCode={showCode}
      onToggleTerminal={() => setShowTerminal((v) => !v)}
      onToggleCode={() => setShowCode((v) => !v)}
      terminalTitle="../studio/northbound-app"
      terminalLines={[
        { prompt: true, text: "populate tracklist from studio catalog" },
        { dot: true, text: 'fetch("api.northbound.fm/sundays")' },
        { dot: true, text: `200 OK · bound ${visibleCount} rows live` },
      ]}
    >
      <div className="w-full max-w-[920px] rounded-[8px] border border-white/15 bg-[#161B26] p-6 text-[#E6EAF2] shadow-2xl">
        <div className="grid grid-cols-[20px_1fr_1fr_auto] gap-3 px-2 pb-2 text-[10px] font-mono uppercase tracking-[0.06em] text-white/40">
          <span>#</span>
          <span>Song</span>
          <span className="hidden sm:block">Album</span>
          <span>Time</span>
        </div>
        <div className="divide-y divide-white/5">
          {PLAYLIST_ROWS.map((r, idx) => {
            const populated = idx < visibleCount;
            return (
              <div
                key={r.n}
                className="grid grid-cols-[20px_1fr_1fr_auto] items-center gap-3 px-2 py-2.5 text-[12px] transition-opacity duration-200"
                style={{ opacity: populated ? 1 : 0.18 }}
              >
                <span className="font-mono text-[11px] text-white/45">{r.n}</span>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-7 w-7 shrink-0 rounded-[4px] border border-white/10"
                    style={{ backgroundColor: r.hue }}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-white/95">
                      {populated ? r.song : "Album name"}
                    </div>
                    <div className="truncate text-[10px] text-white/50">
                      {populated ? r.artist : "Artist"}
                    </div>
                  </div>
                </div>
                <span className="hidden sm:block truncate text-white/55">
                  {populated ? r.album : "Pending"}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-white/55">
                  {populated ? r.time : "0:00"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </AnchorDesktopFrame>
  );
}

/**
 * Showcase 3: Anti-slop responsive screens fanning cleanly inside Anchor canvas.
 */
export function MultiScreenMobileStage() {
  const reduced = useReducedMotion();
  const [selectedScreen, setSelectedScreen] = useState(1);
  const [showTerminal, setShowTerminal] = useState(true);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => {
      setSelectedScreen((prev) => (prev + 1) % 3);
    }, 3200);
    return () => clearInterval(id);
  }, [reduced]);

  return (
    <AnchorDesktopFrame
      tabName="Mobile Variants"
      showTerminal={showTerminal}
      showCode={showCode}
      onToggleTerminal={() => setShowTerminal((v) => !v)}
      onToggleCode={() => setShowCode((v) => !v)}
      terminalTitle="../studio/northbound-app"
      terminalLines={[
        { prompt: true, text: "generate responsive mobile layouts" },
        { dot: true, text: "anchor – create_artboard (390×844)" },
        { dot: true, text: "3 screens synced to tokens" },
      ]}
    >
      <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-3 gap-5 items-end">
        {[
          { title: "Mobile / Home", subtitle: "Recently played", items: ["Vinyl Sundays", "Quiet Village", "Late Night Heat"] },
          { title: "Mobile / Playlist", subtitle: "Vinyl Sundays", items: ["Dust on the Needle", "Crackle & Hum", "Breakfast in Mono"] },
          { title: "Mobile / Library", subtitle: "Saved Collections", items: ["Sunday Spins", "Golden Hour", "Wildflower Days"] },
        ].map((screen, idx) => {
          const active = idx === selectedScreen;
          return (
            <button
              key={screen.title}
              type="button"
              onClick={() => setSelectedScreen(idx)}
              className={`rounded-[10px] border bg-[#161B26] p-4 text-left text-white transition-[border-color,opacity] duration-200 cursor-pointer ${
                active ? "border-[#4C8EEF] opacity-100" : "border-white/15 opacity-65 hover:opacity-90"
              }`}
            >
              <div className="mb-3 flex items-center justify-between font-mono text-[10px]">
                <span className={active ? "text-[#81ADEC]" : "text-white/45"}>{screen.title}</span>
                <span className="text-white/40">390&times;844</span>
              </div>
              <div className="text-[14px] font-medium mb-3">{screen.subtitle}</div>
              <div className="divide-y divide-white/5 text-[11px] text-white/75">
                {screen.items.map((item) => (
                  <div key={item} className="py-2 flex items-center justify-between">
                    <span className="truncate">{item}</span>
                    <span className="text-white/35">&rsaquo;</span>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </AnchorDesktopFrame>
  );
}
