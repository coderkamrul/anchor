"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Cloud,
  Copy,
  KeyRound,
  Layers,
  Palette,
  PenTool,
  Search,
  Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const EASE = [0.22, 1, 0.36, 1];

const DOC_TOPICS = [
  {
    id: "getting-started",
    title: "Getting Started & Canvas",
    summary: "Create artboards, pan with Space+Drag, zoom cleanly, and organize multi-page files.",
    Icon: BookOpen,
    badge: "Basics",
    sections: [
      {
        heading: "Creating and opening documents",
        body: "Open the workspace dashboard at /dashboard to browse Recents, All Files, and Archived documents. Click New blank file or choose a starter frame to jump straight into the vector editor.",
        code: `Ctrl / Cmd + N   → New blank frame
Space + Drag     → Pan infinite viewport
Ctrl / Cmd + 0   → Reset zoom to 100%`,
      },
      {
        heading: "Navigating back without losing progress",
        body: "Documents autosave automatically on edits, and you can press Ctrl/Cmd + S anytime to trigger a manual save checkpoint. Click the Anchor logo menu or press Ctrl + Shift + D to return cleanly to your Recents dashboard.",
      },
    ],
  },
  {
    id: "vectors",
    title: "Vector Editing & Auto-Layout",
    summary: "Snap Bezier curves, configure responsive stack gaps, and align nested frames.",
    Icon: PenTool,
    badge: "Design",
    sections: [
      {
        heading: "Responsive frames & constraint modes",
        body: "Every Frame supports Freeform positioning or directional Auto-Layout stacks (row / column). Combine Fixed, Hug, and Fill sizing rules on child layers so cards adapt naturally across screen sizes.",
        code: `Shift + A   → Wrap selection in Auto-Layout frame
Alt + A     → Align selection left
V / R / T   → Select / Rectangle / Text tool`,
      },
      {
        heading: "Anchor points & corner precision",
        body: "Default page backgrounds preserve a calm #F2F2F2 artboard surround while vector shapes support custom fills, radii, opacity, and typography loaded cleanly from Google Fonts.",
      },
    ],
  },
  {
    id: "tokens",
    title: "Tokens & Themes",
    summary: "Keep Light/Dark dashboard chrome separate from immutable artboard document colors.",
    Icon: Palette,
    badge: "Systems",
    sections: [
      {
        heading: "Theme isolation guarantee",
        body: "Switching Anchor's interface between Paper Black (#080808) and Light Cream (#FCFCF9) updates only chrome surfaces. Design nodes render the exact token colors defined inside your file.",
        code: `{
  "surface.canvas": "#080808",
  "surface.panel": "#141416",
  "accent.blue": "#679EEE",
  "accent.emerald": "#10B981"
}`,
      },
    ],
  },
  {
    id: "cloud",
    title: "Cloud Persistence & Assets",
    summary: "Synchronize design JSON to D1, upload images to Cloudflare R2, and keep snapshot history.",
    Icon: Cloud,
    badge: "Storage",
    sections: [
      {
        heading: "Snapshots & asset uploads",
        body: "Anchor stores uploaded images via object storage and renders real miniature thumbnails on every file card in your dashboard. Free accounts keep 10 version snapshots per file; Pro accounts keep 30.",
      },
    ],
  },
  {
    id: "auth",
    title: "Accounts, Email OTP & Google",
    summary: "Verify new accounts with 6-digit codes, use Google Quick Sign-In, or reset forgotten passwords.",
    Icon: KeyRound,
    badge: "Security",
    sections: [
      {
        heading: "Verified signup & password recovery",
        body: "New password accounts verify ownership via a 6-digit one-time code sent to your email before creating the user record. If you forget your password, click Forgot password? on /login to verify a reset code and set a new password immediately.",
      },
      {
        heading: "Permanent account deletion",
        body: "You can update your Display Name or permanently delete your account, active sessions, and all cloud design files directly inside /settings under Danger Zone.",
      },
    ],
  },
  {
    id: "billing",
    title: "Pro Plan & Keyboard Shortcuts",
    summary: "Upgrade via Whop checkout and master the fastest canvas & dashboard hotkeys.",
    Icon: Sparkles,
    badge: "Plans",
    sections: [
      {
        heading: "Upgrading to Anchor Pro",
        body: "Anchor Free lets you invite unlimited reviewers and build up to 5 cloud files. Upgrading on /pricing via Whop unlocks unlimited documents, 30 version snapshots per file, and unlimited AI generations.",
        code: `Ctrl / Cmd + Z         → Undo last action
Ctrl / Cmd + Shift + Z → Redo
Ctrl / Cmd + \\         → Hide / show editor UI`,
      },
    ],
  },
];

