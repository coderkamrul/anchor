"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import {
  CapabilityMarquee,
  DraftingRulers,
  MarketingFooter,
  MarketingHeader,
  VertexHandles,
} from "@/components/marketing/MarketingChrome";
import { PLANS } from "@/lib/plans";

const FAQS = [
  {
    q: "How does Anchor Free compare to Anchor Pro?",
    a: "Anchor Free gives you up to 5 cloud design files, 10 version checkpoints per file, and 5 AI generations per day. Anchor Pro unlocks unlimited files, 30 checkpoints per file, and unlimited daily AI generations.",
  },
  {
    q: "How is Pro billing handled?",
    a: "Pro subscriptions are processed securely through Whop in either monthly ($15/mo) or annual ($12/mo, billed yearly) intervals. Upgrades take effect immediately on your Anchor workspace.",
  },
  {
    q: "Can I cancel or switch intervals anytime?",
    a: "Yes. You can manage your subscription, update payment details, or cancel before renewal directly from your Settings page or Whop billing portal.",
  },
  {
    q: "Do view-only share links cost extra?",
    a: "No. Sharing published canvas links with clients or reviewers is free across both Free and Pro workspaces.",
  },
];

const COMPARISON_ROWS = [
  { label: "Cloud design files", free: "Up to 5", pro: "Unlimited", org: "Unlimited" },
  { label: "Version checkpoints per file", free: "10 snapshots", pro: "30 snapshots", org: "Unlimited" },
  { label: "AI generations", free: "5 per day", pro: "Unlimited", org: "Unlimited" },
  { label: "PNG, SVG & HTML export", free: "Included", pro: "Included", org: "Included" },
  { label: "Shared public review links", free: "Free", pro: "Free", org: "Free" },
  { label: "Checkout & invoice management", free: "-", pro: "Whop Portal", org: "Custom" },
];

