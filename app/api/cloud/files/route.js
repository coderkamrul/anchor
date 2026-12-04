import { NextResponse } from "next/server";
import {
  d1Query,
  getSessionUser,
  isD1Configured,
} from "@/lib/cloudflare-server";
import { docToRow, rowToMeta } from "@/lib/rows";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseJson(val, fallback) {
  if (typeof val !== "string") return val ?? fallback;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function hydrateRow(raw) {
  if (!raw) return null;
  return {
    ...raw,
    archived: Boolean(raw.archived),
    share: parseJson(raw.share, undefined),
    doc: parseJson(raw.doc, undefined),
    versions: parseJson(raw.versions, []),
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

    const rows = await d1Query(
      `SELECT id, title, share, archived, swatch, updated_at,
              json_extract(doc, '$.thumbnail') AS thumbnail,
              json_extract(doc, '$.thumbnailVersion') AS thumbnail_version
       FROM files
       WHERE owner_id = ?
       ORDER BY updated_at DESC`,
      [user.id],
    );

    const files = rows.map((r) => rowToMeta(hydrateRow(r))).filter(Boolean);
    return NextResponse.json({ files });
  } catch (err) {
    console.error("canvas-tool: D1 listFiles failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to list files" },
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

    const body = await request.json().catch(() => null);

    if (body?.action === "seed" && Array.isArray(body?.docs)) {
      const existing = await d1Query(
        "SELECT id FROM files WHERE owner_id = ? LIMIT 1",
        [user.id],
      );
      if (existing.length > 0) {
        return NextResponse.json({ seeded: 0 });
      }
      const now = new Date().toISOString();
      let seeded = 0;
      for (const item of body.docs) {
        if (!item?.doc?.id) continue;
        const row = docToRow(
          item.doc,
          {
            share: item.share,
            archived: Boolean(item.archived),
            swatch: item.swatch,
            versions: [],
          },
          user.id,
        );
        await d1Query(
          `INSERT OR IGNORE INTO files (id, owner_id, title, doc, versions, share, archived, swatch, created_at, updated_at)
           VALUES (?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
          [
            row.id,
            row.owner_id,
            row.title,
            JSON.stringify(row.doc),
            JSON.stringify(row.share),
            row.archived ? 1 : 0,
            row.swatch ?? null,
            now,
            row.updated_at,
          ],
        );
        seeded++;
      }
      return NextResponse.json({ seeded });
    }

    const doc = body?.doc;
    if (!doc || !doc.id) {
      return NextResponse.json(
        { error: "Missing document or doc.id" },
        { status: 400 },
      );
    }

    const row = docToRow(
      doc,
      {
        share: body?.share,
        archived: body?.archived,
        swatch: body?.swatch,
        versions: Array.isArray(body?.versions) ? body.versions : [],
      },
      user.id,
    );
    const now = new Date().toISOString();

    await d1Query(
      `INSERT INTO files (id, owner_id, title, doc, versions, share, archived, swatch, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        row.id,
        row.owner_id,
        row.title,
        JSON.stringify(row.doc),
        JSON.stringify(row.versions ?? []),
        JSON.stringify(row.share),
        row.archived ? 1 : 0,
        row.swatch ?? null,
        now,
        row.updated_at,
      ],
    );

    return NextResponse.json({ meta: rowToMeta(row) });
  } catch (err) {
    console.error("canvas-tool: D1 createFile failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to create file" },
      { status: 500 },
    );
  }
}
