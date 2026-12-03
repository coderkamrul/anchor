import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  d1Query,
  getOrCreateWorkspace,
  getSessionUser,
  isD1Configured,
  isValidEmail,
  normalizeEmail,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["Editor", "Viewer"]);

function deriveNameFromEmail(email) {
  if (!email) return "Designer";
  const part = String(email).split("@")[0] || "";
  const cleaned = part.replace(/[0-9_.-]+/g, " ").trim();
  if (!cleaned) return "Designer";
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatMember(row) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: ALLOWED_ROLES.has(row.role) ? row.role : "Editor",
    status: row.status || "Pending",
    invitedAt: row.invited_at,
  };
}

export async function GET() {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspace = await getOrCreateWorkspace(user.id);
    const rows = await d1Query(
      `SELECT id, email, name, role, status, invited_at
       FROM team_members
       WHERE owner_id = ?
       ORDER BY invited_at DESC`,
      [user.id],
    );

    return NextResponse.json({
      members: rows.map(formatMember),
      inviteToken: workspace.inviteToken,
    });
  } catch (err) {
    console.error("anchor: D1 listTeam failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load team" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await getOrCreateWorkspace(user.id);
    const body = await request.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    const role = ALLOWED_ROLES.has(body?.role) ? body.role : "Editor";

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address" },
        { status: 400 },
      );
    }
    if (email === normalizeEmail(user.email)) {
      return NextResponse.json(
        { error: "You are already the workspace owner" },
        { status: 400 },
      );
    }

    const existing = await d1Query(
      "SELECT id FROM team_members WHERE owner_id = ? AND email = ? LIMIT 1",
      [user.id, email],
    );
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "This member has already been invited" },
        { status: 409 },
      );
    }

    const id = `mem-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
    const name = deriveNameFromEmail(email);
    const invitedAt = new Date().toISOString();

    await d1Query(
      `INSERT INTO team_members (id, owner_id, email, name, role, status, invited_at)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?)`,
      [id, user.id, email, name, role, invitedAt],
    );

    return NextResponse.json({
      member: {
        id,
        email,
        name,
        role,
        status: "Pending",
        invitedAt,
      },
    });
  } catch (err) {
    console.error("anchor: D1 inviteTeamMember failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to invite member" },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await getOrCreateWorkspace(user.id);
    const body = await request.json().catch(() => null);
    const id = String(body?.id ?? "").trim();
    const role = body?.role;

    if (!id || !ALLOWED_ROLES.has(role)) {
      return NextResponse.json(
        { error: "Valid member id and role are required" },
        { status: 400 },
      );
    }

    await d1Query(
      `UPDATE team_members
       SET role = ?
       WHERE id = ? AND owner_id = ?`,
      [role, id, user.id],
    );

    return NextResponse.json({ ok: true, id, role });
  } catch (err) {
    console.error("anchor: D1 updateTeamMember failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update member role" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await getOrCreateWorkspace(user.id);
    const url = new URL(request.url);
    let id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      const body = await request.json().catch(() => null);
      id = String(body?.id ?? "").trim();
    }
    if (!id) {
      return NextResponse.json({ error: "Member id is required" }, { status: 400 });
    }

    await d1Query(
      "DELETE FROM team_members WHERE id = ? AND owner_id = ?",
      [id, user.id],
    );

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("anchor: D1 removeTeamMember failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to remove team member" },
      { status: 500 },
    );
  }
}