export default function PricingPage() {
  const [interval, setInterval] = useState("yearly");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [openFaq, setOpenFaq] = useState(0);
  const [copiedContact, setCopiedContact] = useState(false);

  const proPrice = interval === "yearly" ? PLANS.pro.priceYearly : PLANS.pro.priceMonthly;

  const handleUpgrade = async () => {
    setCheckoutError("");
    setCheckoutLoading(true);
    try {
      const res = await fetch("/api/billing/whop/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval }),
      });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent("/pricing")}`;
        return;
      }
      const data = await res.json();
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Unable to start checkout.");
      }
      window.location.href = data.url;
    } catch (err) {
      setCheckoutError(err?.message || "Unable to start checkout right now.");
      setCheckoutLoading(false);
    }
  };

  const copySalesEmail = async () => {
    try {
      await navigator.clipboard.writeText("hello@anchor.uiory.com");
      setCopiedContact(true);
      setTimeout(() => setCopiedContact(false), 1800);
    } catch {
      window.location.href = "mailto:hello@anchor.uiory.com?subject=Anchor%20Org%20Plan";
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#FCFCF9] text-[#010101] dark:bg-[#000000] dark:text-[#EFEFE4]">
      <MarketingHeader />

      <main className="relative w-full overflow-hidden">
        <DraftingRulers />

        {/* Subtle 10px blueprint subgrid starting below plan cards, matching Paper /pricing */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 z-[1] hidden lg:block bg-[#A7C5F2]/25 dark:bg-[#141414]"
          style={{ top: "680px", bottom: "0px" }}
        >
          <div className="absolute inset-0 paper-grid-10 opacity-85" />
        </div>

        <div className="relative z-10 pt-[61px] pb-24 lg:pb-36">
          <div className="mx-auto w-full max-w-[1080px] min-[1360px]:max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0">
            {/* Top spacer block matching Paper architectural rhythm */}
            <div className="hidden md:block h-20 lg:h-28 border-x border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]" />

            {/* 2-Column Editorial Hero Box */}
            <div className="grid grid-cols-1 lg:grid-cols-2 border-t md:border-t-0 border-x border-b border-[#D7D7D6] dark:border-[#222222]">
              <div className="relative flex flex-col justify-between p-8 sm:p-12 lg:p-14 lg:min-h-[320px] border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles />
                <h1 className="text-[36px] sm:text-[44px] lg:text-[56px] font-light leading-[1.02] tracking-[-0.025em] text-[#010101] dark:text-[#EFEFE4]">
                  choose your plan
                  <br />
                  <span className="text-[#909090]">design incredible</span>
                </h1>
              </div>

              <div className="relative flex flex-col justify-start gap-4 p-8 sm:p-12 lg:p-14 lg:min-h-[320px] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles topLeft={false} bottomLeft={false} />
                <h2 className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                  Collaboration is free on Anchor
                </h2>
                <p className="max-w-[480px] text-[16px] leading-[28px] text-[#010101]/75 dark:text-[#EFEFE4]/75">
                  Anchor is built for open sharing: on the free plan, you can create
                  artboards and share review links with your team at no cost.{" "}
                  <strong className="font-medium text-[#010101] dark:text-[#EFEFE4]">
                    Viewer links are always free.
                  </strong>
                </p>
                <p className="max-w-[480px] text-[16px] leading-[28px] text-[#010101]/75 dark:text-[#EFEFE4]/75">
                  Upgrade to Pro only when you need unlimited files, 30 file snapshots,
                  and unlimited daily AI generations.
                </p>
              </div>
            </div>

            {/* 3-Column Sharp Pricing Grid */}
            <div
              id="pro"
              className="grid grid-cols-1 lg:grid-cols-3 border-x border-b border-[#D7D7D6] dark:border-[#222222]"
            >
              {/* FREE */}
              <div className="relative flex flex-col justify-between gap-10 p-8 sm:p-12 lg:p-12 lg:min-h-[520px] border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles topLeft={false} topRight={false} />
                <div className="flex flex-col gap-6">
                  <div>
                    <div className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                      Free
                    </div>
                    <div className="mt-1 text-[16px] font-mono tabular-nums text-[#010101]/75 dark:text-[#EFEFE4]/75">
                      $0
                    </div>
                  </div>
                  <p className="text-[15px] text-[#909090]">design, share, ship</p>
                  <ul className="flex flex-col gap-3 text-[15px] text-[#010101]/80 dark:text-[#EFEFE4]/80">
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Up to {PLANS.free.maxFiles} cloud design files</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>{PLANS.free.versionCap} version checkpoints per file</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>{PLANS.free.aiPerDay} AI generations per day</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>SVG, PNG &amp; HTML/CSS export</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Unlimited viewer share links</span>
                    </li>
                  </ul>
                </div>

                <div>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center rounded-[4px] bg-[#EAEAE7] px-4 py-2 text-[14px] font-medium text-[#010101] transition-[background-color,transform] duration-150 hover:bg-[#D7D7D6] active:scale-[0.97] dark:bg-[#181818] dark:text-[#EFEFE4] dark:hover:bg-[#222222]"
                  >
                    get started
                  </Link>
                </div>
              </div>

              {/* PRO */}
              <div className="relative flex flex-col justify-between gap-10 p-8 sm:p-12 lg:p-12 lg:min-h-[520px] border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles topLeft={false} topRight={false} />
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                        Pro
                      </span>
                      {/* Clean Paper-style interval switch */}
                      <div
                        role="group"
                        aria-label="Billing interval"
                        className="inline-flex shrink-0 rounded-[4px] border border-[#D7D7D6] dark:border-[#242424] bg-[#F5F5F2] dark:bg-[#141414] p-0.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => setInterval("monthly")}
                          className={`rounded-[3px] px-2 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                            interval === "monthly"
                              ? "bg-[#FCFCF9] text-[#010101] dark:bg-[#242424] dark:text-[#EFEFE4]"
                              : "text-[#909090]"
                          }`}
                        >
                          monthly
                        </button>
                        <button
                          type="button"
                          onClick={() => setInterval("yearly")}
                          className={`rounded-[3px] px-2 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                            interval === "yearly"
                              ? "bg-[#FCFCF9] text-[#010101] dark:bg-[#242424] dark:text-[#EFEFE4]"
                              : "text-[#909090]"
                          }`}
                        >
                          yearly (-20%)
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline gap-2 whitespace-nowrap">
                      <span className="text-[16px] font-mono tabular-nums text-[#010101] dark:text-[#EFEFE4]">
                        ${proPrice}/mo
                      </span>
                      <span className="text-[13px] text-[#909090]">
                        {interval === "yearly" ? "billed yearly" : "billed monthly"}
                      </span>
                    </div>
                  </div>

                  <p className="text-[15px] text-[#909090]">for full design production</p>

                  <ul className="flex flex-col gap-3 text-[15px] text-[#010101]/85 dark:text-[#EFEFE4]/85">
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#2D6FCD] dark:text-[#81ADEC]" />
                      <span>Unlimited design files &amp; artboards</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#2D6FCD] dark:text-[#81ADEC]" />
                      <span>{PLANS.pro.versionCap} version checkpoints per file</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#2D6FCD] dark:text-[#81ADEC]" />
                      <span>Unlimited AI layout &amp; token generations</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#2D6FCD] dark:text-[#81ADEC]" />
                      <span>Priority cloud asset storage (R2)</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#2D6FCD] dark:text-[#81ADEC]" />
                      <span>Manage invoices &amp; billing via Whop</span>
                    </li>
                  </ul>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleUpgrade}
                    disabled={checkoutLoading}
                    className="inline-flex w-fit items-center justify-center gap-2 rounded-[4px] bg-[#010101] px-4 py-2 text-[14px] font-medium text-[#FCFCF9] transition-[background-color,transform] duration-150 hover:bg-[#181818] active:scale-[0.97] disabled:opacity-60 dark:bg-[#EFEFE4] dark:text-[#181818] dark:hover:bg-[#FCFCF9] cursor-pointer"
                  >
                    {checkoutLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{checkoutLoading ? "Opening checkout" : "get Anchor Pro"}</span>
                  </button>
                  {checkoutError && (
                    <p className="text-[13px] text-[#DC2626] dark:text-[#F87171]">
                      {checkoutError}
                    </p>
                  )}
                </div>
              </div>

              {/* ORG */}
              <div className="relative flex flex-col justify-between gap-10 p-8 sm:p-12 lg:p-12 lg:min-h-[520px] bg-[#FCFCF9] dark:bg-[#000000]">
                <VertexHandles topLeft={false} topRight={false} bottomLeft={false} />
                <div className="flex flex-col gap-6">
                  <div>
                    <div className="text-[16px] font-medium text-[#010101] dark:text-[#EFEFE4]">
                      Org
                    </div>
                    <div className="mt-1 text-[16px] text-[#010101]/75 dark:text-[#EFEFE4]/75">
                      Custom
                    </div>
                  </div>
                  <p className="text-[15px] text-[#909090]">tailored workspaces</p>
                  <ul className="flex flex-col gap-3 text-[15px] text-[#010101]/80 dark:text-[#EFEFE4]/80">
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Everything in Anchor Pro</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Custom workspace limits &amp; audit logs</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Dedicated team onboarding</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="h-4 w-4 mt-1 shrink-0 stroke-[1.5] text-[#010101]/70 dark:text-[#EFEFE4]/70" />
                      <span>Direct engineering support channel</span>
                    </li>
                  </ul>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={copySalesEmail}
                    className="inline-flex items-center justify-center rounded-[4px] bg-[#EAEAE7] px-4 py-2 text-[14px] font-medium text-[#010101] transition-[background-color,transform] duration-150 hover:bg-[#D7D7D6] active:scale-[0.97] dark:bg-[#181818] dark:text-[#EFEFE4] dark:hover:bg-[#222222] cursor-pointer"
                  >
                    {copiedContact ? "copied hello@anchor.uiory.com" : "contact us"}
                  </button>
                </div>
              </div>
            </div>

            {/* Marquee strip inside architectural frame */}
            <div className="border-x border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <CapabilityMarquee />
            </div>

            {/* Clean Architectural Comparison Table */}
            <div className="relative border-x border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]">
              <VertexHandles topLeft={false} topRight={false} />
              <div className="px-6 py-8 sm:px-10 border-b border-[#D7D7D6] dark:border-[#222222]">
                <h2 className="text-[20px] font-normal tracking-[-0.015em] text-[#010101] dark:text-[#EFEFE4]">
                  Plan comparison
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-[#D7D7D6] dark:border-[#222222] text-[#909090]">
                      <th className="py-4 px-6 sm:px-10 font-medium">Feature</th>
                      <th className="py-4 px-6 font-medium">Free</th>
                      <th className="py-4 px-6 font-medium text-[#2D6FCD] dark:text-[#81ADEC]">
                        Pro
                      </th>
                      <th className="py-4 px-6 font-medium">Org</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D7D7D6] dark:divide-[#222222]">
                    {COMPARISON_ROWS.map((row) => (
                      <tr key={row.label}>
                        <td className="py-4 px-6 sm:px-10 text-[#010101]/85 dark:text-[#EFEFE4]/85">
                          {row.label}
                        </td>
                        <td className="py-4 px-6 font-mono text-[13px] tabular-nums text-[#5B5B5B] dark:text-[#909090]">
                          {row.free}
                        </td>
                        <td className="py-4 px-6 font-mono text-[13px] tabular-nums text-[#010101] dark:text-[#EFEFE4]">
                          {row.pro}
                        </td>
                        <td className="py-4 px-6 font-mono text-[13px] tabular-nums text-[#5B5B5B] dark:text-[#909090]">
                          {row.org}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* FAQ Grid Box */}
            <div
              id="faq"
              className="relative grid grid-cols-1 lg:grid-cols-2 border-x border-b border-[#D7D7D6] dark:border-[#222222] bg-[#FCFCF9] dark:bg-[#000000]"
            >
              <VertexHandles topLeft={false} topRight={false} />
              <div className="p-8 sm:p-12 border-b lg:border-b-0 lg:border-r border-[#D7D7D6] dark:border-[#222222]">
                <span className="text-[14px] text-[#909090]">Support</span>
                <h2 className="mt-2 text-[28px] font-light tracking-[-0.02em] text-[#010101] dark:text-[#EFEFE4]">
                  Frequently asked questions
                </h2>
                <p className="mt-3 text-[15px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                  Clear details about quotas, Whop checkout, and workspace access.
                </p>
              </div>

              <div className="divide-y divide-[#D7D7D6] dark:divide-[#222222]">
                {FAQS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q} className="px-8 py-6">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-4 text-left text-[15px] font-medium text-[#010101] dark:text-[#EFEFE4] cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 stroke-[1.5] text-[#909090] transition-transform duration-150 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-3 text-[14px] leading-[24px] text-[#5B5B5B] dark:text-[#909090]">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
