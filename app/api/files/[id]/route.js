import { NextResponse } from "next/server";
import { existsSync, unlinkSync } from "fs";
import { filePath, loadDoc, saveDoc } from "@/lib/mcp-core.mjs";
import { getSessionUser, isD1Configured } from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const cloudConfigured = isD1Configured();
    const user = cloudConfigured ? await getSessionUser() : null;
    if (cloudConfigured && !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const doc = loadDoc(id);
    if (cloudConfigured && doc?.ownerId !== user.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(doc);
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 404 });
  }
}

export async function PUT(request, { params }) {
  try {
    const cloudConfigured = isD1Configured();
    const user = cloudConfigured ? await getSessionUser() : null;
    if (cloudConfigured && !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const doc = await request.json();
    if (cloudConfigured) {
      try {
        const existing = loadDoc(id);
        if (existing && existing.ownerId !== user.id) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      } catch (_) {}
      doc.ownerId = user.id;
    }
    saveDoc(id, doc);
    return NextResponse.json({ success: true, id });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  try {
    const cloudConfigured = isD1Configured();
    const user = cloudConfigured ? await getSessionUser() : null;
    if (cloudConfigured && !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (cloudConfigured) {
      try {
        const existing = loadDoc(id);
        if (existing && existing.ownerId !== user.id) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      } catch (_) {}
    }
    const p = filePath(id);
    if (existsSync(p)) {
      unlinkSync(p);
    }
    return NextResponse.json({ success: true, deleted: id });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
