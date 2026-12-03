import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  getPublicOrigin,
  isD1Configured,
  isGoogleConfigured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const url = new URL(request.url);
  const origin = getPublicOrigin(request);
  const mode = url.searchParams.get("mode") === "signup" ? "signup" : "login";

  if (!isD1Configured()) {
    return NextResponse.redirect(
      new URL(
        `/login?view=${mode}&error=${encodeURIComponent("Cloud authentication is unavailable right now.")}`,
        origin,
      ),
    );
  }

  if (!isGoogleConfigured()) {
    return NextResponse.redirect(
      new URL(
        `/login?view=${mode}&error=${encodeURIComponent("Google sign-in is not enabled yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.")}`,
        origin,
      ),
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${origin}/api/auth/google/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl);
  res.cookies.set({
    name: "ct_oauth_state",
    value: `${state}:${mode}`,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
  });
  return res;
}
