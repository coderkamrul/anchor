import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  d1Query,
  isD1Configured,
  normalizeEmail,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifyWhopSignature({ payload, id, timestamp, signatureHeader, secret }) {
  if (!id || !timestamp || !signatureHeader || !secret) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  // Reject webhooks older/newer than 5 minutes
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) return false;

  const signedContent = `${id}.${timestamp}.${payload}`;
  const expectedBase64 = crypto
    .createHmac("sha256", secret)
    .update(signedContent)
    .digest("base64");
  const expectedBuf = Buffer.from(expectedBase64);

  const parts = String(signatureHeader).split(" ").filter(Boolean);
  return parts.some((entry) => {
    const [version, sig] = entry.split(",");
    if (version !== "v1" || !sig) return false;
    const sigBuf = Buffer.from(sig);
    return (
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf)
    );
  });
}

export async function POST(request) {
  try {
    const secret = process.env.WHOP_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: "WHOP_WEBHOOK_SECRET is not configured" },
        { status: 503 },
      );
    }
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Database is not configured" },
        { status: 503 },
      );
    }

    const rawBody = await request.text();
    const webhookId = request.headers.get("webhook-id");
    const webhookTimestamp = request.headers.get("webhook-timestamp");
    const webhookSignature = request.headers.get("webhook-signature");

    const valid = verifyWhopSignature({
      payload: rawBody,
      id: webhookId,
      timestamp: webhookTimestamp,
      signatureHeader: webhookSignature,
      secret,
    });

    if (!valid) {
      return NextResponse.json(
        { error: "Invalid Whop webhook signature" },
        { status: 400 },
      );
    }

    const event = JSON.parse(rawBody);
    const eventType = String(event?.type || event?.action || "");
    const data = event?.data || {};
    const metadata = data?.metadata || {};

    const userId = String(metadata?.user_id || "").trim();
    const email = normalizeEmail(
      metadata?.email || data?.user?.email || data?.email,
    );
    const membershipId = String(
      data?.membership_id || data?.membership?.id || data?.id || "",
    ).trim();

    const activateEvents = new Set([
      "payment.succeeded",
      "membership.activated",
      "membership.went_valid",
    ]);
    const deactivateEvents = new Set([
      "membership.deactivated",
      "membership.went_invalid",
      "membership.cancelled",
      "refund.created",
    ]);

    let nextPlan = null;
    if (activateEvents.has(eventType)) nextPlan = "pro";
    if (deactivateEvents.has(eventType)) nextPlan = "free";

    if (nextPlan) {
      if (userId) {
        await d1Query(
          "UPDATE users SET plan = ?, whop_membership_id = ? WHERE id = ?",
          [nextPlan, nextPlan === "pro" ? membershipId || null : null, userId],
        );
      } else if (email) {
        await d1Query(
          "UPDATE users SET plan = ?, whop_membership_id = ? WHERE email = ?",
          [nextPlan, nextPlan === "pro" ? membershipId || null : null, email],
        );
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("anchor: whop webhook failed", err);
    return NextResponse.json(
      { error: err?.message || "Webhook error" },
      { status: 400 },
    );
  }
}
