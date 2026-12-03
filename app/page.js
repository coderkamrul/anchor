"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Code2,
  Component,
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
import ThemeToggleButton from "@/components/ThemeToggleButton";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

const HERO_SCENES = [
  {
    id: "hero",
    label: "Marketing Hero",
    frameName: "Hero_Canvas_1440",
    dims: "1440 × 900",
    gap: "24 px",
    padding: "48 px",
    radius: "16 px",
    accent: "#10B981",
    surface: "#FFFFFF",
    nodes: [
      { id: "n1", name: "Navbar / Desktop", type: "Frame" },
      { id: "n2", name: "Headline Stack", type: "Auto" },
      { id: "n3", name: "Primary CTA Group", type: "Row" },
      { id: "n4", name: "Vector Artboard", type: "Canvas" },
    ],
  },
  {
    id: "components",
    label: "Component System",
    frameName: "Card_Metric_380",
    dims: "380 × 260",
    gap: "16 px",
    padding: "24 px",
    radius: "12 px",
    accent: "#0D99FF",
    surface: "#FAFAFA",
    nodes: [
      { id: "c1", name: "Metric Header", type: "Row" },
      { id: "c2", name: "Sparkline Path", type: "Vector" },
      { id: "c3", name: "Delta Pill (+18%)", type: "Badge" },
      { id: "c4", name: "Action Footer", type: "Auto" },
    ],
  },
  {
    id: "tokens",
    label: "Design Tokens",
    frameName: "Theme_Matrix_Dark",
    dims: "1024 × 640",
    gap: "20 px",
    padding: "32 px",
    radius: "14 px",
    accent: "#10B981",
    surface: "#141415",
    nodes: [
      { id: "t1", name: "surface.canvas", type: "Token" },
      { id: "t2", name: "accent.emerald", type: "Token" },
      { id: "t3", name: "accent.cobalt", type: "Token" },
      { id: "t4", name: "border.hairline", type: "Token" },
    ],
  },
];

const WORKFLOW_BRANDS = [
  "Northstar",
  "Loomwork",
  "Forma Lab",
  "Baseline",
  "Draftkit",
  "Axis Studio",
];

const FAQS = [
  {
    q: "How does Anchor keep artboards separate from dashboard themes?",
    a: "Dashboard chrome respects your Light, Dark, or System setting cleanly, while every canvas document preserves its exact artboard fills, tokens, and color values.",
  },
  {
    q: "Can I use Anchor immediately before creating an account?",
    a: "Yes. You can explore your local workspace directly at any time, or create a verified cloud account to sync files, thumbnails, and shared workspaces across devices.",
  },
  {
    q: "How does new-account email verification work?",
    a: "Every new password account sends a 6-digit verification code to your email before activation. You can also sign in with one-time codes or Google.",
  },
  {
    q: "What formats and layout primitives does the canvas support?",
    a: "Frames with auto-layout rules, vector paths, rounded rectangles, typography with Google Fonts loading, image fills stored on object storage, and snapshot versioning.",
  },
];

