import { NextResponse } from "next/server";
import {
  deleteManyFromR2,
  getR2MediaFolder,
  getSessionUser,
  isD1Configured,
  isR2Configured,
  listR2Prefix,
  r2KeyFromUrl,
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
]);

const MAX_BYTES = 15 * 1024 * 1024;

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
        { error: "Unsupported image type" },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image size out of bounds" },
        { status: 400 },
      );
    }

    const id = safeId(form.get("id"));
    const projectSegment = safeR2Segment(
      form.get("projectId") || form.get("fileId"),
      "default",
    );
    const mediaRoot = getR2MediaFolder();
    const key = `${mediaRoot}/${ownerPrefix}/${projectSegment}/${id}.${ext}`;
    const url = await uploadToR2({
      key,
      body: buffer,
      contentType: file.type,
    });

    return NextResponse.json({ id, key, url });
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
      return NextResponse.json({ ok: true, deleted: [] });
    }

    const deleted = await deleteManyFromR2(ownedKeys);
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    console.error("canvas-tool: R2 delete failed", err);
    return NextResponse.json(
      { error: err?.message || "Delete failed" },
      { status: 500 },
    );
  }
}
