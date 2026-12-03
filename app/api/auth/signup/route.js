import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  createSession,
  d1First,
  d1Query,
  hashPassword,
  isD1Configured,
  isValidEmail,
  normalizeEmail,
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
    const email = normalizeEmail(body?.email);
    const password = String(body?.password ?? "");
    const code = String(body?.code ?? "").trim();
    const firstName = String(body?.firstName ?? "").trim();
    const lastName = String(body?.lastName ?? "").trim();
    const combinedName =
      String(body?.name ?? "").trim() ||
      [firstName, lastName].filter(Boolean).join(" ").trim() ||
      null;

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 },
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit email verification code" },
        { status: 400 },
      );
    }

    const existing = await d1First(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists" },
        { status: 409 },
      );
    }

    const otpResult = await verifyAndConsumeOtp(email, code);
    if (!otpResult.ok) {
      return NextResponse.json(
        { error: otpResult.error },
        { status: otpResult.status },
      );
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(password);
    const now = new Date().toISOString();

    await d1Query(
      "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
      [userId, email, combinedName, passwordHash, now],
    );

    const { rawToken, expiresAt } = await createSession(userId);
    const res = NextResponse.json({
      user: { id: userId, email, name: combinedName },
    });
    res.cookies.set({
      ...sessionCookieOptions(expiresAt),
      value: rawToken,
    });
    return res;
  } catch (err) {
    console.error("canvas-tool: signup failed", err);
    return NextResponse.json(
      { error: err?.message || "Sign up failed" },
      { status: 500 },
    );
  }
}
