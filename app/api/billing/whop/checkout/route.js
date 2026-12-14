import { NextResponse } from "next/server";
import {
  getPublicOrigin,
  getSessionUser,
  isD1Configured,
  isWhopConfigured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const rawCycle = body?.cycle ?? body?.interval;
    const cycle = rawCycle === "monthly" ? "monthly" : "yearly";
    const origin = getPublicOrigin(request);

    if (!isWhopConfigured()) {
      return NextResponse.json(
        {
          error:
            "Whop checkout is not configured yet. Add WHOP_API_KEY, WHOP_COMPANY_ID, and WHOP_PRO_MONTHLY_PLAN_ID / WHOP_PRO_YEARLY_PLAN_ID (or WHOP_CHECKOUT_URL) to .env.local.",
        },
        { status: 503 },
      );
    }

    const user = isD1Configured() ? await getSessionUser() : null;
    if (isD1Configured() && !user) {
      return NextResponse.json(
        { error: "Please sign in first before upgrading your workspace." },
        { status: 401 },
      );
    }

    // Optional direct checkout URL fallback
    if (!process.env.WHOP_API_KEY && process.env.WHOP_CHECKOUT_URL) {
      const checkoutUrl = new URL(process.env.WHOP_CHECKOUT_URL);
      if (user?.email) checkoutUrl.searchParams.set("email", user.email);
      return NextResponse.json({ checkoutUrl: checkoutUrl.toString() });
    }

    const planId =
      cycle === "monthly"
        ? process.env.WHOP_PRO_MONTHLY_PLAN_ID ||
          process.env.WHOP_PRO_YEARLY_PLAN_ID
        : process.env.WHOP_PRO_YEARLY_PLAN_ID ||
          process.env.WHOP_PRO_MONTHLY_PLAN_ID;

    if (!planId || !process.env.WHOP_COMPANY_ID || !process.env.WHOP_API_KEY) {
      return NextResponse.json(
        {
          error:
            "Missing Whop plan or company configuration (WHOP_COMPANY_ID / WHOP_PRO_*_PLAN_ID).",
        },
        { status: 503 },
      );
    }

    const whopRes = await fetch(
      "https://api.whop.com/api/v1/checkout_configurations",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHOP_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_id: process.env.WHOP_COMPANY_ID,
          variant_id: planId,
          redirect_url: `${origin}/dashboard?billing=success`,
          metadata: {
            user_id: user?.id || "",
            email: user?.email || "",
            cycle,
          },
        }),
        cache: "no-store",
      },
    );

    const whopData = await whopRes.json().catch(() => null);
    if (!whopRes.ok) {
      const msg =
        whopData?.error?.message ||
        whopData?.message ||
        `Whop API HTTP ${whopRes.status}`;
      return NextResponse.json({ error: msg }, { status: 502 });
    }

    const checkoutUrl =
      whopData?.purchase_url ||
      whopData?.url ||
      (whopData?.id ? `https://whop.com/checkout/${whopData.id}` : null);

    if (!checkoutUrl) {
      return NextResponse.json(
        { error: "Whop did not return a checkout URL" },
        { status: 502 },
      );
    }

    return NextResponse.json({ checkoutUrl });
  } catch (err) {
    console.error("anchor: whop checkout failed", err);
    return NextResponse.json(
      { error: err?.message || "Could not create Whop checkout session" },
      { status: 500 },
    );
  }
}
