"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Cloud,
  History,
  Infinity as InfinityIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { PLANS, planOf } from "@/lib/plans";
import { useSession } from "@/lib/auth";

const PRO_PERKS = [
  {
    title: "Unlimited design files",
    desc: "Remove the 5-file cap across every workspace.",
    Icon: InfinityIcon,
  },
  {
    title: "30 version snapshots",
    desc: "Deep milestone history with instant restore per file.",
    Icon: History,
  },
  {
    title: "Unlimited AI layouts",
    desc: "Generate & iterate components without daily limits.",
    Icon: Sparkles,
  },
  {
    title: "Cloud R2 media & sync",
    desc: "Fast asset CDN uploads synced across sessions.",
    Icon: Cloud,
  },
  {
    title: "Multiplayer collaboration",
    desc: "Invite editors and review comments with live cursors.",
    Icon: Users,
  },
  {
    title: "Priority support",
    desc: "Direct assistance for your studio & workflows.",
    Icon: ShieldCheck,
  },
];

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export default function UpgradeDialog({ planId, onPlanChange, onClose }) {
  const { status, configured, whopConfigured, user } = useSession();
  const effectivePlanId = user?.plan === "pro" ? "pro" : planId;
  const plan = planOf(effectivePlanId);
  const isPro = plan.id === "pro";

  const [cycle, setCycle] = useState("yearly"); // "monthly" | "yearly"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmingDowngrade, setConfirmingDowngrade] = useState(false);

  const pro = PLANS.pro;
  const monthlyEquivalent = cycle === "yearly" ? pro.priceYearly : pro.priceMonthly;
  const annualTotal = pro.priceYearly * 12;
  const regularAnnualTotal = pro.priceMonthly * 12;

  const isSignedIn = !configured || status === "signed-in";

  const startWhopCheckout = async () => {
    setError(null);
    if (!isSignedIn) {
      setError("Please sign in first so your Whop subscription links to your account.");
      return;
    }
    setBusy(true);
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
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => !busy && onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upgrade to Anchor Pro"
        data-plans="dialog"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[820px] max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#171717] dark:text-[#EDEDED] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close plans dialog"
          className={`absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-[#737373] dark:text-[#85858B] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
        >
          <X size={16} strokeWidth={1.6} />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Pane: Pricing, Billing Toggle, Whop Checkout CTA (Cap + Bolt Screenrove inspiration) */}
          <div className="md:col-span-5 flex flex-col justify-between p-6 sm:p-7">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-2.5 py-1 text-[11px] font-medium text-[#525252] dark:text-[#A1A1A6]">
                <Layers size={12} className="text-[#0D99FF]" />
                <span>Anchor Pro</span>
              </div>

              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#171717] dark:text-[#EDEDED]">
                {isPro ? "Your Pro plan is active" : "Upgrade to Pro"}
              </h2>
              <p className="mt-1 text-xs text-[#737373] dark:text-[#85858B]">
                {isPro
                  ? "Full creative limits unlocked across this workspace."
                  : "Unlock unlimited files, deeper snapshots, and unlimited AI."}
              </p>

              {/* Billing Cycle Toggle */}
              {!isPro && (
                <div className="mt-5">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#19191B] p-1">
                    {[
                      { id: "monthly", label: "Monthly" },
                      { id: "yearly", label: "Yearly" },
                    ].map(({ id, label }) => {
                      const active = cycle === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setCycle(id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${TRANSITION_CLS} ${active
                            ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-2xs"
                            : "text-[#737373] dark:text-[#85858B] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                            }`}
                        >
                          <span>{label}</span>
                          {id === "yearly" && (
                            <span className="rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] dark:text-[#34D399]">
                              Save 20%
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Price Readout */}
                  <div className="mt-5 flex items-baseline gap-2">
                    <span className="text-4xl font-semibold tracking-tight tabular-nums">
                      ${monthlyEquivalent}
                    </span>
                    <span className="text-xs text-[#737373] dark:text-[#85858B]">
                      / month
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums">
                    {cycle === "yearly" ? (
                      <>
                        Billed annually (${annualTotal}/yr{" "}
                        <span className="line-through text-[#737373]">
                          ${regularAnnualTotal}
                        </span>
                        )
                      </>
                    ) : (
                      "Billed monthly · cancel anytime"
                    )}
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#DC2626]/25 bg-[#DC2626]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#DC2626] dark:border-[#E5484D]/30 dark:bg-[#E5484D]/10 dark:text-[#F87171]"
                >
                  {error}
                </div>
              )}

              {!isPro && !whopConfigured && !error && (
                <p className="mt-4 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#737373] dark:text-[#85858B]">
                  Hosted billing activates once Whop credentials (
                  <code className="font-mono">WHOP_API_KEY</code>) are added to{" "}
                  <code className="font-mono">.env.local</code>.
                </p>
              )}
            </div>

            {/* Bottom CTA */}
            <div className="mt-6 space-y-2.5">
              {isPro ? (
                confirmingDowngrade ? (
                  <div className="space-y-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-3.5 text-xs">
                    <p className="text-[#525252] dark:text-[#A1A1A6]">
                      Downgrade to Free? Version snapshots cap at 10 per file and 5 active files.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onPlanChange?.("free");
                          onClose?.();
                        }}
                        className="h-8 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3 font-medium text-[#DC2626] hover:bg-[#DC2626]/10"
                      >
                        Confirm downgrade
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDowngrade(false)}
                        className="h-8 px-2 text-[#737373] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                      >
                        Keep Pro
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDowngrade(true)}
                    className={`h-10 w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-[13px] font-medium hover:bg-[#F4F4F5] dark:hover:bg-[#19191B] ${TRANSITION_CLS}`}
                  >
                    Manage or downgrade plan
                  </button>
                )
              ) : isSignedIn ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={startWhopCheckout}
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0D99FF] text-[13px] font-semibold text-white hover:bg-[#007BE5] active:scale-[0.98] disabled:opacity-45 shadow-sm ${TRANSITION_CLS}`}
                >
                  <span>
                    {busy ? "Opening Whop Checkout..." : "Continue to Whop Checkout"}
                  </span>
                  <ArrowRight size={15} strokeWidth={1.7} />
                </button>
              ) : (
                <Link
                  href="/login"
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#171717] dark:bg-[#EDEDED] text-[13px] font-semibold text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS}`}
                >
                  <span>Sign in to upgrade</span>
                  <ArrowRight size={15} strokeWidth={1.7} />
                </Link>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#737373] dark:text-[#85858B]">
                <span>Secured checkout via Whop</span>
                <button
                  type="button"
                  onClick={onClose}
                  className="hover:text-[#171717] dark:hover:text-[#EDEDED]"
                >
                  Maybe later
                </button>
              </div>
            </div>
          </div>

          {/* Right Pane: Icon-led 2-column Pro Feature Grid (Cap Screenrove inspiration) */}
          <div className="md:col-span-7 border-t md:border-t-0 md:border-l border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-6 sm:p-7">
            <div className="flex items-center justify-between pr-8">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#85858B]">
                Included with Pro
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#047857] dark:text-[#34D399]">
                <Check size={12} strokeWidth={2.2} />
                Everything in Free
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PRO_PERKS.map(({ title, desc, Icon }) => (
                <div
                  key={title}
                  className="flex items-start gap-3 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] p-3.5"
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0D99FF]/10 text-[#0D99FF]">
                    <Icon size={14} strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                      {title}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#737373] dark:text-[#85858B]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Concise Free vs Pro Comparison Bar */}
            <div className="mt-4 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">
                Free tier: 5 files · 10 versions · 5 AI/day
              </span>
              <span className="font-medium text-[#0070C9] dark:text-[#38A8FF]">
                Pro: Unlimited · 30 versions
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
