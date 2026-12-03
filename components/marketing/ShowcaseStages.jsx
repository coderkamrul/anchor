"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  DesktopPlaylistArtboard,
  MobileScreensArtboard,
  SHOWCASE_TRACKS,
  VINYL_SUNDAYS_COVER,
} from "@/components/marketing/showcase-data";
import {
  DashboardGridIcon,
  TabPageIcon,
  TerminalPromptArrow,
  TerminalStatusDot,
} from "@/components/marketing/studio-icons";

/**
 * Shared macOS Desktop App Frame + centered interactive Dock used across
 * the three lower feature showcase sections on the marketing homepage.
 */
function AnchorDesktopFrame({
  tabName,
  children,
  terminalOpen,
  onToggleTerminal,
  codeOpen,
  onToggleCode,
  codeLabel = "components/VinylHeader.tsx",
}) {
  return (
    <div className="relative mx-auto w-full max-w-[1040px]">
      <div className="relative flex flex-col overflow-hidden rounded-[12px] border border-[#010101]/12 bg-[#F5F5F2] shadow-[0_28px_60px_rgba(0,0,0,0.14),0_4px_12px_rgba(0,0,0,0.06)] dark:border-white/[0.12] dark:bg-[#17171A] dark:shadow-[0_36px_80px_rgba(0,0,0,0.72)]">
        {/* macOS Top Window Bar */}
        <div className="flex h-[34px] shrink-0 items-center justify-between border-b border-black/[0.08] px-3 text-[11px] dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-[7px]">
              <span className="h-[11px] w-[11px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
              <span className="h-[11px] w-[11px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
              <span className="h-[11px] w-[11px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
            </div>
            <span className="ml-2 inline-flex items-center gap-1.5 text-[#666] dark:text-[#8E8E93]">
              <DashboardGridIcon className="h-[12px] w-[12px]" />
              <span>Dashboard</span>
            </span>
            <span className="text-[#999] dark:text-[#5C6069]">/</span>
            <span className="inline-flex items-center gap-1 rounded-[4px] bg-white px-2 py-0.5 font-medium text-[#111] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-[#25252A] dark:text-[#EFEFE4]">
              <TabPageIcon className="h-[14px] w-[14px] text-[#4C8EEF]" />
              <span>{tabName}</span>
            </span>
          </div>

          <div className="hidden items-center gap-2 font-mono text-[10px] text-[#777] sm:flex dark:text-[#8E8E93]">
            <span>{codeOpen ? codeLabel : "northbound.anchor"}</span>
          </div>
        </div>

        {/* Canvas Workspace + Centered Bottom Dock */}
        <div className="relative h-[470px] w-full overflow-hidden bg-[#E7E7E2] sm:h-[510px] dark:bg-[#0C0C0E]">
          <div
            className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-25"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(128,128,128,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.14) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />

          <div className="relative z-10 h-full w-full p-4 pb-16 sm:p-6 sm:pb-20">
            {children}
          </div>

          {/* Centered macOS Dock */}
          <div className="pointer-events-auto absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-[12px] border border-black/[0.1] bg-white/90 p-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.22)] backdrop-blur-md dark:border-white/[0.12] dark:bg-[#19191D]/90">
            {onToggleTerminal && (
              <button
                type="button"
                aria-label="Toggle Terminal"
                onClick={onToggleTerminal}
                className={`flex h-9 w-9 items-center justify-center rounded-[8px] font-mono text-[12px] transition-colors ${
                  terminalOpen
                    ? "bg-[#111] text-[#EFEFE4] dark:bg-[#2B2B32]"
                    : "text-[#666] hover:bg-black/5 dark:text-[#8E8E93] dark:hover:bg-white/10"
                }`}
              >
                &gt;_
              </button>
            )}

            <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#14171F] ring-1 ring-white/10">
              <img
                src="/brand-logo-dark.png"
                alt="Anchor"
                className="h-5 w-5 object-contain"
              />
            </div>

            {onToggleCode && (
              <button
                type="button"
                aria-label="Toggle Code Editor"
                onClick={onToggleCode}
                className={`flex h-9 w-9 items-center justify-center rounded-[8px] font-mono text-[12px] transition-colors ${
                  codeOpen
                    ? "bg-[#111] text-[#EFEFE4] dark:bg-[#2B2B32]"
                    : "text-[#666] hover:bg-black/5 dark:text-[#8E8E93] dark:hover:bg-white/10"
                }`}
              >
                &lt;/&gt;
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Floating IDE code window overlay matching clean syntax hierarchy without blur slop.
 */
function FloatingCodeWindow({ filename, lines, activeLine = -1 }) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-black/[0.12] bg-[#FCFCF9]/95 shadow-[0_16px_40px_rgba(0,0,0,0.32)] backdrop-blur-sm dark:border-white/[0.12] dark:bg-[#101013]/96">
      <div className="flex h-[28px] items-center justify-between border-b border-black/[0.08] px-3 dark:border-white/[0.08]">
        <div className="flex items-center gap-1.5">
          <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
          <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
          <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
          <span className="ml-2 font-mono text-[11px] text-[#333] dark:text-[#C8C8C4]">
            {filename}
          </span>
        </div>
        <span className="font-mono text-[10px] text-[#777] dark:text-[#787880]">
          TSX
        </span>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[11px] leading-[1.6] text-[#1D1D1F] dark:text-[#D4D4D8]">
        {lines.map((line, i) => (
          <div
            key={`${i}-${line}`}
            className={`px-1.5 ${
              i === activeLine
                ? "border-l-2 border-[#4C8EEF] bg-[#4C8EEF]/10 text-[#111] dark:text-white"
                : ""
            }`}
          >
            {line}
          </div>
        ))}
      </pre>
    </div>
  );
}

/**
 * Floating Terminal window overlay used inside the lower Desktop Showcase stages.
 */
function FloatingTerminalWindow({ cwd, prompt, entries }) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-black/[0.12] bg-[#FCFCF9]/96 shadow-[0_14px_34px_rgba(0,0,0,0.3)] backdrop-blur-sm dark:border-white/[0.12] dark:bg-[#101013]/96">
      <div className="flex h-[28px] items-center gap-1.5 border-b border-black/[0.08] px-3 dark:border-white/[0.08]">
        <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
        <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
        <span className="h-[10px] w-[10px] rounded-full bg-[#C6C6C4] dark:bg-[#3A3A3E]" />
        <span className="ml-2 truncate font-mono text-[11px] text-[#333] dark:text-[#EFEFE4]">
          {cwd}
        </span>
      </div>
      <div className="flex flex-col gap-1.5 p-3 font-mono text-[11px] leading-[1.5]">
        <div className="flex items-start gap-1.5 text-[#111] dark:text-[#EFEFE4]">
          <TerminalPromptArrow />
          <span>{prompt}</span>
        </div>
        {entries.map((entry) => (
          <div
            key={entry}
            className="flex items-start gap-1.5 text-[#666] dark:text-[#8E8E93]"
          >
            <TerminalStatusDot />
            <span className="truncate">{entry}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Section 2: Continuous Loop (real Northbound Playlist Desktop screen + live JSX sync)
 */
export function ContinuousLoopStage() {
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [codeOpen, setCodeOpen] = useState(true);
  const [activeTrack, setActiveTrack] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveTrack((t) => (t + 1) % 3);
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const highlighted = SHOWCASE_TRACKS[activeTrack];

  return (
    <AnchorDesktopFrame
      tabName="UI V2"
      terminalOpen={terminalOpen}
      onToggleTerminal={() => setTerminalOpen((v) => !v)}
      codeOpen={codeOpen}
      onToggleCode={() => setCodeOpen((v) => !v)}
      codeLabel="components/VinylHeader.tsx"
    >
      <div className="relative flex h-full w-full items-center justify-center">
        {/* Main Real App Artboard on canvas */}
        <div className="h-full w-full max-w-[820px] overflow-hidden rounded-[6px] ring-1 ring-[#4C8EEF] shadow-[0_22px_48px_rgba(0,0,0,0.38)]">
          <DesktopPlaylistArtboard
            visibleTracks={6}
            playingIndex={activeTrack}
          />
        </div>

        {/* Floating Code Editor syncing the currently selected row/artboard */}
        {codeOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute top-3 right-3 z-20 hidden w-[360px] lg:block"
          >
            <FloatingCodeWindow
              filename="components/VinylHeader.tsx"
              activeLine={5}
              lines={[
                "export function VinylHeader({ track }: Props) {",
                "  return (",
                '    <section className="flex gap-5 bg-[#171C27]">',
                '      <AlbumCover src="/showcase/vinyl-sundays.jpg" />',
                `      <h2>{track?.title ?? "${highlighted.title}"}</h2>`,
                `      <span>${highlighted.album} · ${highlighted.duration}</span>`,
                "    </section>",
                "  );",
                "}",
              ]}
            />
          </motion.div>
        )}

        {/* Floating Terminal on bottom left */}
        {terminalOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute bottom-2 left-3 z-20 hidden w-[355px] md:block"
          >
            <FloatingTerminalWindow
              cwd="../studio/northbound-app"
              prompt={`sync "${highlighted.title}" to components/VinylHeader.tsx`}
              entries={[
                "anchor - get_selection -> Playlist / Vinyl Sundays",
                `anchor - inspect_node -> ${highlighted.album} (${highlighted.duration})`,
                "Design tokens & TSX diff applied cleanly.",
              ]}
            />
          </motion.div>
        )}
      </div>
    </AnchorDesktopFrame>
  );
}

/**
 * Section 3: Connected to Real Content & Live API Data (real photographic album cards & populated catalog)
 */
export function RealDataStage() {
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setSelectedIdx((c) => (c + 1) % 6);
    }, 2600);
    return () => clearInterval(id);
  }, []);

  const currentRow = SHOWCASE_TRACKS[selectedIdx];

  return (
    <AnchorDesktopFrame
      tabName="Catalog Sync"
      terminalOpen={terminalOpen}
      onToggleTerminal={() => setTerminalOpen((v) => !v)}
    >
      <div className="relative flex h-full w-full items-center justify-center">
        {/* Populated Photographic Release Catalog */}
        <div className="flex h-full w-full max-w-[820px] flex-col overflow-hidden rounded-[6px] border border-white/[0.1] bg-[#141822] text-[#E8EAED] shadow-[0_22px_48px_rgba(0,0,0,0.4)]">
          {/* Header with featured album cover photo */}
          <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
            <div className="flex items-center gap-3.5">
              <img
                src={VINYL_SUNDAYS_COVER}
                alt="Vinyl Sundays"
                className="h-11 w-11 rounded-[4px] object-cover ring-1 ring-white/15"
              />
              <div>
                <div className="text-[14px] font-semibold text-[#F6F7F9]">
                  Northbound Studio Catalog
                </div>
                <div className="font-mono text-[10.5px] text-[#8F96A6]">
                  GET https://api.northbound.fm/v1/playlists/vinyl-sundays
                </div>
              </div>
            </div>
            <span className="font-mono text-[11px] text-[#4CC38A]">
              200 OK · 10 tracks
            </span>
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-[28px_1.4fr_1fr_90px_54px] items-center gap-3 border-b border-white/[0.06] px-5 py-2 text-[9.5px] tracking-[0.06em] text-[#7D8596] uppercase">
            <span>#</span>
            <span>Track &amp; Cover</span>
            <span>Release</span>
            <span className="text-right">Plays</span>
            <span className="text-right">Time</span>
          </div>

          {/* All 6 Real Rows with Album Art Photography */}
          <div className="flex flex-1 flex-col divide-y divide-white/[0.05]">
            {SHOWCASE_TRACKS.slice(0, 6).map((row, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <div
                  key={row.num}
                  onClick={() => setSelectedIdx(idx)}
                  className={`grid cursor-pointer grid-cols-[28px_1.4fr_1fr_90px_54px] items-center gap-3 px-5 py-2 transition-colors ${
                    isSelected ? "bg-[#4C8EEF]/14" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <span className="font-mono text-[11px] text-[#8F96A6] tabular-nums">
                    {row.num}
                  </span>
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={row.cover}
                      alt={row.album}
                      className="h-9 w-9 shrink-0 rounded-[4px] object-cover ring-1 ring-white/10"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-medium text-[#F1F3F5]">
                        {row.title}
                      </div>
                      <div className="truncate text-[10.5px] text-[#8F96A6]">
                        {row.artist}
                      </div>
                    </div>
                  </div>
                  <div className="truncate text-[11.5px] text-[#A9B0BE]">
                    {row.album}
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#8F96A6] tabular-nums">
                    {row.streams}
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#4C8EEF] tabular-nums">
                    {row.duration}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Data Fetch Terminal */}
        {terminalOpen && (
          <div className="absolute bottom-2 left-3 z-20 hidden w-[365px] md:block">
            <FloatingTerminalWindow
              cwd="../studio/northbound-app"
              prompt="populate playlist rows from live catalog endpoint"
              entries={[
                `row[${currentRow.num}] = "${currentRow.title}" (${currentRow.album})`,
                `cover = "${currentRow.cover}" · ${currentRow.streams} plays`,
                "All 6 album thumbnails & metadata hydrated live.",
              ]}
            />
          </div>
        )}
      </div>
    </AnchorDesktopFrame>
  );
}

/**
 * Section 4: Hand Off Boilerplate Work (Real 3-Screen Mobile App Artboards with photography)
 */
export function MultiScreenMobileStage() {
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [activeScreen, setActiveScreen] = useState(1);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveScreen((prev) => (prev + 1) % 3);
    }, 2800);
    return () => clearInterval(id);
  }, []);

  const names = ["Mobile / Home", "Mobile / Playlist", "Mobile / Library"];

  return (
    <AnchorDesktopFrame
      tabName="Mobile Variants"
      terminalOpen={terminalOpen}
      onToggleTerminal={() => setTerminalOpen((v) => !v)}
    >
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
        {/* Shared Full-Fidelity 3-Screen Mobile Artboards with Real Photos */}
        <MobileScreensArtboard
          activeIndex={activeScreen}
          showSelection
          cardWidth={172}
        />

        {terminalOpen && (
          <div className="absolute bottom-2 left-3 z-20 hidden w-[340px] md:block">
            <FloatingTerminalWindow
              cwd="../studio/northbound-app"
              prompt="generate responsive mobile breakpoints"
              entries={[
                "anchor - create_artboard -> Mobile / Home (390×844)",
                `Selected -> ${names[activeScreen]}`,
                "Shared tokens & cover assets synced across 3 artboards.",
              ]}
            />
          </div>
        )}
      </div>
    </AnchorDesktopFrame>
  );
}
