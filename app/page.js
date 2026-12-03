"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Code2,
  Component,
  Download,
  History,
  Layers,
  LayoutGrid,
  MousePointer2,
  Palette,
  PenTool,
  ShieldCheck,
  Sparkles,
  Type,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useSession } from "@/lib/auth";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const EASE = [0.22, 1, 0.36, 1];

const HERO_SCENES = [
  {
    id: "hero",
    label: "Hero Artboard",
    frameName: "Hero_Showcase_1440",
    dims: "1440 × 900",
    gap: "24 px",
    padding: "48 px",
    radius: "16 px",
    accent: "#679EEE",
    nodes: [
      { id: "n1", name: "Navbar / Sticky", type: "Frame" },
      { id: "n2", name: "Display Headline", type: "Auto" },
      { id: "n3", name: "Action Bar", type: "Row" },
      { id: "n4", name: "Shader Backdrop", type: "Layer" },
    ],
  },
  {
    id: "components",
    label: "Component System",
    frameName: "Metric_Card_380",
    dims: "380 × 260",
    gap: "16 px",
    padding: "24 px",
    radius: "12 px",
    accent: "#10B981",
    nodes: [
      { id: "c1", name: "Header Row", type: "Row" },
      { id: "c2", name: "Vector Curve", type: "Path" },
      { id: "c3", name: "Delta Pill", type: "Badge" },
      { id: "c4", name: "Actions", type: "Auto" },
    ],
  },
  {
    id: "tokens",
    label: "Tokens & Themes",
    frameName: "Surface_Matrix_Dark",
    dims: "1024 × 640",
    gap: "20 px",
    padding: "32 px",
    radius: "14 px",
    accent: "#81ADEC",
    nodes: [
      { id: "t1", name: "surface.black", type: "#080808" },
      { id: "t2", name: "surface.paper", type: "#FCFCF9" },
      { id: "t3", name: "accent.blue", type: "#679EEE" },
      { id: "t4", name: "accent.emerald", type: "#10B981" },
    ],
  },
];

const CANVAS_EFFECTS = [
  { id: "clean", label: "Clean Vector" },
  { id: "grid", label: "10px Grid" },
  { id: "halftone", label: "Halftone" },
];

const MARQUEE_NAMES = [
  "Northstar",
  "Loomwork",
  "Forma Lab",
  "Baseline",
  "Draftkit",
  "Axis Studio",
  "Mono Systems",
  "Vectorhouse",
];

