"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, Copy } from "lucide-react";
import { motion } from "motion/react";
import { useSession } from "@/lib/auth";
import ThemeToggleButton from "@/components/ThemeToggleButton";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function MarketingHeader() {
  const pathname = usePathname();
  const { status } = useSession();
  const isSignedIn = status === "signed-in";

  const navLinks = [
    { href: "/pricing", label: "pricing" },
    { href: "/docs", label: "docs" },
    { href: "/#workflow", label: "workflow" },
    { href: "/#changelog", label: "changelog" },
  ];

  return (
    <header className="sticky top-0 z-50 h-16 border-b border-black/[0.08] dark:border-white/[0.08] bg-[#FCFCF9]/85 dark:bg-[#080808]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#679EEE]"
          >
            <img
              src="/brand-logo-light.png"
              alt="Anchor"
              className="h-7 w-7 rounded-lg border border-black/10 object-cover block dark:hidden"
            />
            <img
              src="/brand-logo-dark.png"
              alt="Anchor"
              className="h-7 w-7 rounded-lg border border-white/15 object-cover hidden dark:block"
            />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#181818] dark:text-[#FCFCF9]">
              Anchor
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-[13px] font-medium"
          >
            {navLinks.map(({ href, label }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`${TRANSITION_CLS} ${active
                    ? "text-[#181818] dark:text-white"
                    : "text-[#666666] dark:text-[#909090] hover:text-[#181818] dark:hover:text-white"
                    }`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggleButton />

          {!isSignedIn && (
            <Link
              href="/login?view=signup"
              className={`hidden sm:inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-medium text-[#666666] dark:text-[#A8A8A8] hover:text-[#181818] dark:hover:text-white ${TRANSITION_CLS}`}
            >
              sign up
            </Link>
          )}

          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
            <Link
              href={isSignedIn ? "/dashboard" : "/dashboard"}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#181818] dark:bg-white px-4 text-[13px] font-medium text-[#FCFCF9] dark:text-[#080808] hover:opacity-90 ${TRANSITION_CLS}`}
            >
              <span>open Anchor</span>
              <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </motion.div>
        </div>
      </div>
    </header>
  );
}

export function MarketingFooter() {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const copyContact = async () => {
    try {
      await navigator.clipboard.writeText("hello@anchor.uiory.com");
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <footer className="relative overflow-hidden border-t border-black/[0.08] dark:border-white/[0.08] bg-[#EFEFE4] dark:bg-[#050505] text-[#5B5B5B] dark:text-[#909090] pt-16 pb-20">
      {/* Subtle Paper Grid Texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      />

      <div className="relative mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="col-span-2 md:col-span-4 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-3">
                <img
                  src="/brand-logo-light.png"
                  alt="Anchor"
                  className="h-11 w-11 rounded-[12px] border border-black/10 object-cover block dark:hidden"
                />
                <img
                  src="/brand-logo-dark.png"
                  alt="Anchor"
                  className="h-11 w-11 rounded-[12px] border border-white/15 object-cover hidden dark:block"
                />
                <div>
                  <div className="text-[16px] font-semibold tracking-tight text-[#181818] dark:text-white">
                    Anchor
                  </div>
                  <div className="text-xs text-[#666666] dark:text-[#909090]">
                    design, share, ship
                  </div>
                </div>
              </div>
              <p className="mt-4 max-w-xs text-xs leading-relaxed">
                A connected vector &amp; layout canvas built for teams who care about precision, live tokens, and fast execution.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={copyContact}
                className="inline-flex items-center gap-2 rounded-lg border border-black/10 dark:border-white/10 bg-white/70 dark:bg-[#121214] px-3 py-1.5 font-mono text-xs text-[#181818] dark:text-[#FCFCF9] hover:border-[#679EEE] transition-colors"
              >
                {copiedEmail ? (
                  <>
                    <Check size={13} className="text-[#10B981]" />
                    <span>Copied email</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} className="opacity-65" />
                    <span>hello@anchor.uiory.com</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Nav Columns */}
          <div className="md:col-span-2 space-y-3 text-xs">
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#181818] dark:text-white">
              Anchor
            </h4>
            <ul className="space-y-2">
              <li><Link href="/" className="hover:text-[#181818] dark:hover:text-white">home</Link></li>
              <li><Link href="/pricing" className="hover:text-[#181818] dark:hover:text-white">pricing</Link></li>
              <li><Link href="/docs" className="hover:text-[#181818] dark:hover:text-white">docs</Link></li>
              <li><Link href="/learn" className="hover:text-[#181818] dark:hover:text-white">shortcuts</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3 text-xs">
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#181818] dark:text-white">
              Tools
            </h4>
            <ul className="space-y-2">
              <li><Link href="/dashboard" className="hover:text-[#181818] dark:hover:text-white">Anchor Web</Link></li>
              <li><Link href="/learn" className="hover:text-[#181818] dark:hover:text-white">Anchor Desktop</Link></li>
              <li><Link href="/docs#tokens" className="hover:text-[#181818] dark:hover:text-white">Design Tokens</Link></li>
              <li><Link href="/docs#vectors" className="hover:text-[#181818] dark:hover:text-white">Vector &amp; Auto-Layout</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3 text-xs">
            <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#181818] dark:text-white">
              Workspace
            </h4>
            <ul className="space-y-2">
              <li><Link href="/files" className="hover:text-[#181818] dark:hover:text-white">all files</Link></li>
              <li><Link href="/team" className="hover:text-[#181818] dark:hover:text-white">team collaboration</Link></li>
              <li><Link href="/settings" className="hover:text-[#181818] dark:hover:text-white">account &amp; settings</Link></li>
              <li><Link href="/login" className="hover:text-[#181818] dark:hover:text-white">sign in</Link></li>
            </ul>
          </div>
        </div>

        {/* Paper-style subtle oversized display watermark */}
        <div
          aria-hidden="true"
          className="mt-14 select-none text-center font-semibold tracking-[-0.06em] text-[15vw] sm:text-[130px] leading-none text-black/[0.04] dark:text-white/[0.04] pointer-events-none"
        >
          ANCHOR
        </div>
      </div>
    </footer>
  );
}
