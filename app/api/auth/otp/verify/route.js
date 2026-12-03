import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createSession,
  d1First,
  d1Query,
  isD1Configured,
  sessionCookieOptions,
  verifyAndConsumeOtp,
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

    const body = await request.json().catch(() => null);
    const otpResult = await verifyAndConsumeOtp(body?.email, body?.code);
    if (!otpResult.ok) {
      return NextResponse.json(
        { error: otpResult.error },
        { status: otpResult.status },
      );
    }

    const { email } = otpResult;

    let user = await d1First(
      "SELECT id, email, name FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (!user) {
      const userId = crypto.randomUUID();
      await d1Query(
        "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, NULL, NULL, ?)",
        [userId, email, new Date().toISOString()],
      );
      user = { id: userId, email, name: null };
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    const res = NextResponse.json({ user });
    res.cookies.set({
      ...sessionCookieOptions(expiresAt),
      value: rawToken,
    });
    return res;
  } catch (err) {
    console.error("canvas-tool: OTP verify failed", err);
    return NextResponse.json(
      { error: err?.message || "Verification failed" },
      { status: 500 },
    );
  }
}
