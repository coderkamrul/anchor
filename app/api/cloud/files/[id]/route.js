import { NextResponse } from "next/server";
import {
  clearFileBlobs,
  commitFileBlobChunks,
  d1First,
  d1Query,
  deleteManyFromR2,
  deletePrefixFromR2,
  getR2MediaFolder,
  getSessionUser,
  isD1Configured,
  isR2Configured,
  prepareD1ColumnPayload,
  r2KeyFromUrl,
  safeR2Segment,
  unpackD1JsonField,
} from "@/lib/cloudflare-server";
import { collectMediaUrlsFromDoc } from "@/lib/doc-assets";
import { docToRow, rowToDoc, rowToMeta } from "@/lib/rows";
import { createScratchpadDoc } from "@/lib/sample-doc";
import {
  ensureShareTokens,
  sanitizeShareForResponse,
} from "@/lib/share-links";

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

async function hydrateFullRow(raw) {
  if (!raw) return null;
  const [doc, versions] = await Promise.all([
    unpackD1JsonField(raw.id, "doc", raw.doc, undefined),
    unpackD1JsonField(raw.id, "versions", raw.versions, []),
  ]);
  return {
    ...raw,
    archived: Boolean(raw.archived),
    share: parseJson(raw.share, undefined),
    doc,
    versions: Array.isArray(versions) ? versions : [],
  };
}

function isPermanentScratchpadRow(row) {
  if (!row) return false;
  return Boolean(
    String(row.id || "").startsWith("file-scratchpad") ||
      row.is_scratchpad === 1 ||
      row.is_scratchpad === true ||
      row.doc?.isScratchpad ||
      String(row.title || "").trim().toLowerCase() === "scratchpad",
  );
}

async function resolveFileAccess(row, user, shareToken = "") {
  if (!row) {
    return { canRead: false, canWrite: false, isOwner: false, role: null };
  }
  const share = ensureShareTokens(row.share);
  const access = share.access;
  const perm = share.permission;
  const rawViewToken =
    typeof row.share?.viewToken === "string" ? row.share.viewToken : share.viewToken;
  const rawEditToken =
    typeof row.share?.editToken === "string" ? row.share.editToken : share.editToken;
  const token = typeof shareToken === "string" ? shareToken.trim() : "";

  const isOwnerSession = Boolean(user && row.owner_id === user.id);
  if (isOwnerSession) {
    // Allow owners opening their own view-only share URL to preview exact view-only mode.
    if (token && rawViewToken && token === rawViewToken) {
      return { canRead: true, canWrite: false, isOwner: false, role: "view" };
    }
    return { canRead: true, canWrite: true, isOwner: true, role: "owner" };
  }

  if (access === "private") {
    return { canRead: false, canWrite: false, isOwner: false, role: null };
  }

  let teamMember = null;
  if (user?.email) {
    teamMember = await d1First(
      "SELECT id, role FROM team_members WHERE owner_id = ? AND LOWER(email) = LOWER(?) AND status = 'Active' LIMIT 1",
      [row.owner_id, user.email],
    );
  }

  if (access === "team" && !teamMember) {
    return { canRead: false, canWrite: false, isOwner: false, role: null };
  }

  // If a share token was supplied, validate it matches one of the active links.
  if (token) {
    const matchesView = Boolean(rawViewToken && token === rawViewToken);
    const matchesEdit = Boolean(rawEditToken && token === rawEditToken);
    if (!matchesView && !matchesEdit) {
      return { canRead: false, canWrite: false, isOwner: false, role: null };
    }
    if (matchesView) {
      return { canRead: true, canWrite: false, isOwner: false, role: "view" };
    }
    // matchesEdit
    const canWrite =
      access === "team"
        ? perm === "edit" && teamMember.role !== "Viewer"
        : Boolean(user && perm === "edit" && teamMember?.role !== "Viewer");
    return {
      canRead: true,
      canWrite,
      isOwner: false,
      role: canWrite ? "edit" : "view",
    };
  }

  if (access === "team") {
    const canWrite = perm === "edit" && teamMember.role !== "Viewer";
    return { canRead: true, canWrite, isOwner: false, role: canWrite ? "edit" : "view" };
  }

  // access === "anyone" without a token: only non-Viewer team members get write access;
  // public visitors must use ?share=<editToken> to edit (prevents stripping ?share=<viewToken>).
  const canWrite = Boolean(
    user && perm === "edit" && teamMember && teamMember.role !== "Viewer",
  );
  return {
    canRead: true,
    canWrite,
    isOwner: false,
    role: canWrite ? "edit" : "view",
  };
}

