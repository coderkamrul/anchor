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
    const nextName = String(body?.name ?? "").trim().slice(0, 80);
    if (!nextName) {
      return NextResponse.json(
        { error: "Display name cannot be empty" },
        { status: 400 },
      );
    }

    await d1Query("UPDATE users SET name = ? WHERE id = ?", [nextName, user.id]);
    return NextResponse.json({ user: { ...user, name: nextName } });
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
