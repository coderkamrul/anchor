"use client";

import React, { useState } from "react";

const CODE_SNIPPET = `export function VinylHeader() {
  return (
    <section className="flex items-start gap-6 bg-[#192030] p-6">
      <AlbumArtwork src="/cover/vinyl-sundays.png" />
      <div className="flex flex-col gap-2">
        <span className="text-[11px] text-[#B5BAC9]">Agu Seguí · 10 tracks</span>
        <h1 className="text-[36px] font-medium tracking-[-0.01em]">
          Vinyl Sundays
        </h1>
      </div>
    </section>
  );
}`;

const TOKEN_SNIPPET = `:root {
  --surface-canvas: #161b26;
  --surface-elevated: #192030;
  --ink-primary: #f8f9fc;
  --accent-action: #74a6fa;
  --hairline-subtle: rgba(255, 255, 255, 0.08);
}`;

const DATA_TRACKS = [
  { n: 1, title: "Dust on the Needle", artist: "The Worn Grooves", album: "Sunday Spins", dur: "4:12" },
  { n: 2, title: "Crackle & Hum", artist: "Analog Hearts", album: "Pressed Memories", dur: "3:48" },
  { n: 3, title: "Breakfast in Mono", artist: "Oliver Felt", album: "Kitchen Window Light", dur: "5:01" },
  { n: 4, title: "Turntable Daydream", artist: "Spinning Room", album: "Wax Poetic", dur: "4:33" },
  { n: 5, title: "Linen Sleeves", artist: "The Collectors", album: "Secondhand Gold", dur: "3:56" },
  { n: 6, title: "Worn Edges", artist: "Margot & The Spindles", album: "Thrift Store Finds", dur: "4:22" },
];

/**
 * Floating dark macOS-style Anchor workflow dock matching reference chrome aesthetic.
 */
