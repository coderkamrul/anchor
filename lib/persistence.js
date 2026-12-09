/**
 * File persistence — API-shaped, dual backend (local / Cloudflare D1).
 *
 * Every exported function is async and mirrors the files API surface
 * (list / load / save / create / duplicate / updateMeta), in two modes:
 *
 * LOCAL MODE (default; when Cloudflare D1 env vars are absent):
 *   localStorage-backed, exactly the M3 behaviour. A registry holds the
 *   metadata the dashboard needs without parsing every document:
 *     canvastool:files        registry: FileMeta[]
 *     canvastool:file:<id>    one file record per file: { doc, versions }
 *                             (M7: versions live BESIDE the doc, never
 *                             inside it — snapshots must not nest.
 *                             Pre-M7 records are the bare doc JSON and
 *                             still read fine; they migrate on save.)
 *
 * CONFIGURED MODE (Cloudflare D1 env vars set):
 *   The `files` table in Cloudflare D1 (cloudflare/schema.sql): one row
 *   per file owned by the signed-in user, accessed via /api/cloud/files.
 *   The registry is derived from the rows; lib/rows.js converts between
 *   row/doc/meta shapes.
 *
 * FileMeta = { id, title, updatedAt (ISO), archived: boolean,
 *              share: { access: "anyone" | "team",
 *                       permission: "edit" | "view" },
 *              swatch: CSS colour for the dashboard card preview }
 *
 * There is deliberately NO delete: the spec has Archive, no Trash.
 * All functions are client-only and must be called from
 * effects/handlers, never during render. `createBlankDoc` is the one
 * synchronous export — it is a pure document factory.
 */
import { createScratchpadDoc, sampleDoc, sampleFiles } from "./sample-doc";
import { fetchAuthSession } from "./auth";
import { collectUsedMedia, seedMediaBackup } from "./doc-assets";
import { defaultShare, swatchFor } from "./rows";
import { ensureShareTokens } from "./share-links";
import { absoluteRect, subtreeIds } from "./geometry";

function resolveShareToken(explicitToken = "") {
  if (typeof explicitToken === "string" && explicitToken.trim()) {
    return explicitToken.trim();
  }
  if (typeof window !== "undefined") {
    try {
      return new URLSearchParams(window.location.search).get("share") || "";
    } catch (_) {}
  }
  return "";
}

function withShareQuery(url, shareToken = "") {
  const token = resolveShareToken(shareToken);
  if (!token) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}share=${encodeURIComponent(token)}`;
}

const REGISTRY_KEY = "canvastool:files";
const docKey = (id) => `canvastool:file:${id}`;

async function isCloudConfigured() {
  if (typeof window === "undefined") return false;
  const session = await fetchAuthSession(false);
  return Boolean(session?.configured);
}

function newFileId() {
  return `file-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

// ===========================================================================
// Shared document factories (pure)
// ===========================================================================

/** A minimal valid DesignFile: one empty page, no nodes, no tokens. */
export function createBlankDoc(id, title) {
  return {
    id,
    teamId: "team-my-team",
    title,
    createdBy: "you",
    updatedAt: new Date().toISOString(),
    tokens: [],
    pages: [
      { id: "page-1", name: "Page 1", background: "#F2F2F2", rootNodeIds: [] },
    ],
    nodes: {},
    comments: [],
    assets: {},
  };
}

