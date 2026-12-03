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
    const code = String(body?.code ?? "").trim();
    const newPassword = String(body?.newPassword ?? "");

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address" },
        { status: 400 },
      );
    }
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit verification code" },
        { status: 400 },
      );
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const user = await d1First(
      "SELECT id, email, name FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (!user) {
      return NextResponse.json(
        { error: "No account found with this email address" },
        { status: 404 },
      );
    }

    const otpResult = await verifyAndConsumeOtp(email, code);
    if (!otpResult.ok) {
      return NextResponse.json(
        { error: otpResult.error },
        { status: otpResult.status },
      );
    }

    const passwordHash = hashPassword(newPassword);
    await d1Query("UPDATE users SET password_hash = ? WHERE id = ?", [
      passwordHash,
      user.id,
    ]);
    await d1Query("DELETE FROM sessions WHERE user_id = ?", [user.id]);

    const { rawToken, expiresAt } = await createSession(user.id);
    const res = NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name || null },
    });
    res.cookies.set({
      ...sessionCookieOptions(expiresAt),
      value: rawToken,
    });
    return res;
  } catch (err) {
    console.error("anchor: password reset failed", err);
    return NextResponse.json(
      { error: err?.message || "Could not reset password" },
      { status: 500 },
    );
  }
}