export default function LandingPage() {
  const { status, user } = useSession();
  const [sceneIdx, setSceneIdx] = useState(0);
  const [splitTab, setSplitTab] = useState("tokens"); // "tokens" | "spec"
  const [openFaq, setOpenFaq] = useState(0);

  const activeScene = HERO_SCENES[sceneIdx] || HERO_SCENES[0];
  const isSignedIn = status === "signed-in";

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0D0D0E] text-[#171717] dark:text-[#EDEDED] font-sans antialiased selection:bg-[#10B981]/20 selection:text-[#10B981]">
      {/* 1. Top Navigation (MagicPath structural rhythm, Anchor tokens) */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA]/85 dark:bg-[#0D0D0E]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0D99FF]"
          >
            <img
              src="/brand-logo-light.png"
              alt="Anchor"
              className="h-7 w-7 rounded-lg border border-[#E4E4E7] object-cover shrink-0 block dark:hidden"
            />
            <img
              src="/brand-logo-dark.png"
              alt="Anchor"
              className="h-7 w-7 rounded-lg border border-[#27272A] object-cover shrink-0 hidden dark:block"
            />
            <span className="text-[15px] font-semibold tracking-[-0.015em]">
              Anchor
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#525252] dark:text-[#A1A1A6]"
          >
            <a href="#features" className={`hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}>
              Features
            </a>
            <a href="#workflow" className={`hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}>
              Workflow
            </a>
            <a href="#tools" className={`hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}>
              Canvas Tools
            </a>
            <a href="#faq" className={`hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}>
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggleButton />

            {isSignedIn ? (
              <Link
                href="/dashboard"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 active:scale-[0.98] ${TRANSITION_CLS}`}
              >
                <span>Open workspace</span>
                <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={`inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-medium text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
                >
                  Sign in
                </Link>
                <Link
                  href="/login?view=signup"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#10B981] px-4 text-[13px] font-medium text-white hover:bg-[#059669] active:scale-[0.98] shadow-[0_1px_2px_rgba(16,185,129,0.25)] ${TRANSITION_CLS}`}
                >
                  <span>Start designing free</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 2. Hero + Interactive Editor Showcase */}
      <section className="relative overflow-hidden border-b border-[#E4E4E7] dark:border-[#27272A]">
        {/* Subtle vector grid + radial glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
          style={{
            backgroundImage:
              "radial-gradient(#D4D4D8 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full blur-3xl opacity-25 dark:opacity-20"
          style={{
            background:
              "radial-gradient(circle, rgba(16,185,129,0.5) 0%, rgba(13,153,255,0.35) 45%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-20 sm:px-8 sm:pt-24 sm:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-3xl text-center"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] dark:border-[#27272A] bg-white/90 dark:bg-[#19191B]/90 px-3.5 py-1 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              <span>Anchor Studio · Precision Vector & Auto-Layout</span>
            </div>

            <h1 className="mt-6 text-[40px] sm:text-[58px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#171717] dark:text-[#EDEDED]">
              Vector precision,
              <span className="block bg-gradient-to-r from-[#10B981] to-[#0D99FF] bg-clip-text text-transparent">
                snapped to your system.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-[15px] sm:text-[17px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
              Compose infinite artboards, responsive auto-layout frames, shared design tokens, and production-ready UI specs in one clean cloud workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={isSignedIn ? "/dashboard" : "/login?view=signup"}
                className={`inline-flex h-11 items-center gap-2 rounded-xl bg-[#171717] dark:bg-[#EDEDED] px-6 text-[14px] font-medium text-white dark:text-[#141415] hover:opacity-90 active:scale-[0.98] shadow-sm ${TRANSITION_CLS}`}
              >
                <span>{isSignedIn ? "Go to your workspace" : "Start designing free"}</span>
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard"
                className={`inline-flex h-11 items-center gap-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-5 text-[14px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] active:scale-[0.98] ${TRANSITION_CLS}`}
              >
                <Layers size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>{isSignedIn ? `Signed in as ${user?.email}` : "Launch local canvas"}</span>
              </Link>
            </div>
          </motion.div>

          {/* Interactive Framed Anchor Editor Mockup (MagicPath hero product frame inspiration) */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-14 overflow-hidden rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#161618] shadow-[0_24px_60px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
          >
            {/* Editor Window Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-4 py-2.5">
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
                <span className="text-xs font-medium text-[#171717] dark:text-[#EDEDED]">
                  Design System 2.0.anc
                </span>
                <span className="hidden sm:inline-flex items-center rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#232325] px-2 py-0.5 font-mono text-[11px] text-[#737373] dark:text-[#85858B]">
                  100%
                </span>
              </div>

              {/* Interactive Artboard Scene Switcher */}
              <div
                role="tablist"
                aria-label="Preview canvas scenes"
                className="flex items-center gap-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#141415] p-0.5"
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
                      className={`rounded-[6px] px-2.5 py-1 text-xs font-medium ${TRANSITION_CLS} ${selected
                        ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-2xs"
                        : "text-[#737373] dark:text-[#85858B] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                        }`}
                    >
                      {scene.label}
                    </button>
                  );
                })}
              </div>

              <div className="hidden md:flex items-center gap-1.5 text-xs text-[#737373] dark:text-[#85858B]">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                <span>Auto-saved</span>
              </div>
            </div>

            {/* 3-Pane Studio Canvas Mock */}
            <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
              {/* Left Layers Sidebar */}
              <div className="hidden lg:flex lg:col-span-3 flex-col border-r border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#85858B]">
                  Layers · {activeScene.label}
                </div>
                <div className="mt-3 space-y-1">
                  {activeScene.nodes.map((node, idx) => (
                    <div
                      key={node.id}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${idx === 1
                        ? "bg-[#0D99FF]/10 text-[#0070C9] dark:text-[#38A8FF] font-medium"
                        : "text-[#525252] dark:text-[#A1A1A6]"
                        }`}
                    >
                      <span className="truncate">{node.name}</span>
                      <span className="font-mono text-[10px] opacity-70">{node.type}</span>
                    </div>
                  ))}
                </div>

                {/* Mini Left Floating Tool Strip */}
                <div className="mt-auto pt-4 flex items-center gap-1.5 border-t border-[#E4E4E7] dark:border-[#27272A]">
                  {[MousePointer2, LayoutGrid, PenTool, Type, Palette].map((ToolIcon, i) => (
                    <div
                      key={i}
                      className={`flex h-7 w-7 items-center justify-center rounded-md border ${i === 0
                        ? "border-[#0D99FF]/40 bg-[#0D99FF]/10 text-[#0D99FF]"
                        : "border-[#E4E4E7] dark:border-[#27272A] text-[#737373] dark:text-[#85858B]"
                        }`}
                    >
                      <ToolIcon size={13} strokeWidth={1.6} aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Center Infinite Canvas Artboard */}
              <div className="lg:col-span-6 relative flex items-center justify-center bg-[#F4F4F5] dark:bg-[#111113] p-6 sm:p-10 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-20"
                  style={{
                    backgroundImage: "radial-gradient(#A1A1AA 1px, transparent 1px)",
                    backgroundSize: "16px 16px",
                  }}
                />

                {/* Selected Frame with Corner Anchor Handles */}
                <div className="relative w-full max-w-[390px] rounded-xl border border-[#0D99FF] bg-white dark:bg-[#1C1C1F] p-5 shadow-lg">
                  {/* 4 corner vector anchor nodes matching Anchor brand logo */}
                  <span className="absolute -top-1 -left-1 h-2.5 w-2.5 rounded-[2px] border border-[#0D99FF] bg-white dark:bg-[#141415]" />
                  <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-[2px] border border-[#0D99FF] bg-white dark:bg-[#141415]" />
                  <span className="absolute -bottom-1 -left-1 h-2.5 w-2.5 rounded-[2px] border border-[#0D99FF] bg-white dark:bg-[#141415]" />
                  <span className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-[2px] border border-[#0D99FF] bg-white dark:bg-[#141415]" />

                  <div className="flex items-center justify-between text-[11px] font-mono text-[#0D99FF] mb-3">
                    <span>{activeScene.frameName}</span>
                    <span>{activeScene.dims}</span>
                  </div>

                  {sceneIdx === 0 && (
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#10B981]">
                        <Sparkles size={11} /> Ready for production
                      </div>
                      <div className="text-lg font-semibold tracking-tight text-[#171717] dark:text-[#EDEDED]">
                        Unified Interface Canvas
                      </div>
                      <p className="text-xs leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                        Responsive frames with pixel-locked anchor constraints and reusable spacing tokens.
                      </p>
                      <div className="flex gap-2 pt-1">
                        <div className="h-7 rounded-md bg-[#10B981] px-3 flex items-center text-[11px] font-medium text-white">
                          Publish
                        </div>
                        <div className="h-7 rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-3 flex items-center text-[11px] text-[#525252] dark:text-[#A1A1A6]">
                          Inspect
                        </div>
                      </div>
                    </div>
                  )}

                  {sceneIdx === 1 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#737373] dark:text-[#85858B]">
                          Weekly throughput
                        </span>
                        <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#10B981]">
                          +18.4%
                        </span>
                      </div>
                      <div className="text-2xl font-semibold tabular-nums">142 frames</div>
                      <div className="grid grid-cols-6 items-end gap-1.5 h-16 pt-2">
                        {[38, 52, 44, 68, 84, 100].map((pct, i) => (
                          <div
                            key={i}
                            className="rounded-t-[3px] bg-gradient-to-t from-[#0D99FF] to-[#10B981]"
                            style={{ height: `${pct}%`, opacity: 0.4 + i * 0.12 }}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {sceneIdx === 2 && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { name: "emerald-500", hex: "#10B981" },
                        { name: "studio-blue", hex: "#0D99FF" },
                        { name: "surface-light", hex: "#FAFAFA" },
                        { name: "surface-dark", hex: "#141415" },
                      ].map((tok) => (
                        <div
                          key={tok.name}
                          className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] p-2"
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded border border-black/10"
                            style={{ backgroundColor: tok.hex }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-medium">{tok.name}</div>
                            <div className="font-mono text-[10px] text-[#737373]">{tok.hex}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Property Inspector */}
              <div className="hidden lg:flex lg:col-span-3 flex-col border-l border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415] p-3.5 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#737373] dark:text-[#85858B]">
                  Inspector
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[
                    ["Size", activeScene.dims],
                    ["Gap", activeScene.gap],
                    ["Padding", activeScene.padding],
                    ["Radius", activeScene.radius],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-2.5 py-2"
                    >
                      <div className="text-[10px] text-[#737373] dark:text-[#85858B]">{k}</div>
                      <div className="mt-0.5 font-mono text-[11px] font-medium tabular-nums">
                        {v}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-2.5">
                  <div className="text-[10px] text-[#737373] dark:text-[#85858B]">Accent Fill</div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded border border-black/10"
                      style={{ backgroundColor: activeScene.accent }}
                    />
                    <span className="font-mono text-[11px] uppercase">{activeScene.accent}</span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. Studio Teams Strip */}
      <section className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] py-10">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <p className="text-center text-xs font-medium uppercase tracking-widest text-[#737373] dark:text-[#85858B]">
            Crafted for modern product teams & design systems
          </p>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 text-center">
            {WORKFLOW_BRANDS.map((brand) => (
              <div
                key={brand}
                className="flex h-10 items-center justify-center rounded-lg border border-transparent text-[14px] font-semibold tracking-tight text-[#737373] dark:text-[#85858B]"
              >
                {brand}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Expressive & Precise Tool Grid (Figma Homepage bento inspiration) */}
      <section id="tools" className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#10B981]">
              Precision Toolset
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
              Powerfully expressive. Incredibly precise.
            </h2>
            <p className="mt-2 max-w-xl text-[14px] text-[#525252] dark:text-[#A1A1A6]">
              Every vector node, layout rule, and design token built to eliminate busywork from ideation to ship.
            </p>
          </div>
          <Link
            href="/dashboard"
            className={`inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0070C9] dark:text-[#38A8FF] hover:underline`}
          >
            <span>Explore workspace</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        <div id="features" className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              title: "Vector Anchor Geometry",
              desc: "Snap Bezier curves, frames, and nested shapes onto pixel or percentage constraints.",
              Icon: PenTool,
              tag: "Snap 1px",
              accent: "#10B981",
            },
            {
              title: "Responsive Auto-Layout",
              desc: "Stack rows and columns with hug, fill, and fixed sizing rules that adapt cleanly.",
              Icon: LayoutGrid,
              tag: "Flex Engine",
              accent: "#0D99FF",
            },
            {
              title: "Dual-Theme Token Modes",
              desc: "Preview Light and Dark workspace chrome without altering underlying artboard fills.",
              Icon: Palette,
              tag: "Tokens",
              accent: "#10B981",
            },
            {
              title: "Component & Style Variants",
              desc: "Author reusable surface cards and keep spacing, radii, and type scales consistent.",
              Icon: Component,
              tag: "Systems",
              accent: "#0D99FF",
            },
            {
              title: "Snapshot Version History",
              desc: "Checkpoint milestones as you explore directions and restore any previous version.",
              Icon: Zap,
              tag: "Snapshots",
              accent: "#10B981",
            },
            {
              title: "Verified Cloud Security",
              desc: "Email-verified accounts, one-time magic codes, and fast cloud persistence.",
              Icon: ShieldCheck,
              tag: "Verified Auth",
              accent: "#0D99FF",
            },
          ].map(({ title, desc, Icon, tag, accent }) => (
            <div
              key={title}
              className={`group rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-6 hover:border-[#D4D4D8] dark:hover:border-[#3F3F46] ${TRANSITION_CLS}`}
            >
              <div className="flex items-center justify-between">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415]"
                  style={{ color: accent }}
                >
                  <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                </div>
                <span className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415] px-2 py-0.5 font-mono text-[11px] text-[#737373] dark:text-[#85858B]">
                  {tag}
                </span>
              </div>
              <h3 className="mt-5 text-[16px] font-medium tracking-[-0.01em]">{title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Design-to-Code Interactive Workflow Section (MagicPath split demo inspiration) */}
      <section
        id="workflow"
        className="border-y border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] py-20"
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#0D99FF]">
              Fluid Workflow
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
              Design becomes system.{" "}
              <span className="text-[#10B981]">Ready to ship.</span>
            </h2>
            <p className="mt-2.5 text-[14px] text-[#525252] dark:text-[#A1A1A6]">
              Inspect exact frame coordinates, token bindings, and CSS rules right beside your artboard.
            </p>

            <div className="mt-6 inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#19191B] p-1">
              {[
                { id: "tokens", label: "Token Bindings", Icon: Palette },
                { id: "spec", label: "CSS Spec Output", Icon: Code2 },
              ].map(({ id, label, Icon }) => {
                const active = splitTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSplitTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium ${TRANSITION_CLS} ${active
                      ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-2xs"
                      : "text-[#737373] dark:text-[#85858B] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                      }`}
                  >
                    <Icon size={14} strokeWidth={1.6} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left Artboard Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-6">
              <div className="flex items-center justify-between text-xs text-[#737373] dark:text-[#85858B]">
                <span>Artboard · Profile Card</span>
                <span className="font-mono">380 × 210</span>
              </div>

              <div className="my-6 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] p-5 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981]/15 text-sm font-semibold text-[#10B981]">
                    AK
                  </div>
                  <div>
                    <div className="text-sm font-medium">Anchor Design Lead</div>
                    <div className="text-xs text-[#737373] dark:text-[#85858B]">
                      Core System · 24 components
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#10B981]/10 px-2 py-1 text-[11px] font-medium text-[#10B981]">
                    <Check size={12} /> Synced
                  </span>
                  <span className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2 py-1 font-mono text-[11px] text-[#737373] dark:text-[#85858B]">
                    radius: 12px
                  </span>
                </div>
              </div>

              <div className="text-xs text-[#525252] dark:text-[#A1A1A6]">
                Every change updates bound tokens and exported layout measurements automatically.
              </div>
            </div>

            {/* Right Token / Code Panel */}
            <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#141415] p-6 text-[#EDEDED]">
              <div className="flex items-center justify-between text-xs text-[#85858B]">
                <span className="font-mono">
                  {splitTab === "tokens" ? "anchor.tokens.json" : "ProfileCard.module.css"}
                </span>
                <span className="rounded bg-[#232325] px-2 py-0.5 font-mono text-[10px] text-[#10B981]">
                  Live Spec
                </span>
              </div>

              <pre className="mt-4 overflow-x-auto font-mono text-xs leading-6 text-[#D4D4D8]">
                {splitTab === "tokens"
                  ? `{
  "surface": {
    "canvas": "#FAFAFA",
    "panel": "#FFFFFF",
    "dark": "#141415"
  },
  "accent": {
    "emerald": "#10B981",
    "cobalt": "#0D99FF"
  },
  "spacing": { "gap": 16, "padding": 20 },
  "radius": { "card": 12 }
}`
                  : `.profile-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border-radius: 12px;
  border: 1px solid var(--line-hairline);
  background: var(--surface-panel);
}`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FAQ Accordion */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
        <h2 className="text-center text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
          Frequently asked questions
        </h2>
        <div className="mt-8 space-y-2.5">
          {FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B]"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[14px] font-medium"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-[#737373] transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-[#E4E4E7] dark:border-[#27272A] px-5 py-3.5 text-[13px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. Closing CTA Band (Linear Features CTA inspiration) */}
      <section className="border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#141415] text-[#EDEDED] py-16">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
              Plan in precision. Design the future.
            </h2>
            <p className="mt-1.5 text-[14px] text-[#A1A1A6]">
              Create your verified Anchor studio in seconds or open your local workspace immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/login"
              className={`inline-flex h-10 items-center rounded-lg border border-[#27272A] bg-[#19191B] px-4 text-[13px] font-medium text-[#EDEDED] hover:bg-[#232325] ${TRANSITION_CLS}`}
            >
              Sign in
            </Link>
            <Link
              href={isSignedIn ? "/dashboard" : "/login?view=signup"}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#EDEDED] px-5 text-[13px] font-medium text-[#141415] hover:bg-white ${TRANSITION_CLS}`}
            >
              <span>{isSignedIn ? "Open workspace" : "Get started free"}</span>
              <ArrowRight size={15} strokeWidth={1.7} />
            </Link>
          </div>
        </div>
      </section>

      {/* 8. Footer */}
      <footer className="border-t border-[#27272A] bg-[#0D0D0E] text-[#A1A1A6] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 sm:flex-row sm:items-center sm:px-8 text-xs">
          <div className="flex items-center gap-2.5 text-[#EDEDED]">
            <img
              src="/brand-logo-dark.png"
              alt="Anchor"
              className="h-6 w-6 rounded-md border border-[#27272A] object-cover"
            />
            <span className="font-medium">Anchor</span>
            <span className="text-[#737373]">· Vector & Layout Studio</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/dashboard" className="hover:text-[#EDEDED]">
              Recents
            </Link>
            <Link href="/files" className="hover:text-[#EDEDED]">
              All Files
            </Link>
            <Link href="/learn" className="hover:text-[#EDEDED]">
              Learn
            </Link>
            <Link href="/login" className="hover:text-[#EDEDED]">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