function FloatingStageDock({ activeKey, items, onSelect }) {
  return (
    <div className="pointer-events-auto absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-[16px] border border-white/15 bg-[#1C1C1E]/90 px-2.5 py-2 backdrop-blur-md shadow-[0_14px_34px_rgba(0,0,0,0.55)]">
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.key)}
            title={item.label}
            className={`flex h-9 px-3 items-center justify-center rounded-[10px] text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
              active
                ? "bg-[#4C8EEF] text-white shadow-[0_2px_10px_rgba(76,142,239,0.4)]"
                : "bg-[#2C2C2E] text-[#C7C7CC] hover:bg-[#3A3A3C] hover:text-white"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Section 2 Visual: Dark Anchor Desktop + Code Editor + Terminal continuous loop.
 */
export function ContinuousLoopStage() {
  const [focusPane, setFocusPane] = useState("jsx");

  return (
    <div className="relative w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#141416] text-[#EDEDED] shadow-[0_32px_64px_rgba(0,0,0,0.45)] min-h-[480px] sm:min-h-[540px] flex flex-col">
      {/* macOS Top Window Chrome */}
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-white/10 bg-[#19191B] px-3.5 text-[12px]">
        <div className="flex items-center gap-4">
          <div className="flex gap-2">
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
          </div>
          <span className="text-white/60">Dashboard</span>
          <span className="rounded-[5px] bg-[#2A2A2D] px-2.5 py-0.5 text-white font-medium">
            UI V2
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#4C8EEF]">
          anchor.sync() &middot; live
        </span>
      </div>

      {/* Main Split Atmospheric Canvas + Overlapping Dark Windows */}
      <div className="relative flex-1 bg-[#161B26] p-5 sm:p-8 flex items-center justify-center overflow-hidden">
        {/* Background Design Screen Inside Canvas */}
        <div className="w-full max-w-[920px] rounded-[8px] border border-[#4C8EEF]/60 bg-[#192030] p-6 opacity-90 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-3 text-[12px] text-white/60">
            <span className="font-semibold text-white">Northbound</span>
            <span className="font-mono text-[11px]">1075 &times; 649</span>
          </div>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6">
            <div>
              <div className="text-[11px] text-white/55">Agu Segu&iacute; &middot; 10 tracks &middot; 46 min</div>
              <div className="mt-1 text-[30px] font-medium tracking-[-0.02em] text-white">
                Vinyl Sundays
              </div>
              <p className="mt-2 text-[11px] text-white/60 leading-[17px]">
                Warm, nostalgic, lo-fi, analog warmth, lazy weekend mornings.
              </p>
            </div>
            <div className="flex flex-col divide-y divide-white/5 text-[12px]">
              {DATA_TRACKS.slice(0, 4).map((t) => (
                <div key={t.n} className="flex items-center justify-between py-2 text-white/80">
                  <span>{t.title}</span>
                  <span className="font-mono text-[11px] text-white/45">{t.dur}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Left Overlapping Dark Anchor CLI Window */}
        <div
          className={`hidden md:flex flex-col absolute left-6 top-10 bottom-16 w-[310px] rounded-[10px] border bg-[#0E0E10]/95 shadow-[0_24px_48px_rgba(0,0,0,0.6)] transition-opacity ${
            focusPane === "cli" ? "border-[#4C8EEF] opacity-100" : "border-white/15 opacity-90"
          }`}
        >
          <div className="flex h-7 items-center gap-1.5 border-b border-white/10 px-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3A3A3D]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#3A3A3D]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#3A3A3D]" />
            <span className="ml-2 font-mono text-[10px] text-white/50">anchor-cli</span>
          </div>
          <div className="p-3.5 font-mono text-[11px] leading-[1.6] text-white/75 space-y-2">
            <div className="text-[#10B981]">&rsaquo; anchor sync components/VinylHeader.tsx</div>
            <div className="text-white/50">&bull; Reading artboard &ldquo;Vinyl Sundays&rdquo;</div>
            <div className="text-[#81ADEC]">&bull; Extracted 6 layout flex rules</div>
            <div className="text-white/50">&bull; Updated design tokens (14ms)</div>
          </div>
        </div>

        {/* Right Overlapping Dark IDE Code Window */}
        <div
          className={`flex flex-col lg:absolute lg:right-6 lg:top-8 lg:bottom-16 lg:w-[440px] w-full rounded-[10px] border bg-[#0A0A0C]/95 shadow-[0_28px_56px_rgba(0,0,0,0.65)] ${
            focusPane !== "cli" ? "border-[#4C8EEF]/70" : "border-white/15"
          }`}
        >
          <div className="flex h-7 items-center justify-between border-b border-white/10 px-3 font-mono text-[10px] text-white/60">
            <span>{focusPane === "tokens" ? "styles/tokens.css" : "components/VinylHeader.tsx"}</span>
            <span className="text-[#10B981]">Synced</span>
          </div>
          <pre className="p-4 overflow-x-auto font-mono text-[11px] leading-[1.6] text-[#E4E7EF]">
            <code>{focusPane === "tokens" ? TOKEN_SNIPPET : CODE_SNIPPET}</code>
          </pre>
        </div>

        <FloatingStageDock
          activeKey={focusPane}
          onSelect={setFocusPane}
          items={[
            { key: "jsx", label: "Component TSX" },
            { key: "tokens", label: "CSS Tokens" },
            { key: "cli", label: "Sync CLI" },
          ]}
        />
      </div>
    </div>
  );
}

/**
 * Section 3 Visual: Connected to real content, real data inside Anchor Studio.
 */
export function RealDataStage() {
  const [dataset, setDataset] = useState("releases");

  const activeRows =
    dataset === "releases"
      ? DATA_TRACKS
      : [
          { n: 1, title: "Design Tokens", artist: "Semantic color system", album: "Production", dur: "42 vars" },
          { n: 2, title: "Cloud Artboards", artist: "Multi-page D1 sync", album: "Verified", dur: "Unlimited" },
          { n: 3, title: "Version Snapshots", artist: "Instant checkpoint restore", album: "Pro tier", dur: "30 cap" },
          { n: 4, title: "Share Links", artist: "Read-only public URL", album: "CDN edge", dur: "Free" },
          { n: 5, title: "Asset Exports", artist: "PNG / SVG / HTML", album: "Hardware accel", dur: "Instant" },
        ];

  return (
    <div className="relative w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#141416] text-[#EDEDED] shadow-[0_32px_64px_rgba(0,0,0,0.45)] min-h-[480px] sm:min-h-[540px] flex flex-col">
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-white/10 bg-[#19191B] px-3.5 text-[12px]">
        <div className="flex items-center gap-3">
          <div className="flex gap-2">
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
            <span className="h-3 w-3 rounded-full bg-[#333336]" />
          </div>
          <span className="rounded-[5px] bg-[#2A2A2D] px-2.5 py-0.5 text-white font-medium">
            Data Canvas
          </span>
        </div>
        <span className="font-mono text-[11px] text-white/50">
          200 OK &middot; live source bound
        </span>
      </div>

      <div className="relative flex-1 bg-[#161B26] p-5 sm:p-8 flex items-center justify-center overflow-hidden">
        <div className="w-full max-w-[920px] rounded-[8px] border border-white/15 bg-[#121722] p-5 sm:p-6 shadow-2xl">
          <div className="mb-3 grid grid-cols-[24px_1fr_1fr_auto] gap-4 px-2 text-[10px] font-mono uppercase tracking-[0.06em] text-white/40">
            <span>#</span>
            <span>Title</span>
            <span className="hidden sm:block">Collection</span>
            <span>Meta</span>
          </div>
          <div className="divide-y divide-white/5">
            {activeRows.map((row) => (
              <div
                key={row.n}
                className="grid grid-cols-[24px_1fr_1fr_auto] items-center gap-4 px-2 py-2.5 text-[13px]"
              >
                <span className="font-mono text-[11px] text-white/45">{row.n}</span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-white/95">{row.title}</div>
                  <div className="truncate text-[11px] text-white/50">{row.artist}</div>
                </div>
                <span className="hidden sm:block truncate text-[12px] text-white/60">
                  {row.album}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#81ADEC]">
                  {row.dur}
                </span>
              </div>
            ))}
          </div>
        </div>

        <FloatingStageDock
          activeKey={dataset}
          onSelect={setDataset}
          items={[
            { key: "releases", label: "Catalog API" },
            { key: "metrics", label: "Workspace D1" },
          ]}
        />
      </div>
    </div>
  );
}

/**
 * Section 4 Visual: Anti-slop 3 dark mobile 390x844 artboards rising cleanly on dark canvas.
 */
export function MultiScreenMobileStage() {
  return (
    <div className="relative w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#0D1017] text-[#E6EAF2] px-4 sm:px-10 pt-10 pb-0 shadow-[0_32px_64px_rgba(0,0,0,0.45)]">
      <div className="mx-auto grid max-w-[960px] grid-cols-1 md:grid-cols-3 gap-6 items-end">
        {/* Mobile Screen 1: Home / Recently Played */}
        <div className="rounded-t-[16px] border border-b-0 border-white/15 bg-[#161B26] p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between text-[10px] font-mono text-white/45">
            <span>9:41</span>
            <span>Mobile / Home</span>
          </div>
          <div className="text-[14px] font-semibold text-white mb-3">Recently played</div>
          <div className="grid grid-cols-2 gap-2.5 mb-4">
            <div className="rounded-[6px] bg-[#1F2737] p-2.5 border border-white/10">
              <div className="h-14 rounded-[4px] bg-[#2B3A55] mb-2" />
              <div className="text-[11px] font-medium text-white truncate">Vinyl Sundays</div>
              <div className="text-[10px] text-white/50">Playlist</div>
            </div>
            <div className="rounded-[6px] bg-[#1F2737] p-2.5 border border-white/10">
              <div className="h-14 rounded-[4px] bg-[#3B3242] mb-2" />
              <div className="text-[11px] font-medium text-white truncate">Quiet Village</div>
              <div className="text-[10px] text-white/50">Elara Cove</div>
            </div>
          </div>
          <div className="text-[11px] font-medium text-white/75 mb-2">Popular artists</div>
          <div className="flex items-center gap-3 pb-4">
            {["Jack", "Zaya", "Milo"].map((name) => (
              <div key={name} className="flex flex-col items-center gap-1">
                <span className="h-9 w-9 rounded-full bg-[#2B3A55] border border-white/10" />
                <span className="text-[10px] text-white/55">{name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Mobile Screen 2: Selected Vinyl Sundays Detail Frame */}
        <div className="rounded-t-[16px] border-2 border-b-0 border-[#4C8EEF] bg-[#192030] p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between text-[10px] font-mono text-[#81ADEC]">
            <span>390 &times; 844</span>
            <span>Selected</span>
          </div>
          <div className="mx-auto mb-3 h-28 w-28 rounded-[6px] border border-white/15 bg-[#0F141F] flex items-center justify-center">
            <div className="h-20 w-20 rounded-full border border-white/15 bg-[#090B10] flex items-center justify-center">
              <div className="h-7 w-7 rounded-full bg-[#E5A952]" />
            </div>
          </div>
          <div className="text-center">
            <div className="text-[18px] font-medium text-white">Vinyl Sundays</div>
            <div className="text-[11px] text-white/55">Agu Segu&iacute; &middot; 10 tracks</div>
          </div>
          <div className="mt-4 divide-y divide-white/5">
            {DATA_TRACKS.slice(0, 3).map((t) => (
              <div key={t.n} className="flex items-center justify-between py-2 text-[11px]">
                <span className="truncate text-white/90">{t.title}</span>
                <span className="font-mono text-white/45">{t.dur}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Mobile Screen 3: Library Playlists */}
        <div className="rounded-t-[16px] border border-b-0 border-white/15 bg-[#161B26] p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between text-[10px] font-mono text-white/45">
            <span>Library</span>
            <span>&bull;&bull;&bull;</span>
          </div>
          <div className="flex gap-1.5 mb-3 text-[10px]">
            <span className="rounded-full bg-[#D7D7D6] text-[#111111] px-2.5 py-0.5 font-medium">
              Playlists
            </span>
            <span className="rounded-full bg-white/10 text-white/75 px-2.5 py-0.5">
              Albums
            </span>
            <span className="rounded-full bg-white/10 text-white/75 px-2.5 py-0.5">
              Artists
            </span>
          </div>
          <div className="flex flex-col divide-y divide-white/5 pb-3">
            {[
              { name: "Vinyl Sundays", sub: "10 songs" },
              { name: "Golden Hour", sub: "20 songs" },
              { name: "Wildflower Days", sub: "15 songs" },
              { name: "Cassette Dreams", sub: "9 songs" },
            ].map((pl) => (
              <div key={pl.name} className="flex items-center gap-2.5 py-2">
                <span className="h-7 w-7 shrink-0 rounded-[4px] bg-[#2B3A55]" />
                <div>
                  <div className="text-[11px] font-medium text-white">{pl.name}</div>
                  <div className="text-[10px] text-white/50">{pl.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