export async function GET(request, { params }) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json(
        { error: "Cloudflare D1 is not configured" },
        { status: 503 },
      );
    }
    const { id } = await params;
    const shareToken = new URL(request.url).searchParams.get("share") || "";
    const user = await getSessionUser();
    const raw = await d1First("SELECT * FROM files WHERE id = ? LIMIT 1", [id]);
    const row = await hydrateFullRow(raw);

    if (!row) {
      return NextResponse.json({ error: "Not found", code: "NOT_FOUND" }, { status: 404 });
    }

    // Backfill viewToken & editToken on older rows once so both distinct share links work.
    if (!row.share?.viewToken || !row.share?.editToken || row.share.viewToken === row.share.editToken) {
      const normalizedShare = ensureShareTokens(row.share);
      row.share = normalizedShare;
      await d1Query("UPDATE files SET share = ? WHERE id = ?", [
        JSON.stringify(normalizedShare),
        id,
      ]);
    }

    const access = await resolveFileAccess(row, user, shareToken);
    if (!access.canRead) {
      if (!user) {
        return NextResponse.json(
          { error: "Sign in required to access this file", code: "UNAUTHORIZED" },
          { status: 401 },
        );
      }
      return NextResponse.json(
        { error: "You don't have permission to view this file", code: "FORBIDDEN" },
        { status: 403 },
      );
    }

    // One-time upgrade for untouched blank legacy Scratchpads so every account sees the platform card.
    const rawRootCount = row.doc?.pages?.[0]?.rootNodeIds?.length || 0;
    const rawNodeCount = Object.keys(row.doc?.nodes || {}).length;
    if (
      isPermanentScratchpadRow(row) &&
      rawRootCount === 0 &&
      rawNodeCount === 0 &&
      !row.doc?.scratchpadSeeded
    ) {
      const upgraded = createScratchpadDoc(row.id, row.title || "Scratchpad");
      row.doc = upgraded;
      const now = new Date().toISOString();
      const packed = prepareD1ColumnPayload("doc", upgraded);
      if (packed.pendingChunks) {
        await commitFileBlobChunks(id, "doc", packed.pendingChunks);
      }
      await d1Query("UPDATE files SET doc = ?, updated_at = ? WHERE id = ?", [
        packed.columnJson,
        now,
        id,
      ]);
    }

    const baseMeta = rowToMeta(row);
    return NextResponse.json({
      doc: rowToDoc(row),
      meta: {
        ...baseMeta,
        share: sanitizeShareForResponse(row.share, access.isOwner),
        role: access.role,
        canEdit: access.canWrite,
        isOwner: access.isOwner,
      },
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
    const shareToken = new URL(request.url).searchParams.get("share") || "";
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const existingRaw = await d1First(
      `SELECT id, owner_id, title, share, archived, swatch, created_at, updated_at,
              json_extract(doc, '$.isScratchpad') AS is_scratchpad,
              json_extract(doc, '$.__blob') AS doc_is_blob,
              json_extract(versions, '$.__blob') AS versions_is_blob
       FROM files WHERE id = ? LIMIT 1`,
      [id],
    );
    const existing = hydrateRow(existingRaw);

    let access = { canRead: true, canWrite: true, isOwner: true, role: "owner" };
    if (existing) {
      access = await resolveFileAccess(existing, user, shareToken);
      if (!access.canWrite) {
        return NextResponse.json(
          { error: "Read-only access — you cannot edit this file" },
          { status: 403 },
        );
      }
    }

    const now = new Date().toISOString();

    if (body.kind === "versions") {
      if (!existing) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const versions = Array.isArray(body.versions) ? body.versions : [];
      const packed = prepareD1ColumnPayload("versions", versions);
      if (packed.pendingChunks) {
        await commitFileBlobChunks(id, "versions", packed.pendingChunks);
      }
      await d1Query(
        "UPDATE files SET versions = ?, updated_at = ? WHERE id = ?",
        [packed.columnJson, now, id],
      );
      if (!packed.pendingChunks && existing.versions_is_blob) {
        await clearFileBlobs(id, "versions");
      }
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "meta") {
      if (!existing) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      const patch = body.patch ?? {};
      if (
        !access.isOwner &&
        (patch.share !== undefined || patch.archived !== undefined || patch.swatch !== undefined)
      ) {
        return NextResponse.json(
          { error: "Only the file owner can change share or archive settings" },
          { status: 403 },
        );
      }
      if (patch.archived === true && isPermanentScratchpadRow(existing)) {
        return NextResponse.json(
          { error: "Scratchpad is permanent and cannot be archived" },
          { status: 400 },
        );
      }
      const nextThumbnail = typeof patch.thumbnail === "string" ? patch.thumbnail : undefined;
      const nextShare =
        patch.share !== undefined
          ? ensureShareTokens(
              { ...(existing.share || {}), ...patch.share },
              { forceRotate: Boolean(patch.share?.rotateTokens) },
            )
          : ensureShareTokens(existing.share);
      const nextMeta = {
        ...rowToMeta(existing),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.archived !== undefined ? { archived: Boolean(patch.archived) } : {}),
        share: nextShare,
        ...(patch.swatch !== undefined ? { swatch: patch.swatch } : {}),
        ...(nextThumbnail ? { thumbnail: nextThumbnail } : {}),
        role: access.role,
        canEdit: access.canWrite,
        isOwner: access.isOwner,
        updatedAt: now,
      };
      const safeMetaThumbnail =
        nextThumbnail && Buffer.byteLength(nextThumbnail, "utf8") <= 240 * 1024
          ? nextThumbnail
          : undefined;
      if (safeMetaThumbnail) {
        await d1Query(
          `UPDATE files
           SET title = ?, archived = ?, share = ?, swatch = ?, updated_at = ?, doc = json_set(COALESCE(doc, '{}'), '$.thumbnail', ?)
           WHERE id = ?`,
          [
            nextMeta.title,
            nextMeta.archived ? 1 : 0,
            JSON.stringify(nextMeta.share),
            nextMeta.swatch ?? null,
            now,
            safeMetaThumbnail,
            id,
          ],
        );
      } else {
        await d1Query(
          `UPDATE files
           SET title = ?, archived = ?, share = ?, swatch = ?, updated_at = ?
           WHERE id = ?`,
          [
            nextMeta.title,
            nextMeta.archived ? 1 : 0,
            JSON.stringify(nextMeta.share),
            nextMeta.swatch ?? null,
            now,
            id,
          ],
        );
      }
      return NextResponse.json({
        meta: {
          ...nextMeta,
          share: sanitizeShareForResponse(nextMeta.share, access.isOwner),
        },
      });
    }

    // Default: upsert document
    const doc = body.doc ?? body;
    if (!doc || !doc.pages || !doc.nodes) {
      return NextResponse.json({ error: "Invalid document" }, { status: 400 });
    }

    const ownerId = existing ? existing.owner_id : user.id;
    const existingMeta = existing ? rowToMeta(existing) : null;
    const meta = {
      ...(existingMeta || {}),
      share: ensureShareTokens(existingMeta?.share || { access: "team", permission: "edit" }),
    };
    const row = docToRow({ ...doc, id, updatedAt: now }, meta, ownerId);

    const packed = prepareD1ColumnPayload("doc", row.doc);

    if (existing) {
      if (packed.pendingChunks) {
        await commitFileBlobChunks(id, "doc", packed.pendingChunks);
      }
      await d1Query(
        `UPDATE files
         SET title = ?, doc = ?, share = ?, archived = ?, swatch = ?, updated_at = ?
         WHERE id = ?`,
        [
          row.title,
          packed.columnJson,
          JSON.stringify(row.share),
          row.archived ? 1 : 0,
          row.swatch ?? null,
          now,
          id,
        ],
      );
      if (!packed.pendingChunks && existing.doc_is_blob) {
        await clearFileBlobs(id, "doc");
      }
    } else {
      const initialDocJson = packed.pendingChunks
        ? JSON.stringify({
            ...packed.stubMeta,
            __blob: true,
            kind: "doc",
            chunks: 0,
            encoding: "gz-base64",
          })
        : packed.columnJson;
      await d1Query(
        `INSERT INTO files (id, owner_id, title, doc, versions, share, archived, swatch, created_at, updated_at)
         VALUES (?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
        [
          row.id,
          user.id,
          row.title,
          initialDocJson,
          JSON.stringify(row.share),
          row.archived ? 1 : 0,
          row.swatch ?? null,
          now,
          now,
        ],
      );
      if (packed.pendingChunks) {
        try {
          await commitFileBlobChunks(id, "doc", packed.pendingChunks);
          await d1Query("UPDATE files SET doc = ? WHERE id = ?", [
            packed.columnJson,
            id,
          ]);
        } catch (blobErr) {
          await d1Query("DELETE FROM files WHERE id = ? AND owner_id = ?", [
            id,
            user.id,
          ]).catch(() => {});
          throw blobErr;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      meta: {
        ...rowToMeta(row),
        role: access.role,
        canEdit: access.canWrite,
        isOwner: access.isOwner,
      },
    });
  } catch (err) {
    console.error("canvas-tool: D1 saveFile failed", err);
    const msg = err?.message || "Failed to save file";
    const isTooBig = /SQLITE_TOOBIG|too big/i.test(msg);
    return NextResponse.json(
      {
        error: isTooBig
          ? "File exceeds cloud database size limit — remove or compress large embedded images"
          : msg,
        code: isTooBig ? "SQLITE_TOOBIG" : undefined,
      },
      { status: isTooBig ? 413 : 500 },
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
      `SELECT owner_id, title, doc,
              json_extract(doc, '$.isScratchpad') AS is_scratchpad,
              json_extract(doc, '$.__blob') AS doc_is_blob,
              json_extract(versions, '$.__blob') AS versions_is_blob
       FROM files WHERE id = ? LIMIT 1`,
      [id],
    );
    if (!existingRaw) {
      return NextResponse.json({ ok: true, deleted: id });
    }
    if (existingRaw.owner_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (isPermanentScratchpadRow({ ...existingRaw, id })) {
      return NextResponse.json(
        { error: "Scratchpad is permanent and cannot be deleted" },
        { status: 400 },
      );
    }

    // Unpack doc before deleting so R2 media cleanup finds URLs even in
    // compressed or blob-chunked documents.
    let parsedDocForR2 = null;
    if (isR2Configured()) {
      try {
        parsedDocForR2 = await unpackD1JsonField(id, "doc", existingRaw.doc, null);
      } catch (unpackErr) {
        console.warn("canvas-tool: doc unpack for R2 cleanup skipped", unpackErr);
      }
    }

    await d1Query("DELETE FROM files WHERE id = ? AND owner_id = ?", [
      id,
      user.id,
    ]);

    try {
      await clearFileBlobs(id);
    } catch (blobErr) {
      console.warn("canvas-tool: file_blobs cleanup on file delete failed", blobErr);
    }

    if (isR2Configured()) {
      try {
        const ownerSeg = safeR2Segment(user.id, "user");
        const projectSeg = safeR2Segment(id, "default");
        const mediaRoot = getR2MediaFolder();
        await deletePrefixFromR2(`${mediaRoot}/${ownerSeg}/${projectSeg}/`);

        if (parsedDocForR2) {
          const urls = collectMediaUrlsFromDoc(parsedDocForR2);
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
