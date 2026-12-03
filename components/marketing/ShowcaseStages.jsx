"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const TRANSITION_EASE = [0.42, 0, 0.58, 1];
const SPRING_FAST = { type: "spring", duration: 0.32, bounce: 0.16 };

const LOOP_STEPS = [
  {
    id: "layout",
    tab: "01 Sync Layout",
    file: "components/VinylHeader.tsx",
    cliCmd: "anchor sync components/VinylHeader.tsx",
    cliNote: "Matched 1075×649 flex header · 0 drift",
    artTitle: "Vinyl Sundays",
    artMeta: "Agu Seguí · 10 tracks · 46 min",
    highlightTag: "flex-row · gap 24px",
    code: `export function VinylHeader() {
  return (
    <header className="flex items-center gap-6 bg-[#141A28] p-6">
      <CoverDisc rpm={33} accent="#4C8EEF" />
      <div className="flex flex-col gap-2">
        <span className="text-[11px] text-[#98A4BD]">
          Agu Seguí · 10 tracks · 46 min
        </span>
        <h2 className="text-[28px] font-medium tracking-[-0.02em]">
          Vinyl Sundays
        </h2>
      </div>
    </header>
  );
}`,
  },
  {
    id: "tokens",
    tab: "02 Design Tokens",
    file: "styles/tokens.css",
    cliCmd: "anchor export tokens --format css",
    cliNote: "Generated 6 semantic variables from canvas",
    artTitle: "Semantic Dark",
    artMeta: "Contrast 14.2:1 · AA verified",
    highlightTag: "--accent: #4C8EEF",
    code: `:root {
  --surface-canvas: #0c1018;
  --surface-elevated: #141a28;
  --ink-primary: #f5f5f2;
  --ink-secondary: #98a4bd;
  --accent-action: #4c8eef;
  --border-hairline: rgba(255, 255, 255, 0.08);
}`,
  },
  {
    id: "responsive",
    tab: "03 Export Component",
    file: "app/tracklist/page.tsx",
    cliCmd: "anchor build --target react-tailwind",
    cliNote: "Bundled clean JSX + utility styles",
    artTitle: "Sunday Queue",
    artMeta: "3 responsive breakpoints synced",
    highlightTag: "grid-cols-[220px_1fr]",
    code: `export default function SundayQueue({ tracks }) {
  return (
    <main className="grid gap-6 md:grid-cols-[220px_1fr]">
      <PlaylistSummary title="Vinyl Sundays" count={10} />
      <TrackTable rows={tracks} density="comfortable" />
    </main>
  );
}`,
  },
];

const CMS_FEEDS = {
  team: {
    name: "Studio Roster",
    endpoint: "GET /api/workspace/members",
    rows: [
      {
        name: "Mara Wójcik",
        role: "Research Director",
        status: "Active",
        latency: "14ms",
        grad: "from-[#4C8EEF] to-[#1D4ED8]",
      },
      {
        name: "Ivo Nowak",
        role: "Research Engineering Lead",
        status: "Active",
        latency: "18ms",
        grad: "from-[#10B981] to-[#047857]",
      },
      {
        name: "Anka Kowalska",
        role: "Design Systems Architect",
        status: "Active",
        latency: "11ms",
        grad: "from-[#F59E0B] to-[#B45309]",
      },
      {
        name: "Noah Kim",
        role: "Applied UI Engineer",
        status: "Active",
        latency: "16ms",
        grad: "from-[#6366F1] to-[#4338CA]",
      },
      {
        name: "Lena Brooks",
        role: "Generative Media Lead",
        status: "Active",
        latency: "12ms",
        grad: "from-[#EC4899] to-[#BE185D]",
      },
    ],
  },
  releases: {
    name: "Catalog Audio",
    endpoint: "GET /api/catalog/sundays",
    rows: [
      {
        name: "Dust on the Needle",
        role: "The Worn Grooves · Sunday Spins",
        status: "Synced",
        latency: "04:12",
        grad: "from-[#3B82F6] to-[#1E3A8A]",
      },
      {
        name: "Crackle & Hum",
        role: "Analog Hearts · Pressed Memories",
        status: "Synced",
        latency: "03:48",
        grad: "from-[#8B5CF6] to-[#4C1D95]",
      },
      {
        name: "Breakfast in Mono",
        role: "Oliver Felt · Kitchen Window",
        status: "Synced",
        latency: "05:01",
        grad: "from-[#14B8A6] to-[#115E59]",
      },
      {
        name: "Turntable Daydream",
        role: "Spinning Room · Wax Poetic",
        status: "Synced",
        latency: "04:33",
        grad: "from-[#F97316] to-[#9A3412]",
      },
      {
        name: "Linen Sleeves",
        role: "The Collectors · Secondhand",
        status: "Synced",
        latency: "03:56",
        grad: "from-[#64748B] to-[#1E293B]",
      },
    ],
  },
};

