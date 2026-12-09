import { NextResponse } from "next/server";
import {
  d1First,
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
    const { id } = await params;
    const row = await d1First(
      `SELECT sc.id, sc.user_id, sc.file_id, sc.node_id, sc.name,
              sc.thumbnail_url, sc.payload, sc.width, sc.height, sc.created_at, sc.updated_at,
              u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url
       FROM showcase_components sc
       JOIN users u ON u.id = sc.user_id
       WHERE sc.id = ?
       LIMIT 1`,
      [id],
    );
    if (!row) {
      return NextResponse.json({ error: "Component not found" }, { status: 404 });
    }
    return NextResponse.json({
      item: {
        id: row.id,
        userId: row.user_id,
        fileId: row.file_id || null,
        nodeId: row.node_id,
        name: row.name || "Component",
        thumbnailUrl: row.thumbnail_url || null,
        payload: decodeShowcasePayload(row.payload),
        width: Number(row.width) || 400,
        height: Number(row.height) || 300,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        author: {
          id: row.user_id,
          name:
            (row.author_name && String(row.author_name).trim()) ||
            (row.author_email ? String(row.author_email).split("@")[0] : "Creator"),
          avatarUrl: row.author_avatar_url || null,
        },
      },
    });
  } catch (err) {
    console.error("GET /api/showcase/[id] failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load component" },
      { status: 500 },
    );
  }
}