/** A blank doc seeded with one frame + headline, for the sample files. */
function starterDoc(id, title) {
  const doc = createBlankDoc(id, title);
  doc.nodes = {
    "frame-main": {
      id: "frame-main",
      type: "frame",
      name: "Main frame",
      parentId: null,
      childIds: ["text-title"],
      layout: { mode: "freeform" },
      position: { x: 96, y: 72 },
      size: { w: { kind: "fixed", px: 480 }, h: { kind: "fixed", px: 320 } },
      style: { fill: { kind: "solid", color: "#FFFFFF" }, radius: 8 },
    },
    "text-title": {
      id: "text-title",
      type: "text",
      name: "Title",
      parentId: "frame-main",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 40, y: 40 },
      size: { w: { kind: "fixed", px: 360 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#1F1F1F" } },
      text: { content: title, fontSize: 24, fontWeight: 600, lineHeight: 1.25 },
    },
  };
  doc.pages[0].rootNodeIds = ["frame-main"];
  return doc;
}

/** The document a sample file is seeded with. */
function sampleSeedDoc(f) {
  if (f.id === "file-scratchpad" || f.isScratchpad) {
    return createScratchpadDoc(f.id, f.title || "Scratchpad");
  }
  if (f.id === sampleDoc.id) {
    return { ...structuredClone(sampleDoc), comments: [] };
  }
  if (f.id === "file-welcome") {
    const doc = createBlankDoc(f.id, "Welcome to Paper");
    doc.pages[0].background = "#5E5E62";
    doc.nodes = {
      "frame-phone": {
        id: "frame-phone",
        type: "frame",
        name: "Welcome Screen",
        parentId: null,
        childIds: ["badge-icon", "text-welcome-h1", "text-welcome-sub", "btn-get-started"],
        layout: { mode: "freeform" },
        position: { x: 80, y: 40 },
        size: { w: { kind: "fixed", px: 320 }, h: { kind: "fixed", px: 560 } },
        style: { fill: { kind: "solid", color: "#FFFFFF" }, radius: 28 },
      },
      "badge-icon": {
        id: "badge-icon",
        type: "rect",
        name: "Badge",
        parentId: "frame-phone",
        childIds: [],
        position: { x: 28, y: 36 },
        size: { w: { kind: "fixed", px: 44 }, h: { kind: "fixed", px: 44 } },
        style: { fill: { kind: "solid", color: "#0D99FF" }, radius: 12 },
      },
      "text-welcome-h1": {
        id: "text-welcome-h1",
        type: "text",
        name: "Headline",
        parentId: "frame-phone",
        childIds: [],
        position: { x: 28, y: 100 },
        size: { w: { kind: "fixed", px: 260 }, h: { kind: "fit" } },
        style: { fill: { kind: "solid", color: "#18181B" } },
        text: { content: "Welcome to Paper", fontSize: 24, fontWeight: 700, lineHeight: 1.2 },
      },
      "text-welcome-sub": {
        id: "text-welcome-sub",
        type: "text",
        name: "Description",
        parentId: "frame-phone",
        childIds: [],
        position: { x: 28, y: 140 },
        size: { w: { kind: "fixed", px: 260 }, h: { kind: "fit" } },
        style: { fill: { kind: "solid", color: "#71717A" } },
        text: { content: "A next-generation vector design environment crafted for precision and flow.", fontSize: 13, fontWeight: 400, lineHeight: 1.4 },
      },
      "btn-get-started": {
        id: "btn-get-started",
        type: "frame",
        name: "Start Button",
        parentId: "frame-phone",
        childIds: ["text-btn"],
        position: { x: 28, y: 480 },
        size: { w: { kind: "fixed", px: 264 }, h: { kind: "fixed", px: 44 } },
        style: { fill: { kind: "solid", color: "#18181B" }, radius: 10 },
      },
      "text-btn": {
        id: "text-btn",
        type: "text",
        name: "Button Text",
        parentId: "btn-get-started",
        childIds: [],
        position: { x: 80, y: 14 },
        size: { w: { kind: "fit" }, h: { kind: "fit" } },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
        text: { content: "Get Started", fontSize: 13, fontWeight: 600 },
      },
    };
    doc.pages[0].rootNodeIds = ["frame-phone"];
    return doc;
  }
  if (f.id === "file-liquid-metal") {
    const doc = createBlankDoc(f.id, "Liquid Metal Playground");
    doc.pages[0].background = "#141416";
    doc.nodes = {
      "frame-metal": {
        id: "frame-metal",
        type: "frame",
        name: "Liquid Canvas",
        parentId: null,
        childIds: ["rect-shader"],
        layout: { mode: "freeform" },
        position: { x: 60, y: 40 },
        size: { w: { kind: "fixed", px: 520 }, h: { kind: "fixed", px: 360 } },
        style: { fill: { kind: "solid", color: "#1E1E22" }, radius: 16 },
      },
      "rect-shader": {
        id: "rect-shader",
        type: "rect",
        name: "Fluid Metal Mirror",
        parentId: "frame-metal",
        childIds: [],
        position: { x: 60, y: 40 },
        size: { w: { kind: "fixed", px: 400 }, h: { kind: "fixed", px: 280 } },
        style: {
          fill: {
            kind: "linear",
            gradient: "linear-gradient(135deg, #fce043 0%, #fb7ba2 30%, #4facfe 70%, #00f2fe 100%)",
          },
          radius: 12,
        },
      },
    };
    doc.pages[0].rootNodeIds = ["frame-metal"];
    return doc;
  }
  return starterDoc(f.id, f.title);
}

// ===========================================================================
// LOCAL backend (localStorage) — the M3 implementation, unchanged semantics
// ===========================================================================

function readRegistry() {
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeRegistry(files) {
  localStorage.setItem(REGISTRY_KEY, JSON.stringify(files));
}

/**
 * Read one file record. The M7 shape is { doc, versions }; pre-M7
 * records stored the bare document under the same key, so anything
 * without a `doc` object is treated as a legacy bare doc with an
 * empty version list (and is rewritten in the new shape on next save).
 */
function readRecord(id) {
  try {
    const raw = localStorage.getItem(docKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.doc && typeof parsed.doc === "object") {
      return {
        doc: parsed.doc,
        versions: Array.isArray(parsed.versions) ? parsed.versions : [],
      };
    }
    return { doc: parsed, versions: [] };
  } catch {
    return null;
  }
}

function writeRecord(id, doc, versions) {
  localStorage.setItem(
    docKey(id),
    JSON.stringify({ doc, versions: Array.isArray(versions) ? versions : [] }),
  );
}

function localEnsureSeeded() {
  const existing = readRegistry();
  if (!existing || existing.length === 0) {
    const files = sampleFiles.map((f, i) => ({
      id: f.id,
      title: f.title,
      updatedAt: new Date(Date.now() - i * 3600000).toISOString(),
      archived: false,
      share: defaultShare(),
      swatch: f.swatch,
      isScratchpad: Boolean(f.isScratchpad),
      subtitle: f.editedLabel,
    }));
    writeRegistry(files);
    for (const f of sampleFiles) {
      const has = localStorage.getItem(docKey(f.id));
      if (!has) writeRecord(f.id, sampleSeedDoc(f), []);
    }
  } else {
    let changed = false;
    const files = [...existing];
    sampleFiles.forEach((f, i) => {
      if (!files.some((ex) => ex.id === f.id)) {
        files.push({
          id: f.id,
          title: f.title,
          updatedAt: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
          archived: false,
          share: defaultShare(),
          swatch: f.swatch,
          isScratchpad: Boolean(f.isScratchpad),
          subtitle: f.editedLabel,
        });
        const has = localStorage.getItem(docKey(f.id));
        if (!has) writeRecord(f.id, sampleSeedDoc(f), []);
        changed = true;
      } else if (f.id === "file-scratchpad" || f.isScratchpad) {
        const rec = readRecord(f.id);
        const rootCount = rec?.doc?.pages?.[0]?.rootNodeIds?.length || 0;
        const nodeCount = Object.keys(rec?.doc?.nodes || {}).length;
        if (
          !rec?.doc ||
          (rootCount === 0 &&
            nodeCount === 0 &&
            !rec?.doc?.thumbnail &&
            !rec?.doc?.scratchpadSeeded)
        ) {
          const entry = files.find((ex) => ex.id === f.id);
          writeRecord(
            f.id,
            createScratchpadDoc(f.id, entry?.title || "Scratchpad"),
            rec?.versions ?? [],
          );
        }
      }
    });
    if (changed) {
      writeRegistry(files);
    }
  }
}

function localListFiles() {
  return [...(readRegistry() ?? [])].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

function localLoadFileMeta(id) {
  return (readRegistry() ?? []).find((f) => f.id === id) ?? null;
}

function localLoadFile(id) {
  const record = readRecord(id);
  const doc = record?.doc;
  if (!doc || typeof doc !== "object" || !doc.pages || !doc.nodes) {
    return null;
  }
  if (!Array.isArray(doc.comments)) doc.comments = [];
  if (!doc.assets || typeof doc.assets !== "object") doc.assets = {};
  return doc;
}

/** The file's version history (newest first), [] when none/unreadable. */
function localLoadVersions(id) {
  return readRecord(id)?.versions ?? [];
}

function localSaveFile(id, doc) {
  try {
    const toStore = { ...doc, id, updatedAt: new Date().toISOString() };
    // Preserve the record's versions across a doc save (they are saved
    // through their own path, below).
    writeRecord(id, toStore, readRecord(id)?.versions ?? []);
    const files = readRegistry() ?? [];
    const entry = files.find((f) => f.id === id);
    if (entry) {
      entry.title = doc.title;
      entry.updatedAt = toStore.updatedAt;
      if (doc.thumbnail) entry.thumbnail = doc.thumbnail;
    } else {
      files.push({
        id,
        title: doc.title,
        updatedAt: toStore.updatedAt,
        archived: false,
        share: ensureShareTokens(defaultShare()),
        swatch: swatchFor(id),
        thumbnail: doc.thumbnail || null,
      });
    }
    writeRegistry(files);
    clearSaveErrorOnSuccess();
    return true;
  } catch (err) {
    const isQuota =
      err?.name === "QuotaExceededError" ||
      err?.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      /quota/i.test(String(err?.message || ""));
    recordSaveError({
      code: isQuota ? "LOCAL_QUOTA" : "LOCAL_ERROR",
      status: 0,
      fileId: id,
      kind: "doc",
      message: isQuota
        ? "Browser local storage quota exceeded — remove large embedded images or sign in to cloud storage."
        : err?.message || "Failed to save file locally.",
    });
    return false;
  }
}

/** Persist ONLY the version list, leaving the stored doc untouched. */
function localSaveVersions(id, versions) {
  const record = readRecord(id);
  if (!record?.doc) return false;
  try {
    writeRecord(id, record.doc, versions);
    clearSaveErrorOnSuccess();
    return true;
  } catch (err) {
    const isQuota =
      err?.name === "QuotaExceededError" ||
      err?.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      /quota/i.test(String(err?.message || ""));
    recordSaveError({
      code: isQuota ? "LOCAL_QUOTA" : "LOCAL_ERROR",
      status: 0,
      fileId: id,
      kind: "versions",
      message: isQuota
        ? "Browser local storage quota exceeded while saving version history."
        : err?.message || "Failed to save version history locally.",
    });
    return false;
  }
}

function localCreateFile(title = "Untitled") {
  localEnsureSeeded();
  const id = newFileId();
  const doc = createBlankDoc(id, title);
  const files = readRegistry() ?? [];
  const meta = {
    id,
    title,
    updatedAt: doc.updatedAt,
    archived: false,
    share: ensureShareTokens(defaultShare()),
    swatch: swatchFor(id),
  };
  files.push(meta);
  writeRegistry(files);
  writeRecord(id, doc, []);
  return meta;
}

function localDuplicateFile(id) {
  const source = localLoadFileMeta(id);
  const doc = localLoadFile(id);
  if (!source || !doc) return null;
  const meta = localCreateFile(`${source.title} copy`);
  const copy = { ...doc, id: meta.id, title: meta.title };
  // M7: the copy inherits the source's version history too.
  writeRecord(meta.id, copy, localLoadVersions(id));
  const files = readRegistry() ?? [];
  const entry = files.find((f) => f.id === meta.id);
  if (entry) entry.swatch = source.swatch;
  writeRegistry(files);
  return meta;
}

function isScratchpadFile(id, entry) {
  return Boolean(
    entry?.isScratchpad ||
      String(id || "").startsWith("file-scratchpad") ||
      (entry?.title || "").trim().toLowerCase() === "scratchpad",
  );
}

function localUpdateFileMeta(id, patch) {
  const files = readRegistry() ?? [];
  const entry = files.find((f) => f.id === id);
  if (!entry) return null;
  const nextPatch = { ...patch };
  if (nextPatch.archived === true && isScratchpadFile(id, entry)) {
    delete nextPatch.archived;
  }
  if (nextPatch.share !== undefined) {
    nextPatch.share = ensureShareTokens(
      { ...(entry.share || {}), ...nextPatch.share },
      { forceRotate: Boolean(nextPatch.share?.rotateTokens) },
    );
  }
  Object.assign(entry, nextPatch);
  writeRegistry(files);
  return entry;
}

function localDeleteFile(id) {
  const registry = readRegistry() ?? [];
  const existing = registry.find((f) => f.id === id);
  if (isScratchpadFile(id, existing)) {
    return false;
  }
  const files = registry.filter((f) => f.id !== id);
  writeRegistry(files);
  try {
    localStorage.removeItem(docKey(id));
  } catch {}
  return true;
}

// ===========================================================================
// REMOTE backend (Cloudflare D1 `files` table via /api/cloud/files)
// ===========================================================================

async function remoteListFiles() {
  try {
    const res = await fetch("/api/cloud/files", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.files)) return data.files;
    }
  } catch (error) {
    console.error("canvas-tool: listFiles failed", error);
  }
  return [];
}

async function remoteLoadFileMeta(id, shareToken = "") {
  try {
    const res = await fetch(withShareQuery(`/api/cloud/files/${id}`, shareToken), {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.meta) return data.meta;
    }
  } catch (_) {}
  return null;
}

async function remoteLoadFile(id, shareToken = "") {
  try {
    const res = await fetch(withShareQuery(`/api/cloud/files/${id}`, shareToken), {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.doc) return data.doc;
    }
  } catch (error) {
    console.error("canvas-tool: loadFile failed", error);
  }
  return null;
}

async function remoteLoadFileWithStatus(id, shareToken = "") {
  try {
    const res = await fetch(withShareQuery(`/api/cloud/files/${id}`, shareToken), {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.doc) {
        return {
          status: "ok",
          doc: data.doc,
          meta: data.meta ?? null,
          versions: Array.isArray(data.versions) ? data.versions : [],
        };
      }
      return { status: "not_found", doc: null, meta: null, versions: [] };
    }
    if (res.status === 401) return { status: "unauthorized", doc: null, meta: null, versions: [] };
    if (res.status === 403) return { status: "forbidden", doc: null, meta: null, versions: [] };
    return { status: "not_found", doc: null, meta: null, versions: [] };
  } catch (error) {
    console.error("canvas-tool: loadFile failed", error);
    return { status: "error", doc: null, meta: null, versions: [] };
  }
}

// ===========================================================================
// Save error surfacing & client payload compaction (R2 offload + dedup)
// ===========================================================================

let lastSaveError = null;
const saveErrorListeners = new Set();

export function getLastSaveError() {
  return lastSaveError;
}

export function onSaveError(listener) {
  if (typeof listener !== "function") return () => {};
  saveErrorListeners.add(listener);
  return () => saveErrorListeners.delete(listener);
}

function notifySaveListeners(err) {
  for (const fn of saveErrorListeners) {
    try {
      fn(err);
    } catch {}
  }
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    try {
      window.dispatchEvent(
        new CustomEvent(err ? "canvastool:save-error" : "canvastool:save-ok", {
          detail: err,
        }),
      );
    } catch {}
  }
}

