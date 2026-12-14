import { NextResponse } from "next/server";
import {
  deleteManyFromR2,
  getR2MediaFolder,
  getSessionUser,
  isD1Configured,
  isR2Configured,
  listR2Prefix,
  r2KeyFromUrl,
  readFromR2,
  safeR2Segment,
  uploadToR2,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
  ["image/avif", "avif"],
  ["image/svg+xml", "svg"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
  ["video/ogg", "ogg"],
  ["video/quicktime", "mov"],
  ["video/x-m4v", "m4v"],
]);

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function safeId(raw) {
  const s = String(raw ?? "").trim();
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(s)) return s;
  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function resolveOwnerPrefix() {
  if (!isD1Configured()) return { ownerPrefix: "local", unauthorized: false };
  const user = await getSessionUser();
  if (!user) return { ownerPrefix: null, unauthorized: true };
  return { ownerPrefix: safeR2Segment(user.id, "user"), unauthorized: false };
}

function isOwnedR2Key(key, ownerPrefix) {
  if (typeof key !== "string" || !key || key.includes("..")) return false;
  const clean = key.replace(/^\/+/, "");
  const mediaRoot = getR2MediaFolder();
  return (
    clean.startsWith(`${mediaRoot}/${ownerPrefix}/`) ||
    clean.startsWith(`assets/${ownerPrefix}/`)
  );
}

export async function GET(request) {
  try {
    if (!isR2Configured()) {
      return NextResponse.json({ ok: true, assets: [] });
    }
    const { ownerPrefix, unauthorized } = await resolveOwnerPrefix();
    if (unauthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get("projectId") || searchParams.get("fileId");
    const mediaRoot = getR2MediaFolder();
    const prefix = projectId
      ? `${mediaRoot}/${ownerPrefix}/${safeR2Segment(projectId, "default")}/`
      : `${mediaRoot}/${ownerPrefix}/`;
    const assets = await listR2Prefix(prefix);
    return NextResponse.json({ ok: true, folder: prefix, assets });
  } catch (err) {
    console.error("canvas-tool: R2 list failed", err);
    return NextResponse.json(
      { error: err?.message || "Failed to list assets" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    if (!isR2Configured()) {
      return NextResponse.json(
        { error: "Cloudflare R2 is not configured" },
        { status: 503 },
      );
    }

    const { ownerPrefix, unauthorized } = await resolveOwnerPrefix();
    if (unauthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    const ext = ALLOWED_TYPES.get(file.type);
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported media type" },
        { status: 400 },
      );
    }

    const isVideo = file.type.startsWith("video/");
    const maxAllowed = isVideo ? MAX_VIDEO_BYTES : MAX_BYTES;
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > maxAllowed) {
      return NextResponse.json(
        { error: isVideo ? "Video size out of bounds (max 100MB)" : "Image size out of bounds" },
        { status: 400 },
      );
    }

    const id = safeId(form.get("id"));
    const requestedRestoreKey = String(form.get("restoreKey") || "").trim().replace(/^\/+/, "");
    let key;
    if (requestedRestoreKey) {
      if (!isOwnedR2Key(requestedRestoreKey, ownerPrefix)) {
        return NextResponse.json({ error: "Forbidden key" }, { status: 403 });
      }
      key = requestedRestoreKey;
    } else {
      const projectSegment = safeR2Segment(
        form.get("projectId") || form.get("fileId"),
        "default",
      );
      const mediaRoot = getR2MediaFolder();
      key = `${mediaRoot}/${ownerPrefix}/${projectSegment}/${id}.${ext}`;
    }
    const url = await uploadToR2({
      key,
      body: buffer,
      contentType: file.type,
    });

    return NextResponse.json({
      id,
      key,
      url,
      ...(requestedRestoreKey ? { restored: true } : {}),
    });
  } catch (err) {
    console.error("canvas-tool: R2 upload failed", err);
    return NextResponse.json(
      { error: err?.message || "Upload failed" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    if (!isR2Configured()) {
      return NextResponse.json({ ok: true, deleted: [], skipped: true });
    }

    const { ownerPrefix, unauthorized } = await resolveOwnerPrefix();
    if (unauthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => null);

    const urls = [];
    const keys = [];
    const queryUrl = searchParams.get("url");
    if (queryUrl) urls.push(queryUrl);
    if (Array.isArray(body?.urls)) urls.push(...body.urls);
    if (typeof body?.url === "string") urls.push(body.url);
    if (Array.isArray(body?.keys)) keys.push(...body.keys);
    if (typeof body?.key === "string") keys.push(body.key);

    for (const u of urls) {
      const k = r2KeyFromUrl(u);
      if (k) keys.push(k);
    }

    const ownedKeys = [...new Set(keys.filter((k) => isOwnedR2Key(k, ownerPrefix)))];
    if (ownedKeys.length === 0) {
      return NextResponse.json({ ok: true, deleted: [], backups: [] });
    }

    const baseUrl = (process.env.R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
    const wantBackup = Boolean(body?.backup);
    const backupKeySet = Array.isArray(body?.backupUrls)
      ? new Set(
          body.backupUrls
            .map((u) => r2KeyFromUrl(u))
            .filter((k) => k && isOwnedR2Key(k, ownerPrefix)),
        )
      : null;

    const backups = [];
    if (wantBackup) {
      const keysToRead = backupKeySet
        ? ownedKeys.filter((k) => backupKeySet.has(k))
        : ownedKeys;
      const results = await Promise.all(
        keysToRead.slice(0, 12).map(async (key) => {
          try {
            const obj = await readFromR2(key);
            if (!obj || obj.buffer.byteLength === 0 || obj.buffer.byteLength > MAX_BYTES) {
              return null;
            }
            const url = baseUrl ? `${baseUrl}/${key}` : null;
            return {
              key,
              url,
              contentType: obj.contentType,
              dataUrl: `data:${obj.contentType};base64,${obj.buffer.toString("base64")}`,
            };
          } catch {
            return null;
          }
        }),
      );
      for (const item of results) {
        if (item) backups.push(item);
      }
    }

    const deleted = await deleteManyFromR2(ownedKeys);
    return NextResponse.json({ ok: true, deleted, backups });
  } catch (err) {
    console.error("canvas-tool: R2 delete failed", err);
    return NextResponse.json(
      { error: err?.message || "Delete failed" },
      { status: 500 },
    );
  }
}