const EXPLORATIONS = [
  {
    id: "horizon",
    label: "Exploration",
    brand: "HAUS",
    bgStyle: "from-[#0EA5E9]/70 via-[#065F46]/80 to-[#050A0E]",
    headline: "Editorial Canvas",
    layoutType: "hero-top",
    promptNote: "Applied balanced type hierarchy & atmospheric landscape bleed.",
  },
  {
    id: "big-intro",
    label: "Exploration — Big Intro",
    brand: "HAUS",
    bgStyle: "from-[#1D4ED8]/75 via-[#0F172A] to-[#060911]",
    headline: "Studio First",
    layoutType: "split",
    promptNote: "Generated oversized display footer & 2-column studio index.",
  },
  {
    id: "side-nav",
    label: "Exploration — Side Nav",
    brand: "HAUS",
    bgStyle: "from-[#0D9488]/60 via-[#091926] to-[#05070B]",
    headline: "Persistent Rail",
    layoutType: "rail",
    promptNote: "Re-anchored navigation cleanly for documentation density.",
  },
];

/**
 * Stage 1: Screenrove Transition-Panel (200ms directional blur-swap) synced
 * between designed canvas frame, CLI stream, and React/CSS output.
 */
export function ContinuousLoopStage() {
  const reduced = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return undefined;
    const id = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % LOOP_STEPS.length);
    }, 4200);
    return () => clearInterval(id);
  }, [reduced, paused]);

  const current = LOOP_STEPS[stepIdx];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#0B0C0F] text-[#EDEDED] shadow-[0_32px_64px_rgba(0,0,0,0.45)]"
    >
      {/* Top Studio Bar + Spring Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#121318] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2E3039]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#2E3039]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#2E3039]" />
          </div>
          <span className="font-mono text-[11px] text-white/45 hidden sm:inline">
            anchor-studio &middot; live loop
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-[7px] bg-[#0B0C0F] p-1 border border-white/10">
          {LOOP_STEPS.map((step, i) => {
            const active = i === stepIdx;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setStepIdx(i)}
                className={`relative rounded-[5px] px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? "text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="loop-active-pill"
                    transition={SPRING_FAST}
                    className="absolute inset-0 rounded-[5px] bg-[#232630] border border-white/10"
                  />
                )}
                <span className="relative z-10">{step.tab}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Animated 2-Column Sync Canvas + Code Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] min-h-[420px]">
        {/* Left: Live Animated Canvas Target */}
        <div className="relative flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0F131E] p-6 sm:p-8 overflow-hidden">
          <div className="flex items-center justify-between text-[11px] font-mono text-white/45">
            <span>Canvas Artboard</span>
            <span className="text-[#81ADEC]">{current.highlightTag}</span>
          </div>

          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={current.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -24, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(4px)" }}
              transition={{ duration: 0.24, ease: TRANSITION_EASE }}
              className="my-6 rounded-[10px] border border-[#4C8EEF]/75 bg-[#151C2D] p-5 shadow-[0_20px_48px_rgba(0,0,0,0.45)]"
            >
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 shrink-0 rounded-[8px] border border-white/15 bg-[#0B0F1A] flex items-center justify-center">
                  <div className="h-10 w-10 rounded-full border border-white/20 bg-[#1B253A] flex items-center justify-center">
                    <span className="h-3 w-3 rounded-full bg-[#4C8EEF]" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-white/55 truncate">
                    {current.artMeta}
                  </div>
                  <div className="mt-1 text-[24px] font-medium tracking-[-0.02em] text-white truncate">
                    {current.artTitle}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] font-mono">
                <div className="rounded-[5px] border border-white/10 bg-black/25 px-2.5 py-1.5 text-white/75">
                  w: 1075
                </div>
                <div className="rounded-[5px] border border-white/10 bg-black/25 px-2.5 py-1.5 text-white/75">
                  gap: 24px
                </div>
                <div className="rounded-[5px] border border-[#4C8EEF]/40 bg-[#4C8EEF]/10 px-2.5 py-1.5 text-[#81ADEC]">
                  synced
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Bottom Streaming CLI Activity Line */}
          <div className="rounded-[7px] border border-white/10 bg-[#0A0B0F] px-3.5 py-2.5 font-mono text-[11px]">
            <div className="flex items-center gap-2 text-[#10B981]">
              <span>&rsaquo;</span>
              <span className="truncate">{current.cliCmd}</span>
            </div>
            <div className="mt-1 pl-3.5 text-white/50 truncate">{current.cliNote}</div>
          </div>
        </div>

        {/* Right: Synchronized Source Code Editor */}
        <div className="flex flex-col justify-between bg-[#090A0D] p-6 sm:p-8 overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <span className="font-mono text-[12px] text-white/70">{current.file}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/12 px-2.5 py-0.5 text-[10px] font-mono text-[#34D399]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              Live AST
            </span>
          </div>

          <AnimatePresence mode="popLayout" initial={false}>
            <motion.pre
              key={current.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -24, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(4px)" }}
              transition={{ duration: 0.24, ease: TRANSITION_EASE }}
              className="my-5 overflow-x-auto font-mono text-[12px] leading-[1.7] text-[#E4E7EF]"
            >
              <code>{current.code}</code>
            </motion.pre>
          </AnimatePresence>

          <div className="flex items-center justify-between border-t border-white/10 pt-3 font-mono text-[11px] text-white/40">
            <span>React &middot; Tailwind CSS</span>
            <span>Hover to pause cycle</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Stage 2: Framer CMS-inspired Live Connected Data Canvas with gliding blue
 * active row focus and clean directional transitions across data feeds.
 */
export function RealDataStage() {
  const reduced = useReducedMotion();
  const [feedKey, setFeedKey] = useState("team");
  const [activeRowIdx, setActiveRowIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const feed = CMS_FEEDS[feedKey];

  useEffect(() => {
    if (reduced || paused) return undefined;
    const id = setInterval(() => {
      setActiveRowIdx((prev) => (prev + 1) % feed.rows.length);
    }, 2200);
    return () => clearInterval(id);
  }, [feed.rows.length, reduced, paused]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full overflow-hidden rounded-[12px] border border-white/10 bg-[#0A0B0E] text-[#EDEDED] shadow-[0_32px_64px_rgba(0,0,0,0.45)]"
    >
      {/* Clean CMS Canvas Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#121318] px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-[6px] border border-white/10 bg-[#1A1C22] px-2.5 py-1 text-[12px] font-medium">
            <span className="h-2 w-2 rounded-[2px] bg-[#4C8EEF]" />
            <span>CMS &middot; {feed.name}</span>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-white/40">
            {feed.endpoint}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {Object.entries(CMS_FEEDS).map(([key, item]) => {
            const active = key === feedKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFeedKey(key);
                  setActiveRowIdx(0);
                }}
                className={`rounded-[6px] px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#4C8EEF] text-white"
                    : "border border-white/10 bg-[#17191E] text-white/65 hover:text-white"
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Rows with Animated Selection Frame */}
      <div className="p-4 sm:p-6">
        <div className="grid grid-cols-[1.6fr_auto_1fr] sm:grid-cols-[1.6fr_60px_110px_1.5fr] items-center gap-4 px-4 pb-2.5 text-[11px] font-medium text-white/40">
          <span>Name</span>
          <span className="text-center hidden sm:block">Asset</span>
          <span>Status</span>
          <span className="hidden sm:block">Role / Source</span>
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={feedKey}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -20, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 20, filter: "blur(3px)" }}
            transition={{ duration: 0.2, ease: TRANSITION_EASE }}
            className="flex flex-col divide-y divide-white/[0.06]"
          >
            {feed.rows.map((row, idx) => {
              const isSelected = idx === activeRowIdx;
              return (
                <button
                  key={row.name}
                  type="button"
                  onClick={() => setActiveRowIdx(idx)}
                  className="relative grid grid-cols-[1.6fr_auto_1fr] sm:grid-cols-[1.6fr_60px_110px_1.5fr] items-center gap-4 px-4 py-3 text-left transition-colors cursor-pointer"
                >
                  {isSelected && (
                    <motion.span
                      layoutId="cms-active-focus"
                      transition={SPRING_FAST}
                      className="pointer-events-none absolute inset-0 rounded-[6px] border border-[#4C8EEF] bg-[#4C8EEF]/[0.08]"
                    />
                  )}

                  <span className="relative z-10 text-[13px] font-medium text-white/95 truncate">
                    {row.name}
                  </span>

                  <span
                    className={`relative z-10 hidden sm:flex h-6 w-10 items-center justify-center rounded-[4px] bg-gradient-to-br ${row.grad} mx-auto border border-white/15`}
                  />

                  <span className="relative z-10 inline-flex w-fit items-center gap-1 rounded-[5px] border border-[#10B981]/30 bg-[#10B981]/12 px-2 py-0.5 text-[11px] font-medium text-[#34D399]">
                    {row.status}
                  </span>

                  <div className="relative z-10 hidden sm:flex items-center justify-between gap-2 text-[12px] text-white/60">
                    <span className="truncate">{row.role}</span>
                    <span className="font-mono text-[11px] tabular-nums text-white/40">
                      {row.latency}
                    </span>
                  </div>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * Stage 3: Framer Agents-alongside-you inspired Multi-Exploration Canvas
 * + live prompt & resolving step composer sidebar.
 */
export function MultiScreenMobileStage() {
  const reduced = useReducedMotion();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return undefined;
    const id = setInterval(() => {
      setSelectedIdx((prev) => (prev + 1) % EXPLORATIONS.length);
    }, 4400);
    return () => clearInterval(id);
  }, [reduced, paused]);

  const activeExp = EXPLORATIONS[selectedIdx];

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-4"
    >
      {/* Left: 3 Rich Website Layout Explorations on Dark Canvas */}
      <div className="rounded-[12px] border border-white/10 bg-[#0B0C0F] p-5 sm:p-7">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {EXPLORATIONS.map((exp, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className="group relative flex flex-col text-left cursor-pointer focus:outline-none"
              >
                <div
                  className={`mb-2 text-[11px] font-medium transition-colors ${
                    active ? "text-[#4C8EEF]" : "text-white/50 group-hover:text-white/80"
                  }`}
                >
                  {exp.label}
                </div>

                <div
                  className={`relative flex-1 overflow-hidden rounded-[6px] border bg-[#07090D] p-3.5 transition-all min-h-[270px] flex flex-col justify-between ${
                    active
                      ? "border-[#4C8EEF] opacity-100 shadow-[0_0_0_1px_#4C8EEF]"
                      : "border-white/10 opacity-55 group-hover:opacity-85"
                  }`}
                >
                  {/* Simulated Designed Composition Inside Artboard */}
                  {exp.layoutType === "hero-top" && (
                    <>
                      <div className="text-[28px] font-bold tracking-[-0.04em] leading-none text-white">
                        {exp.brand}
                      </div>
                      <div
                        className={`my-2.5 h-28 w-full rounded-[4px] bg-gradient-to-br ${exp.bgStyle} relative flex items-center justify-center overflow-hidden border border-white/10`}
                      >
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#07090D] text-[10px] pl-0.5">
                          &#9654;
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[9px] text-white/55">
                        <div>Precision studio &amp; token craft.</div>
                        <div className="text-right font-mono">2026 &rarr;</div>
                      </div>
                    </>
                  )}

                  {exp.layoutType === "split" && (
                    <>
                      <div
                        className={`h-24 w-full rounded-[4px] bg-gradient-to-tr ${exp.bgStyle} border border-white/10`}
                      />
                      <div className="my-2 text-[9px] leading-[1.4] text-white/75">
                        A multidisciplinary studio crafting digital products and
                        design systems.
                      </div>
                      <div className="text-[26px] font-bold tracking-[-0.04em] leading-none text-white/85">
                        {exp.brand}
                      </div>
                    </>
                  )}

                  {exp.layoutType === "rail" && (
                    <div className="flex flex-1 gap-2.5">
                      <div className="w-12 shrink-0 border-r border-white/10 pr-2 text-[8px] font-mono text-white/50 space-y-1.5">
                        <div className="text-white font-semibold">{exp.brand}</div>
                        <div>Work</div>
                        <div>Tokens</div>
                        <div>Notes</div>
                      </div>
                      <div className="flex-1 flex flex-col justify-between">
                        <div
                          className={`h-24 rounded-[4px] bg-gradient-to-b ${exp.bgStyle} border border-white/10`}
                        />
                        <div className="text-[9px] text-white/60">
                          Persistent sidebar hierarchy.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Anchor Assistant / Variations Composer Panel */}
      <div className="flex flex-col justify-between rounded-[12px] border border-white/10 bg-[#0B0C0F] p-5 text-[#EDEDED]">
        <div className="flex flex-col gap-4">
          <div className="rounded-[8px] border border-white/10 bg-[#14161C] p-3 text-[12px] leading-[19px] text-white/85">
            <span className="mr-1.5 inline-block rounded-[4px] bg-[#4C8EEF]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#81ADEC]">
              Desktop
            </span>
            Create layout variations using the active token scale. Keep copy
            concise.
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeExp.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(1px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
              className="flex flex-col gap-2 text-[12px]"
            >
              <div className="flex items-center justify-between font-mono text-[11px] text-white/45">
                <span>Selected: {activeExp.label}</span>
                <span>2s</span>
              </div>
              <div className="rounded-[7px] border border-white/10 bg-[#111318] p-3 text-white/75 leading-[19px]">
                {activeExp.promptNote}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-6 rounded-[8px] border border-white/10 bg-[#12141A] px-3 py-2.5 flex items-center justify-between text-[11px] text-white/45">
          <span>Select an exploration frame</span>
          <span className="font-mono text-[#81ADEC]">Anchor AI</span>
        </div>
      </div>
    </div>
  );
}