function recordSaveError(info) {
  lastSaveError = {
    ...info,
    timestamp: Date.now(),
  };
  console.warn(`canvas-tool: ${info.kind || "save"} failed [${info.code}]: ${info.message}`);
  notifySaveListeners(lastSaveError);
  return lastSaveError;
}

function clearSaveErrorOnSuccess() {
  if (!lastSaveError) return;
  lastSaveError = null;
  notifySaveListeners(null);
}

async function readServerErrorMessage(res) {
  if (!res) return "";
  try {
    const data = await res.clone().json();
    if (typeof data?.error === "string" && data.error.trim()) {
      return data.error.trim();
    }
  } catch {
    try {
      const text = await res.clone().text();
      if (text && text.length < 300) return text.trim();
    } catch {}
  }
  return "";
}

function classifySaveFailure({ res = null, serverMessage = "", error = null, fileId = "", kind = "doc" }) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (offline || (!res && error)) {
    const rawMsg = String(error?.message || "");
    const isNetwork =
      offline ||
      error?.name === "TypeError" ||
      /failed to fetch|network|load failed|offline/i.test(rawMsg);
    if (isNetwork) {
      return {
        code: "OFFLINE",
        status: 0,
        fileId,
        kind,
        message: "You appear to be offline — changes could not be saved to cloud. Check your connection and retry.",
      };
    }
  }

  const status = Number(res?.status || 0);
  if (status === 401) {
    return {
      code: "UNAUTHORIZED",
      status,
      fileId,
      kind,
      message: "Session expired — please sign in again to save changes.",
    };
  }
  if (status === 403) {
    return {
      code: "FORBIDDEN",
      status,
      fileId,
      kind,
      message: serverMessage || "Read-only access — you do not have permission to save this file.",
    };
  }
  if (
    status === 413 ||
    /SQLITE_TOOBIG|too big|payload too large|quota/i.test(serverMessage)
  ) {
    return {
      code: "QUOTA_EXCEEDED",
      status,
      fileId,
      kind,
      message:
        serverMessage ||
        "File exceeded cloud storage size limit — remove or compress large embedded images and retry.",
    };
  }
  return {
    code: status >= 500 ? "SERVER_ERROR" : "SAVE_FAILED",
    status,
    fileId,
    kind,
    message:
      serverMessage ||
      (status ? `Cloud save failed (HTTP ${status}) — retrying shortly.` : "Cloud save failed — please try again."),
  };
}

