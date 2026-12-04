import { NextResponse } from "next/server";
import {
  d1First,
  d1Query,
  ensureAiSettingsTable,
  getSessionUser,
  isD1Configured,
} from "@/lib/cloudflare-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeAiSettingsPayload(raw, userId) {
  const src = raw && typeof raw === "object" ? raw : {};

  const keysByProvider = {};
  if (src.keysByProvider && typeof src.keysByProvider === "object") {
    for (const [providerId, list] of Object.entries(src.keysByProvider)) {
      if (!Array.isArray(list)) continue;
      const cleanedList = list
        .filter((item) => item && typeof item.key === "string" && item.key.trim())
        .slice(0, 25)
        .map((item) => ({
          id: String(item.id || `key-${Math.random().toString(36).slice(2, 8)}`),
          key: item.key.trim(),
          label: String(item.label || "").slice(0, 80),
          enabled: item.enabled !== false,
          status: typeof item.status === "string" ? item.status : "ready",
          lastError: String(item.lastError || "").slice(0, 240),
          createdAt: Number(item.createdAt) || Date.now(),
        }));
      if (cleanedList.length > 0) {
        keysByProvider[String(providerId)] = cleanedList;
      }
    }
  }

  const discoveredModelsByProvider = {};
  if (
    src.discoveredModelsByProvider &&
    typeof src.discoveredModelsByProvider === "object"
  ) {
    for (const [providerId, list] of Object.entries(src.discoveredModelsByProvider)) {
      if (!Array.isArray(list)) continue;
      discoveredModelsByProvider[String(providerId)] = list.slice(0, 120);
    }
  }

  const customConfigByProvider = {};
  if (src.customConfigByProvider && typeof src.customConfigByProvider === "object") {
    for (const [providerId, cfg] of Object.entries(src.customConfigByProvider)) {
      if (!cfg || typeof cfg !== "object") continue;
      customConfigByProvider[String(providerId)] = {
        baseUrl: typeof cfg.baseUrl === "string" ? cfg.baseUrl.trim().slice(0, 400) : "",
      };
    }
  }

  return {
    ownerUserId: userId,
    keysByProvider,
    discoveredModelsByProvider,
    customConfigByProvider,
    defaultModelKey:
      typeof src.defaultModelKey === "string" ? src.defaultModelKey.slice(0, 200) : null,
    selectedModelKey:
      typeof src.selectedModelKey === "string" ? src.selectedModelKey.slice(0, 200) : null,
    widgetMode: src.widgetMode === "sidebar" ? "sidebar" : "floating",
    floatingWidth: Math.min(880, Math.max(400, Number(src.floatingWidth) || 620)),
    sidebarWidth: Math.min(540, Math.max(280, Number(src.sidebarWidth) || 360)),
  };
}

export async function GET() {
  try {
    if (!isD1Configured()) {
      return NextResponse.json({
        ok: true,
        persistence: "local",
        userId: null,
        settings: null,
      });
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({
        ok: true,
        persistence: "local",
        userId: null,
        settings: null,
      });
    }

    await ensureAiSettingsTable();
    const row = await d1First(
      `SELECT settings, updated_at
       FROM user_ai_settings
       WHERE user_id = ?
       LIMIT 1`,
      [user.id],
    );

    if (!row) {
      return NextResponse.json({
        ok: true,
        persistence: "d1",
        userId: user.id,
        settings: null,
      });
    }

    let parsed = null;
    try {
      parsed =
        typeof row.settings === "string" ? JSON.parse(row.settings) : row.settings;
    } catch {
      parsed = null;
    }

    return NextResponse.json({
      ok: true,
      persistence: "d1",
      userId: user.id,
      settings: parsed ? sanitizeAiSettingsPayload(parsed, user.id) : null,
      updatedAt: row.updated_at || null,
    });
  } catch (err) {
    console.error("canvas-tool: GET /api/ai/settings failed", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to load AI settings" },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  try {
    if (!isD1Configured()) {
      return NextResponse.json({
        ok: true,
        persistence: "local",
        userId: null,
      });
    }

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({
        ok: true,
        persistence: "local",
        userId: null,
      });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    await ensureAiSettingsTable();
    const clean = sanitizeAiSettingsPayload(body.settings ?? body, user.id);
    const updatedAt = new Date().toISOString();

    await d1Query(
      `INSERT INTO user_ai_settings (user_id, settings, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         settings = excluded.settings,
         updated_at = excluded.updated_at`,
      [user.id, JSON.stringify(clean), updatedAt],
    );

    return NextResponse.json({
      ok: true,
      persistence: "d1",
      userId: user.id,
      settings: clean,
      updatedAt,
    });
  } catch (err) {
    console.error("canvas-tool: PUT /api/ai/settings failed", err);
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to save AI settings" },
      { status: 500 },
    );
  }
}
