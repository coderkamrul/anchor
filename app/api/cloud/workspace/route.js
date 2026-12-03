import { NextResponse } from "next/server";
import {
  d1Query,
  getOrCreateWorkspace,
  getSessionUser,
  isD1Configured,
  newInviteToken,
  recordWorkspaceAiUsage,
} from "@/lib/cloudflare-server";
import { PLANS, aiGenerationsLeftForCount } from "@/lib/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const left = aiGenerationsLeftForCount(user.plan, workspace.aiUsage.count);
    return NextResponse.json({
      workspace: {
        ...workspace,
        plan: user.plan,
        aiLeft: Number.isFinite(left) ? left : null,
      },
    });
  } catch (err) {
    console.error("anchor: D1 getWorkspace failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load workspace" },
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

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    if (body.action === "recordAiUsage") {
      const current = await getOrCreateWorkspace(user.id);
      const limit = PLANS[user.plan]?.aiPerDay ?? PLANS.free.aiPerDay;
      if (Number.isFinite(limit) && current.aiUsage.count >= limit) {
        return NextResponse.json(
          {
            error: "Daily free AI generation limit reached",
            aiUsage: current.aiUsage,
            aiLeft: 0,
            plan: user.plan,
          },
          { status: 429 },
        );
      }
      const aiUsage = await recordWorkspaceAiUsage(user.id);
      const left = aiGenerationsLeftForCount(user.plan, aiUsage.count);
      return NextResponse.json({
        ok: true,
        aiUsage,
        aiLeft: Number.isFinite(left) ? left : null,
        plan: user.plan,
      });
    }

    const current = await getOrCreateWorkspace(user.id);
    let nextName = current.name;
    let nextToken = current.inviteToken;
    let changed = false;

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const trimmed = String(body.name ?? "").trim();
      if (!trimmed || trimmed.length > 64) {
        return NextResponse.json(
          { error: "Workspace name must be between 1 and 64 characters" },
          { status: 400 },
        );
      }
      nextName = trimmed;
      changed = true;
    }

    if (body.regenerateInvite === true) {
      nextToken = newInviteToken();
      changed = true;
    }

    if (!changed) {
      return NextResponse.json(
        { error: "No valid workspace fields provided" },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    await d1Query(
      `UPDATE workspaces
       SET name = ?, invite_token = ?, updated_at = ?
       WHERE owner_id = ?`,
      [nextName, nextToken, now, user.id],
    );

    const left = aiGenerationsLeftForCount(user.plan, current.aiUsage.count);
    return NextResponse.json({
      workspace: {
        name: nextName,
        inviteToken: nextToken,
        aiUsage: current.aiUsage,
        updatedAt: now,
        plan: user.plan,
        aiLeft: Number.isFinite(left) ? left : null,
      },
    });
  } catch (err) {
    console.error("anchor: D1 updateWorkspace failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to update workspace" },
      { status: 500 },
    );
  }
}