const OFFLOADABLE_MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};
const INLINE_OFFLOAD_MIN_CHARS = 8 * 1024;
const DEDUP_ASSET_MIN_CHARS = 4 * 1024;
const MAX_THUMBNAIL_CHARS = 140 * 1024;
const MAX_R2_UPLOAD_BYTES = 14.5 * 1024 * 1024;
const offloadedDataUrlCache = new Map();
let r2UploadUnavailable = false;

function dataUrlToUploadBlob(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const parts = header.split(";").map((s) => s.trim()).filter(Boolean);
  const mimeType = (parts[0] || "").toLowerCase();
  const ext = OFFLOADABLE_MIME_TO_EXT[mimeType];
  if (!ext) return null;
  const isBase64 = parts.some((p) => p.toLowerCase() === "base64");
  try {
    if (isBase64) {
      const binStr = atob(payload.replace(/\s+/g, ""));
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      return { blob: new Blob([bytes], { type: mimeType }), mimeType, ext };
    }
    const decoded = decodeURIComponent(payload);
    return { blob: new Blob([decoded], { type: mimeType }), mimeType, ext };
  } catch {
    return null;
  }
}

function rememberOffloadedUrl(cacheKey, url) {
  if (offloadedDataUrlCache.has(cacheKey)) {
    offloadedDataUrlCache.delete(cacheKey);
  }
  offloadedDataUrlCache.set(cacheKey, url);
  while (offloadedDataUrlCache.size > 200) {
    const oldest = offloadedDataUrlCache.keys().next().value;
    if (oldest !== undefined) offloadedDataUrlCache.delete(oldest);
    else break;
  }
}

