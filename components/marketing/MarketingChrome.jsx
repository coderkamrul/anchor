"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Copy, Menu, Moon, Sun, X } from "lucide-react";
import { useThemeMode } from "@/lib/theme-mode";

/**
 * Corner 12x12 vector selection handles placed at architectural grid intersections.
 * Signature visual detail inspired by drafting/canvas interfaces.
 */
export function VertexHandles({
  topLeft = true,
  topRight = true,
  bottomLeft = true,
  bottomRight = true,
}) {
  const base =
    "hidden lg:block absolute w-3 h-3 rounded-[1px] z-20 pointer-events-none border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]";
  return (
    <>
      {topLeft && <span aria-hidden="true" className={`${base} top-0 left-0 -translate-x-1/2 -translate-y-1/2`} />}
      {topRight && <span aria-hidden="true" className={`${base} top-0 right-0 translate-x-1/2 -translate-y-1/2`} />}
      {bottomLeft && <span aria-hidden="true" className={`${base} bottom-0 left-0 -translate-x-1/2 translate-y-1/2`} />}
      {bottomRight && <span aria-hidden="true" className={`${base} bottom-0 right-0 translate-x-1/2 translate-y-1/2`} />}
    </>
  );
}

/**
 * Official Anchor mark rendered cleanly per theme, paired with quiet wordmark.
 */
export function AnchorLogo({ size = 22 }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand-logo-dark.png"
        alt=""
        width={size}
        height={size}
        aria-hidden="true"
        className="hidden dark:block shrink-0 rounded-[5px] object-cover"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand-logo-light.png"
        alt=""
        width={size}
        height={size}
        aria-hidden="true"
        className="block dark:hidden shrink-0 rounded-[5px] object-cover"
      />
      <span className="text-[17px] font-medium tracking-[-0.02em] text-[#010101] dark:text-[#EFEFE4]">
        Anchor
      </span>
    </span>
  );
}

/**
 * Subtle drafting-board 120px background grid + side/bottom tick rulers.
 */