export default function DocsPage() {
  const [query, setQuery] = useState("");
  const [activeTopicId, setActiveTopicId] = useState(DOC_TOPICS[0].id);
  const [copiedCode, setCopiedCode] = useState(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_TOPICS;
    return DOC_TOPICS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.sections.some(
          (s) =>
            s.heading.toLowerCase().includes(q) ||
            s.body.toLowerCase().includes(q),
        ),
    );
  }, [query]);

  const activeTopic =
    filteredTopics.find((t) => t.id === activeTopicId) ||
    filteredTopics[0] ||
    DOC_TOPICS[0];

  const handleCopyCode = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(idx);
      setTimeout(() => setCopiedCode(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-[#FCFCF9] dark:bg-[#080808] text-[#181818] dark:text-[#FCFCF9] font-sans antialiased selection:bg-[#679EEE]/25">
      <MarketingHeader />

      {/* 1. Docs Hero + Search */}
      <section className="relative overflow-hidden border-b border-black/[0.08] dark:border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-[340px] w-[700px] -translate-x-1/2 rounded-full blur-3xl opacity-20"
          style={{
            background:
              "radial-gradient(circle, rgba(103,158,238,0.45) 0%, transparent 72%)",
          }}
        />

        <div className="relative mx-auto max-w-[1200px] px-5 pt-16 pb-14 sm:px-8 sm:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="max-w-2xl"
          >
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#679EEE]">
              Anchor Docs
            </div>
            <h1 className="mt-3 text-[40px] sm:text-[52px] font-medium leading-[1.06] tracking-[-0.04em] text-[#181818] dark:text-white">
              how to use Anchor
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#666666] dark:text-[#909090]">
              Guides, tokens, keyboard shortcuts, and account setup for your design workspace.
            </p>

            {/* Interactive Search Bar */}
            <div className="mt-7 relative max-w-md">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#909090]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search docs (e.g. tokens, OTP, shortcuts)..."
                aria-label="Search documentation"
                className="h-11 w-full rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#121214] pl-10 pr-4 text-xs text-[#181818] dark:text-white placeholder:text-[#909090] outline-none focus:border-[#679EEE]"
              />
            </div>
          </motion.div>

          {/* Top Paper-style Topic Cards Grid */}
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTopics.map(({ id, title, summary, Icon, badge }, i) => {
              const selected = activeTopic.id === id;
              return (
                <motion.button
                  key={id}
                  id={id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: i * 0.04, ease: EASE }}
                  whileHover={{ y: -2 }}
                  onClick={() => setActiveTopicId(id)}
                  className={`group flex flex-col justify-between rounded-2xl border p-5 text-left transition-colors ${selected
                    ? "border-[#679EEE] bg-white dark:bg-[#121318] shadow-[0_8px_28px_rgba(103,158,238,0.12)]"
                    : "border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012] hover:border-[#679EEE]/40"
                    }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-[#FAFAFA] dark:bg-[#181818] text-[#679EEE]">
                        <Icon size={15} />
                      </div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#909090]">
                        {badge}
                      </span>
                    </div>
                    <h2 className="mt-4 text-[15px] font-medium text-[#181818] dark:text-white">
                      {title}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                      {summary}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 font-mono text-[11px] text-[#2D6FCD] dark:text-[#81ADEC]">
                    <span>{selected ? "reading below" : "read more →"}</span>
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Interactive Guide Reader */}
      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Sticky Sidebar Index */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start space-y-2">
            <div className="px-3 font-mono text-[11px] uppercase tracking-wider text-[#666666] dark:text-[#666666]">
              Documentation Index
            </div>
            <div className="space-y-1">
              {DOC_TOPICS.map(({ id, title, Icon }) => {
                const selected = activeTopic.id === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTopicId(id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${selected
                      ? "bg-[#181818] dark:bg-white text-[#FCFCF9] dark:text-[#080808]"
                      : "text-[#666666] dark:text-[#909090] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#181818] dark:hover:text-white"
                      }`}
                  >
                    <Icon size={14} className="shrink-0" />
                    <span className="truncate">{title}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Topic Content */}
          <motion.article
            key={activeTopic.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="lg:col-span-8 space-y-8 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0D0D0F] p-6 sm:p-10"
          >
            <div className="border-b border-black/[0.08] dark:border-white/[0.08] pb-6">
              <div className="font-mono text-xs text-[#679EEE]">
                {activeTopic.badge}
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-medium tracking-tight">
                {activeTopic.title}
              </h2>
              <p className="mt-2 text-sm text-[#666666] dark:text-[#909090]">
                {activeTopic.summary}
              </p>
            </div>

            <div className="space-y-8">
              {activeTopic.sections.map((sec, idx) => (
                <div key={sec.heading} className="space-y-3">
                  <h3 className="text-base font-medium text-[#181818] dark:text-white">
                    {sec.heading}
                  </h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-[#5B5B5B] dark:text-[#A8A8A8]">
                    {sec.body}
                  </p>
                  {sec.code && (
                    <div className="relative rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[#141416] p-4 text-[#FCFCF9]">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(sec.code, idx)}
                        className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 font-mono text-[10px] text-[#A8A8A8] hover:text-white"
                      >
                        {copiedCode === idx ? (
                          <>
                            <Check size={11} className="text-[#10B981]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={11} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <pre className="overflow-x-auto pr-16 font-mono text-xs leading-6 text-[#D7D7D6]">
                        {sec.code}
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </motion.article>
        </div>

        {/* Bottom Support Callout matching paper.design/docs */}
        <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#EFEFE4] dark:bg-[#101012] p-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-medium tracking-tight text-[#181818] dark:text-white">
              Have more questions?
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5B5B5B] dark:text-[#909090]">
              Reach out anytime or jump straight into your workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText("hello@anchor.uiory.com");
                  setCopiedEmail(true);
                  setTimeout(() => setCopiedEmail(false), 1600);
                } catch {}
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-black/12 dark:border-white/15 bg-white dark:bg-[#181818] px-4 font-mono text-xs"
            >
              {copiedEmail ? (
                <>
                  <Check size={13} className="text-[#10B981]" />
                  <span>Copied email</span>
                </>
              ) : (
                <span>hello@anchor.uiory.com</span>
              )}
            </button>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#181818] dark:bg-white px-5 text-xs font-medium text-white dark:text-[#080808]"
            >
              <Layers size={14} />
              <span>Open Workspace</span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