async function offloadDataUrlToR2(dataUrl, projectId, inFlightMap) {
  if (
    typeof window === "undefined" ||
    typeof fetch !== "function" ||
    r2UploadUnavailable ||
    typeof dataUrl !== "string" ||
    !dataUrl.startsWith("data:") ||
    dataUrl.length < INLINE_OFFLOAD_MIN_CHARS
  ) {
    return dataUrl;
  }

  const cacheKey = `${projectId || "default"}::${dataUrl}`;
  const cached = offloadedDataUrlCache.get(cacheKey);
  if (cached) return cached;

  if (inFlightMap?.has(cacheKey)) {
    return inFlightMap.get(cacheKey);
  }

  const work = (async () => {
    const parsed = dataUrlToUploadBlob(dataUrl);
    if (!parsed || parsed.blob.size === 0 || parsed.blob.size > MAX_R2_UPLOAD_BYTES) {
      return dataUrl;
    }
    try {
      const id = `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const form = new FormData();
      form.append("id", id);
      if (projectId) form.append("projectId", String(projectId));
      form.append("file", parsed.blob, `${id}.${parsed.ext}`);

      const res = await fetch("/api/assets", { method: "POST", body: form });
      if (res.status === 503) {
        r2UploadUnavailable = true;
        return dataUrl;
      }
      if (!res.ok) return dataUrl;
      const data = await res.json().catch(() => null);
      if (data?.url) {
        seedMediaBackup(data.url, dataUrl, {
          key: data.key ?? null,
          contentType: parsed.mimeType,
        });
        rememberOffloadedUrl(cacheKey, data.url);
        return data.url;
      }
    } catch {
      // Keep original dataUrl on transient upload errors
    }
    return dataUrl;
  })();

  if (inFlightMap) {
    inFlightMap.set(cacheKey, work);
  }
  return work;
}

async function compactThumbnailIfOversized(thumbnail) {
  if (
    typeof thumbnail !== "string" ||
    !thumbnail.startsWith("data:image/") ||
    thumbnail.length <= MAX_THUMBNAIL_CHARS
  ) {
    return thumbnail;
  }
  if (typeof document === "undefined" || typeof Image === "undefined") {
    return thumbnail.length <= 220 * 1024 ? thumbnail : null;
  }
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Thumbnail decode failed"));
      el.src = thumbnail;
    });
    const maxW = 480;
    const maxH = 310;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth), maxH / Math.max(1, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    let out = canvas.toDataURL("image/jpeg", 0.78);
    if (out.length > MAX_THUMBNAIL_CHARS) {
      out = canvas.toDataURL("image/jpeg", 0.58);
    }
    return out.length <= 220 * 1024 ? out : null;
  } catch {
    return thumbnail.length <= 220 * 1024 ? thumbnail : null;
  }
}

async function prepareDocForCloudSave(
  fileId,
  doc,
  { stripThumbnail = false, inFlightMap = new Map() } = {},
) {
  if (!doc || typeof doc !== "object") return doc;

  const nextAssets =
    doc.assets && typeof doc.assets === "object" ? { ...doc.assets } : {};
  const nextNodes =
    doc.nodes && typeof doc.nodes === "object" ? { ...doc.nodes } : {};
  const nextDoc = {
    ...doc,
    assets: nextAssets,
    nodes: nextNodes,
  };

  // 1. Prune unreferenced asset entries first so dead inline images are neither
  // uploaded to R2 nor serialized to D1.
  const initialUsed = collectUsedMedia(nextDoc);
  for (const [aid, val] of Object.entries(nextAssets)) {
    const trimmed = typeof val === "string" ? val.trim() : "";
    if (!trimmed || (!initialUsed.usedAssetIds.has(aid) && !initialUsed.usedUrls.has(trimmed))) {
      delete nextAssets[aid];
    }
  }

  // 2. Collect all large inline data: URLs to offload to R2 (deduped via inFlightMap)
  const urlsToOffload = new Set();
  const collectDataUrl = (val) => {
    if (
      typeof val === "string" &&
      val.startsWith("data:") &&
      val.length >= INLINE_OFFLOAD_MIN_CHARS
    ) {
      urlsToOffload.add(val);
    }
  };

  for (const val of Object.values(nextAssets)) collectDataUrl(val);
  for (const node of Object.values(nextNodes)) {
    if (!node || typeof node !== "object") continue;
    collectDataUrl(node.src);
    collectDataUrl(node.image?.url);
    collectDataUrl(node.image?.src);
    collectDataUrl(node.style?.fill?.url);
    collectDataUrl(node.style?.fill?.src);
    if (Array.isArray(node.style?.fills)) {
      for (const f of node.style.fills) {
        collectDataUrl(f?.url);
        collectDataUrl(f?.src);
      }
    }
  }

  const resolvedMap = new Map();
  if (urlsToOffload.size > 0 && !r2UploadUnavailable) {
    const queue = [...urlsToOffload];
    const concurrency = 4;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
        while (queue.length > 0) {
          const dataUrl = queue.shift();
          if (!dataUrl) continue;
          const resultUrl = await offloadDataUrlToR2(dataUrl, fileId, inFlightMap);
          if (resultUrl !== dataUrl) {
            resolvedMap.set(dataUrl, resultUrl);
          }
        }
      }),
    );
  }

  // Apply R2 replacements in nextAssets
  if (resolvedMap.size > 0) {
    for (const [aid, val] of Object.entries(nextAssets)) {
      if (typeof val === "string" && resolvedMap.has(val)) {
        nextAssets[aid] = resolvedMap.get(val);
      }
    }
  }

  // Build reverse lookup for remaining large data URLs in nextAssets
  const valueToAssetId = new Map();
  for (const [aid, val] of Object.entries(nextAssets)) {
    if (typeof val === "string" && val.length >= DEDUP_ASSET_MIN_CHARS && !valueToAssetId.has(val)) {
      valueToAssetId.set(val, aid);
    }
  }
  let hoistedSeq = 0;
  const hoistDataUrl = (dataUrl) => {
    if (valueToAssetId.has(dataUrl)) return valueToAssetId.get(dataUrl);
    hoistedSeq += 1;
    let aid = `asset-dedup-${Date.now().toString(36)}-${hoistedSeq}`;
    while (nextAssets[aid]) {
      hoistedSeq += 1;
      aid = `asset-dedup-${Date.now().toString(36)}-${hoistedSeq}`;
    }
    nextAssets[aid] = dataUrl;
    valueToAssetId.set(dataUrl, aid);
    return aid;
  };

  const transformRefObj = (obj) => {
    if (!obj || typeof obj !== "object") return obj;
    let nextObj = obj;
    const cloneIfNeeded = () => {
      if (nextObj === obj) nextObj = { ...obj };
      return nextObj;
    };
    for (const field of ["url", "src"]) {
      const val = nextObj[field];
      if (typeof val !== "string" || !val) continue;
      const nextVal = resolvedMap.get(val) ?? val;
      if (nextObj.assetId && nextAssets[nextObj.assetId] === nextVal) {
        // Strip redundant inline copy when assetId already holds the exact value
        delete cloneIfNeeded()[field];
      } else if (nextVal !== val) {
        cloneIfNeeded()[field] = nextVal;
      } else if (
        !nextObj.assetId &&
        nextVal.startsWith("data:") &&
        nextVal.length >= DEDUP_ASSET_MIN_CHARS
      ) {
        const aid = hoistDataUrl(nextVal);
        const cloned = cloneIfNeeded();
        cloned.assetId = aid;
        delete cloned[field];
      }
    }
    return nextObj;
  };

  // Apply replacements & deduplication across cloned nodes
  for (const [nid, node] of Object.entries(nextNodes)) {
    if (!node || typeof node !== "object") continue;
    let nextNode = node;
    const cloneNode = () => {
      if (nextNode === node) nextNode = { ...node };
      return nextNode;
    };

    if (typeof node.src === "string" && resolvedMap.has(node.src)) {
      cloneNode().src = resolvedMap.get(node.src);
    }

    if (node.image && typeof node.image === "object") {
      const nextImage = transformRefObj(node.image);
      if (nextImage !== node.image) {
        cloneNode().image = nextImage;
      }
    }

    if (node.style && typeof node.style === "object") {
      let nextStyle = node.style;
      const cloneStyle = () => {
        if (nextStyle === node.style) nextStyle = { ...node.style };
        return nextStyle;
      };
      if (node.style.fill && typeof node.style.fill === "object") {
        const nextFill = transformRefObj(node.style.fill);
        if (nextFill !== node.style.fill) {
          cloneStyle().fill = nextFill;
        }
      }
      if (Array.isArray(node.style.fills)) {
        let fillsChanged = false;
        const nextFills = node.style.fills.map((f) => {
          const nf = transformRefObj(f);
          if (nf !== f) fillsChanged = true;
          return nf;
        });
        if (fillsChanged) {
          cloneStyle().fills = nextFills;
        }
      }
      if (nextStyle !== node.style) {
        cloneNode().style = nextStyle;
      }
    }

    if (nextNode !== node) {
      nextNodes[nid] = nextNode;
    }
  }

  // 3. Prune unreferenced asset entries so dead inline images never bloat D1
  const { usedAssetIds, usedUrls } = collectUsedMedia(nextDoc);
  for (const [aid, val] of Object.entries(nextAssets)) {
    const trimmed = typeof val === "string" ? val.trim() : "";
    if (!trimmed || (!usedAssetIds.has(aid) && !usedUrls.has(trimmed))) {
      delete nextAssets[aid];
    }
  }

  // 4. Compact or strip thumbnail
  if (stripThumbnail) {
    delete nextDoc.thumbnail;
    delete nextDoc.thumbnailVersion;
  } else if (typeof nextDoc.thumbnail === "string" && nextDoc.thumbnail) {
    const compactedThumb = await compactThumbnailIfOversized(nextDoc.thumbnail);
    if (compactedThumb) {
      nextDoc.thumbnail = compactedThumb;
    } else {
      delete nextDoc.thumbnail;
      delete nextDoc.thumbnailVersion;
    }
  }

  return nextDoc;
}

async function prepareVersionsForCloudSave(fileId, versions) {
  if (!Array.isArray(versions)) return [];
  const inFlightMap = new Map();
  const out = [];
  for (const v of versions) {
    if (!v || typeof v !== "object") continue;
    if (v.snapshot && typeof v.snapshot === "object") {
      const nextSnap = await prepareDocForCloudSave(fileId, v.snapshot, {
        stripThumbnail: true,
        inFlightMap,
      });
      if (nextSnap && typeof nextSnap === "object") {
        delete nextSnap.versions;
      }
      out.push({ ...v, snapshot: nextSnap });
    } else {
      out.push(v);
    }
  }
  return out;
}

async function fetchWithTransientRetry(url, options, maxAttempts = 2) {
  let lastRes = null;
  for (let i = 0; i < maxAttempts; i += 1) {
    const res = await fetch(url, options);
    lastRes = res;
    if (res.status < 500 || i === maxAttempts - 1) return res;
    await new Promise((r) => setTimeout(r, 300 * (i + 1)));
  }
  return lastRes;
}

async function remoteSaveFile(id, doc, shareToken = "") {
  try {
    const preparedDoc = await prepareDocForCloudSave(id, doc);
    const res = await fetchWithTransientRetry(
      withShareQuery(`/api/cloud/files/${id}`, shareToken),
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: preparedDoc }),
      },
    );
    if (!res.ok) {
      const serverMessage = await readServerErrorMessage(res);
      recordSaveError(
        classifySaveFailure({ res, serverMessage, fileId: id, kind: "doc" }),
      );
      return false;
    }
    clearSaveErrorOnSuccess();
    return true;
  } catch (error) {
    recordSaveError(classifySaveFailure({ error, fileId: id, kind: "doc" }));
    return false;
  }
}

async function remoteDeleteFile(id) {
  try {
    const res = await fetch(`/api/cloud/files/${id}`, { method: "DELETE" });
    return res.ok;
  } catch (error) {
    console.error("canvas-tool: deleteFile failed", error);
    return false;
  }
}

/** The file's version history from D1 `versions` column. */
async function remoteLoadVersions(id, shareToken = "") {
  try {
    const res = await fetch(withShareQuery(`/api/cloud/files/${id}`, shareToken), {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data?.versions) ? data.versions : [];
    }
    return [];
  } catch (error) {
    console.error("canvas-tool: loadVersions failed", error);
    return [];
  }
}

/** Persist ONLY the version list (single-column update). */
async function remoteSaveVersions(id, versions, shareToken = "") {
  const safeVersions = Array.isArray(versions) ? versions : [];
  try {
    const preparedVersions = await prepareVersionsForCloudSave(id, safeVersions);
    const res = await fetchWithTransientRetry(
      withShareQuery(`/api/cloud/files/${id}`, shareToken),
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "versions",
          versions: preparedVersions,
        }),
      },
    );
    if (!res.ok) {
      const serverMessage = await readServerErrorMessage(res);
      recordSaveError(
        classifySaveFailure({ res, serverMessage, fileId: id, kind: "versions" }),
      );
      return false;
    }
    clearSaveErrorOnSuccess();
    return true;
  } catch (error) {
    recordSaveError(classifySaveFailure({ error, fileId: id, kind: "versions" }));
    return false;
  }
}

async function remoteCreateFromDoc(title, doc, swatch, versions = null) {
  const id = newFileId();
  try {
    const preparedDoc = await prepareDocForCloudSave(id, {
      ...doc,
      id,
      title,
      updatedAt: new Date().toISOString(),
    });
    const preparedVersions = Array.isArray(versions)
      ? await prepareVersionsForCloudSave(id, versions)
      : null;

    // Defer large version histories to PUT /api/cloud/files/[id] so gzip +
    // file_blobs overflow applies even when duplicating a large file.
    const versionsInlineSize = preparedVersions
      ? JSON.stringify(preparedVersions).length
      : 0;
    const deferVersions = Boolean(preparedVersions && versionsInlineSize > 450 * 1024);

    const res = await fetch("/api/cloud/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        doc: preparedDoc,
        share: ensureShareTokens({ access: "team", permission: "edit" }),
        archived: false,
        swatch: swatch ?? swatchFor(id),
        ...(preparedVersions ? { versions: deferVersions ? [] : preparedVersions } : {}),
      }),
    });
    if (!res.ok) {
      const serverMessage = await readServerErrorMessage(res);
      recordSaveError(
        classifySaveFailure({ res, serverMessage, fileId: id, kind: "create" }),
      );
      return null;
    }
    const data = await res.json();
    const meta = data?.meta ?? null;
    if (meta && deferVersions && preparedVersions) {
      await remoteSaveVersions(meta.id, preparedVersions);
    }
    clearSaveErrorOnSuccess();
    return meta;
  } catch (error) {
    recordSaveError(classifySaveFailure({ error, fileId: id, kind: "create" }));
    return null;
  }
}

async function remoteUpdateFileMeta(id, patch, shareToken = "") {
  const updates = {};
  if (patch.title !== undefined) updates.title = patch.title;
  if (patch.archived !== undefined) updates.archived = patch.archived;
  if (patch.share !== undefined) updates.share = patch.share;
  if (patch.swatch !== undefined) updates.swatch = patch.swatch;
  if (patch.thumbnail !== undefined) {
    const compacted = await compactThumbnailIfOversized(patch.thumbnail);
    if (compacted) updates.thumbnail = compacted;
  }
  if (Object.keys(updates).length === 0) return remoteLoadFileMeta(id, shareToken);
  try {
    const res = await fetchWithTransientRetry(
      withShareQuery(`/api/cloud/files/${id}`, shareToken),
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "meta", patch: updates }),
      },
    );
    if (!res.ok) {
      const serverMessage = await readServerErrorMessage(res);
      recordSaveError(
        classifySaveFailure({ res, serverMessage, fileId: id, kind: "meta" }),
      );
      return null;
    }
    clearSaveErrorOnSuccess();
    const data = await res.json();
    return data?.meta ?? null;
  } catch (error) {
    recordSaveError(classifySaveFailure({ error, fileId: id, kind: "meta" }));
    return null;
  }
}

// ===========================================================================
// Public API (all async; same names/semantics in both modes)
// ===========================================================================

let cloudSeededUserId = null;

/**
 * First-run seeding: locally, create the registry + sample docs if
 * absent; remotely, seed a private starter file into Cloudflare D1 for the
 * signed-in user only when they have zero files. Safe to call repeatedly.
 */
export async function ensureSeeded() {
  if (await isCloudConfigured()) {
    if (typeof window === "undefined") return;
    const session = await fetchAuthSession(false).catch(() => null);
    const uid = session?.user?.id;
    if (!uid || cloudSeededUserId === uid) return;
    try {
      const existing = await remoteListFiles();
      if (existing.length > 0) {
        cloudSeededUserId = uid;
        return;
      }
      const scratchpadMeta = sampleFiles.find((f) => f.isScratchpad) || sampleFiles[0];
      const docs = scratchpadMeta
        ? [
            {
              doc: sampleSeedDoc(scratchpadMeta),
              share: { access: "team", permission: "edit" },
              archived: false,
              swatch: scratchpadMeta.swatch,
            },
          ]
        : [];
      const res = await fetch("/api/cloud/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed", docs }),
      });
      if (res.ok) {
        cloudSeededUserId = uid;
      }
    } catch (_) {}
    return;
  }
  localEnsureSeeded();
}

/** All file entries (active and archived), newest-edited first. */
export async function listFiles() {
  if (await isCloudConfigured()) return remoteListFiles();
  const local = localListFiles();
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/files", { cache: "no-store" });
      if (res.ok) {
        const { files } = await res.json();
        if (Array.isArray(files) && files.length > 0) {
          const registry = readRegistry() ?? [];
          let changed = false;
          files.forEach((remoteFile) => {
            const idx = registry.findIndex((f) => f.id === remoteFile.id);
            if (idx === -1) {
              registry.unshift(remoteFile);
              changed = true;
            }
          });
          if (changed) {
            writeRegistry(registry);
            return localListFiles();
          }
        }
      }
    } catch (_) {}
  }
  return local;
}

/** One file entry, or null. */
export async function loadFileMeta(id) {
  if (await isCloudConfigured()) return remoteLoadFileMeta(id);
  const meta = localLoadFileMeta(id);
  if (!meta && typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/files/${id}`, { cache: "no-store" });
      if (res.ok) {
        const doc = await res.json();
        if (doc && doc.id) {
          localSaveFile(id, doc);
          return localLoadFileMeta(id);
        }
      }
    } catch (_) {}
  }
  return meta;
}

