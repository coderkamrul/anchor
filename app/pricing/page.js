"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { PLANS } from "@/lib/plans";
import { useSession } from "@/lib/auth";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/MarketingChrome";

const EASE = [0.22, 1, 0.36, 1];

const COMPARISON_ROWS = [
  { label: "Active cloud files", free: "Up to 5", pro: "Unlimited", org: "Unlimited" },
  { label: "Version snapshots", free: "10 per file", pro: "30 per file", org: "Custom" },
  { label: "AI layout generations", free: "5 / day", pro: "Unlimited", org: "Unlimited" },
  { label: "Shared viewers & teams", free: "Included", pro: "Included", org: "Included" },
  { label: "Cloud R2 media storage", free: "25 MB / asset", pro: "100 MB / asset", org: "Unlimited" },
  { label: "Support", free: "Community", pro: "Priority", org: "Dedicated" },
];

const PRICING_FAQS = [
  {
    q: "Is collaboration free on Anchor?",
    a: "Yes. You can share files with reviewers and team members for free. You only upgrade to Anchor Pro when you want unlimited files, deeper 30-version snapshots, and unlimited AI generation.",
  },
  {
    q: "How are payments processed?",
    a: "Pro subscriptions are processed securely via Whop checkout and automatically unlock Pro limits on your Anchor account immediately after payment.",
  },
  {
    q: "Can I switch between monthly and yearly billing?",
    a: "Yes. You can start with Monthly ($15/mo) or Annual ($12/mo, billed $144/yr) and manage or cancel anytime from your Whop membership.",
  },
  {
    q: "What happens if I downgrade back to Free?",
    a: "Your existing files stay safe in your workspace; creating new cloud files past the 5-file cap pauses until you archive old files or re-subscribe.",
  },
];

