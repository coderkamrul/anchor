import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  deleteManyFromR2,
  deletePrefixFromR2,
  getR2MediaFolder,
  getSessionUser,
  isD1Configured,
  isR2Configured,
  r2KeyFromUrl,
  safeR2Segment,
} from "@/lib/cloudflare-server";
import { collectMediaUrlsFromDoc } from "@/lib/doc-assets";
import { docToRow, rowToDoc, rowToMeta } from "@/lib/rows";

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

function canReadRow(row, user) {
  if (!row) return false;
  if (user && row.owner_id === user.id) return true;
  return row.share?.access === "anyone";
}

export async function GET(_request, { params }) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const { id } = await params;
    const user = await getSessionUser();
    const raw = await d1First("SELECT * FROM files WHERE id = ? LIMIT 1", [id]);
    const row = hydrateRow(raw);

    if (!canReadRow(row, user)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({
      doc: rowToDoc(row),
      meta: rowToMeta(row),
      versions: Array.isArray(row.versions) ? row.versions : [],
    });
  } catch (err) {
    console.error("canvas-tool: D1 loadFile failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to load file" },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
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

    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const existingRaw = await d1First(
      "SELECT id, owner_id, title, share, archived, swatch, created_at, updated_at FROM files WHERE id = ? LIMIT 1",
      [id],
    );
    const existing = hydrateRow(existingRaw);

    if (existing && existing.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const now = new Date().toISOString();

    if (body.kind === "versions") {
      if (!existing) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const versions = Array.isArray(body.versions) ? body.versions : [];
      await d1Query(
        "UPDATE files SET versions = ?, updated_at = ? WHERE id = ? AND owner_id = ?",
        [JSON.stringify(versions), now, id, user.id],
      );
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "meta") {
      if (!existing) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const patch = body.patch ?? {};
      const nextThumbnail = typeof patch.thumbnail === "string" ? patch.thumbnail : undefined;
      const nextMeta = {
        ...rowToMeta(existing),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.archived !== undefined ? { archived: Boolean(patch.archived) } : {}),
        ...(patch.share !== undefined ? { share: patch.share } : {}),
        ...(patch.swatch !== undefined ? { swatch: patch.swatch } : {}),
        ...(nextThumbnail ? { thumbnail: nextThumbnail } : {}),
        updatedAt: now,
      };
      if (nextThumbnail) {
        await d1Query(
          `UPDATE files
           SET title = ?, archived = ?, share = ?, swatch = ?, updated_at = ?, doc = json_set(COALESCE(doc, '{}'), '$.thumbnail', ?)
           WHERE id = ? AND owner_id = ?`,
          [
            nextMeta.title,
            nextMeta.archived ? 1 : 0,
            JSON.stringify(nextMeta.share),
            nextMeta.swatch ?? null,
            now,
            nextThumbnail,
            id,
            user.id,
          ],
        );
      } else {
        await d1Query(
          `UPDATE files
           SET title = ?, archived = ?, share = ?, swatch = ?, updated_at = ?
           WHERE id = ? AND owner_id = ?`,
          [
            nextMeta.title,
            nextMeta.archived ? 1 : 0,
            JSON.stringify(nextMeta.share),
            nextMeta.swatch ?? null,
            now,
            id,
            user.id,
          ],
        );
      }
      return NextResponse.json({ meta: nextMeta });
    }

    // Default: upsert document
    const doc = body.doc ?? body;
    if (!doc || !doc.pages || !doc.nodes) {
      return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    }

    const meta = existing ? rowToMeta(existing) : null;
    const row = docToRow({ ...doc, id, updatedAt: now }, meta, user.id);

    if (existing) {
      await d1Query(
        `UPDATE files
         SET title = ?, doc = ?, share = ?, archived = ?, swatch = ?, updated_at = ?
         WHERE id = ? AND owner_id = ?`,
        [
          row.title,
          JSON.stringify(row.doc),
          JSON.stringify(row.share),
          row.archived ? 1 : 0,
          row.swatch ?? null,
          now,
          id,
          user.id,
        ],
      );
    } else {
      await d1Query(
        `INSERT INTO files (id, owner_id, title, doc, versions, share, archived, swatch, created_at, updated_at)
         VALUES (?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
        [
          row.id,
          user.id,
          row.title,
          JSON.stringify(row.doc),
          JSON.stringify(row.share),
          row.archived ? 1 : 0,
          row.swatch ?? null,
          now,
          now,
        ],
      );
    }

    return NextResponse.json({ ok: true, meta: rowToMeta(row) });
  } catch (err) {
    console.error("canvas-tool: D1 saveFile failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to save file" },
      { status: 500 },
    );
  }
}

export async function DELETE(_request, { params }) {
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

    const { id } = await params;
    const existingRaw = await d1First(
      "SELECT owner_id, doc FROM files WHERE id = ? LIMIT 1",
      [id],
    );
    if (!existingRaw) {
      return NextResponse.json({ ok: true, deleted: id });
    }
    if (existingRaw.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await d1Query("DELETE FROM files WHERE id = ? AND owner_id = ?", [
      id,
      user.id,
    ]);

    if (isR2Configured()) {
      try {
        const ownerSeg = safeR2Segment(user.id, "user");
        const projectSeg = safeR2Segment(id, "default");
        const mediaRoot = getR2MediaFolder();
        await deletePrefixFromR2(`${mediaRoot}/${ownerSeg}/${projectSeg}/`);

        const parsedDoc = parseJson(existingRaw.doc, null);
        if (parsedDoc) {
          const urls = collectMediaUrlsFromDoc(parsedDoc);
          const legacyKeys = urls
            .map((u) => r2KeyFromUrl(u))
            .filter(
              (k) =>
                k &&
                (k.startsWith(`assets/${ownerSeg}/`) ||
                  k.startsWith(`${mediaRoot}/${ownerSeg}/`)),
            );
          if (legacyKeys.length > 0) {
            await deleteManyFromR2(legacyKeys);
          }
        }
      } catch (r2Err) {
        console.error("canvas-tool: R2 cleanup on file delete failed", r2Err);
      }
    }

    return NextResponse.json({ ok: true, deleted: id });
  } catch (err) {
    console.error("canvas-tool: D1 deleteFile failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to delete file" },
      { status: 500 },
    );
  }
}