/** The stored document for `id`, or null when nothing is stored. */
export async function loadFile(id) {
  if (await isCloudConfigured()) return remoteLoadFile(id);
  let doc = localLoadFile(id);
  if (typeof window !== "undefined") {
    // Only pull from server if local has no doc, or if local is a blank placeholder
    // while the server file has nodes created via MCP
    const localEmpty =
      !doc ||
      (Object.keys(doc.nodes || {}).length === 0 && (!doc.pages || doc.pages.length <= 1));
    if (localEmpty) {
      try {
        const res = await fetch(`/api/files/${id}`, { cache: "no-store" });
        if (res.ok) {
          const remoteDoc = await res.json();
          if (remoteDoc && remoteDoc.id && remoteDoc.pages) {
            doc = remoteDoc;
            localSaveFile(id, remoteDoc);
          }
        }
      } catch (_) {}
    }
  }
  return doc;
}

/**
 * Persist a document and refresh its metadata (title follows the
 * document; updatedAt bumps). Creates the file entry when missing.
 * Never touches the file's version history.
 */
export function buildShowcasePayload(doc, rootNodeId) {
  if (!doc?.nodes?.[rootNodeId]) {
    return {
      rootIds: [rootNodeId],
      nodes: {},
      assets: {},
      tokens: doc?.tokens || [],
      components: [],
    };
  }

  const docAssets = doc.assets || {};
  const nodesMap = {};
  const assetsMap = {};
  const includedCompIds = new Set();
  const componentsList = [];

  const collectAssets = (sn) => {
    const imgAssetId = sn.image?.assetId;
    const fillAssetId = sn.style?.fill?.assetId;
    if (imgAssetId && docAssets[imgAssetId]) assetsMap[imgAssetId] = docAssets[imgAssetId];
    if (fillAssetId && docAssets[fillAssetId]) assetsMap[fillAssetId] = docAssets[fillAssetId];
    if (Array.isArray(sn.style?.fills)) {
      for (const f of sn.style.fills) {
        if (f?.assetId && docAssets[f.assetId]) {
          assetsMap[f.assetId] = docAssets[f.assetId];
        }
      }
    }
  };

  const addSubtree = (entryId, isShowcaseRoot = false) => {
    const ids = subtreeIds(doc.nodes, entryId);
    for (const sid of ids) {
      if (nodesMap[sid]) continue;
      const sn = doc.nodes[sid];
      if (!sn) continue;
      const cloned = JSON.parse(JSON.stringify(sn));
      if (isShowcaseRoot && sid === entryId) {
        cloned.parentId = null;
        cloned.x = 0;
        cloned.y = 0;
        cloned.position = { x: 0, y: 0 };
      }
      nodesMap[sid] = cloned;
      collectAssets(sn);
      if (sn.componentRef?.componentId) {
        includedCompIds.add(sn.componentRef.componentId);
      }
    }
  };

  addSubtree(rootNodeId, true);

  if (includedCompIds.size > 0 && Array.isArray(doc.components)) {
    for (const comp of doc.components) {
      if (!comp || !includedCompIds.has(comp.id)) continue;
      componentsList.push(JSON.parse(JSON.stringify(comp)));
      const vars = Array.isArray(comp.variations) ? comp.variations : [];
      for (const v of vars) {
        for (const stKey of ["initial", "hover", "pressed"]) {
          const stRootId = v?.states?.[stKey]?.rootNodeId;
          if (stRootId && doc.nodes[stRootId]) {
            addSubtree(stRootId, false);
          }
        }
      }
    }
  }

  return {
    rootIds: [rootNodeId],
    nodes: nodesMap,
    assets: assetsMap,
    tokens: doc.tokens || [],
    components: componentsList,
  };
}