export default function HomePage() {
  const { status } = useSession();
  const [sceneIdx, setSceneIdx] = useState(0);
  const [effectMode, setEffectMode] = useState("grid");
  const [splitTab, setSplitTab] = useState("tokens");

  const activeScene = HERO_SCENES[sceneIdx] || HERO_SCENES[0];
  const isSignedIn = status === "signed-in";

  return (
    <div className="min-h-screen bg-[#FCFCF9] dark:bg-[#080808] text-[#181818] dark:text-[#FCFCF9] font-sans antialiased selection:bg-[#679EEE]/25 selection:text-[#679EEE]">
      <MarketingHeader />

      {/* 1. Hero Section (Paper Black Aesthetic + Staggered Reveal) */}
      <section className="relative overflow-hidden border-b border-black/[0.08] dark:border-white/[0.08]">
        {/* Paper 16px drafting texture + soft midnight glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1, 1.06, 1], opacity: [0.22, 0.32, 0.22] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[860px] -translate-x-1/2 rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(103,158,238,0.35) 0%, rgba(16,185,129,0.2) 45%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto max-w-[1200px] px-5 pt-16 pb-24 sm:px-8 sm:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE }}
            className="mx-auto max-w-3xl text-center"
          >
            {/* Paper-style announcement link pill */}
            <Link
              href="/pricing"
              className="group inline-flex items-center gap-2 rounded-full border border-black/10 dark:border-white/10 bg-white/80 dark:bg-[#141416]/90 px-3.5 py-1 text-xs font-medium text-[#5B5B5B] dark:text-[#A8A8A8] hover:border-[#679EEE]/50 transition-colors"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#679EEE]" />
              <span>Anchor Pro via Whop &amp; Email OTP now live</span>
              <ArrowRight
                size={12}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </Link>

            <h1 className="mt-7 text-[44px] sm:text-[68px] font-medium leading-[1.02] tracking-[-0.04em] text-[#181818] dark:text-white">
              design incredible
            </h1>
            <h2 className="mt-3 text-[20px] sm:text-[26px] font-normal leading-[1.25] tracking-[-0.02em] text-[#424242] dark:text-[#C1C1C0]">
              the connected canvas for teams shipping real interfaces
            </h2>

            <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-[#666666] dark:text-[#909090]">
              Anchor connects your vector artboards, responsive auto-layout rules, live tokens, and cloud snapshots on one unified space — so nothing gets lost between design and code.
            </p>

            {/* Hero Actions matching Paper */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/learn"
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#141416] px-5 text-[14px] font-medium text-[#181818] dark:text-white hover:bg-[#EFEFE4] dark:hover:bg-[#1E1E22] transition-colors"
                >
                  <Download size={15} strokeWidth={1.7} />
                  <span>download Anchor</span>
                </Link>
              </motion.div>

              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href={isSignedIn ? "/dashboard" : "/dashboard"}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#181818] dark:bg-white px-6 text-[14px] font-medium text-[#FCFCF9] dark:text-[#080808] hover:opacity-90 transition-opacity shadow-[0_8px_28px_rgba(0,0,0,0.25)]"
                >
                  <span>open Anchor in the browser</span>
                  <ArrowRight size={15} strokeWidth={1.8} />
                </Link>
              </motion.div>
            </div>
          </motion.div>

          {/* Animated Framed Interactive Canvas Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.14, ease: EASE }}
            className="mt-14 overflow-hidden rounded-2xl border border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#0D0D0F] shadow-[0_32px_90px_rgba(0,0,0,0.12)] dark:shadow-[0_32px_100px_rgba(0,0,0,0.8)]"
          >
            {/* Studio Window Topbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] dark:border-white/[0.08] bg-[#F5F5F2] dark:bg-[#121214] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand-logo-light.png"
                  alt=""
                  className="h-5 w-5 rounded-[5px] object-cover block dark:hidden"
                />
                <img
                  src="/brand-logo-dark.png"
                  alt=""
                  className="h-5 w-5 rounded-[5px] object-cover hidden dark:block"
                />
                <span className="font-mono text-xs text-[#181818] dark:text-[#FCFCF9]">
                  welcome.anchor
                </span>
              </div>

              {/* Artboard Scene Tabs */}
              <div
                role="tablist"
                aria-label="Canvas scenes"
                className="flex items-center gap-1 rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-white/70 dark:bg-[#080808] p-0.5"
              >
                {HERO_SCENES.map((scene, idx) => {
                  const selected = idx === sceneIdx;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSceneIdx(idx)}
                      className={`relative rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${selected
                        ? "text-[#181818] dark:text-white"
                        : "text-[#666666] dark:text-[#909090] hover:text-[#181818] dark:hover:text-white"
                        }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="hero-scene-pill"
                          transition={{ type: "spring", stiffness: 360, damping: 30 }}
                          className="absolute inset-0 rounded-[6px] bg-white dark:bg-[#1E1E22] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{scene.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Surface Effect Toggle */}
              <div className="hidden md:flex items-center gap-1 font-mono text-[11px]">
                {CANVAS_EFFECTS.map((ef) => (
                  <button
                    key={ef.id}
                    type="button"
                    onClick={() => setEffectMode(ef.id)}
                    className={`rounded px-2 py-0.5 transition-colors ${effectMode === ef.id
                      ? "bg-[#679EEE]/15 text-[#2D6FCD] dark:text-[#81ADEC]"
                      : "text-[#666666] dark:text-[#909090] hover:text-[#181818] dark:hover:text-white"
                      }`}
                  >
                    {ef.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3-Column Editor Canvas Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[410px]">
              {/* Layers Sidebar */}
              <div className="hidden lg:flex lg:col-span-3 flex-col border-r border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0B0B0D] p-3.5">
                <div className="font-mono text-[10px] uppercase tracking-widest text-[#666666] dark:text-[#666666]">
                  Layers · {activeScene.label}
                </div>
                <div className="mt-3 space-y-1">
                  {activeScene.nodes.map((node, i) => (
                    <motion.div
                      key={node.id}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.22, delay: i * 0.04 }}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${i === 1
                        ? "bg-[#679EEE]/15 text-[#2D6FCD] dark:text-[#81ADEC] font-medium"
                        : "text-[#5B5B5B] dark:text-[#909090]"
                        }`}
                    >
                      <span className="truncate">{node.name}</span>
                      <span className="font-mono text-[10px] opacity-75">
                        {node.type}
                      </span>
                    </motion.div>
                  ))}
                </div>

                <div className="mt-auto pt-4 flex items-center gap-1.5 border-t border-black/[0.06] dark:border-white/[0.06]">
                  {[MousePointer2, LayoutGrid, PenTool, Type, Palette].map(
                    (ToolIcon, i) => (
                      <div
                        key={i}
                        className={`flex h-7 w-7 items-center justify-center rounded-md border ${i === 0
                          ? "border-[#679EEE]/40 bg-[#679EEE]/15 text-[#679EEE]"
                          : "border-black/10 dark:border-white/10 text-[#666666] dark:text-[#909090]"
                          }`}
                      >
                        <ToolIcon size={13} strokeWidth={1.6} />
                      </div>
                    ),
                  )}
                </div>
              </div>

              {/* Center Interactive Infinite Canvas */}
              <div className="lg:col-span-6 relative flex items-center justify-center bg-[#EFEFE4] dark:bg-[#050506] p-8 sm:p-12 overflow-hidden">
                {effectMode === "grid" && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.4] dark:opacity-[0.14]"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
                      backgroundSize: "16px 16px",
                    }}
                  />
                )}
                {effectMode === "halftone" && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
                    style={{
                      backgroundImage:
                        "radial-gradient(currentColor 1.2px, transparent 1.2px)",
                      backgroundSize: "14px 14px",
                    }}
                  />
                )}

                {/* Animated Live Collaborator Cursor */}
                <motion.div
                  aria-hidden="true"
                  animate={{ x: [0, 26, -12, 0], y: [0, -14, 10, 0] }}
                  transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
                  className="pointer-events-none absolute bottom-6 right-8 z-20 hidden sm:flex items-center gap-1"
                >
                  <MousePointer2
                    size={15}
                    className="fill-[#679EEE] text-[#080808]"
                  />
                  <span className="rounded-full bg-[#679EEE] px-2 py-0.5 text-[10px] font-medium text-[#080808] shadow-md">
                    Alex · Live
                  </span>
                </motion.div>

                {/* Active Vector Artboard with Animated Selection Anchor Nodes */}
                <motion.div
                  key={activeScene.id}
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className="relative w-full max-w-[400px] rounded-xl border border-[#679EEE] bg-white dark:bg-[#121214] p-6 shadow-2xl"
                >
                  <span className="absolute -top-1.5 -left-1.5 h-3 w-3 rounded-[3px] border border-[#679EEE] bg-white dark:bg-[#080808]" />
                  <span className="absolute -top-1.5 -right-1.5 h-3 w-3 rounded-[3px] border border-[#679EEE] bg-white dark:bg-[#080808]" />
                  <span className="absolute -bottom-1.5 -left-1.5 h-3 w-3 rounded-[3px] border border-[#679EEE] bg-white dark:bg-[#080808]" />
                  <span className="absolute -bottom-1.5 -right-1.5 h-3 w-3 rounded-[3px] border border-[#679EEE] bg-white dark:bg-[#080808]" />

                  <div className="flex items-center justify-between font-mono text-[11px] text-[#679EEE] mb-3.5">
                    <span>{activeScene.frameName}</span>
                    <span>{activeScene.dims}</span>
                  </div>

                  {sceneIdx === 0 && (
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#10B981]">
                        <Sparkles size={11} /> Connected canvas
                      </div>
                      <div className="text-lg font-medium tracking-tight text-[#181818] dark:text-white">
                        Ship exact pixels cleanly
                      </div>
                      <p className="text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                        Auto-layout constraints, live CSS tokens, and vector geometry synchronized in one workspace.
                      </p>
                      <div className="flex gap-2 pt-1">
                        <div className="h-7 rounded-lg bg-[#181818] dark:bg-white px-3 flex items-center text-[11px] font-medium text-white dark:text-[#080808]">
                          Publish
                        </div>
                        <div className="h-7 rounded-lg border border-black/10 dark:border-white/15 px-3 flex items-center text-[11px] text-[#666666] dark:text-[#A8A8A8]">
                          Tokens
                        </div>
                      </div>
                    </div>
                  )}

                  {sceneIdx === 1 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[#666666] dark:text-[#909090]">
                          Render throughput
                        </span>
                        <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#10B981]">
                          60 fps
                        </span>
                      </div>
                      <div className="text-2xl font-medium tabular-nums">
                        148 layers
                      </div>
                      <div className="grid grid-cols-6 items-end gap-1.5 h-16 pt-2">
                        {[42, 60, 50, 74, 88, 100].map((pct, i) => (
                          <motion.div
                            key={i}
                            initial={{ height: 0 }}
                            animate={{ height: `${pct}%` }}
                            transition={{ duration: 0.4, delay: i * 0.05 }}
                            className="rounded-t-[3px] bg-gradient-to-t from-[#679EEE] to-[#10B981]"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {sceneIdx === 2 && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { name: "paper.black", hex: "#080808" },
                        { name: "paper.cream", hex: "#FCFCF9" },
                        { name: "paper.blue", hex: "#679EEE" },
                        { name: "anchor.mint", hex: "#10B981" },
                      ].map((tok) => (
                        <div
                          key={tok.name}
                          className="flex items-center gap-2 rounded-lg border border-black/10 dark:border-white/10 p-2"
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded border border-white/15"
                            style={{ backgroundColor: tok.hex }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-mono text-[11px]">
                              {tok.name}
                            </div>
                            <div className="font-mono text-[10px] text-[#909090]">
                              {tok.hex}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Right Inspector */}
              <div className="hidden lg:flex lg:col-span-3 flex-col border-l border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#0B0B0D] p-3.5 text-xs">
                <div className="font-mono text-[10px] uppercase tracking-widest text-[#666666]">
                  Inspector
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[
                    ["Size", activeScene.dims],
                    ["Gap", activeScene.gap],
                    ["Pad", activeScene.padding],
                    ["Radius", activeScene.radius],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#121214] px-2.5 py-2"
                    >
                      <div className="font-mono text-[10px] text-[#666666] dark:text-[#909090]">
                        {k}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] font-medium tabular-nums">
                        {v}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#121214] p-2.5">
                  <div className="font-mono text-[10px] text-[#666666] dark:text-[#909090]">
                    Accent Token
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded border border-white/15"
                      style={{ backgroundColor: activeScene.accent }}
                    />
                    <span className="font-mono text-[11px] uppercase">
                      {activeScene.accent}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Infinite Scrolling Studio Marquee */}
      <section className="overflow-hidden border-b border-black/[0.08] dark:border-white/[0.08] bg-[#EFEFE4] dark:bg-[#0B0B0D] py-7">
        <div className="relative flex overflow-hidden">
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: 28, repeat: Infinity, ease: "linear" }}
            className="flex shrink-0 items-center gap-12 pr-12"
          >
            {[...MARQUEE_NAMES, ...MARQUEE_NAMES].map((brand, idx) => (
              <span
                key={idx}
                className="font-mono text-xs uppercase tracking-[0.2em] text-[#666666] dark:text-[#666666] whitespace-nowrap"
              >
                {brand}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 3. Introducing Anchor Desktop (Direct Paper Desktop section cadence) */}
      <section className="mx-auto max-w-[1200px] px-5 py-24 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="grid grid-cols-1 items-center gap-10 rounded-3xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0D0D0F] p-8 sm:p-12 lg:grid-cols-12"
        >
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 font-mono text-xs text-[#679EEE]">
              <Zap size={13} />
              <span>Anchor Desktop · macOS &amp; Windows</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.1] text-[#181818] dark:text-white">
              Introducing Anchor Desktop
              <span className="block text-[#666666] dark:text-[#909090] mt-1">
                a fully connected canvas, a whole new workflow
              </span>
            </h2>
            <p className="text-[14px] leading-relaxed text-[#666666] dark:text-[#909090]">
              Work seamlessly offline with native font access, hardware-accelerated zooming, dedicated shortcuts, and instant background syncing whenever you reconnect.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/learn"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#181818] dark:bg-white px-5 text-xs font-medium text-white dark:text-[#080808] hover:opacity-90 transition-opacity"
              >
                <Download size={14} />
                <span>Download installers</span>
              </Link>
              <Link
                href="/docs"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-black/10 dark:border-white/10 px-4 text-xs font-medium text-[#5B5B5B] dark:text-[#A8A8A8] hover:text-[#181818] dark:hover:text-white transition-colors"
              >
                <span>Read the docs</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          {/* Interactive Shortcut Matrix Tile */}
          <div className="lg:col-span-6 grid grid-cols-2 gap-3">
            {[
              { key: "⌘ / Ctrl + F", desc: "Search all workspace files" },
              { key: "Space + Drag", desc: "Pan infinite canvas smoothly" },
              { key: "⌘ / Ctrl + S", desc: "Save snapshot version" },
              { key: "⌘ / Ctrl + \\", desc: "Toggle clean focus mode" },
            ].map((item, i) => (
              <motion.div
                key={item.key}
                whileHover={{ y: -3 }}
                transition={{ duration: 0.18 }}
                className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#141416] p-4"
              >
                <kbd className="inline-block rounded-md border border-black/10 dark:border-white/15 bg-white dark:bg-[#080808] px-2 py-1 font-mono text-[11px] text-[#181818] dark:text-[#81ADEC]">
                  {item.key}
                </kbd>
                <p className="mt-3 text-xs text-[#666666] dark:text-[#909090]">
                  {item.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* 4. Tooling Grid (Motion Staggered Bento Cards) */}
      <section className="border-t border-black/[0.08] dark:border-white/[0.08] py-24">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-[#679EEE]">
                Tools &amp; Primitives
              </div>
              <h2 className="mt-2 text-3xl font-medium tracking-[-0.03em] text-[#181818] dark:text-white">
                Built on precision web standards
              </h2>
            </div>
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[#679EEE] hover:underline"
            >
              <span>explore documentation</span>
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: "Vector Anchor Geometry",
                desc: "Pixel-snapped Bezier curves, frames, and corner anchor constraints.",
                Icon: PenTool,
                tag: "Vectors",
              },
              {
                title: "Auto-Layout Rules",
                desc: "Responsive rows and stacks with fixed, hug, and fill sizing modes.",
                Icon: LayoutGrid,
                tag: "Layout",
              },
              {
                title: "Tokens & Color Isolation",
                desc: "Separate Paper Black UI chrome from exact artboard surface tokens.",
                Icon: Palette,
                tag: "Tokens",
              },
              {
                title: "Version Snapshots",
                desc: "Restore checkpoints per file up to 30 versions deep on Anchor Pro.",
                Icon: History,
                tag: "History",
              },
              {
                title: "Reusable Components",
                desc: "Keep spacing, typography, and radii consistent across artboards.",
                Icon: Component,
                tag: "Systems",
              },
              {
                title: "Verified Cloud Sync",
                desc: "Email OTP verification, Google OAuth, and CDN media storage.",
                Icon: ShieldCheck,
                tag: "Cloud",
              },
            ].map(({ title, desc, Icon, tag }, idx) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE }}
                whileHover={{ y: -3 }}
                className="group rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012] p-6 hover:border-[#679EEE]/50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#181818] text-[#679EEE]">
                    <Icon size={18} strokeWidth={1.6} />
                  </div>
                  <span className="font-mono text-[11px] text-[#666666] dark:text-[#666666] group-hover:text-[#679EEE] transition-colors">
                    {tag}
                  </span>
                </div>
                <h3 className="mt-5 text-[16px] font-medium tracking-tight text-[#181818] dark:text-white">
                  {title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                  {desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Live Design-to-Spec Split Workflow */}
      <section
        id="workflow"
        className="border-t border-black/[0.08] dark:border-white/[0.08] bg-[#EFEFE4] dark:bg-[#0B0B0D] py-24"
      >
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-medium tracking-[-0.03em] text-[#181818] dark:text-white">
              Nothing lost in translation
            </h2>
            <p className="mt-2.5 text-sm text-[#666666] dark:text-[#909090]">
              Inspect exact coordinates, design tokens, and CSS declarations right beside your artboards.
            </p>

            <div className="mt-6 inline-flex items-center gap-1 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-1">
              {[
                { id: "tokens", label: "Design Tokens", Icon: Palette },
                { id: "spec", label: "CSS Output", Icon: Code2 },
              ].map(({ id, label, Icon }) => {
                const active = splitTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSplitTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${active
                      ? "bg-[#181818] dark:bg-white text-white dark:text-[#080808]"
                      : "text-[#666666] dark:text-[#909090] hover:text-[#181818] dark:hover:text-white"
                      }`}
                  >
                    <Icon size={13} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col justify-between rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#121214] p-6">
              <div className="flex items-center justify-between font-mono text-xs text-[#666666] dark:text-[#909090]">
                <span>Card / Profile</span>
                <span>380 × 210</span>
              </div>
              <div className="my-6 rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#080808] p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#679EEE]/20 font-mono text-xs font-semibold text-[#679EEE]">
                    AN
                  </div>
                  <div>
                    <div className="text-sm font-medium">Anchor System</div>
                    <div className="font-mono text-xs text-[#666666] dark:text-[#909090]">
                      24 components · synced
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2 font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded bg-[#10B981]/15 px-2 py-1 text-[#10B981]">
                    <Check size={11} /> Ready
                  </span>
                  <span className="rounded border border-black/10 dark:border-white/10 px-2 py-1 text-[#666666] dark:text-[#909090]">
                    padding: 20px
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#666666] dark:text-[#909090]">
                Every style edit binds cleanly to workspace tokens.
              </p>
            </div>

            <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#141416] dark:bg-[#050506] p-6 text-[#FCFCF9]">
              <div className="flex items-center justify-between font-mono text-xs text-[#909090]">
                <span>
                  {splitTab === "tokens" ? "anchor.tokens.json" : "Card.css"}
                </span>
                <span className="text-[#679EEE]">spec</span>
              </div>
              <pre className="mt-4 overflow-x-auto font-mono text-xs leading-6 text-[#D7D7D6]">
                {splitTab === "tokens"
                  ? `{
  "color.canvas": "#080808",
  "color.paper": "#FCFCF9",
  "color.accent.blue": "#679EEE",
  "color.accent.mint": "#10B981",
  "radius.card": "12px",
  "spacing.panel": "20px"
}`
                  : `.anchor-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border-radius: 12px;
  background: var(--color-canvas);
  border: 1px solid rgba(255, 255, 255, 0.08);
}`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Editorial Trio (Paper Roadmap / What's New / Pro Plans) */}
      <section
        id="changelog"
        className="border-t border-black/[0.08] dark:border-white/[0.08] py-20"
      >
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-5 px-5 sm:px-8 md:grid-cols-3">
          {[
            {
              title: "Anchor Docs",
              body: "Guides on vector paths, auto-layout sizing, design tokens, cloud sync, and keyboard shortcuts.",
              cta: "read the docs →",
              href: "/docs",
            },
            {
              title: "What's new in Anchor",
              body: "v2.4 adds pure Paper Black showcase styling, email OTP verification, Google sign-in, and desktop builds.",
              cta: "shortcuts & downloads →",
              href: "/learn",
            },
            {
              title: "Collaboration is Free",
              body: "Start free with unlimited viewers. Upgrade to Anchor Pro anytime via Whop for unlimited files & 30 versions.",
              cta: "see pricing →",
              href: "/pricing",
            },
          ].map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, delay: i * 0.06, ease: EASE }}
              whileHover={{ y: -3 }}
              className="flex flex-col justify-between rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012] p-6 hover:border-[#679EEE]/50 transition-colors"
            >
              <div>
                <h3 className="text-lg font-medium tracking-tight text-[#181818] dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-2.5 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                  {card.body}
                </p>
              </div>
              <Link
                href={card.href}
                className="mt-6 inline-block font-mono text-xs text-[#2D6FCD] dark:text-[#81ADEC] hover:underline"
              >
                {card.cta}
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