export default function PricingPage() {
  const { status, configured, user } = useSession();
  const [yearly, setYearly] = useState(true);
  const [busyPlan, setBusyPlan] = useState(false);
  const [error, setError] = useState(null);
  const [openFaq, setOpenFaq] = useState(0);

  const cycle = yearly ? "yearly" : "monthly";
  const proPrice = yearly ? PLANS.pro.priceYearly : PLANS.pro.priceMonthly;
  const isPro = user?.plan === "pro";

  const handleUpgrade = async () => {
    setError(null);
    if (configured && status !== "signed-in") {
      window.location.href = "/login?view=signup";
      return;
    }
    setBusyPlan(true);
    try {
      const res = await fetch("/api/billing/whop/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycle }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.checkoutUrl) {
        throw new Error(data?.error || "Could not start Whop checkout");
      }
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setError(err.message || "Could not start Whop checkout");
      setBusyPlan(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FCFCF9] dark:bg-[#080808] text-[#181818] dark:text-[#FCFCF9] font-sans antialiased selection:bg-[#679EEE]/25">
      <MarketingHeader />

      {/* 1. Pricing Hero */}
      <section className="relative overflow-hidden border-b border-black/[0.08] dark:border-white/[0.08]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 h-[380px] w-[720px] -translate-x-1/2 rounded-full blur-3xl opacity-25"
          style={{
            background:
              "radial-gradient(circle, rgba(103,158,238,0.45) 0%, rgba(16,185,129,0.2) 55%, transparent 75%)",
          }}
        />

        <div className="relative mx-auto max-w-[1200px] px-5 pt-16 pb-14 sm:px-8 sm:pt-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#679EEE]">
              design incredible
            </div>
            <h1 className="mt-3 text-[40px] sm:text-[56px] font-medium leading-[1.05] tracking-[-0.04em] text-[#181818] dark:text-white">
              choose your plan
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm sm:text-base text-[#666666] dark:text-[#909090]">
              Start free in seconds. Upgrade only when you want unlimited files, deeper snapshots, and unlimited AI workflows.
            </p>

            {/* Paper-inspired sliding billing switch */}
            <div className="mt-8 inline-flex items-center gap-3.5 rounded-full border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#121214] px-4 py-2">
              <span
                className={`text-xs font-medium ${!yearly ? "text-[#181818] dark:text-white" : "text-[#909090]"
                  }`}
              >
                Monthly
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={yearly}
                aria-label="Toggle annual billing"
                onClick={() => setYearly((v) => !v)}
                className={`relative flex h-5 w-10 items-center rounded-full p-0.5 transition-colors ${yearly
                  ? "bg-[#679EEE]"
                  : "bg-black/15 dark:bg-white/15"
                  }`}
              >
                <motion.span
                  layout
                  transition={{ type: "spring", stiffness: 500, damping: 32 }}
                  className={`h-4 w-4 rounded-full bg-white shadow-sm ${yearly ? "ml-auto" : "mr-auto"
                    }`}
                />
              </button>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${yearly ? "text-[#181818] dark:text-white" : "text-[#909090]"
                  }`}
              >
                <span>Yearly</span>
                <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#10B981]">
                  -20%
                </span>
              </span>
            </div>
          </motion.div>

          {error && (
            <div
              role="alert"
              className="mx-auto mt-6 max-w-md rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-500"
            >
              {error}
            </div>
          )}
        </div>
      </section>

      {/* 2. Plan Cards */}
      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Free Tier */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
            className="flex flex-col justify-between rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012] p-7"
          >
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-[#666666] dark:text-[#909090]">
                Free
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-medium tracking-tight tabular-nums">
                  $0
                </span>
                <span className="text-xs text-[#666666] dark:text-[#909090]">
                  forever
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                Everything you need to start designing and inviting teammates.
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-[#424242] dark:text-[#C1C1C0]">
                {[
                  "Up to 5 cloud design files",
                  "10 version snapshots per file",
                  "5 AI generations per day",
                  "Unlimited viewers & comments",
                  "Light & Paper Black workspace",
                ].map((feat) => (
                  <li key={feat} className="flex items-center gap-2.5">
                    <Check size={14} className="shrink-0 text-[#10B981]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={status === "signed-in" ? "/dashboard" : "/login?view=signup"}
              className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-black/12 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#181818] text-xs font-medium hover:bg-[#EFEFE4] dark:hover:bg-[#222226] transition-colors"
            >
              <span>{status === "signed-in" ? "Open workspace" : "Start for free"}</span>
              <ArrowRight size={14} />
            </Link>
          </motion.div>

          {/* Pro Tier (Featured Paper Blue Highlight + Real Whop Checkout) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
            className="relative flex flex-col justify-between rounded-2xl border border-[#679EEE]/60 bg-white dark:bg-[#121318] p-7 shadow-[0_16px_50px_rgba(103,158,238,0.12)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-wider text-[#679EEE]">
                  Pro
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#679EEE]/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#2D6FCD] dark:text-[#81ADEC]">
                  <Sparkles size={10} /> popular
                </span>
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <motion.span
                  key={proPrice}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-4xl font-medium tracking-tight tabular-nums text-[#181818] dark:text-white"
                >
                  ${proPrice}
                </motion.span>
                <span className="text-xs text-[#666666] dark:text-[#909090]">
                  / month {yearly ? "· billed annually" : "· billed monthly"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                Unlimited design scale for builders, freelancers, and product designers.
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-[#181818] dark:text-[#FCFCF9]">
                {[
                  "Unlimited cloud design files",
                  "30 version snapshots per file",
                  "Unlimited AI layout generations",
                  "100 MB R2 cloud asset uploads",
                  "Whop instant activation & receipts",
                ].map((feat) => (
                  <li key={feat} className="flex items-center gap-2.5">
                    <Check size={14} className="shrink-0 text-[#679EEE]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            {isPro ? (
              <Link
                href="/settings"
                className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] text-xs font-semibold text-white hover:opacity-90 transition-opacity"
              >
                <Check size={14} />
                <span>Pro active — Manage in Settings</span>
              </Link>
            ) : (
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                disabled={busyPlan}
                onClick={handleUpgrade}
                className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#181818] dark:bg-white text-xs font-semibold text-[#FCFCF9] dark:text-[#080808] hover:opacity-90 disabled:opacity-45 transition-opacity"
              >
                <span>
                  {busyPlan ? "Opening Whop Checkout..." : "Upgrade to Pro via Whop"}
                </span>
                <ArrowRight size={14} />
              </motion.button>
            )}
          </motion.div>

          {/* Organizations Tier */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.18, ease: EASE }}
            className="flex flex-col justify-between rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012] p-7"
          >
            <div>
              <div className="font-mono text-xs uppercase tracking-wider text-[#666666] dark:text-[#909090]">
                Organizations
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-4xl font-medium tracking-tight">
                  Custom
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                Shared design systems, team administration, and priority support.
              </p>

              <ul className="mt-6 space-y-2.5 text-xs text-[#424242] dark:text-[#C1C1C0]">
                {[
                  "Everything in Anchor Pro",
                  "Shared team workspaces & roles",
                  "Centralized Whop seat billing",
                  "Custom security & onboarding",
                  "Dedicated engineering channel",
                ].map((feat) => (
                  <li key={feat} className="flex items-center gap-2.5">
                    <Check size={14} className="shrink-0 text-[#10B981]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/team"
              className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-black/12 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#181818] text-xs font-medium hover:bg-[#EFEFE4] dark:hover:bg-[#222226] transition-colors"
            >
              <span>Explore team workspace</span>
              <ArrowRight size={14} />
            </Link>
          </motion.div>
        </div>

        {/* Paper-style Editorial Collaboration Callout */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease: EASE }}
          className="mt-10 rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-[#EFEFE4] dark:bg-[#101012] p-8 sm:p-10 text-center"
        >
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight text-[#181818] dark:text-white">
            Collaboration is free on Anchor
          </h2>
          <p className="mx-auto mt-2.5 max-w-2xl text-xs sm:text-sm leading-relaxed text-[#5B5B5B] dark:text-[#909090]">
            Invite your team to view, comment, and inspect shared artboards at zero cost. Upgrade to Pro only when you want unlimited files and deep snapshots.
          </p>
        </motion.div>

        {/* Feature Comparison Matrix */}
        <div className="mt-16 overflow-x-auto rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#0D0D0F]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08] text-[#666666] dark:text-[#909090]">
                <th className="px-6 py-4 font-mono uppercase tracking-wider">Capability</th>
                <th className="px-6 py-4 font-semibold text-[#181818] dark:text-white">Free</th>
                <th className="px-6 py-4 font-semibold text-[#679EEE]">Pro</th>
                <th className="px-6 py-4 font-semibold text-[#181818] dark:text-white">Org</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {COMPARISON_ROWS.map((r) => (
                <tr key={r.label}>
                  <td className="px-6 py-3.5 text-[#5B5B5B] dark:text-[#A8A8A8]">{r.label}</td>
                  <td className="px-6 py-3.5 font-mono tabular-nums">{r.free}</td>
                  <td className="px-6 py-3.5 font-mono font-medium text-[#679EEE] tabular-nums">{r.pro}</td>
                  <td className="px-6 py-3.5 font-mono tabular-nums">{r.org}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* FAQ */}
        <div className="mx-auto mt-16 max-w-3xl space-y-2.5">
          <h2 className="mb-6 text-center text-2xl font-medium tracking-tight">
            Pricing FAQ
          </h2>
          {PRICING_FAQS.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div
                key={item.q}
                className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-white dark:bg-[#101012]"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-[#909090] transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-black/[0.06] dark:border-white/[0.06] px-5 py-3.5 text-xs leading-relaxed text-[#666666] dark:text-[#909090]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
