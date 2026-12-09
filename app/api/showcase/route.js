import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  decodeShowcasePayload,
  encodeShowcasePayload,
  ensureShowcaseTables,
  getSessionUser,
  isD1Configured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function displayAuthorName(row) {
  if (row?.author_name && String(row.author_name).trim()) {
    return String(row.author_name).trim();
  }
  if (row?.author_email) {
    return String(row.author_email).split("@")[0] || "Creator";
  }
  return "Creator";
}

function mapShowcaseRow(row) {
  return {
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
    author: {
      id: row.user_id,
      name: displayAuthorName(row),
      avatarUrl: row.author_avatar_url || null,
    },
  };
}

export async function GET(req) {
  if (!isD1Configured()) {
    return NextResponse.json({ items: [], creators: [] });
  }
  try {
    await ensureShowcaseTables();
    const url = new URL(req.url);
    const userId = (url.searchParams.get("userId") || "").trim();
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();

    const params = [];
    const where = [];
    if (userId) {
      where.push("sc.user_id = ?");
      params.push(userId);
    }
    if (q) {
      where.push("(LOWER(sc.name) LIKE ? OR LOWER(COALESCE(u.name, u.email)) LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const rows = await d1Query(
      `SELECT sc.id, sc.user_id, sc.file_id, sc.node_id, sc.name,
              sc.thumbnail_url, sc.payload, sc.width, sc.height, sc.created_at, sc.updated_at,
              u.name AS author_name, u.email AS author_email, u.avatar_url AS author_avatar_url
       FROM showcase_components sc
       JOIN users u ON u.id = sc.user_id
       ${whereSql}
       ORDER BY sc.updated_at DESC
       LIMIT 200`,
      params,
    );

    // Only expose creators who have at least 1 published showcase component
    const creatorRows = await d1Query(
      `SELECT u.id, u.name, u.email, u.avatar_url, COUNT(sc.id) AS component_count
       FROM users u
       JOIN showcase_components sc ON sc.user_id = u.id
       GROUP BY u.id
       HAVING COUNT(sc.id) >= 1
       ORDER BY MAX(sc.updated_at) DESC
       LIMIT 100`,
    );

    return NextResponse.json({
      items: (rows || []).map(mapShowcaseRow),
      creators: (creatorRows || []).map((c) => ({
        id: c.id,
        name:
          (c.name && String(c.name).trim()) ||
          (c.email ? String(c.email).split("@")[0] : "Creator"),
        avatarUrl: c.avatar_url || null,
        componentCount: Number(c.component_count) || 0,
      })),
    });
  } catch (err) {
    console.error("GET /api/showcase failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load showcase" },
      { status: 500 },
    );
  }
}

export async function POST(req) {
  if (!isD1Configured()) {
    return NextResponse.json(
      { error: "Cloudflare D1 is not configured" },
      { status: 503 },
    );
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to publish to Showcase" }, { status: 401 });
  }
  try {
    await ensureShowcaseTables();
    const body = await req.json().catch(() => null);
    if (!body || !body.nodeId || !body.payload) {
      return NextResponse.json(
        { error: "Missing nodeId or component payload" },
        { status: 400 },
      );
    }

    const fileId = body.fileId ? String(body.fileId) : "local";
    const nodeId = String(body.nodeId);
    const name = String(body.name || "Untitled Component").trim().slice(0, 120) || "Untitled Component";
    const thumbnailUrl =
      typeof body.thumbnailUrl === "string" && body.thumbnailUrl.trim()
        ? body.thumbnailUrl.trim()
        : null;
    const width = Math.max(1, Math.round(Number(body.width) || 400));
    const height = Math.max(1, Math.round(Number(body.height) || 300));
    const encodedPayload = encodeShowcasePayload(body.payload);
    const now = new Date().toISOString();

    const existing = await d1First(
      `SELECT id, created_at
       FROM showcase_components
       WHERE user_id = ? AND file_id = ? AND node_id = ?
       LIMIT 1`,
      [user.id, fileId, nodeId],
    );

    const id = existing?.id || `sc_${crypto.randomUUID()}`;
    const createdAt = existing?.created_at || now;

    if (existing) {
      await d1Query(
        `UPDATE showcase_components
         SET name = ?, thumbnail_url = ?, payload = ?, width = ?, height = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
        [name, thumbnailUrl, encodedPayload, width, height, now, id, user.id],
      );
    } else {
      await d1Query(
        `INSERT INTO showcase_components
         (id, user_id, file_id, node_id, name, thumbnail_url, payload, width, height, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          user.id,
          fileId,
          nodeId,
          name,
          thumbnailUrl,
          encodedPayload,
          width,
          height,
          createdAt,
          now,
        ],
      );
    }

    return NextResponse.json(
      {
        item: {
          id,
          userId: user.id,
          fileId,
          nodeId,
          name,
          thumbnailUrl,
          width,
          height,
          createdAt,
          updatedAt: now,
          author: {
            id: user.id,
            name: user.name || (user.email ? user.email.split("@")[0] : "Creator"),
            avatarUrl: user.avatarUrl || null,
          },
        },
      },
      { status: existing ? 200 : 201 },
    );
  } catch (err) {
    console.error("POST /api/showcase failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to publish showcase component" },
      { status: 500 },
    );
  }
}

export async function DELETE(req) {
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
  try {
    await ensureShowcaseTables();
    const url = new URL(req.url);
    const id = (url.searchParams.get("id") || "").trim();
    const fileId = (url.searchParams.get("fileId") || "").trim();
    const nodeId = (url.searchParams.get("nodeId") || "").trim();

    if (id) {
      await d1Query(
        "DELETE FROM showcase_components WHERE id = ? AND user_id = ?",
        [id, user.id],
      );
    } else if (nodeId) {
      await d1Query(
        "DELETE FROM showcase_components WHERE user_id = ? AND file_id = ? AND node_id = ?",
        [user.id, fileId || "local", nodeId],
      );
    } else {
      return NextResponse.json({ error: "Missing id or nodeId" }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/showcase failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to remove showcase component" },
      { status: 500 },
    );
  }
}
