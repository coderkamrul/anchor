import { NextResponse } from "next/server";
import {
  d1Query,
  ensureAiChatsTable,
  getSessionUser,
  isD1Configured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeThreadPayload(raw, fileIdFallback = "default") {
  const id = String(raw?.id || "").trim();
  const fileId = String(raw?.fileId || fileIdFallback || "default").trim();
  const title = String(raw?.title || "New chat").trim().slice(0, 120) || "New chat";
  const messages = Array.isArray(raw?.messages) ? raw.messages : [];
  const createdAt = raw?.createdAt
    ? typeof raw.createdAt === "number"
      ? new Date(raw.createdAt).toISOString()
      : String(raw.createdAt)
    : new Date().toISOString();
  const updatedAt = raw?.updatedAt
    ? typeof raw.updatedAt === "number"
      ? new Date(raw.updatedAt).toISOString()
      : String(raw.updatedAt)
    : new Date().toISOString();
  return { id, fileId, title, messages, createdAt, updatedAt };
}

function hydrateChatRow(row) {
  let messages = [];
  if (typeof row?.messages === "string") {
    try {
      const parsed = JSON.parse(row.messages);
      if (Array.isArray(parsed)) messages = parsed;
    } catch {
      messages = [];
    }
  } else if (Array.isArray(row?.messages)) {
    messages = row.messages;
  }
  return {
    id: row.id,
    fileId: row.file_id,
    title: row.title || "New chat",
    messages,
    createdAt: Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.parse(row.updated_at) || Date.now(),
  };
}

export async function GET(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json({ ok: true, persistence: "local", chats: [] });
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: true, persistence: "local", chats: [] });
    }
    const { searchParams } = new URL(request.url);
    const fileId = String(searchParams.get("fileId") || "").trim();
    if (!fileId) {
      return NextResponse.json({ error: "Missing fileId" }, { status: 400 });
    }

    await ensureAiChatsTable();
    const rows = await d1Query(
      `SELECT id, file_id, title, messages, created_at, updated_at
       FROM ai_chats
       WHERE owner_id = ? AND file_id = ?
       ORDER BY updated_at DESC
       LIMIT 60`,
      [user.id, fileId],
    );

    return NextResponse.json({
      ok: true,
      persistence: "d1",
      chats: rows.map(hydrateChatRow),
    });
  } catch (err) {
    console.error("canvas-tool: GET /api/ai/chats failed", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to load chats" },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json({ ok: true, persistence: "local" });
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: true, persistence: "local" });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const list = Array.isArray(body.chats)
      ? body.chats.map((c) => sanitizeThreadPayload(c, body.fileId))
      : [sanitizeThreadPayload(body, body.fileId)];

    await ensureAiChatsTable();
    for (const chat of list) {
      if (!chat.id || !chat.fileId) continue;
      await d1Query(
        `INSERT INTO ai_chats (id, file_id, owner_id, title, messages, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           messages = excluded.messages,
           updated_at = excluded.updated_at
         WHERE ai_chats.owner_id = excluded.owner_id`,
        [
          chat.id,
          chat.fileId,
          user.id,
          chat.title,
          JSON.stringify(chat.messages),
          chat.createdAt,
          chat.updatedAt,
        ],
      );
    }

    return NextResponse.json({ ok: true, persistence: "d1" });
  } catch (err) {
    console.error("canvas-tool: PUT /api/ai/chats failed", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to save chat" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json({ ok: true, persistence: "local" });
    }
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ ok: true, persistence: "local" });
    }

    const { searchParams } = new URL(request.url);
    const fileId = String(searchParams.get("fileId") || "").trim();
    const chatId = String(searchParams.get("chatId") || "").trim();
    if (!fileId) {
      return NextResponse.json({ error: "Missing fileId" }, { status: 400 });
    }

    await ensureAiChatsTable();
    if (chatId) {
      await d1Query(
        "DELETE FROM ai_chats WHERE owner_id = ? AND file_id = ? AND id = ?",
        [user.id, fileId, chatId],
      );
    } else {
      await d1Query(
        "DELETE FROM ai_chats WHERE owner_id = ? AND file_id = ?",
        [user.id, fileId],
      );
    }

    return NextResponse.json({ ok: true, persistence: "d1" });
  } catch (err) {
    console.error("canvas-tool: DELETE /api/ai/chats failed", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to delete chat" },
      { status: 500 },
    );
  }
}
