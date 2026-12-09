import { NextResponse } from "next/server";
import {
  d1Query,
  getSessionUser,
  isD1Configured,
  SESSION_COOKIE_NAME,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Authentication service is not configured" },
        { status: 503 },
      );
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const hasName = Object.prototype.hasOwnProperty.call(body || {}, "name");
    const hasAvatar = Object.prototype.hasOwnProperty.call(body || {}, "avatarUrl");

    let nextName = user.name;
    if (hasName) {
      const trimmedName = String(body?.name ?? "").trim().slice(0, 80);
      if (!trimmedName) {
        return NextResponse.json(
          { error: "Display name cannot be empty" },
          { status: 400 },
        );
      }
      nextName = trimmedName;
    }

    let nextAvatarUrl = user.avatarUrl ?? null;
    if (hasAvatar) {
      const rawAvatar = body?.avatarUrl == null ? "" : String(body.avatarUrl).trim();
      if (!rawAvatar) {
        nextAvatarUrl = null;
      } else if (
        rawAvatar.startsWith("https://") ||
        rawAvatar.startsWith("http://") ||
        rawAvatar.startsWith("/") ||
        rawAvatar.startsWith("data:image/")
      ) {
        if (rawAvatar.length > 600_000) {
          return NextResponse.json(
            { error: "Profile image is too large" },
            { status: 400 },
          );
        }
        nextAvatarUrl = rawAvatar;
      } else {
        return NextResponse.json(
          { error: "Invalid profile image URL" },
          { status: 400 },
        );
      }
    }

    if (!hasName && !hasAvatar) {
      return NextResponse.json(
        { error: "No profile fields provided" },
        { status: 400 },
      );
    }

    try {
      await d1Query("ALTER TABLE users ADD COLUMN avatar_url TEXT", []);
    } catch {}

    await d1Query("UPDATE users SET name = ?, avatar_url = ? WHERE id = ?", [
      nextName,
      nextAvatarUrl,
      user.id,
    ]);
    return NextResponse.json({
      user: { ...user, name: nextName, avatarUrl: nextAvatarUrl },
    });
  } catch (err) {
    console.error("anchor: account update failed", err);
    return NextResponse.json(
      { error: err?.message || "Could not update profile" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Authentication service is not configured" },
        { status: 503 },
      );
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (String(body?.confirm ?? "").trim() !== "DELETE") {
      return NextResponse.json(
        { error: 'Please type "DELETE" to confirm permanent account deletion' },
        { status: 400 },
      );
    }

    await d1Query("DELETE FROM otp_codes WHERE email = ?", [user.email]);
    await d1Query("DELETE FROM team_members WHERE owner_id = ?", [user.id]).catch(
      () => {},
    );
    await d1Query("DELETE FROM workspaces WHERE owner_id = ?", [user.id]).catch(
      () => {},
    );
    await d1Query("DELETE FROM files WHERE owner_id = ?", [user.id]);
    await d1Query("DELETE FROM sessions WHERE user_id = ?", [user.id]);
    await d1Query("DELETE FROM users WHERE id = ?", [user.id]);

    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  } catch (err) {
    console.error("anchor: account deletion failed", err);
    return NextResponse.json(
      { error: err?.message || "Could not delete account" },
      { status: 500 },
    );
  }
}
