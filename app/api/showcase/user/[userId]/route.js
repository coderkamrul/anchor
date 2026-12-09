import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  decodeShowcasePayload,
  ensureShowcaseTables,
  isD1Configured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  if (!isD1Configured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }
  try {
    await ensureShowcaseTables();
    const { userId } = await params;

    const userRow = await d1First(
      "SELECT id, name, email, avatar_url FROM users WHERE id = ? LIMIT 1",
      [userId],
    );
    if (!userRow) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const rows = await d1Query(
      `SELECT id, user_id, file_id, node_id, name, thumbnail_url, payload, width, height, created_at, updated_at
       FROM showcase_components
       WHERE user_id = ?
       ORDER BY updated_at DESC
       LIMIT 200`,
      [userId],
    );

    // Privacy rule: if a user has not published any component/frame, they have NO public profile
    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const author = {
      id: userRow.id,
      name:
        (userRow.name && String(userRow.name).trim()) ||
        (userRow.email ? String(userRow.email).split("@")[0] : "Creator"),
      avatarUrl: userRow.avatar_url || null,
      componentCount: rows.length,
    };

    return NextResponse.json({
      profile: author,
      items: rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        fileId: row.file_id || null,
        nodeId: row.node_id,
        name: row.name || "Component",
        thumbnailUrl: row.thumbnail_url || null,
        payload: row.payload ? decodeShowcasePayload(row.payload) : null,
        width: Number(row.width) || 400,
        height: Number(row.height) || 300,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author,
      })),
    });
  } catch (err) {
    console.error("GET /api/showcase/user/[userId] failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load profile" },
      { status: 500 },
    );
  }
}