export function DraftingRulers() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 paper-grid-120 opacity-90"
      />
      {/* Vertical right drafting ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 z-0 hidden h-full w-6 lg:block text-[#222222]/15 dark:text-[#EFEFE4]/10"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, currentColor 0, currentColor 1px, transparent 1px, transparent 24px)",
          maskImage: "linear-gradient(to left, black 0%, black 35%, transparent 35%)",
          WebkitMaskImage: "linear-gradient(to left, black 0%, black 35%, transparent 35%)",
        }}
      />
      {/* Vertical left subtle ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 hidden h-full w-6 lg:block text-[#222222]/15 dark:text-[#EFEFE4]/10"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, currentColor 0, currentColor 1px, transparent 1px, transparent 24px)",
          maskImage: "linear-gradient(to right, black 0%, black 35%, transparent 35%)",
          WebkitMaskImage: "linear-gradient(to right, black 0%, black 35%, transparent 35%)",
        }}
      />
    </>
  );
}

/**
 * Fixed 61px architectural top navigation matching Paper's exact cadence and restraint.
 */
export function MarketingHeader() {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme } = useThemeMode();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = [
    { href: "/showcase", label: "showcase" },
    { href: "/pricing", label: "pricing" },
    { href: "/roadmap", label: "roadmap" },
    { href: "/docs", label: "docs" },
  ];

  const isDark = !mounted || resolvedTheme === "dark";

  return (
    <header
      data-scrolled={scrolled ? "true" : "false"}
      className={`fixed top-0 left-0 right-0 z-50 h-[61px] transition-[background-color,box-shadow] duration-150 ease-out ${
        scrolled
          ? "bg-[#FCFCF9]/92 dark:bg-[#000000]/90 backdrop-blur-md shadow-[0_1px_0_0_#D7D7D6] dark:shadow-[0_1px_0_0_#222222]"
          : "bg-[#FCFCF9]/80 dark:bg-[#000000]/70 min-[880px]:bg-transparent min-[880px]:dark:bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-full w-full max-w-[1321px] items-center justify-between px-4 sm:px-7 min-[1360px]:px-0">
        {/* Left: Wordmark */}
        <div className="flex items-center min-[900px]:flex-1">
          <Link
            href="/"
            className="outline-offset-4 focus-visible:outline-2 focus-visible:outline-[#81ADEC]"
          >
            <AnchorLogo size={22} />
          </Link>
        </div>

        {/* Center: Quiet lowercase links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-[30px] min-[880px]:flex"
        >
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[15px] leading-none tracking-[-0.01em] transition-opacity duration-150 ease-out outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#81ADEC] ${
                  active
                    ? "opacity-100 text-[#010101] dark:text-[#EFEFE4]"
                    : "opacity-75 hover:opacity-100 text-[#010101] dark:text-[#EFEFE4]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right: Theme button + sign up + open Anchor -> */}
        <div className="flex items-center justify-end gap-5 min-[900px]:flex-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-8 w-8 items-center justify-center rounded-[4px] border border-transparent text-[#010101]/70 hover:text-[#010101] hover:border-[#D7D7D6] hover:bg-[#EAEAE7] dark:text-[#EFEFE4]/70 dark:hover:text-[#EFEFE4] dark:hover:border-[#222222] dark:hover:bg-[#181818] transition-colors duration-150 cursor-pointer"
          >
            {isDark ? <Sun className="h-4 w-4 stroke-[1.5]" /> : <Moon className="h-4 w-4 stroke-[1.5]" />}
          </button>

          <div className="hidden items-center gap-[28px] min-[880px]:flex">
            <Link
              href="/login"
              className="text-[15px] leading-none text-[#010101] dark:text-[#EFEFE4] opacity-80 hover:opacity-100 hover:text-[#2D6FCD] dark:hover:text-[#81ADEC] transition-[color,opacity] duration-150"
            >
              sign up
            </Link>
            <Link
              href="/dashboard"
              className="text-[15px] leading-none text-[#010101] dark:text-[#EFEFE4] hover:text-[#2D6FCD] dark:hover:text-[#81ADEC] transition-colors duration-150 whitespace-nowrap"
            >
              open Anchor <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-center rounded-[4px] min-[880px]:hidden text-[#010101] dark:text-[#EFEFE4] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5 stroke-[1.5]" /> : <Menu className="h-5 w-5 stroke-[1.5]" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000] px-6 py-5 min-[880px]:hidden">
          <div className="flex flex-col gap-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="text-[16px] text-[#010101] dark:text-[#EFEFE4] py-1"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 flex items-center gap-4 border-t border-[#D7D7D6] dark:border-[#222222] pt-4">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="text-[15px] text-[#010101]/80 dark:text-[#EFEFE4]/80"
              >
                sign up
              </Link>
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="ml-auto rounded-[4px] bg-[#010101] dark:bg-[#EFEFE4] px-3.5 py-2 text-[14px] font-medium text-[#FCFCF9] dark:text-[#181818]"
              >
                open Anchor &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

const CAPABILITY_ITEMS = [
  "vector frames",
  "design tokens",
  "auto layout",
  "live svg paths",
  "html + css export",
  "version snapshots",
  "multiplayer cursors",
  "cloud storage",
  "instant sharing",
  "whop billing",
];

/**
 * Clean monochrome marquee strip aligned with Paper's typographic rhythm.
 */
export function CapabilityMarquee() {
  const repeated = [...CAPABILITY_ITEMS, ...CAPABILITY_ITEMS];
  return (
    <div className="w-full overflow-hidden border-y border-[#D7D7D6] dark:border-[#222222] py-5">
      <div className="paper-marquee-track items-center gap-12 px-6">
        {repeated.map((label, idx) => (
          <div key={`${label}-${idx}`} className="flex items-center gap-12 shrink-0">
            <span className="text-[14px] font-mono tracking-[0.02em] text-[#5B5B5B] dark:text-[#909090] whitespace-nowrap">
              {label}
            </span>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-[1px] bg-[#D7D7D6] dark:bg-[#2E2E2E]"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Architectural Paper-inspired footer with interactive app icon states,
 * 4 quiet link columns, copyable contact address, and oversized floor watermark.
 */
export function MarketingFooter() {
  const [copied, setCopied] = useState(false);
  const [iconVariant, setIconVariant] = useState(0);

  const copyContact = async () => {
    try {
      await navigator.clipboard.writeText("hello@anchor.uiory.com");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = "mailto:hello@anchor.uiory.com";
    }
  };

  return (
    <footer className="relative z-10 overflow-hidden border-t border-[#D7D7D6] dark:border-[#222222] bg-[#F5F5F2] dark:bg-[#000000] text-[#010101] dark:text-[#EFEFE4]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 paper-grid-120 opacity-60"
      />

      <div className="relative z-10 mx-auto max-w-[1321px] px-5 pt-16 pb-20 sm:px-7 md:pt-20 md:pb-28 min-[1360px]:px-0">
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-6">
          {/* App tile + copyright */}
          <div className="col-span-2 flex flex-col justify-between gap-8 md:col-span-2">
            <div className="flex items-start gap-6">
              <button
                type="button"
                onClick={() => setIconVariant((v) => (v + 1) % 3)}
                title="Cycle Anchor tile"
                className="group relative flex h-20 w-20 shrink-0 items-center justify-center rounded-[14px] border border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#111111] transition-transform duration-150 active:scale-[0.97] cursor-pointer overflow-hidden"
              >
                {iconVariant === 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 paper-grid-10 opacity-70"
                  />
                )}
                {iconVariant === 2 && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-2 rounded-[8px] border border-[#81ADEC]/40"
                  />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand-logo-dark.png"
                  alt="Anchor"
                  width={42}
                  height={42}
                  className="relative z-10 hidden dark:block rounded-[8px] object-cover"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand-logo-light.png"
                  alt="Anchor"
                  width={42}
                  height={42}
                  className="relative z-10 block dark:hidden rounded-[8px] object-cover"
                />
              </button>

              <div className="flex flex-col gap-3 pt-1">
                <span className="text-[13px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  Anchor
                </span>
                <div className="flex flex-col gap-1.5 text-[15px] text-[#5B5B5B] dark:text-[#909090]">
                  <Link href="/" className="hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors">
                    home
                  </Link>
                  <Link href="/pricing" className="hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors">
                    pricing
                  </Link>
                  <Link href="/roadmap" className="hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors">
                    roadmap
                  </Link>
                  <Link href="/docs" className="hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors">
                    docs
                  </Link>
                  <Link href="/login" className="hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors">
                    sign in
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-[14px] text-[#5B5B5B] dark:text-[#909090]">
              <span>© 2026 Anchor</span>
              <button
                type="button"
                onClick={copyContact}
                className="inline-flex items-center gap-1.5 hover:text-[#010101] dark:hover:text-[#EFEFE4] transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>copied hello@anchor.uiory.com</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 opacity-60" />
                    <span>hello@anchor.uiory.com</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Tools */}
          <div className="flex flex-col gap-3">
            <h4 className="text-[13px] font-medium text-[#5B5B5B] dark:text-[#909090]">
              Tools
            </h4>
            <Link href="/canvas" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              Anchor Web
            </Link>
            <Link href="/dashboard" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              Workspace
            </Link>
            <Link href="/docs#tokens" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              Design Tokens
            </Link>
            <Link href="/docs#export" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              HTML &amp; SVG Export
            </Link>
          </div>

          {/* Resources */}
          <div className="flex flex-col gap-3">
            <h4 className="text-[13px] font-medium text-[#5B5B5B] dark:text-[#909090]">
              Resources
            </h4>
            <Link href="/docs" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              documentation
            </Link>
            <Link href="/docs#shortcuts" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              shortcuts
            </Link>
            <Link href="/docs#billing" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              billing &amp; plans
            </Link>
            <Link href="/settings" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              account settings
            </Link>
          </div>

          {/* Product */}
          <div className="flex flex-col gap-3">
            <h4 className="text-[13px] font-medium text-[#5B5B5B] dark:text-[#909090]">
              Product
            </h4>
            <Link href="/pricing" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              Anchor Free
            </Link>
            <Link href="/pricing#pro" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              Anchor Pro
            </Link>
            <Link href="/pricing#faq" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              pricing faq
            </Link>
          </div>

          {/* Status */}
          <div className="flex flex-col gap-3">
            <h4 className="text-[13px] font-medium text-[#5B5B5B] dark:text-[#909090]">
              Platform
            </h4>
            <Link href="/dashboard" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              open app
            </Link>
            <Link href="/login" className="text-[15px] opacity-80 hover:opacity-100 transition-opacity">
              sign in
            </Link>
            <a
              href="mailto:hello@anchor.uiory.com"
              className="text-[15px] opacity-80 hover:opacity-100 transition-opacity"
            >
              support
            </a>
          </div>
        </div>
      </div>

      {/* Floor watermark wordmark matching Paper's architectural bottom anchor */}
      <div
        aria-hidden="true"
        className="pointer-events-none mx-auto max-w-[1321px] select-none overflow-hidden px-4 sm:px-7 min-[1360px]:px-0"
      >
        <div className="-mb-6 text-[clamp(76px,17vw,220px)] font-light leading-[0.82] tracking-[-0.04em] text-[#010101]/[0.05] dark:text-[#EFEFE4]/[0.06]">
          anchor
        </div>
      </div>
    </footer>
  );
}
