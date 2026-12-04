import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  ensureWorkspaceTables,
  getSessionUser,
  isD1Configured,
  normalizeEmail,
} from "@/lib/cloudflare-server";

export async function GET(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { valid: false, error: "Cloud database is not configured" },
        { status: 503 },
      );
    }

    await ensureWorkspaceTables();
    const { searchParams } = new URL(request.url);
    const memberId = String(searchParams.get("member") ?? "").trim();
    const token = String(searchParams.get("token") ?? "").trim();

    if (!token) {
      return NextResponse.json(
        { valid: false, error: "Missing invitation token" },
        { status: 400 },
      );
    }

    const workspace = await d1First(
      `SELECT w.owner_id, w.name AS workspace_name, w.invite_token,
              u.name AS inviter_name, u.email AS inviter_email
       FROM workspaces w
       LEFT JOIN users u ON u.id = w.owner_id
       WHERE w.invite_token = ?
       LIMIT 1`,
      [token],
    );

    if (!workspace) {
      return NextResponse.json(
        { valid: false, error: "This invitation link is invalid or has expired." },
        { status: 404 },
      );
    }

    let member = null;
    if (memberId) {
      member = await d1First(
        `SELECT id, email, name, role, status, invited_at
         FROM team_members
         WHERE id = ? AND owner_id = ?
         LIMIT 1`,
        [memberId, workspace.owner_id],
      );
    }

    const viewer = await getSessionUser();
    const isOwner = Boolean(viewer && viewer.id === workspace.owner_id);
    const emailMismatch = Boolean(
      viewer &&
        member &&
        normalizeEmail(viewer.email) !== normalizeEmail(member.email),
    );

    return NextResponse.json({
      valid: true,
      workspaceName: workspace.workspace_name || "Anchor Studio",
      inviterName: workspace.inviter_name || workspace.inviter_email || "Workspace owner",
      inviterEmail: workspace.inviter_email || "",
      invitedEmail: member?.email || null,
      role: member?.role || "Editor",
      status: member?.status || null,
      isMemberTargeted: Boolean(member),
      viewerEmail: viewer?.email || null,
      isOwner,
      emailMismatch,
    });
  } catch (err) {
    return NextResponse.json(
      { valid: false, error: err instanceof Error ? err.message : "Failed to inspect invite" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloud database is not configured" },
        { status: 503 },
      );
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in before responding to this invitation." },
        { status: 401 },
      );
    }

    await ensureWorkspaceTables();
    const body = await request.json().catch(() => null);
    const memberId = String(body?.memberId ?? "").trim();
    const token = String(body?.token ?? "").trim();
    const action = body?.action === "decline" ? "decline" : "accept";
    const userEmail = normalizeEmail(user.email);

    let workspace = null;
    if (token) {
      workspace = await d1First(
        `SELECT w.owner_id, w.name AS workspace_name, w.invite_token
         FROM workspaces w
         WHERE w.invite_token = ?
         LIMIT 1`,
        [token],
      );
      if (!workspace) {
        return NextResponse.json(
          { error: "This invitation link is invalid or has expired." },
          { status: 404 },
        );
      }
    } else if (memberId) {
      workspace = await d1First(
        `SELECT tm.owner_id, w.name AS workspace_name, w.invite_token
         FROM team_members tm
         LEFT JOIN workspaces w ON w.owner_id = tm.owner_id
         WHERE tm.id = ? AND LOWER(tm.email) = LOWER(?)
         LIMIT 1`,
        [memberId, userEmail],
      );
      if (!workspace) {
        return NextResponse.json(
          { error: "Invitation not found for your account." },
          { status: 404 },
        );
      }
    } else {
      return NextResponse.json(
        { error: "Missing invitation token or member id." },
        { status: 400 },
      );
    }

    if (workspace.owner_id === user.id) {
      return NextResponse.json(
        { error: "You are already the owner of this workspace." },
        { status: 400 },
      );
    }

    if (action === "decline") {
      if (memberId) {
        await d1Query(
          `DELETE FROM team_members
           WHERE id = ? AND owner_id = ? AND LOWER(email) = LOWER(?) AND status = 'Pending'`,
          [memberId, workspace.owner_id, userEmail],
        );
      } else {
        await d1Query(
          `DELETE FROM team_members
           WHERE owner_id = ? AND LOWER(email) = LOWER(?) AND status = 'Pending'`,
          [workspace.owner_id, userEmail],
        );
      }
      return NextResponse.json({
        ok: true,
        declined: true,
        workspaceName: workspace.workspace_name || "Anchor Studio",
      });
    }

    const fallbackName = String(user.name || userEmail.split("@")[0] || "Teammate").trim();

    if (memberId) {
      const targetRow = await d1First(
        `SELECT id, email, name, role, status
         FROM team_members
         WHERE id = ? AND owner_id = ?
         LIMIT 1`,
        [memberId, workspace.owner_id],
      );

      if (!targetRow) {
        return NextResponse.json(
          { error: "This invitation was cancelled or no longer exists." },
          { status: 404 },
        );
      }

      if (normalizeEmail(targetRow.email) !== userEmail) {
        return NextResponse.json(
          {
            error: `This invitation was sent to ${targetRow.email}. Please sign in with that email address.`,
          },
          { status: 403 },
        );
      }

      await d1Query(
        `UPDATE team_members
         SET status = 'Active',
             name = CASE WHEN TRIM(COALESCE(name, '')) = '' THEN ? ELSE name END
         WHERE id = ? AND owner_id = ?`,
        [fallbackName, targetRow.id, workspace.owner_id],
      );

      return NextResponse.json({
        ok: true,
        workspaceName: workspace.workspace_name || "Anchor Studio",
        role: targetRow.role || "Editor",
      });
    }

    const existingRow = await d1First(
      `SELECT id, role, status
       FROM team_members
       WHERE owner_id = ? AND LOWER(email) = LOWER(?)
       LIMIT 1`,
      [workspace.owner_id, userEmail],
    );

    if (existingRow) {
      await d1Query(
        `UPDATE team_members
         SET status = 'Active',
             name = CASE WHEN TRIM(COALESCE(name, '')) = '' THEN ? ELSE name END
         WHERE id = ? AND owner_id = ?`,
        [fallbackName, existingRow.id, workspace.owner_id],
      );

      return NextResponse.json({
        ok: true,
        workspaceName: workspace.workspace_name || "Anchor Studio",
        role: existingRow.role || "Editor",
      });
    }

    const id = crypto.randomUUID();
    await d1Query(
      `INSERT INTO team_members (id, owner_id, email, name, role, status, invited_at)
       VALUES (?, ?, ?, ?, 'Editor', 'Active', ?)`,
      [id, workspace.owner_id, userEmail, fallbackName, Date.now()],
    );

    return NextResponse.json({
      ok: true,
      workspaceName: workspace.workspace_name || "Anchor Studio",
      role: "Editor",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to accept invitation" },
      { status: 500 },
    );
  }
}