async function syncShowcasedFrames(fileId, doc) {
  if (typeof window === "undefined" || !doc?.nodes) return;
  const showcased = Object.values(doc.nodes).filter(
    (n) => n && n.type === "frame" && (n.isShowcased || n.showcaseId),
  );
  if (showcased.length === 0) return;

  for (const node of showcased) {
    try {
      const box = absoluteRect(doc.nodes, node.id);
      const domEl = document.querySelector(`[data-node-id="${node.id}"]`);
      const domW = domEl ? Math.round(domEl.offsetWidth || 0) : 0;
      const domH = domEl ? Math.round(domEl.offsetHeight || 0) : 0;
      const width = Math.max(
        1,
        node.size?.w?.kind === "fit" && domW > 0
          ? domW
          : Math.round(box?.w || domW || node.size?.w?.px || 400),
      );
      const height = Math.max(
        1,
        node.size?.h?.kind === "fit" && domH > 0
          ? domH
          : Math.round(box?.h || domH || node.size?.h?.px || 300),
      );

      const payload = buildShowcasePayload(doc, node.id);

      await fetch("/api/showcase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileId: fileId || doc.id || "default",
          nodeId: node.id,
          name: node.name || "Untitled Frame",
          thumbnailUrl: null,
          payload,
          width,
          height,
        }),
      });
    } catch (_) {
      // Non-fatal: save already succeeded; showcase sync retries on next save
    }
  }
}

