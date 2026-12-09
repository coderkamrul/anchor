"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Code2,
  Database,
  Frame,
  Terminal,
} from "lucide-react";
import {
  CapabilityMarquee,
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";
import { LatestShowcaseCards } from "@/components/ShowcaseGallery";
import HeroStudioWindow from "@/components/marketing/HeroStudioWindow";
import {
  ContinuousLoopStage,
  MultiScreenMobileStage,
  RealDataStage,
} from "@/components/marketing/ShowcaseStages";

const EASE = [0.22, 1, 0.36, 1];

export default function HomePage() {
  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#EFEFE4] text-[#010101] dark:bg-[#181818] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-clip">
        <DraftingRulers />

        {/* Architectural Diagonal Fold #1 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-[1] hidden lg:block"
          style={{ width: "calc(50vw + 960px)", height: "calc(50vw + 960px)" }}
        >
          <div
            className="h-full w-full bg-[#FCFCF9] dark:bg-[#000000]"
            style={{ clipPath: "polygon(0 0, 100% 0, 0 100%)" }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            <line
              x1="100"
              y1="0"
              x2="0"
              y2="100"
              stroke="currentColor"
              className="text-[#D7D7D6] dark:text-[#222222]"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        {/* Architectural Diagonal Fold #2 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 z-[1] hidden lg:block"
          style={{
            top: "2900px",
            width: "calc(50vw + 960px)",
            height: "calc(50vw + 960px)",
          }}
        >
          <div
            className="h-full w-full bg-[#FCFCF9] dark:bg-[#000000]"
            style={{ clipPath: "polygon(0 0, 0 100%, 100% 100%)" }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            fill="none"
          >
            <line
              x1="0"
              y1="0"
              x2="100"
              y2="100"
              stroke="currentColor"
              className="text-[#D7D7D6] dark:text-[#222222]"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div className="relative z-10 pt-[61px]">
          {/* HERO SECTION */}
          <section className="flex w-full flex-col items-center">
            <div className="mx-auto w-full max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
              <div className="flex flex-col py-12 md:py-20 lg:py-24">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className="flex flex-col gap-7"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex max-w-[560px] flex-col lg:max-w-none">
                      <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                        design incredible
                      </h1>
                      <h2 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#909090]">
                        <span className="block">the connected canvas for</span>
                        <span className="block">teams shipping with agents</span>
                      </h2>
                    </div>
                    <p className="max-w-[580px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Anchor connects your teams, agents, code, and real data on a
                      single design space built on web standards, so nothing gets lost
                      in translation
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[15px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 ease-out hover:bg-[#181818] active:scale-[0.97] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                    >
                      open Anchor
                    </Link>
                    <Link
                      href="/pricing"
                      className="text-[15px] text-[#010101]/75 transition-opacity duration-150 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4]"
                    >
                      view pricing <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </motion.div>
              </div>
            </div>

            <HeroStudioWindow />
          </section>

          {/* ARCHITECTURAL BLUEPRINT GRID */}
          <section className="mx-auto w-full max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0 pb-24 lg:pb-32">
            <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-[#D7D7D6] dark:border-[#222222]">
              {/* CELL 1: Capabilities Strip + Introducing Anchor Desktop */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-transparent">
                <VertexHandles />
                <div className="flex flex-col items-center pt-16 pb-10 px-6 text-center">
                  <p className="mb-8 text-[15px] font-medium text-[#909090]">
                    built for teams shipping production design systems
                  </p>
                  <div className="w-full max-w-[960px]">
                    <CapabilityMarquee />
                  </div>
                </div>

                {/* Introducing Anchor Desktop */}
                <div className="relative overflow-hidden px-6 py-16 md:py-24 flex flex-col items-center text-center">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 800 320"
                    className="pointer-events-none absolute inset-0 h-full w-full opacity-25 dark:opacity-20"
                    fill="none"
                  >
                    <circle
                      cx="400"
                      cy="320"
                      r="270"
                      stroke="currentColor"
                      strokeDasharray="4 6"
                      className="text-[#909090]"
                    />
                    <circle
                      cx="400"
                      cy="320"
                      r="180"
                      stroke="currentColor"
                      className="text-[#909090]"
                    />
                  </svg>

                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="relative z-10 flex flex-col items-center gap-6"
                  >
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[48px] font-light leading-[1.05] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      Introducing Anchor Desktop
                      <span className="block text-[#909090]">
                        a fully connected canvas, a whole new workflow
                      </span>
                    </h2>
                    <p className="max-w-[560px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Anchor Desktop unlocks a connected design workflow that links your
                      visual artboards with your apps, agents, and repositories
                    </p>

                    {/* Raycast-inspired tactile macOS app tile dock */}
                    <div className="flex items-center gap-3 py-1">
                      {[
                        { icon: Frame, label: "Frames", fade: "opacity-55 scale-95" },
                        { icon: Code2, label: "Tokens", fade: "opacity-85" },
                        { icon: null, label: "Anchor Studio", fade: "scale-105" },
                        { icon: Terminal, label: "CLI Sync", fade: "opacity-85" },
                        { icon: Database, label: "Live Data", fade: "opacity-55 scale-95" },
                      ].map((tile) => {
                        const Icon = tile.icon;
                        const isCenter = !Icon;
                        return (
                          <motion.span
                            key={tile.label}
                            title={tile.label}
                            whileHover={{ y: -3 }}
                            transition={{ duration: 0.16, ease: EASE }}
                            className={`flex h-12 w-12 items-center justify-center rounded-[13px] border transition-colors ${tile.fade} ${
                              isCenter
                                ? "border-[#D7D7D6] dark:border-[#323236] bg-[#14161B] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                                : "border-[#D7D7D6] dark:border-[#242424] bg-[#FCFCF9] dark:bg-[#131316] text-[#010101] dark:text-[#EFEFE4] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                            }`}
                          >
                            {isCenter ? (
                              <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src="/brand-logo-dark.png"
                                  alt="Anchor"
                                  width={24}
                                  height={24}
                                  className="rounded-[5px] object-cover"
                                />
                              </>
                            ) : (
                              <Icon className="h-5 w-5 stroke-[1.5]" />
                            )}
                          </motion.span>
                        );
                      })}
                    </div>

                    <Link
                      href="/dashboard"
                      className="mt-1 inline-flex items-center justify-center rounded-[4px] bg-[#2D6FCD] px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-[#4C8EEF]"
                    >
                      open Anchor workspace
                    </Link>
                  </motion.div>
                </div>
              </div>

              {/* CELL 2: Design to code and back */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="flex flex-col items-center px-6 py-16 md:py-20 text-center">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col items-center gap-5"
                  >
                    <p className="text-[15px] text-[#909090]">
                      design to code and back
                    </p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      finally a continuous loop,
                      <br />
                      from Anchor to code and back
                    </h2>
                    <p className="max-w-[580px] text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Sync design tokens, styles, and layout components between your
                      codebase and your canvas &mdash; one source of truth, always
                      current
                    </p>
                  </motion.div>
                </div>

                {/* Showcase 1: Continuous Loop Anchor Studio Stage */}
                <div className="px-6 md:px-14 pb-12 lg:pb-16">
                  <ContinuousLoopStage />
                </div>
              </div>

              {/* CELL 3 & 4 */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  connect any workflow to your canvas
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Work in a shared layer that moves fluidly from vector frames to
                  clean stylesheet code and back
                </p>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12">
                <VertexHandles />
                <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  design and code, one language
                </h3>
                <p className="mt-2.5 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Web-native canvas semantics mean exported CSS variables and SVG
                  geometry match what browsers actually render
                </p>
              </div>

              {/* CELL 5: GOOD BYE LOREM IPSUM — Connected to real content */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="px-6 py-16 md:px-14 md:pt-20 md:pb-14">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col gap-5 max-w-[680px] mb-10"
                  >
                    <p className="text-[15px] text-[#909090]">good bye lorem ipsum</p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      connected to real content,
                      <br />
                      real data, from anywhere
                    </h2>
                    <p className="text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Design directly with structured records and live tables instead of
                      repeated placeholder copy
                    </p>
                  </motion.div>

                  <RealDataStage />
                </div>
              </div>

              {/* CELL 6: ANTI-SLOP — Dark Multi-Screen Mobile Showcase */}
              <div className="relative md:col-span-2 overflow-hidden border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <div className="relative z-10 px-6 py-16 md:px-14 md:pt-20 md:pb-14">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="flex flex-col gap-5 max-w-[680px] mb-10"
                  >
                    <p className="text-[15px] text-[#909090]">anti-slop</p>
                    <h2 className="text-[30px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                      hand off boilerplate work,
                      <br />
                      focus on the human touch
                    </h2>
                    <p className="text-[16px] leading-[28px] text-[#010101]/65 dark:text-[#EFEFE4]/60">
                      Compare real desktop, tablet, and mobile screens side by side on
                      one canvas with live typography and selection measurements
                    </p>
                  </motion.div>

                  <MultiScreenMobileStage />
                </div>
              </div>

              {/* CELL 7: Closing CTA Cell */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] px-6 py-20 md:py-28 text-center">
                <VertexHandles />
                <div className="mx-auto flex max-w-[680px] flex-col items-center gap-5">
                  <p className="text-[15px] text-[#909090]">close the gap</p>
                  <h2 className="text-[32px] sm:text-[42px] lg:text-[52px] font-light leading-[1.04] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                    the full-circle workflow for
                    <br />
                    humans and production code
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-6">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[15px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 hover:bg-[#181818] active:scale-[0.97] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                    >
                      open Anchor
                    </Link>
                    <Link
                      href="/roadmap"
                      className="text-[15px] text-[#010101]/75 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4]"
                    >
                      view roadmap <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* CELL 7B: Community Showcase Highlight */}
              <div className="relative md:col-span-2 border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 sm:p-10 lg:p-14">
                <VertexHandles />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                  <div className="lg:col-span-5 flex flex-col items-start gap-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D6] dark:border-[#2A2A2E] bg-[#EFEFE4]/70 dark:bg-[#141418] px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-[#2D6FCD] dark:text-[#81ADEC]">
                      Community Showcase
                    </span>
                    <h2 className="text-[28px] sm:text-[34px] leading-[1.15] tracking-[-0.025em] font-medium text-[#010101] dark:text-[#EFEFE4]">
                      Publish live frames straight to the Showcase
                    </h2>
                    <p className="text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                      Right-click any Frame on your canvas and toggle Showcase to share
                      live, inspectable components in the public gallery and build your
                      creator profile automatically.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-5">
                      <Link
                        href="/showcase"
                        className="inline-flex items-center justify-center rounded-[4px] bg-[#010101] px-4 py-2 text-[14px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 hover:bg-[#181818] active:scale-[0.97] dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9]"
                      >
                        explore showcase &rarr;
                      </Link>
                      <Link
                        href="/dashboard"
                        className="text-[14px] text-[#010101]/75 hover:text-[#010101] dark:text-[#EFEFE4]/75 dark:hover:text-[#EFEFE4] transition-colors"
                      >
                        publish a frame
                      </Link>
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <LatestShowcaseCards />
                  </div>
                </div>
              </div>

              {/* CELL 8 & 9: Bottom Navigation Cards */}
              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12 flex flex-col justify-between gap-6">
                <VertexHandles />
                <div>
                  <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Anchor Roadmap
                  </h3>
                  <p className="mt-2 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                    Take a peek at what is coming next across CSS layouts, design
                    tokens, and vector tooling.
                  </p>
                </div>
                <Link
                  href="/roadmap"
                  className="text-[14px] font-medium text-[#010101] hover:text-[#2D6FCD] dark:text-[#EFEFE4] dark:hover:text-[#81ADEC] transition-colors"
                >
                  view the roadmap &rarr;
                </Link>
              </div>

              <div className="relative border-r border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] p-8 lg:p-12 flex flex-col justify-between gap-6">
                <VertexHandles />
                <div>
                  <h3 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Documentation &amp; Guides
                  </h3>
                  <p className="mt-2 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                    Learn keyboard shortcuts, token structure, SVG export, and account
                    billing details.
                  </p>
                </div>
                <Link
                  href="/docs"
                  className="text-[14px] font-medium text-[#010101] hover:text-[#2D6FCD] dark:text-[#EFEFE4] dark:hover:text-[#81ADEC] transition-colors"
                >
                  explore docs &rarr;
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
