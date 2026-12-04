import { NextResponse } from "next/server";
import { readdirSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { FILES_DIR, saveDoc } from "@/lib/mcp-core.mjs";
import { getSessionUser, isD1Configured } from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cloudConfigured = isD1Configured();
    const user = cloudConfigured ? await getSessionUser() : null;
    if (cloudConfigured && !user) {
      return NextResponse.json({ error: "Unauthorized", files: [] }, { status: 401 });
    }

    if (!existsSync(FILES_DIR)) {
      return NextResponse.json({ files: [] });
    }

    const entries = readdirSync(FILES_DIR).filter((f) => f.endsWith(".json"));
    const files = [];

    for (const file of entries) {
      try {
        const fullPath = join(FILES_DIR, file);
        const content = JSON.parse(readFileSync(fullPath, "utf8"));
        // In multi-user cloud mode, never expose unowned or other users' disk files.
        if (cloudConfigured && content.ownerId !== user.id) {
          continue;
        }
        files.push({
          id: content.id || file.replace(/\.json$/, ""),
          title: content.title || "Untitled",
          updatedAt: content.updatedAt || new Date().toISOString(),
          archived: Boolean(content.archived),
          thumbnail: content.thumbnail || null,
          swatch: "oklch(0.65 0.18 250)",
          isMcp: true,
        });
      } catch (_) {}
    }

    return NextResponse.json({ files });
  } catch (err) {
    return NextResponse.json({ error: err.message, files: [] }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const cloudConfigured = isD1Configured();
    const user = cloudConfigured ? await getSessionUser() : null;
    if (cloudConfigured && !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const doc = await request.json();
    if (!doc || !doc.id) {
      return NextResponse.json({ error: "Missing document or doc.id" }, { status: 400 });
    }

    if (cloudConfigured) {
      if (existsSync(join(FILES_DIR, `${doc.id}.json`))) {
        try {
          const existing = JSON.parse(readFileSync(join(FILES_DIR, `${doc.id}.json`), "utf8"));
          if (existing?.ownerId && existing.ownerId !== user.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }
        } catch (_) {}
      }
      doc.ownerId = user.id;
    }

    saveDoc(doc.id, doc);
    return NextResponse.json({ success: true, id: doc.id });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
