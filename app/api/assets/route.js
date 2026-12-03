import { NextResponse } from "next/server";
import {
  getSessionUser,
  isD1Configured,
  isR2Configured,
  uploadToR2,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

const MAX_BYTES = 15 * 1024 * 1024;

function safeId(raw) {
  const s = String(raw ?? "").trim();
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(s)) return s;
  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function POST(request) {
  try {
    if (!isR2Configured()) {
      return NextResponse.json(
        { error: "Cloudflare R2 is not configured" },
        { status: 503 },
      );
    }

    let ownerPrefix = "local";
    if (isD1Configured()) {
      const user = await getSessionUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      ownerPrefix = user.id;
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
    const key = `assets/${ownerPrefix}/${id}.${ext}`;
    const url = await uploadToR2({
      key,
      body: buffer,
      contentType: file.type,
    });

    return NextResponse.json({ id, url });
  } catch (err) {
    console.error("canvas-tool: R2 upload failed", err);
    return NextResponse.json(
      { error: err?.message || "Upload failed" },
      { status: 500 },
    );
  }
}
