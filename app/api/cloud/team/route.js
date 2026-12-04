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

async function sendMemberInviteEmail({ request, memberId, to, role, user, workspace }) {
  const { sendTeamInviteEmail, isEmailConfigured } = await import("@/lib/cloudflare-server");
  const proto = request?.headers?.get("x-forwarded-proto");
  const forwardedHost = request?.headers?.get("x-forwarded-host");
  let origin = "";
  if (forwardedHost) {
    origin = `${proto || "https"}://${forwardedHost}`;
  } else {
    try {
      if (request?.url) origin = new URL(request.url).origin;
    } catch {}
  }
  if (!origin) {
    const headerOrigin = request?.headers?.get("origin");
    if (headerOrigin) origin = headerOrigin;
  }
  if (!origin) {
    const host = request?.headers?.get("host");
    if (host) {
      origin = `${host.includes("localhost") || host.startsWith("127.") ? "http" : "https"}://${host}`;
    } else {
      origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    }
  }

  const acceptUrl = `${origin}/invite?member=${encodeURIComponent(memberId)}&token=${encodeURIComponent(workspace.inviteToken)}`;
  let emailSent = false;
  let emailError = null;

  if (isEmailConfigured()) {
    try {
      await sendTeamInviteEmail({
        to,
        inviterName: user.name || user.email,
        inviterEmail: user.email,
        workspaceName: workspace.name || "Anchor Studio",
        role,
        acceptUrl,
      });
      emailSent = true;
    } catch (mailErr) {
      emailError = mailErr instanceof Error ? mailErr.message : "Failed to send invite email";
    }
  } else {
    emailError = "Email sending is not configured on this environment.";
  }

  return { acceptUrl, emailSent, emailError };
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

    const pendingInviteRows = user.email
      ? await d1Query(
          `SELECT tm.id, tm.owner_id, tm.email, tm.role, tm.status, tm.invited_at,
                  w.name AS workspace_name, w.invite_token,
                  u.email AS owner_email, u.name AS owner_name
           FROM team_members tm
           LEFT JOIN workspaces w ON w.owner_id = tm.owner_id
           LEFT JOIN users u ON u.id = tm.owner_id
           WHERE LOWER(tm.email) = LOWER(?) AND tm.status = 'Pending'
           ORDER BY tm.invited_at DESC`,
          [user.email],
        )
      : [];

    const joinedTeamRows = user.email
      ? await d1Query(
          `SELECT tm.id, tm.owner_id, tm.role, tm.status, tm.invited_at,
                  w.name AS workspace_name,
                  u.email AS owner_email, u.name AS owner_name
           FROM team_members tm
           LEFT JOIN workspaces w ON w.owner_id = tm.owner_id
           LEFT JOIN users u ON u.id = tm.owner_id
           WHERE LOWER(tm.email) = LOWER(?) AND tm.status = 'Active'
           ORDER BY tm.invited_at DESC`,
          [user.email],
        )
      : [];

    return NextResponse.json({
      members: rows.map(formatMember),
      inviteToken: workspace.inviteToken,
      workspaceName: workspace.name,
      pendingInvites: pendingInviteRows.map((row) => ({
        id: row.id,
        ownerId: row.owner_id,
        workspaceName: row.workspace_name || "Anchor Studio",
        inviterName: row.owner_name || row.owner_email || "Workspace owner",
        inviterEmail: row.owner_email || "",
        role: row.role || "Editor",
        status: row.status || "Pending",
        inviteToken: row.invite_token || "",
        invitedAt: Number(row.invited_at) || Date.now(),
      })),
      joinedTeams: joinedTeamRows.map((row) => ({
        id: row.id,
        ownerId: row.owner_id,
        workspaceName: row.workspace_name || "Anchor Studio",
        ownerName: row.owner_name || row.owner_email || "Workspace owner",
        ownerEmail: row.owner_email || "",
        role: row.role || "Editor",
        status: row.status || "Active",
        joinedAt: Number(row.invited_at) || Date.now(),
      })),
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

    const workspace = await getOrCreateWorkspace(user.id);
    await d1Query(
      `INSERT INTO team_members (id, owner_id, email, name, role, status, invited_at)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?)`,
      [id, user.id, email, name, role, invitedAt],
    );

    const { acceptUrl, emailSent, emailError } = await sendMemberInviteEmail({
      request,
      memberId: id,
      to: email,
      role,
      user,
      workspace,
    });

    return NextResponse.json({
      member: {
        id,
        email,
        name,
        role,
        status: "Pending",
        invitedAt,
      },
      inviteUrl: acceptUrl,
      emailSent,
      emailError,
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

    const workspace = await getOrCreateWorkspace(user.id);
    const body = await request.json().catch(() => null);
    const id = String(body?.id ?? "").trim();
    const action = body?.action;

    if (action === "resend") {
      if (!id) {
        return NextResponse.json({ error: "Member id is required" }, { status: 400 });
      }
      const existingRows = await d1Query(
        `SELECT id, email, name, role, status
         FROM team_members
         WHERE id = ? AND owner_id = ?
         LIMIT 1`,
        [id, user.id],
      );
      const member = existingRows[0];
      if (!member) {
        return NextResponse.json({ error: "Team member not found" }, { status: 404 });
      }
      if (member.status === "Active") {
        return NextResponse.json({ error: "This member has already accepted the invitation." }, { status: 400 });
      }
      const { acceptUrl, emailSent, emailError } = await sendMemberInviteEmail({
        request,
        memberId: member.id,
        to: member.email,
        role: member.role || "Editor",
        user,
        workspace,
      });
      return NextResponse.json({
        ok: true,
        id: member.id,
        inviteUrl: acceptUrl,
        emailSent,
        emailError,
      });
    }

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
