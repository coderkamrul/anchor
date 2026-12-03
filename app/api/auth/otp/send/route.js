import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  generateOtpCode,
  hashOtp,
  isD1Configured,
  isEmailConfigured,
  isValidEmail,
  normalizeEmail,
  otpExpiryMs,
  sendOtpEmail,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Authentication service is not configured" },
        { status: 503 },
      );
    }
    if (!isEmailConfigured()) {
      return NextResponse.json(
        {
          error: "Email verification delivery is not configured yet.",
        },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    const purpose =
      body?.purpose === "signup"
        ? "signup"
        : body?.purpose === "reset"
          ? "reset"
          : "login";
    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 },
      );
    }

    if (purpose === "signup") {
      const existing = await d1First(
        "SELECT id FROM users WHERE email = ? LIMIT 1",
        [email],
      );
      if (existing) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in instead." },
          { status: 409 },
        );
      }
    }

    if (purpose === "reset") {
      const existing = await d1First(
        "SELECT id FROM users WHERE email = ? LIMIT 1",
        [email],
      );
      if (!existing) {
        return NextResponse.json(
          { error: "No account found with this email address." },
          { status: 404 },
        );
      }
    }

    const code = generateOtpCode();
    const codeHash = hashOtp(email, code);
    const now = Date.now();
    const expiresAt = otpExpiryMs();
    const otpId = crypto.randomUUID();

    await d1Query("DELETE FROM otp_codes WHERE email = ?", [email]);
    await d1Query(
      "INSERT INTO otp_codes (id, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, 0, ?)",
      [otpId, email, codeHash, expiresAt, now],
    );

    await sendOtpEmail({ to: email, code, purpose });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("canvas-tool: OTP send failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to send verification code" },
      { status: 500 },
    );
  }
}
