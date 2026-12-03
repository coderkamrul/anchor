import { NextResponse } from "next/server";
import {
  createSession,
  d1First,
  isD1Configured,
  isValidEmail,
  normalizeEmail,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 backend is not configured" },
        { status: 503 },
      );
    }

    const body = await request.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    const password = String(body?.password ?? "");

    if (!isValidEmail(email) || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 },
      );
    }

    const user = await d1First(
      "SELECT id, email, name, password_hash FROM users WHERE email = ? LIMIT 1",
      [email],
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 },
      );
    }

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
    console.error("canvas-tool: login failed", err);
    return NextResponse.json(
      { error: err?.message || "Authentication failed" },
      { status: 500 },
    );
  }
}
