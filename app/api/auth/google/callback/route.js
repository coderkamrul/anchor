import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createSession,
  d1First,
  d1Query,
  getPublicOrigin,
  isD1Configured,
  isGoogleConfigured,
  normalizeEmail,
  sessionCookieOptions,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const url = new URL(request.url);
  const origin = getPublicOrigin(request);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const cookieVal = cookieStore.get("ct_oauth_state")?.value || "";
  const [expectedState, mode = "login"] = cookieVal.split(":");

  const failRedirect = (message) => {
    const res = NextResponse.redirect(
      new URL(
        `/login?view=${mode === "signup" ? "signup" : "login"}&error=${encodeURIComponent(message)}`,
        origin,
      ),
    );
    res.cookies.delete("ct_oauth_state");
    return res;
  };

  if (oauthError) {
    return failRedirect("Google sign-in was cancelled or denied.");
  }

  if (!isD1Configured() || !isGoogleConfigured()) {
    return failRedirect("Google sign-in is not configured on this server.");
  }

  if (!code || !stateParam || !expectedState || stateParam !== expectedState) {
    return failRedirect("Invalid Google authentication state. Please try again.");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });

    const tokenData = await tokenRes.json().catch(() => null);
    if (!tokenRes.ok || !tokenData?.access_token) {
      return failRedirect("Could not complete Google token exchange.");
    }

    const profileRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        cache: "no-store",
      },
    );
    const profile = await profileRes.json().catch(() => null);
    if (!profileRes.ok || !profile?.email || profile.email_verified !== true) {
      return failRedirect("Google account did not return a verified email address.");
    }

    const email = normalizeEmail(profile.email);
    const fullName = String(profile.name || "").trim() || null;
    const avatarUrl = typeof profile.picture === "string" && profile.picture.trim() ? profile.picture.trim() : null;

    try {
      await d1Query("ALTER TABLE users ADD COLUMN avatar_url TEXT");
    } catch {
      // Column already exists
    }

    let user = await d1First(
      "SELECT id, email, name, avatar_url FROM users WHERE email = ? LIMIT 1",
      [email],
    );
    if (!user) {
      const userId = crypto.randomUUID();
      await d1Query(
        "INSERT INTO users (id, email, name, avatar_url, password_hash, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
        [userId, email, fullName, avatarUrl, new Date().toISOString()],
      );
      user = { id: userId, email, name: fullName, avatar_url: avatarUrl };
    } else {
      const nextName = user.name || fullName;
      const nextAvatar = avatarUrl || user.avatar_url || null;
      if (nextName !== user.name || nextAvatar !== user.avatar_url) {
        await d1Query("UPDATE users SET name = ?, avatar_url = ? WHERE id = ?", [
          nextName,
          nextAvatar,
          user.id,
        ]);
        user = { ...user, name: nextName, avatar_url: nextAvatar };
      }
    }

    const { rawToken, expiresAt } = await createSession(user.id);
    const res = NextResponse.redirect(new URL("/dashboard", origin));
    res.cookies.delete("ct_oauth_state");
    res.cookies.set({
      ...sessionCookieOptions(expiresAt),
      value: rawToken,
    });
    return res;
  } catch (err) {
    console.error("anchor: google callback failed", err);
    return failRedirect("Google sign-in failed. Please try again.");
  }
}