export async function saveFile(id, doc) {
  if (await isCloudConfigured()) {
    const res = await remoteSaveFile(id, doc);
    if (res) void syncShowcasedFrames(id, doc);
    return res;
  }
  const ok = localSaveFile(id, doc);
  if (typeof window !== "undefined") {
    try {
      await fetch(`/api/files/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(doc),
      });
    } catch (_) {}
    if (ok) void syncShowcasedFrames(id, doc);
  }
  return ok;
}

/** The file's version history (M7), newest first; [] when none. */
export async function loadVersions(id) {
  return (await isCloudConfigured())
    ? remoteLoadVersions(id)
    : localLoadVersions(id);
}

/** Persist the file's version history (M7), leaving the doc untouched. */
export async function saveVersions(id, versions) {
  if (await isCloudConfigured()) return remoteSaveVersions(id, versions);
  return localSaveVersions(id, versions);
}

/** Create a new blank file; returns its registry entry (or null). */
export async function createFile(title = "Untitled") {
  if (await isCloudConfigured()) {
    return remoteCreateFromDoc(title, createBlankDoc(newFileId(), title), null);
  }
  return localCreateFile(title);
}

/** Load document + metadata + access status ({ status, doc, meta, versions }). */
export async function loadFileWithAccess(id, shareToken = "") {
  if (await isCloudConfigured()) {
    return remoteLoadFileWithStatus(id, shareToken);
  }
  const doc = await loadFile(id);
  let meta = await loadFileMeta(id);
  if (!doc) {
    return { status: "not_found", doc: null, meta: null, versions: [] };
  }
  if (meta && (!meta.share?.viewToken || !meta.share?.editToken || meta.share.viewToken === meta.share.editToken)) {
    meta = localUpdateFileMeta(id, { share: ensureShareTokens(meta.share) }) ?? meta;
  }
  const versions = await loadVersions(id);
  const token = resolveShareToken(shareToken);
  const share = ensureShareTokens(meta?.share);
  if (token) {
    if (token !== share.viewToken && token !== share.editToken) {
      return { status: "forbidden", doc: null, meta: null, versions: [] };
    }
    if (token === share.viewToken) {
      return {
        status: "ok",
        doc,
        meta: meta
          ? { ...meta, role: "view", canEdit: false, isOwner: false }
          : { role: "view", canEdit: false, isOwner: false, share },
        versions,
      };
    }
    if (share.access === "private") {
      return { status: "forbidden", doc: null, meta: null, versions: [] };
    }
    const canEdit = share.permission === "edit";
    return {
      status: "ok",
      doc,
      meta: meta
        ? { ...meta, role: canEdit ? "edit" : "view", canEdit, isOwner: false }
        : { role: canEdit ? "edit" : "view", canEdit, isOwner: false, share },
      versions,
    };
  }
  return {
    status: "ok",
    doc,
    meta: meta ? { ...meta, role: "owner", canEdit: true, isOwner: true } : meta,
    versions,
  };
}

/** Copy a file (or shared document snapshot) into the active user's workspace. */
export async function duplicateFile(id, sourceDocOverride = null, sourceTitleOverride = null) {
  if (await isCloudConfigured()) {
    if (sourceDocOverride) {
      const baseTitle = sourceTitleOverride || sourceDocOverride.title || "Untitled";
      return remoteCreateFromDoc(`${baseTitle} copy`, sourceDocOverride, null, []);
    }
    const meta = await remoteLoadFileMeta(id);
    const doc = await remoteLoadFile(id);
    if (!meta || !doc) return null;
    const versions = await remoteLoadVersions(id);
    return remoteCreateFromDoc(`${meta.title} copy`, doc, meta.swatch, versions);
  }
  return localDuplicateFile(id);
}

/** Patch a file entry (rename / archive / share settings). */
export async function updateFileMeta(id, patch) {
  return (await isCloudConfigured())
    ? remoteUpdateFileMeta(id, patch)
    : localUpdateFileMeta(id, patch);
}

/** Permanently delete a file from storage (Cloudflare D1 or local). */
export async function deleteFile(id) {
  if (await isCloudConfigured()) {
    return remoteDeleteFile(id);
  }
  const ok = localDeleteFile(id);
  if (typeof window !== "undefined") {
    try {
      await fetch(`/api/files/${id}`, { method: "DELETE" });
    } catch (_) {}
  }
  return ok;
}
