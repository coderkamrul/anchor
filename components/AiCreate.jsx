"use client";

/**
 * Multi-Provider AI Design Assistant & Toolbar Button.
 *
 * Exports:
 * - default export `AiCreateButtons`: compact iridescent sparkle AI button in toolbar
 * - `AiChatFloating`: compact bottom-center floating composer/chat
 * - `AiChatSidebar`: stacked right sidebar docked next to RightSidebar
 * - `AiSettingsHost`: renders AiSettingsModal backed by localStorage settings
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ImagePlus,
  Loader2,
  Menu,
  MessageSquare,
  PanelBottom,
  PanelRight,
  Paperclip,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  Settings,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { createNode, useEditorStore } from "@/lib/store";
import * as G from "@/lib/geometry";
import {
  AI_PROVIDERS,
  createEmptyChatThread,
  deleteAiThreadFromDb,
  deriveLocalChatTitle,
  fetchAiThreadsFromDb,
  getActiveKeysForProvider,
  getAvailableModels,
  loadAiSettings,
  loadAiThreadsLocal,
  resolveActiveModelKey,
  saveAiSettings,
  saveAiSettingsToDb,
  saveAiThreadToDb,
  saveAiThreadsLocal,
  syncAiSettingsWithDb,
  uploadChatImageToCloud,
} from "@/lib/ai-models";
import {
  applyCanvasPayloadToDoc,
  buildCanvasContext,
  buildDetailedInspectContext,
  parseAiCanvasArtifacts,
  preloadCanvasImageDimensions,
  svgMarkupDimensions,
} from "@/lib/ai-canvas";
import { MAX_PLACED_EDGE, capSize } from "@/lib/images";
import { parseHtmlToCanvasNodes } from "@/lib/htmlToCanvasNodes";
import AiSettingsModal, { discoverModelsForProvider } from "./AiSettingsModal";
import { useSession } from "@/lib/auth";

// ---------------------------------------------------------------------------
// Shared client state across Floating Bar <-> Stacked Sidebar <-> Settings Modal
// ---------------------------------------------------------------------------

const listeners = new Set();
let sharedState = {
  settings: null,
  fileId: null,
  threads: [],
  activeThreadId: null,
  threadDrawerOpen: false,
  messages: null,
  draft: "",
  attachments: [],
  busy: false,
  busyStartedAt: null,
  busyModelName: "",
  busyStage: "",
  busyThinking: "",
  busyThinkingStartedAt: null,
  busyThinkingEndedAt: null,
  busyStreamText: "",
  busyActionCount: 0,
  busyLayerCount: 0,
  busyTargetedLayers: [],
  busyPlan: [],
  historyExpanded: true,
  previewImage: null,
  previewText: null,
  buildMode: "fast",
};
let activeRequestId = 0;
let stoppedRequestId = 0;
let activeAbortController = null;
let autoDiscoveredOnce = false;
const dbSyncedFiles = new Set();

const CHAT_IMAGE_DRAG_MIME = "application/x-anchor-chat-image";

function attachExistingChatImage(rawJson) {
  if (!rawJson) return false;
  let parsed = null;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return false;
  }
  const src = parsed?.url || parsed?.dataUrl || "";
  if (!src) return false;
  updateShared((prev) => {
    const exists = prev.attachments.some((a) => {
      if (a?.kind !== "image") return false;
      if (parsed.url && a.url && a.url === parsed.url) return true;
      return (a.url || a.dataUrl) === src;
    });
    if (exists) return prev;
    return {
      ...prev,
      attachments: [
        ...prev.attachments,
        {
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: "image",
          name: parsed.name || "reference.png",
          mimeType: parsed.mimeType || "image/png",
          size: Number(parsed.size) || 0,
          url: parsed.url || null,
          dataUrl: parsed.dataUrl || parsed.url,
        },
      ],
    };
  });
  return true;
}

function canAcceptComposerDrop(e) {
  const types = e.dataTransfer?.types;
  if (!types) return false;
  return types.includes("Files") || types.includes(CHAT_IMAGE_DRAG_MIME);
}

function handleComposerDrop(e, handleFiles) {
  const chatImgRaw = e.dataTransfer?.getData?.(CHAT_IMAGE_DRAG_MIME);
  if (chatImgRaw) {
    e.preventDefault();
    attachExistingChatImage(chatImgRaw);
    return;
  }
  if (e.dataTransfer?.files?.length) {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  }
}

function AiImagePreviewModal() {
  const { previewImage } = useSharedAiState();

  useEffect(() => {
    if (!previewImage?.src) return;
    const onKey = (e) => {
      if (e.key === "Escape") updateShared({ previewImage: null });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewImage?.src]);

  if (!previewImage?.src) return null;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 backdrop-blur-sm p-6"
      role="dialog"
      aria-modal="true"
      aria-label={previewImage.name || "Image preview"}
      onClick={() => updateShared({ previewImage: null })}
    >
      <button
        type="button"
        aria-label="Close preview"
        onClick={(e) => {
          e.stopPropagation();
          updateShared({ previewImage: null });
        }}
        className="fixed top-5 right-5 z-[10001] w-10 h-10 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
      >
        <X size={20} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={previewImage.src}
        alt={previewImage.name || "Reference preview"}
        className="max-w-[92vw] max-h-[88vh] object-contain rounded-lg shadow-2xl select-none"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}

function AiTextPreviewModal() {
  const { previewText } = useSharedAiState();
  const [draftText, setDraftText] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!previewText) return;
    setDraftText(String(previewText.textContent || ""));
    setCopied(false);
    const onKey = (e) => {
      if (e.key === "Escape") updateShared({ previewText: null });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewText]);

  if (!previewText) return null;
  const lineCount = draftText ? draftText.split(/\r?\n/).length : 0;

  const handleSave = () => {
    if (!previewText.editable || !previewText.id) {
      updateShared({ previewText: null });
      return;
    }
    const nextSizeLabel = `${lineCount} lines · ${(draftText.length / 1024).toFixed(1)}KB`;
    updateShared((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) =>
        a.id === previewText.id ? { ...a, textContent: draftText, sizeLabel: nextSizeLabel } : a,
      ),
      previewText: null,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={previewText.name || "Text attachment"}
      onClick={() => updateShared({ previewText: null })}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2 min-w-0">
            <Paperclip size={14} className="text-[var(--accent)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--text-1)] truncate">
              {previewText.name || "pasted-prompt.txt"}
            </span>
            <span className="text-[10.5px] text-[var(--text-2)] shrink-0">
              {lineCount} lines · {draftText.length} chars
            </span>
          </div>
          <button
            type="button"
            onClick={() => updateShared({ previewText: null })}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-3">
          <textarea
            value={draftText}
            readOnly={!previewText.editable}
            onChange={(e) => setDraftText(e.target.value)}
            rows={16}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-content)] p-3 font-mono text-[11.5px] leading-relaxed text-[var(--text-1)] outline-none focus:border-[var(--accent)] resize-y"
          />
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[var(--line)] bg-[var(--surface-content)]">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(draftText).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] text-[11px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateShared({ previewText: null })}
              className="h-7 px-3 rounded-lg border border-[var(--line)] text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              {previewText.editable ? "Cancel" : "Close"}
            </button>
            {previewText.editable && (
              <button
                type="button"
                onClick={handleSave}
                className="h-7 px-3 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[11px] font-medium hover:opacity-90 cursor-pointer"
              >
                Save Changes
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function resolveCurrentFileId() {
  const st = useEditorStore.getState();
  return String(st.fileId || st.doc?.id || "default");
}

function ensureInitialized() {
  if (typeof window === "undefined") return;
  if (sharedState.settings === null) {
    const loaded = loadAiSettings();
    sharedState.settings = loaded;
    useEditorStore.getState().setAiWidgetMode(loaded.widgetMode);
    useEditorStore.getState().setAiSidebarWidth(loaded.sidebarWidth);
  }
  const currentFileId = resolveCurrentFileId();
  if (sharedState.fileId !== currentFileId || sharedState.messages === null) {
    let localThreads = loadAiThreadsLocal(currentFileId);
    if (localThreads.length === 0) {
      localThreads = [createEmptyChatThread(currentFileId, "New chat")];
      saveAiThreadsLocal(currentFileId, localThreads);
    }
    const active = localThreads[0];
    sharedState = {
      ...sharedState,
      fileId: currentFileId,
      threads: localThreads,
      activeThreadId: active.id,
      threadDrawerOpen: false,
      messages: active.messages || [],
    };
  }
}

async function syncThreadsForFile(fileId) {
  if (typeof window === "undefined" || !fileId || dbSyncedFiles.has(fileId)) return;
  dbSyncedFiles.add(fileId);
  const { persistence, chats } = await fetchAiThreadsFromDb(fileId);
  if (resolveCurrentFileId() !== fileId) return;
  if (persistence !== "d1" && chats.length === 0) return;

  const localThreads = loadAiThreadsLocal(fileId);
  const byId = new Map();
  for (const c of chats) {
    if (c?.id) byId.set(c.id, c);
  }
  for (const lt of localThreads) {
    if (!lt?.id) continue;
    const dbItem = byId.get(lt.id);
    if (!dbItem) {
      if ((lt.messages || []).length > 0) {
        byId.set(lt.id, lt);
        saveAiThreadToDb(fileId, lt);
      }
    } else if ((lt.updatedAt || 0) > (dbItem.updatedAt || 0) && (lt.messages || []).length >= (dbItem.messages || []).length) {
      byId.set(lt.id, lt);
    }
  }

  let merged = [...byId.values()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (merged.length === 0) {
    merged = [createEmptyChatThread(fileId, "New chat")];
  }
  saveAiThreadsLocal(fileId, merged);

  const curActiveId = sharedState.activeThreadId;
  const active = merged.find((t) => t.id === curActiveId) || merged[0];
  updateShared({
    fileId,
    threads: merged,
    activeThreadId: active.id,
    messages: active.messages || [],
  });
}

function getActiveThread(state = sharedState) {
  const list = state.threads || [];
  return list.find((t) => t.id === state.activeThreadId) || list[0] || null;
}

function persistActiveThread(nextMessages, nextTitle = null, targetThreadId = null) {
  ensureInitialized();
  const fileId = sharedState.fileId || resolveCurrentFileId();
  const tid = targetThreadId || sharedState.activeThreadId;
  const now = Date.now();
  const existingThreads = sharedState.threads || [];
  let updatedThread = null;
  let nextThreads = existingThreads.map((t) => {
    if (t.id !== tid) return t;
    updatedThread = {
      ...t,
      ...(nextTitle ? { title: nextTitle } : {}),
      messages: nextMessages,
      updatedAt: now,
    };
    return updatedThread;
  });
  if (!updatedThread) {
    updatedThread = {
      ...createEmptyChatThread(fileId, nextTitle || "New chat"),
      id: tid || `chat-${now.toString(36)}`,
      messages: nextMessages,
      updatedAt: now,
    };
    nextThreads = [updatedThread, ...nextThreads];
  }
  saveAiThreadsLocal(fileId, nextThreads);
  if ((updatedThread.messages || []).length > 0 || (updatedThread.title && updatedThread.title !== "New chat")) {
    saveAiThreadToDb(fileId, updatedThread);
  }
  updateShared({
    threads: nextThreads,
    activeThreadId: updatedThread.id,
    ...(sharedState.activeThreadId === updatedThread.id || !sharedState.activeThreadId
      ? { messages: nextMessages }
      : {}),
  });
}

function startNewChatThread() {
  ensureInitialized();
  const fileId = sharedState.fileId || resolveCurrentFileId();
  const cur = getActiveThread();
  if (cur && (cur.messages || []).length === 0 && !sharedState.busy) {
    updateShared({ threadDrawerOpen: false });
    return;
  }
  const fresh = createEmptyChatThread(fileId, "New chat");
  const nextThreads = [fresh, ...(sharedState.threads || [])];
  saveAiThreadsLocal(fileId, nextThreads);
  updateShared({
    threads: nextThreads,
    activeThreadId: fresh.id,
    messages: [],
    threadDrawerOpen: false,
    historyExpanded: true,
    draft: "",
    attachments: [],
  });
}

function switchChatThread(threadId) {
  ensureInitialized();
  const target = (sharedState.threads || []).find((t) => t.id === threadId);
  if (!target) return;
  updateShared({
    activeThreadId: target.id,
    messages: target.messages || [],
    threadDrawerOpen: false,
    historyExpanded: true,
  });
}

function deleteChatThread(threadId) {
  ensureInitialized();
  const fileId = sharedState.fileId || resolveCurrentFileId();
  const remaining = (sharedState.threads || []).filter((t) => t.id !== threadId);
  const nextThreads =
    remaining.length > 0 ? remaining : [createEmptyChatThread(fileId, "New chat")];
  saveAiThreadsLocal(fileId, nextThreads);
  deleteAiThreadFromDb(fileId, threadId);
  const active =
    sharedState.activeThreadId === threadId
      ? nextThreads[0]
      : nextThreads.find((t) => t.id === sharedState.activeThreadId) || nextThreads[0];
  updateShared({
    threads: nextThreads,
    activeThreadId: active.id,
    messages: active.messages || [],
  });
}

function getSharedSnapshot() {
  ensureInitialized();
  return sharedState;
}

const SERVER_SNAPSHOT = {
  settings: null,
  fileId: null,
  threads: [],
  activeThreadId: null,
  threadDrawerOpen: false,
  messages: [],
  draft: "",
  attachments: [],
  busy: false,
  busyStartedAt: null,
  busyModelName: "",
  busyStage: "",
  busyThinking: "",
  busyThinkingStartedAt: null,
  busyThinkingEndedAt: null,
  busyStreamText: "",
  busyActionCount: 0,
  busyLayerCount: 0,
  busyTargetedLayers: [],
  busyPlan: [],
  historyExpanded: true,
  previewImage: null,
  previewText: null,
  buildMode: "fast",
};

function updateShared(patch) {
  ensureInitialized();
  sharedState =
    typeof patch === "function" ? patch(sharedState) : { ...sharedState, ...patch };
  for (const l of listeners) l();
}

function useSharedAiState() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSharedSnapshot,
    () => SERVER_SNAPSHOT,
  );
}

function updateSettingsEverywhere(nextSettings) {
  const prevOwner = sharedState.settings?.ownerUserId || loadAiSettings().ownerUserId || null;
  const enriched =
    nextSettings && typeof nextSettings === "object" && !nextSettings.ownerUserId && prevOwner
      ? { ...nextSettings, ownerUserId: prevOwner }
      : nextSettings;
  const saved = saveAiSettings(enriched);
  useEditorStore.getState().setAiWidgetMode(saved.widgetMode);
  useEditorStore.getState().setAiSidebarWidth(saved.sidebarWidth);
  updateShared({ settings: saved });
  void saveAiSettingsToDb(saved);
}

/**
 * Downscale multi-MB reference images cleanly for fast, reliable multimodal AI
 * vision requests (avoiding huge payloads, slow D1 saves, or stack overflows).
 */
function optimizeImageDataUrlForAi(dataUrl, mimeType = "image/png", maxEdge = 1600, maxLength = 1_100_000) {
  if (typeof window === "undefined" || !dataUrl || dataUrl.length <= maxLength) {
    return Promise.resolve(dataUrl);
  }
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width || 1200;
        const h = img.naturalHeight || img.height || 800;
        const scale = Math.min(1, maxEdge / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        const outMime = mimeType === "image/webp" ? "image/webp" : "image/jpeg";
        let compressed = canvas.toDataURL(outMime, 0.86);
        if (compressed.length > maxLength) {
          compressed = canvas.toDataURL("image/jpeg", 0.72);
        }
        resolve(compressed && compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function readFileAsAttachment(file, fileId = null) {
  return new Promise((resolve) => {
    const isSvg =
      file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg");
    const isText =
      file.type === "text/plain" ||
      file.type === "text/markdown" ||
      /\.(txt|md)$/i.test(file.name);
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const attId = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    if (isText) {
      const reader = new FileReader();
      reader.onload = () => {
        const textContent = String(reader.result || "");
        const lines = textContent.split(/\r?\n/).length;
        resolve({
          id: attId,
          name: file.name,
          kind: "text",
          mimeType: "text/plain",
          sizeLabel: `${lines} lines · ${sizeLabel}`,
          textContent,
        });
      };
      reader.readAsText(file);
      return;
    }

    if (isSvg) {
      const reader = new FileReader();
      reader.onload = async () => {
        const svgText = String(reader.result || "");
        const s = svgText.indexOf("<svg");
        const e = svgText.lastIndexOf("</svg>");
        const cleanSvg =
          s >= 0 && e >= 0
            ? svgText.slice(s, e + 6).replace(/<script[\s\S]*?<\/script>/gi, "")
            : svgText;
        const cloudUrl = fileId ? await uploadChatImageToCloud(file, fileId, attId) : null;
        resolve({
          id: attId,
          name: file.name,
          kind: "svg",
          mimeType: "image/svg+xml",
          sizeLabel,
          svgText: cleanSvg,
          dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(cleanSvg)}`,
          ...(cloudUrl ? { url: cloudUrl } : {}),
        });
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const rawDataUrl = String(reader.result || "");
      const [cloudUrl, aiDataUrl] = await Promise.all([
        fileId ? uploadChatImageToCloud(file, fileId, attId) : Promise.resolve(null),
        optimizeImageDataUrlForAi(rawDataUrl, file.type || "image/png"),
      ]);
      resolve({
        id: attId,
        name: file.name,
        kind: "image",
        mimeType: aiDataUrl.startsWith("data:image/jpeg") ? "image/jpeg" : file.type || "image/png",
        sizeLabel,
        dataUrl: aiDataUrl,
        ...(cloudUrl ? { url: cloudUrl } : {}),
      });
    };
    reader.readAsDataURL(file);
  });
}

function insertSvgMarkupsIntoCanvas(svgList, name = "AI SVG") {
  const markups = (Array.isArray(svgList) ? svgList : [svgList]).filter(Boolean);
  if (markups.length === 0) return 0;
  const st = useEditorStore.getState();
  if (!st.doc || st.previewVersionId) return 0;

  const centre = G.screenToCanvas(st.viewport, {
    x: st.canvasSize.w / 2,
    y: st.canvasSize.h / 2,
  });

  const result = st.applyAiDocChanges((doc, page) => {
    let parentId = G.findFrameAtPoint(doc.nodes, page, centre);
    if (parentId && doc.nodes[parentId]?.layout?.mode === "flex") {
      parentId = null;
    }
    const createdIds = [];
    let totalCount = Object.keys(doc.nodes || {}).length + 1;
    let firstBounds = null;

    markups.forEach((rawSvg, idx) => {
      const dims = svgMarkupDimensions(rawSvg);
      const placed = capSize(dims.w, dims.h, MAX_PLACED_EDGE);
      const prepared = rawSvg.includes("currentColor")
        ? rawSvg.replace(/currentColor/g, "#18181B")
        : rawSvg;
      while (doc.nodes?.[`node-${totalCount}`]) totalCount += 1;
      const id = `node-${totalCount++}`;
      const posX = Math.round(centre.x - placed.w / 2) + idx * (placed.w + 24);
      const posY = Math.round(centre.y - placed.h / 2);

      const node = {
        id,
        type: "svg",
        name: markups.length > 1 ? `${String(name || "AI SVG").slice(0, 36)} ${idx + 1}` : String(name || "AI SVG").slice(0, 48),
        parentId: parentId ?? null,
        childIds: [],
        position: { x: posX, y: posY },
        size: {
          w: { kind: "fixed", px: placed.w },
          h: { kind: "fixed", px: placed.h },
        },
        layout: { mode: "none" },
        style: {},
        viewBox: dims.viewBox || `0 0 ${placed.w} ${placed.h}`,
        svgMarkup: prepared,
      };
      doc.nodes[id] = node;
      if (parentId && doc.nodes[parentId]) {
        doc.nodes[parentId].childIds = [...(doc.nodes[parentId].childIds || []), id];
      } else {
        page.rootNodeIds = [...(page.rootNodeIds || []), id];
      }
      createdIds.push(id);
      if (!firstBounds) {
        firstBounds = { x: posX, y: posY, w: placed.w, h: placed.h };
      }
    });

    return {
      appliedCount: createdIds.length,
      createdRootIds: parentId ? [] : createdIds,
      createdNodeIds: createdIds,
      createdBounds: firstBounds,
      summary:
        createdIds.length === 1
          ? `Inserted SVG onto canvas`
          : `Inserted ${createdIds.length} SVGs onto canvas`,
    };
  });

  if (result?.appliedCount > 0) {
    st.setActiveTool("move");
    st.showToast?.({ message: result.summary });
    return result.appliedCount;
  }
  return 0;
}

function insertSvgMarkupIntoCanvas(svgMarkup, name = "AI SVG") {
  return insertSvgMarkupsIntoCanvas([svgMarkup], name) > 0;
}

function insertHtmlMarkupIntoCanvas(htmlMarkup, preferredIds = []) {
  if (!htmlMarkup || typeof window === "undefined") return 0;
  const st = useEditorStore.getState();
  if (!st.doc || st.previewVersionId) return 0;

  let clip = null;
  try {
    clip = parseHtmlToCanvasNodes(htmlMarkup);
  } catch {
    clip = null;
  }
  if (!clip || !Array.isArray(clip.rootIds) || clip.rootIds.length === 0 || !clip.nodes) {
    return 0;
  }

  const origin = G.screenToCanvas(st.viewport, {
    x: st.canvasSize.w / 2,
    y: st.canvasSize.h / 2,
  });

  const result = st.applyAiDocChanges((doc, page) => {
    const idMap = new Map();
    let seq = Object.keys(doc.nodes || {}).length + 1;
    const allocId = () => {
      while (doc.nodes?.[`node-${seq}`] || [...idMap.values()].includes(`node-${seq}`)) {
        seq += 1;
      }
      const nid = `node-${seq}`;
      seq += 1;
      return nid;
    };

    for (const oldId of Object.keys(clip.nodes)) {
      idMap.set(oldId, allocId());
    }

    let targetParentId = null;
    if (Array.isArray(preferredIds) && preferredIds[0] && doc.nodes?.[preferredIds[0]]) {
      const candidate = doc.nodes[preferredIds[0]];
      if (candidate.type === "frame") targetParentId = candidate.id;
    }

    const createdRootIds = [];
    const createdNodeIds = [];
    let firstBounds = null;

    for (const [oldId, rawNode] of Object.entries(clip.nodes)) {
      const newId = idMap.get(oldId);
      const isClipRoot = clip.rootIds.includes(oldId);
      const cloned = structuredClone(rawNode);
      cloned.id = newId;
      cloned.parentId = isClipRoot
        ? targetParentId
        : rawNode.parentId
          ? idMap.get(rawNode.parentId) || null
          : null;
      cloned.childIds = (rawNode.childIds || []).map((c) => idMap.get(c)).filter(Boolean);

      if (isClipRoot && !targetParentId) {
        const w = cloned.size?.w?.px || 640;
        const h = cloned.size?.h?.px || 360;
        const x = Math.round(origin.x - w / 2) + createdRootIds.length * 48;
        const y = Math.round(origin.y - h / 2);
        cloned.position = { x, y };
        if (!firstBounds) firstBounds = { x, y, w, h };
      }

      doc.nodes[newId] = cloned;
      createdNodeIds.push(newId);
      if (isClipRoot) {
        createdRootIds.push(newId);
        if (targetParentId && doc.nodes[targetParentId]) {
          doc.nodes[targetParentId].childIds = [
            ...(doc.nodes[targetParentId].childIds || []),
            newId,
          ];
        } else {
          page.rootNodeIds = [...(page.rootNodeIds || []), newId];
        }
      }
    }

    return {
      appliedCount: createdRootIds.length,
      createdRootIds: targetParentId ? [] : createdRootIds,
      createdNodeIds,
      createdBounds: firstBounds,
      summary: `Converted HTML layout (${createdNodeIds.length} layers) onto canvas`,
    };
  });

  if (result?.appliedCount > 0 && result.createdBounds && st.canvasSize?.w > 200) {
    const fitted = G.fitViewport(result.createdBounds, st.canvasSize, 72, {
      left: 260,
      right: st.aiWidgetMode === "sidebar" ? (st.aiSidebarWidth || 360) + 290 : 290,
      top: 56,
      bottom: st.aiWidgetMode === "floating" ? 130 : 56,
    });
    st.setViewport({
      x: fitted.x,
      y: fitted.y,
      zoom: Math.min(1, Math.max(0.45, fitted.zoom)),
    });
    st.showToast?.({ message: result.summary });
  }
  return result?.appliedCount || 0;
}

function collectSubtreeIds(nodes, rootIds) {
  const out = [];
  const seen = new Set();
  const stack = [...(rootIds || [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seen.has(id) || !nodes?.[id]) continue;
    seen.add(id);
    out.push(id);
    const children = nodes[id].childIds || [];
    for (let i = children.length - 1; i >= 0; i -= 1) {
      stack.push(children[i]);
    }
  }
  return out;
}

function getSelectedLayerSummaries(doc, selection) {
  const nodes = doc?.nodes || {};
  return (selection || [])
    .map((id) => {
      const n = nodes[id];
      if (!n) return null;
      const wLabel =
        n.size?.w?.px != null
          ? Math.round(n.size.w.px)
          : n.size?.w?.kind === "fill"
            ? "Fill"
            : n.size?.w?.kind === "fit"
              ? "Fit"
              : n.w || "";
      const hLabel =
        n.size?.h?.px != null
          ? Math.round(n.size.h.px)
          : n.size?.h?.kind === "fill"
            ? "Fill"
            : n.size?.h?.kind === "fit"
              ? "Fit"
              : n.h || "";
      return {
        id: n.id,
        name: n.name || n.type || "Layer",
        type: n.type || "layer",
        dims: wLabel && hLabel ? `${wLabel}×${hLabel}` : "",
      };
    })
    .filter(Boolean);
}

function guessImageOrientation(node) {
  const w = Number(node?.w ?? node?.size?.w?.px ?? node?.width) || 0;
  const h = Number(node?.h ?? node?.size?.h?.px ?? node?.height) || 0;
  if (w > 0 && h > 0) {
    const ratio = w / h;
    if (ratio >= 1.25) return "landscape";
    if (ratio <= 0.8) return "portrait";
    return "square";
  }
  return "";
}

function isLikelyFakeImageUrl(url) {
  if (typeof url !== "string" || !url.trim()) return true;
  const s = url.trim().toLowerCase();
  return (
    s.includes("example.com") ||
    s.includes("placeholder") ||
    s.includes("your-image") ||
    s.includes("path/to/")
  );
}

/**
 * Walk an AI canvas payload and resolve any `imageQuery` slots (or empty `type: "image"`
 * nodes) into real public internet photos via `/api/stock-images`.
 */
async function resolveAiStockImagesInPayload(payload) {
  if (!payload || typeof payload !== "object") return 0;
  const slots = [];

  const visitFill = (fill, ownerNode) => {
    if (!fill || typeof fill !== "object") return;
    const isImgFill = fill.kind === "image" || Boolean(fill.imageQuery);
    if (!isImgFill) return;
    const q = String(fill.imageQuery || "").trim();
    const hasValidUrl = fill.assetId || !isLikelyFakeImageUrl(fill.url);
    if (q && !hasValidUrl) {
      slots.push({
        target: fill,
        query: q,
        orientation: guessImageOrientation(ownerNode),
        isNodeImage: false,
      });
    }
  };

  const visitNode = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "image") {
      if (!node.image || typeof node.image !== "object") node.image = {};
      const imgObj = node.image;
      const explicitQ = String(imgObj.imageQuery || node.imageQuery || "").trim();
      const hasAsset = Boolean(imgObj.assetId || node.assetId);
      const hasUrl = !isLikelyFakeImageUrl(imgObj.url || node.url);
      if (!hasAsset && (!hasUrl || explicitQ)) {
        const fallbackQ =
          explicitQ ||
          String(node.alt || node.name || "")
            .replace(/\b(image|img|photo|picture|bg|background|card|hero|placeholder)\b/gi, " ")
            .replace(/[-_]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
        if (fallbackQ) {
          slots.push({
            target: imgObj,
            owner: node,
            query: fallbackQ,
            orientation: guessImageOrientation(node),
            isNodeImage: true,
          });
        }
      }
    }
    if (node.fill) visitFill(node.fill, node);
    if (Array.isArray(node.fills)) node.fills.forEach((f) => visitFill(f, node));
    if (node.style?.fill) visitFill(node.style.fill, node);
    if (Array.isArray(node.style?.fills)) node.style.fills.forEach((f) => visitFill(f, node));
    if (Array.isArray(node.children)) node.children.forEach(visitNode);
    if (node.node && typeof node.node === "object") visitNode(node.node);
  };

  if (Array.isArray(payload.operations)) {
    for (const op of payload.operations) {
      if (!op || typeof op !== "object") continue;
      if (op.node) visitNode(op.node);
      if (Array.isArray(op.nodes)) op.nodes.forEach(visitNode);
      if (Array.isArray(op.children)) op.children.forEach(visitNode);
      if (op.patch) visitNode(op.patch);
      if (op.fill) visitFill(op.fill, op);
      if (Array.isArray(op.fills)) op.fills.forEach((f) => visitFill(f, op));
    }
  }
  if (Array.isArray(payload.nodes)) payload.nodes.forEach(visitNode);
  if (Array.isArray(payload.children)) payload.children.forEach(visitNode);
  if (payload.node) visitNode(payload.node);

  if (slots.length === 0) return 0;

  updateShared({ busyStage: `Finding ${slots.length} matching photo${slots.length > 1 ? "s" : ""}…` });

  const cache = new Map();
  const usedUrls = new Set();

  const fetchForQuery = async (query, orientation) => {
    const key = `${query.toLowerCase()}|${orientation}`;
    if (cache.has(key)) return cache.get(key);
    try {
      const params = new URLSearchParams({ q: query, count: "5" });
      if (orientation) params.set("orientation", orientation);
      const res = await fetch(`/api/stock-images?${params.toString()}`);
      if (!res.ok) {
        cache.set(key, []);
        return [];
      }
      const data = await res.json().catch(() => null);
      const imgs = Array.isArray(data?.images) ? data.images : [];
      cache.set(key, imgs);
      return imgs;
    } catch {
      cache.set(key, []);
      return [];
    }
  };

  let resolvedCount = 0;
  await Promise.all(
    slots.map(async (slot) => {
      const candidates = await fetchForQuery(slot.query, slot.orientation);
      const chosen =
        candidates.find((c) => c?.url && !usedUrls.has(c.url)) || candidates[0];
      if (!chosen?.url) return;
      usedUrls.add(chosen.url);
      slot.target.url = chosen.url;
      if (!slot.target.fit) slot.target.fit = "cover";
      if (slot.isNodeImage) {
        if (chosen.width > 0) slot.target.naturalWidth = chosen.width;
        if (chosen.height > 0) slot.target.naturalHeight = chosen.height;
        if (slot.owner) slot.owner.url = chosen.url;
      } else {
        slot.target.kind = "image";
      }
      resolvedCount += 1;
    }),
  );

  return resolvedCount;
}

function extractInitialBuildPlan(promptText = "", attachments = []) {
  const combined = [
    String(promptText || ""),
    ...(Array.isArray(attachments)
      ? attachments.filter((a) => a?.kind === "text" && a?.textContent).map((a) => a.textContent)
      : []),
  ]
    .filter(Boolean)
    .join("\n");
  const lines = combined.split(/\r?\n/);
  const headings = [];
  for (const line of lines) {
    const mNum = line.match(/^\s*\d+\.\s+([^\n:]{3,64})/);
    const mMd = line.match(/^\s*#{1,3}\s+([^\n:]{3,64})/);
    const title = (mNum?.[1] || mMd?.[1] || "").trim().replace(/[*_`]+/g, "");
    if (title && !headings.includes(title)) headings.push(title);
    if (headings.length >= 8) break;
  }
  const steps =
    headings.length >= 2
      ? headings
      : combined.trim().length > 100 || (Array.isArray(attachments) && attachments.length > 0)
        ? [
            "Analyze prompt & canvas context",
            "Build layout & components",
            "Apply styling, motion & responsive",
          ]
        : [];
  return steps.map((title, idx) => ({
    title,
    status: idx === 0 ? "in_progress" : "pending",
  }));
}

function applyPayloadToLiveCanvas(payload, preferredIds = []) {
  const st = useEditorStore.getState();
  if (!st.doc || st.previewVersionId || !payload) return null;
  const origin = G.screenToCanvas(st.viewport, {
    x: st.canvasSize.w / 2,
    y: st.canvasSize.h / 2,
  });
  const result = st.applyAiDocChanges((doc, page) =>
    applyCanvasPayloadToDoc(doc, page, payload, origin, preferredIds),
  );
  if (
    result?.appliedCount > 0 &&
    (result?.createdRootIds?.length > 0 || result?.nextActivePageId) &&
    result?.createdBounds &&
    st.canvasSize?.w > 200
  ) {
    // Focus viewport smoothly on newly created root frames or switched pages
    const fitted = G.fitViewport(result.createdBounds, st.canvasSize, 72, {
      left: 260,
      right: st.aiWidgetMode === "sidebar" ? (st.aiSidebarWidth || 360) + 290 : 290,
      top: 56,
      bottom: st.aiWidgetMode === "floating" ? 130 : 56,
    });
    st.setViewport({
      x: fitted.x,
      y: fitted.y,
      zoom: Math.min(1, Math.max(0.45, fitted.zoom)),
    });
  }
  if (result?.appliedCount > 0) {
    const skippedNote =
      Array.isArray(result.failedOps) && result.failedOps.length > 0
        ? ` (${result.failedOps.length} skipped)`
        : "";
    st.showToast?.({ message: `${result.summary || "Updated canvas"}${skippedNote}` });
  } else if (payload) {
    const errDetail = result?.failedOps?.[0]?.reason;
    st.showToast?.({
      message: errDetail
        ? `Canvas update skipped: ${errDetail}`
        : "Could not match target node for canvas update",
    });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Shared Chat Send / Stop Logic
// ---------------------------------------------------------------------------

async function sendAiPrompt(
  overrideText = null,
  overrideModelKey = null,
  overrideLayers = null,
  overrideAttachments = null,
) {
  ensureInitialized();
  const snap = sharedState;
  if (snap.busy) return;

  const isRetry = typeof overrideText === "string";
  const trimmed = isRetry ? overrideText.trim() : snap.draft.trim();
  const currentAttachments = isRetry
    ? Array.isArray(overrideAttachments)
      ? [...overrideAttachments]
      : []
    : [...snap.attachments];
  if (!trimmed && currentAttachments.length === 0) return;

  let settings = snap.settings || loadAiSettings();
  if (overrideModelKey) {
    settings = { ...settings, selectedModelKey: overrideModelKey };
    updateSettingsEverywhere(settings);
  }
  const activeKey = resolveActiveModelKey(settings);
  const availableModels = getAvailableModels(settings);
  const selectedModel = availableModels.find((m) => m.modelKey === activeKey);

  if (!selectedModel || selectedModel.activeKeys.length === 0) {
    useEditorStore.getState().setAiSettingsOpen(true);
    useEditorStore.getState().showToast?.({
      message: "Add your API key in settings to populate available models.",
    });
    return;
  }

  const stAtSend = useEditorStore.getState();
  const targetedLayers =
    isRetry && Array.isArray(overrideLayers)
      ? overrideLayers
      : getSelectedLayerSummaries(stAtSend.doc, stAtSend.selection);
  const preferredIds = collectSubtreeIds(
    stAtSend.doc?.nodes,
    targetedLayers.map((l) => l.id),
  );

  const startedAt = Date.now();
  const activeThread = getActiveThread(sharedState);
  const threadId = activeThread?.id || null;
  const needsTitle = !activeThread?.title || activeThread.title === "New chat" || (activeThread.messages || []).length === 0;
  const provisionalTitle = needsTitle ? deriveLocalChatTitle(trimmed) : null;

  const userMsg = {
    id: `msg-${startedAt.toString(36)}-u`,
    role: "user",
    text:
      trimmed ||
      `Analyze attached ${currentAttachments.map((a) => a.name).join(", ")}`,
    mentionedLayers: targetedLayers,
    attachments: currentAttachments.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      mimeType: a.mimeType,
      sizeLabel: a.sizeLabel,
      url: a.url,
      dataUrl: a.kind === "image" ? a.dataUrl : undefined,
      svgText: a.kind === "svg" ? a.svgText : undefined,
      textContent: a.kind === "text" ? a.textContent : undefined,
    })),
    createdAt: startedAt,
  };

  const prevMessages = activeThread?.messages || snap.messages || [];
  const nextMessages = [...prevMessages, userMsg];
  persistActiveThread(nextMessages, provisionalTitle, threadId);

  updateShared({
    messages: nextMessages,
    ...(isRetry ? {} : { draft: "", attachments: [] }),
    busy: true,
    busyStartedAt: startedAt,
    busyModelName: selectedModel.name,
    busyStage:
      targetedLayers.length > 0
        ? `Analyzing @${targetedLayers[0].name} & canvas context…`
        : currentAttachments.length > 0
          ? "Inspecting uploaded reference files…"
          : "Thinking…",
    busyThinking: "",
    busyThinkingStartedAt: null,
    busyThinkingEndedAt: null,
    busyStreamText: "",
    busyActionCount: 0,
    busyLayerCount: 0,
    busyTargetedLayers: targetedLayers,
    busyPlan: [],
    historyExpanded: true,
    threadDrawerOpen: false,
  });

  const reqId = ++activeRequestId;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  activeAbortController = controller;

  const stageTimer = setTimeout(() => {
    if (
      activeRequestId === reqId &&
      sharedState.busy &&
      !sharedState.busyThinking &&
      !sharedState.busyStreamText
    ) {
      updateShared({ busyStage: `Thinking with ${selectedModel.name}…` });
    }
  }, 900);

  try {
    const st = useEditorStore.getState();
    await preloadCanvasImageDimensions(st).catch(() => {});
    const canvasContext = buildCanvasContext(st);
    const preparedAttachments = await Promise.all(
      currentAttachments.map(async (a) => {
        if (a?.kind === "image" && a.dataUrl && a.dataUrl.length > 1_100_000) {
          const compactUrl = await optimizeImageDataUrlForAi(a.dataUrl, a.mimeType || "image/png");
          return {
            ...a,
            dataUrl: compactUrl,
            mimeType: compactUrl.startsWith("data:image/jpeg") ? "image/jpeg" : a.mimeType,
          };
        }
        return a;
      }),
    );
    const apiMessages = nextMessages.slice(-12).map((m, idx, arr) => {
      const prefix =
        idx === arr.length - 1 && m.mentionedLayers?.length
          ? `[Target selected layer(s): ${m.mentionedLayers
              .map((l) => `@${l.name} (id: ${l.id}, type: ${l.type}${l.dims ? `, ${l.dims}` : ""})`)
              .join(", ")}]\n`
          : "";
      const suffix =
        m.role === "assistant" && m.appliedBadge
          ? `\n[Canvas executed: ${m.appliedBadge}]`
          : "";
      return {
        role: m.role,
        text: `${prefix}${m.text}${suffix}`,
      };
    });

    let timeoutReason = "";
    let idleTimer = null;
    const resetIdleTimer = () => {
      if (!controller) return;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timeoutReason = "Timed out waiting for response (300s without activity).";
        try {
          controller.abort();
        } catch {
          // ignore
        }
      }, 300000);
    };
    resetIdleTimer();
    const maxTotalTimeout = controller
      ? setTimeout(() => {
          timeoutReason = "Generation exceeded maximum 15-minute streaming limit.";
          try {
            controller.abort();
          } catch {
            // ignore
          }
        }, 900000)
      : null;

    let res = null;
    let data = null;
    let cumulativeThinking = "";
    let streamedRawContent = "";
    let thinkingStartedAt = null;
    let thinkingEndedAt = null;
    let loopMessages = apiMessages;
    let loopContext = canvasContext;
    const accumulatedInspected = [];
    const seenInspectedIds = new Set();
    let autoRepairAttempts = 0;

    const extractLiveVisibleProse = (raw) => {
      const cleaned = String(raw || "")
        .replace(/```(?:json-canvas|canvas-json|json-inspect|inspect-canvas|inspect|json|jsonc|svg|html|htm|css|scss|jsx|tsx)?[\s\S]*?(?:```|$)/gi, "")
        .replace(/<svg[\s\S]*?(?:<\/svg>|$)/gi, "")
        .replace(/\{[\s\S]*"(?:operations|ops|actions|changes|edits|summary|nodes|nodeIds)"[\s\S]*$/i, "")
        .trim();
      return cleaned;
    };

    const resetBusyFields = () => ({
      busy: false,
      busyStartedAt: null,
      busyStage: "",
      busyThinking: "",
      busyThinkingStartedAt: null,
      busyThinkingEndedAt: null,
      busyStreamText: "",
      busyActionCount: 0,
      busyLayerCount: 0,
      busyPlan: [],
    });

    const applyParsedAndBuildMessage = async (
      rawReply,
      rawThinking,
      rawThinkingMs,
      meta = {},
    ) => {
      updateShared({ busyStage: "Applying updates to canvas…" });
      const parsed = parseAiCanvasArtifacts(rawReply);
      let appliedBadge = "";
      let appliedCount = 0;
      let applyError = "";

      try {
        if (parsed.canvasPayload) {
          try {
            await resolveAiStockImagesInPayload(parsed.canvasPayload);
          } catch (imgErr) {
            console.warn("AI stock image resolution skipped:", imgErr);
          }
          const resApply = applyPayloadToLiveCanvas(parsed.canvasPayload, preferredIds);
          if (resApply?.appliedCount > 0) {
            appliedCount += resApply.appliedCount;
            const createdAnyNodes =
              (resApply.createdRootIds?.length || 0) > 0 ||
              (resApply.createdNodeIds?.length || 0) > 0;
            const skippedSuffix =
              Array.isArray(resApply.failedOps) && resApply.failedOps.length > 0
                ? ` · ${resApply.failedOps.length} skipped (${resApply.failedOps[0].reason})`
                : "";
            const noNodesNote =
              !createdAnyNodes && parsed.jsonTruncated
                ? " · no frames created yet (truncated)"
                : "";
            appliedBadge = `${resApply.summary || `Applied ${resApply.appliedCount} change(s) to canvas`}${skippedSuffix}${noNodesNote}`;
          } else if (Array.isArray(resApply?.failedOps) && resApply.failedOps.length > 0) {
            applyError = resApply.failedOps[0].reason || "";
          }
        }
        if (Array.isArray(parsed.svgMarkups) && parsed.svgMarkups.length > 0) {
          const svgCount = insertSvgMarkupsIntoCanvas(parsed.svgMarkups, userMsg.text.slice(0, 36));
          if (svgCount > 0) {
            appliedCount += svgCount;
            appliedBadge = appliedBadge
              ? `${appliedBadge} + ${svgCount} SVG(s)`
              : svgCount === 1
                ? "Inserted SVG onto canvas"
                : `Inserted ${svgCount} SVGs onto canvas`;
          }
        } else if (!appliedCount && parsed.htmlMarkup) {
          const htmlCount = insertHtmlMarkupIntoCanvas(parsed.htmlMarkup, preferredIds);
          if (htmlCount > 0) {
            appliedCount += htmlCount;
            appliedBadge = `Adopted HTML/CSS design onto canvas`;
          }
        }
      } catch (applyErr) {
        console.error("AI canvas apply error:", applyErr);
        applyError = applyErr?.message || "Failed to apply AI response to canvas";
        appliedBadge = "";
        appliedCount = 0;
      }

      const looksUnappliedClaim =
        !parsed.canvasPayload &&
        !parsed.svgMarkup &&
        !parsed.htmlMarkup &&
        (targetedLayers.length > 0 ||
          /\b(i've|i have|styled|added|created|updated|changed|applied|built|designed)\b[\s\S]{0,80}\b(frame|section|card|pricing|button|node-\d+|layer|text|fill|color|svg|canvas)\b/i.test(
            parsed.displayText || "",
          ));

      const finalThinking = String(rawThinking || "").trim();
      return {
        parsed,
        appliedCount,
        assistantMsg: {
          id: `msg-${Date.now().toString(36)}-a`,
          role: "assistant",
          modelName: selectedModel.name,
          modelKey: selectedModel.modelKey,
          promptText: userMsg.text,
          promptLayers: targetedLayers,
          promptAttachments: userMsg.attachments,
          text: parsed.displayText || appliedBadge || "Updated canvas.",
          ...(finalThinking ? { thinking: finalThinking } : {}),
          ...(rawThinkingMs != null ? { thinkingDurationMs: rawThinkingMs } : {}),
          appliedBadge,
          appliedCount,
          undone: false,
          jsonTruncated: Boolean(parsed.jsonTruncated || meta.partialRecovery),
          partialRecovery: Boolean(meta.partialRecovery),
          partialReason: meta.partialReason || "",
          noCanvasChanges:
            !meta.partialRecovery &&
            (looksUnappliedClaim || (Boolean(parsed.canvasPayload) && appliedCount === 0)),
          applyError,
          canvasPayload: parsed.canvasPayload || null,
          svgMarkup: parsed.svgMarkup || null,
          svgMarkups: parsed.svgMarkups || [],
          htmlMarkup: parsed.htmlMarkup || null,
          failoverUsed: Boolean(meta.failoverUsed),
          keyAttemptsCount: meta.keyAttemptsCount || 1,
          durationMs: Date.now() - startedAt,
          createdAt: Date.now(),
        },
      };
    };

    try {
      let cumulativeAppliedCount = 0;
      for (let round = 0; round < 8; round += 1) {
        res = null;
        data = null;
        streamedRawContent = "";
        let roundThinking = "";

        res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          ...(controller ? { signal: controller.signal } : {}),
          body: JSON.stringify({
            provider: selectedModel.provider,
            apiModelId: selectedModel.apiModelId,
            baseUrl: selectedModel.baseUrl,
            keys: selectedModel.activeKeys.map((k) => ({
              id: k.id,
              key: k.key,
              label: k.label,
            })),
            messages: loopMessages,
            attachments: round === 0 ? preparedAttachments : [],
            canvasContext: loopContext,
            buildMode: sharedState.buildMode || "fast",
            needsTitle: round === 0 ? needsTitle : false,
            stream: true,
          }),
        });

        if (activeRequestId !== reqId) return;
        resetIdleTimer();

        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = "";

          const handleSseLine = (line) => {
            if (activeRequestId !== reqId) return;
            const trimmedLine = line.trim();
            if (!trimmedLine.startsWith("data:")) return;
            const payloadStr = trimmedLine.slice(5).trim();
            if (!payloadStr || payloadStr === "[DONE]") return;
            let evt = null;
            try {
              evt = JSON.parse(payloadStr);
            } catch {
              return;
            }
            if (!evt || typeof evt !== "object") return;
            resetIdleTimer();

            if (evt.type === "stage" && evt.stage) {
              updateShared({ busyStage: evt.stage });
            } else if (evt.type === "thinking" && evt.delta) {
              if (!thinkingStartedAt) thinkingStartedAt = Date.now();
              roundThinking += evt.delta;
              const combined = cumulativeThinking
                ? `${cumulativeThinking}\n\n${roundThinking}`
                : roundThinking;
              updateShared({
                busyThinking: combined,
                busyThinkingStartedAt: thinkingStartedAt,
                busyStage: "Thinking…",
              });
            } else if (evt.type === "content" && evt.delta) {
              if (thinkingStartedAt && !thinkingEndedAt) {
                thinkingEndedAt = Date.now();
              }
              streamedRawContent += evt.delta;
              const visibleProse = extractLiveVisibleProse(streamedRawContent);
              const actionCount = (streamedRawContent.match(/"action"\s*:/g) || []).length;
              const layerCount = (
                streamedRawContent.match(/"type"\s*:\s*"(?:frame|rect|ellipse|text|image|video|svg|shader|group|path)"/g) || []
              ).length;
              const nameMatches = [...streamedRawContent.matchAll(/"name"\s*:\s*"([^"]{2,36})"/g)];
              const lastNames = nameMatches.slice(-2).map((m) => m[1]).filter(Boolean);
              let parsedPlan = null;
              const planMatch = streamedRawContent.match(/"plan"\s*:\s*(\[[\s\S]*?\])/);
              if (planMatch) {
                try {
                  const arr = JSON.parse(planMatch[1]);
                  if (Array.isArray(arr) && arr.length > 0) {
                    parsedPlan = arr.map((t, i) => ({
                      title: String(t || `Step ${i + 1}`),
                      status: i < round ? "done" : i === round ? "in_progress" : "pending",
                    }));
                  }
                } catch {
                  // partial array still streaming
                }
              }
              updateShared((prev) => ({
                ...prev,
                ...(thinkingEndedAt ? { busyThinkingEndedAt: thinkingEndedAt } : {}),
                ...(parsedPlan
                  ? { busyPlan: parsedPlan }
                  : Array.isArray(prev.busyPlan) && prev.busyPlan.length > 0
                    ? {
                        busyPlan: prev.busyPlan.map((st, idx) => ({
                          ...st,
                          status: idx < round ? "done" : idx === round ? "in_progress" : "pending",
                        })),
                      }
                    : {}),
                busyStreamText: visibleProse,
                busyActionCount: actionCount,
                busyLayerCount: layerCount,
                busyStage:
                  lastNames.length > 0
                    ? `Building ${lastNames.map((n) => `"${n}"`).join(", ")} (${layerCount} layers)…`
                    : actionCount > 0
                      ? `Drafting ${actionCount} op${actionCount === 1 ? "" : "s"}${layerCount > 0 ? ` · ${layerCount} layers` : ""}…`
                      : "Writing response…",
              }));
            } else if (evt.type === "done" || evt.type === "error") {
              data = evt;
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (activeRequestId !== reqId) break;
            sseBuffer += decoder.decode(value, { stream: true });
            let nl = sseBuffer.indexOf("\n");
            while (nl !== -1) {
              const line = sseBuffer.slice(0, nl);
              sseBuffer = sseBuffer.slice(nl + 1);
              handleSseLine(line);
              nl = sseBuffer.indexOf("\n");
            }
          }
          if (sseBuffer.trim()) handleSseLine(sseBuffer);
        } else {
          data = await res.json().catch(() => null);
        }

        const mergedThinking = String(data?.thinking || roundThinking || "").trim();
        if (mergedThinking) {
          cumulativeThinking = cumulativeThinking
            ? `${cumulativeThinking}\n\n${mergedThinking}`
            : mergedThinking;
        }

        if (res?.ok && data?.ok && round < 3) {
          const check = parseAiCanvasArtifacts(data.reply);
          const hasMutatingOps = Boolean(
            check.canvasPayload || check.svgMarkups?.length > 0 || check.htmlMarkup,
          );
          if (!hasMutatingOps && check.inspectRequest) {
            const { nodeIds = [], pageIds = [], reason = "" } = check.inspectRequest;
            const labelList = [...nodeIds, ...pageIds].slice(0, 3).join(", ") || "other frames";
            updateShared({
              busyStage: `Inspecting canvas (${labelList})…`,
              busyStreamText: "",
              busyActionCount: 0,
              busyLayerCount: 0,
              busyThinking: `${cumulativeThinking}${cumulativeThinking ? "\n\n" : ""}[Inspecting ${labelList}${reason ? `: ${reason}` : ""}]`,
            });
            const latestSt = useEditorStore.getState();
            const fetched = buildDetailedInspectContext(latestSt, nodeIds, pageIds);
            for (const item of fetched) {
              if (item?.id && !seenInspectedIds.has(item.id)) {
                seenInspectedIds.add(item.id);
                accumulatedInspected.push(item);
              }
            }
            loopContext = {
              ...(canvasContext || {}),
              inspectedNodes: accumulatedInspected,
            };
            loopMessages = [
              ...loopMessages,
              { role: "assistant", text: data.reply },
              {
                role: "user",
                text: `[Canvas inspection complete for ${labelList}: full layer trees, styles, typography, and assets across pages are now in canvasContext.inspectedNodes (${fetched.length} frame(s)). Now execute the complete requested design changes directly inside a json-canvas block.]`,
              },
            ];
            thinkingEndedAt = null;
            resetIdleTimer();
            continue;
          }

          // Dry-run validate canvas mutations before accepting final reply; auto-repair once if silent 0-op failure
          const latestStForDry = useEditorStore.getState();
          let dryFailedSummary = "";
          if (!hasMutatingOps) {
            const claimedCanvasEdit =
              targetedLayers.length > 0 ||
              /\b(i've|i have|styled|added|created|updated|upgraded|changed|applied|built|designed|replaced)\b[\s\S]{0,90}\b(frame|section|card|pricing|button|node-\d+|layer|text|fill|color|svg|page|screen|canvas)\b/i.test(
                check.displayText || "",
              );
            if (claimedCanvasEdit) {
              dryFailedSummary =
                "Your previous reply described canvas/page updates without emitting an executable ```json-canvas``` payload.";
            }
          } else if (check.canvasPayload && !check.svgMarkups?.length && !check.htmlMarkup && latestStForDry.doc) {
            const dryDoc = structuredClone(latestStForDry.doc);
            const dryPage = dryDoc.pages?.find((p) => p.id === latestStForDry.activePageId) || dryDoc.pages?.[0];
            if (dryPage) {
              const dryOrigin = G.screenToCanvas(latestStForDry.viewport, {
                x: latestStForDry.canvasSize.w / 2,
                y: latestStForDry.canvasSize.h / 2,
              });
              const dryRes = applyCanvasPayloadToDoc(
                dryDoc,
                dryPage,
                check.canvasPayload,
                dryOrigin,
                preferredIds,
              );
              if (dryRes.appliedCount === 0) {
                const reasonText = (dryRes.failedOps || [])
                  .slice(0, 3)
                  .map((f) => `${f.action}(${f.target || "?"}): ${f.reason}`)
                  .join("; ");
                dryFailedSummary = reasonText
                  ? `0 operations could be applied (${reasonText}).`
                  : "Your json-canvas payload applied 0 operations on the live document.";
              }
            }
          }

          if (dryFailedSummary && autoRepairAttempts < 1) {
            autoRepairAttempts += 1;
            updateShared({
              busyStage: "Verifying & retrying canvas payload…",
              busyStreamText: "",
              busyActionCount: 0,
              busyLayerCount: 0,
            });
            loopMessages = [
              ...loopMessages,
              { role: "assistant", text: data.reply },
              {
                role: "user",
                text: `[System canvas verification failed: ${dryFailedSummary} Emit the corrected, complete \`\`\`json-canvas\`\`\` JSON block now using exact nodeIds/pageIds from canvasContext (for rewriting section contents inside an existing container frame, use "replace_children" or "patch_node" with "children").]`,
              },
            ];
            thinkingEndedAt = null;
            resetIdleTimer();
            continue;
          }

          // Dynamic progressive multi-step build: apply completed step live to canvas and continue if requested
          const hasMorePlanSteps =
            Array.isArray(sharedState.busyPlan) && round + 1 < sharedState.busyPlan.length;
          const proseAsksContinue = /say\s+continue|step\s+\d+\s+is\s+live|continue\s+for\s+step/i.test(
            check.displayText || "",
          );
          const shouldContinue =
            Boolean(check.canvasPayload?.continueBuilding) || (hasMorePlanSteps && proseAsksContinue);
          if (shouldContinue && hasMutatingOps && round < 7) {
            const stepApplied = await applyParsedAndBuildMessage(
              data.reply,
              roundThinking,
              thinkingStartedAt && thinkingEndedAt ? thinkingEndedAt - thinkingStartedAt : 0,
              data,
            );
            const stepOps = Number(stepApplied?.message?.appliedCount || 1);
            cumulativeAppliedCount += stepOps;
            const hint = String(check.canvasPayload.nextStepHint || "").trim();
            updateShared((prev) => ({
              ...prev,
              busyStage: `Applied step ${round + 1} (${cumulativeAppliedCount} ops total) · Continuing…`,
              busyStreamText: "",
              busyActionCount: 0,
              busyLayerCount: 0,
              busyPlan: Array.isArray(prev.busyPlan) && prev.busyPlan.length > 0
                ? prev.busyPlan.map((st, idx) => ({
                    ...st,
                    status: idx <= round ? "done" : idx === round + 1 ? "in_progress" : "pending",
                  }))
                : Array.isArray(check.canvasPayload.plan)
                  ? check.canvasPayload.plan.map((t, idx) => ({
                      title: String(t),
                      status: idx <= round ? "done" : idx === round + 1 ? "in_progress" : "pending",
                    }))
                  : [],
            }));
            const latestAfterStep = useEditorStore.getState();
            loopContext = {
              ...buildCanvasContext(latestAfterStep),
              ...(accumulatedInspected.length > 0 ? { inspectedNodes: accumulatedInspected } : {}),
            };
            loopMessages = [
              ...loopMessages,
              { role: "assistant", text: `[Step ${round + 1} applied to canvas (${stepOps} ops).]` },
              {
                role: "user",
                text: `[Step ${round + 1} is now live on the canvas. Continue building the next sections${hint ? `: ${hint}` : ""}. Append to the existing root frameId/nodeId in canvasContext — do NOT recreate already-built sections. Set "continueBuilding": true if more steps remain, or false when complete.]`,
              },
            ];
            thinkingEndedAt = null;
            resetIdleTimer();
            continue;
          }
        }
        break;
      }
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
      if (maxTotalTimeout) clearTimeout(maxTotalTimeout);
      if (activeAbortController === controller) activeAbortController = null;
    }

    const streamedThinking = cumulativeThinking;

    if (stoppedRequestId === reqId) return;
    if (activeRequestId !== reqId) return;

    const durationMs = Date.now() - startedAt;

    // Sync key attempt statuses back into provider pool
    if (Array.isArray(data?.keyAttempts) && data.keyAttempts.length > 0) {
      const latestSettings = loadAiSettings();
      const existingList = latestSettings.keysByProvider?.[selectedModel.provider] || [];
      const attemptMap = new Map(data.keyAttempts.map((a) => [a.keyId, a]));
      const updatedList = existingList.map((k) => {
        const att = attemptMap.get(k.id);
        if (!att) return k;
        if (att.ok) {
          return { ...k, status: "ready", lastError: "", lastUsedAt: Date.now() };
        }
        return {
          ...k,
          status: att.status || "error",
          lastError: att.error || "",
          failures: (k.failures || 0) + 1,
        };
      });
      updateSettingsEverywhere({
        ...latestSettings,
        keysByProvider: {
          ...(latestSettings.keysByProvider || {}),
          [selectedModel.provider]: updatedList,
        },
      });
    }

    if (!data && streamedRawContent.trim()) {
      const recovered = await applyParsedAndBuildMessage(
        streamedRawContent,
        streamedThinking,
        thinkingStartedAt ? (thinkingEndedAt || Date.now()) - thinkingStartedAt : null,
        {
          partialRecovery: true,
          partialReason: "Stream ended before completion — recovered partial changes.",
        },
      );
      const curMsgs =
        (sharedState.threads || []).find((t) => t.id === threadId)?.messages ||
        sharedState.messages ||
        [];
      const finalMsgs = [...curMsgs, recovered.assistantMsg];
      updateShared({ ...resetBusyFields(), messages: finalMsgs });
      persistActiveThread(finalMsgs, null, threadId);
      return;
    }

    if (!res?.ok || !data?.ok) {
      const errMsg = data?.error || (res ? `Request failed (${res.status})` : "Stream interrupted without response.");
      const failMsg = {
        id: `msg-${Date.now().toString(36)}-e`,
        role: "assistant",
        error: true,
        modelName: selectedModel.name,
        modelKey: selectedModel.modelKey,
        promptText: userMsg.text,
        promptLayers: targetedLayers,
        promptAttachments: userMsg.attachments,
        ...(streamedThinking ? { thinking: streamedThinking } : {}),
        text: errMsg,
        keyAttempts: data?.keyAttempts || [],
        durationMs,
        createdAt: Date.now(),
      };
      const curMsgs =
        (sharedState.threads || []).find((t) => t.id === threadId)?.messages ||
        sharedState.messages ||
        [];
      const updated = [...curMsgs, failMsg];
      persistActiveThread(updated, null, threadId);
      updateShared(resetBusyFields());
      return;
    }

    const finalThinking = String(data.thinking || streamedThinking || "").trim();
    const finalThinkingDurationMs =
      typeof data.thinkingDurationMs === "number"
        ? data.thinkingDurationMs
        : thinkingStartedAt && (thinkingEndedAt || Date.now())
          ? (thinkingEndedAt || Date.now()) - thinkingStartedAt
          : null;

    const { assistantMsg } = await applyParsedAndBuildMessage(
      data.reply,
      finalThinking,
      finalThinkingDurationMs,
      {
        failoverUsed: Boolean(data.failoverUsed),
        keyAttemptsCount: Array.isArray(data.keyAttempts) ? data.keyAttempts.length : 1,
      },
    );

    const curMsgs =
      (sharedState.threads || []).find((t) => t.id === threadId)?.messages ||
      sharedState.messages ||
      [];
    const finalMsgs = [...curMsgs, assistantMsg];
    const aiTitle = data?.suggestedTitle?.trim() || null;
    updateShared({
      ...resetBusyFields(),
      messages: finalMsgs,
    });
    persistActiveThread(finalMsgs, aiTitle, threadId);
  } catch (err) {
    if (stoppedRequestId === reqId || activeRequestId !== reqId) {
      updateShared({
        busy: false,
        busyStartedAt: null,
        busyStage: "",
        busyThinking: "",
        busyThinkingStartedAt: null,
        busyThinkingEndedAt: null,
        busyStreamText: "",
        busyActionCount: 0,
        busyLayerCount: 0,
      });
      return;
    }
    const errText =
      err?.name === "AbortError"
        ? timeoutReason || "Request timed out before AI finished responding."
        : err?.message || "Network error sending message.";
    const errMsg = {
      id: `msg-${Date.now().toString(36)}-e`,
      role: "assistant",
      error: true,
      modelName: selectedModel.name,
      modelKey: selectedModel.modelKey,
      promptText: userMsg.text,
      promptLayers: targetedLayers,
      promptAttachments: userMsg.attachments,
      text: errText,
      durationMs: Date.now() - startedAt,
      createdAt: Date.now(),
    };
    const curMsgs =
      (sharedState.threads || []).find((t) => t.id === threadId)?.messages ||
      sharedState.messages ||
      [];
    const finalMsgs = [...curMsgs, errMsg];
    persistActiveThread(finalMsgs, null, threadId);
    updateShared({
      busy: false,
      busyStartedAt: null,
      busyStage: "",
      busyThinking: "",
      busyThinkingStartedAt: null,
      busyThinkingEndedAt: null,
      busyStreamText: "",
      busyActionCount: 0,
      busyLayerCount: 0,
      busyPlan: [],
    });
  } finally {
    clearTimeout(stageTimer);
  }
}

function stopAiPrompt() {
  stoppedRequestId = activeRequestId;
  activeRequestId += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // ignore
    }
    activeAbortController = null;
  }
  updateShared({
    busy: false,
    busyStartedAt: null,
    busyStage: "",
    busyThinking: "",
    busyThinkingStartedAt: null,
    busyThinkingEndedAt: null,
    busyStreamText: "",
    busyActionCount: 0,
    busyLayerCount: 0,
  });
}

function toggleMessageUndo(msg) {
  const st = useEditorStore.getState();
  if (msg.undone) {
    if ((st.history?.future?.length || 0) === 0) {
      st.showToast?.({ message: "Nothing left to redo" });
      return;
    }
    st.redo?.();
    st.showToast?.({ message: "Restored AI canvas change" });
  } else {
    if ((st.history?.past?.length || 0) === 0) {
      st.showToast?.({ message: "Nothing left to undo" });
      return;
    }
    st.undo?.();
    st.showToast?.({ message: "Undid AI canvas change" });
  }
  const nextMsgs = (sharedState.messages || []).map((item) =>
    item.id === msg.id ? { ...item, undone: !msg.undone } : item,
  );
  persistActiveThread(nextMsgs);
}

function reapplyMessageToCanvas(msg) {
  const preferredIds = Array.isArray(msg.promptLayers)
    ? msg.promptLayers.map((l) => l.id).filter(Boolean)
    : [];
  let count = 0;
  if (msg.canvasPayload) {
    const res = applyPayloadToLiveCanvas(msg.canvasPayload, preferredIds);
    count += res?.appliedCount || 0;
  }
  if (Array.isArray(msg.svgMarkups) && msg.svgMarkups.length > 0) {
    count += insertSvgMarkupsIntoCanvas(msg.svgMarkups, msg.promptText?.slice(0, 36) || "AI SVG");
  } else if (msg.svgMarkup) {
    count += insertSvgMarkupIntoCanvas(msg.svgMarkup, msg.promptText?.slice(0, 36) || "AI SVG") ? 1 : 0;
  }
  if (count === 0 && msg.htmlMarkup) {
    count += insertHtmlMarkupIntoCanvas(msg.htmlMarkup, preferredIds);
  }
  if (count > 0 && msg.undone) {
    const nextMsgs = (sharedState.messages || []).map((item) =>
      item.id === msg.id ? { ...item, undone: false } : item,
    );
    persistActiveThread(nextMsgs);
  }
}

function SelectedLayersStrip({ layers, compact = false }) {
  if (!layers || layers.length === 0) return null;

  const visible = layers.slice(0, compact ? 3 : 5);
  const extraCount = layers.length - visible.length;

  const insertMention = (name) => {
    const token = `@${name} `;
    updateShared((prev) => {
      if (prev.draft.includes(`@${name}`)) return prev;
      return {
        ...prev,
        draft: prev.draft ? `${prev.draft.replace(/\s+$/, "")} ${token}` : token,
      };
    });
  };

  const deselectLayer = (id) => {
    const st = useEditorStore.getState();
    st.setSelection((st.selection || []).filter((sid) => sid !== id));
  };

  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-1">
      {visible.map((layer) => (
        <div
          key={layer.id}
          className="inline-flex items-center gap-1 max-w-full rounded-md pl-1.5 pr-1 py-0.5 text-[11px] border bg-[var(--surface-panel)] border-[var(--line)] text-[var(--text-1)]"
        >
          <button
            type="button"
            onClick={() => insertMention(layer.name)}
            title={`Mention @${layer.name} in prompt (${layer.type}${layer.dims ? ` · ${layer.dims}` : ""})`}
            className="inline-flex items-center gap-1 min-w-0 cursor-pointer hover:underline"
          >
            <span className="font-medium truncate max-w-[140px]">@{layer.name}</span>
            {layer.dims && (
              <span className="text-[10px] text-[var(--text-2)] font-mono shrink-0">{layer.dims}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => deselectLayer(layer.id)}
            title={`Remove ${layer.name} from selection`}
            className="w-3.5 h-3.5 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer shrink-0"
          >
            <X size={10} />
          </button>
        </div>
      ))}
      {extraCount > 0 && (
        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-[var(--surface-panel)] text-[var(--text-2)] border border-[var(--line)]">
          +{extraCount} more
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Professional AI Prose Renderer, Working Status Indicator & Message Feed
// ---------------------------------------------------------------------------

function renderInlineMarkdown(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAiText({ text, fallback = "" }) {
  const scrubbed = String(text || "")
    .replace(/```(?:json-canvas|canvas-json|jsonc|json|css|scss|html|htm|jsx|tsx|svg|xml)?\s*[\s\S]*?(?:```|$)/gi, "")
    .replace(/\{\s*"(?:summary|operations|ops|actions|changes|edits|action|nodes|node)"[\s\S]*$/i, "")
    .trim();
  const content = scrubbed || fallback || "Updated canvas.";
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5 text-[12px] leading-[1.55]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("### ") || trimmed.startsWith("## ")) {
          const clean = trimmed.replace(/^#{2,3}\s+/, "");
          return (
            <div key={i} className="font-semibold text-[12.5px] pt-0.5">
              {renderInlineMarkdown(clean)}
            </div>
          );
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-55 shrink-0" />
              <span className="flex-1">{renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}</span>
            </div>
          );
        }
        const numMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);
        if (numMatch) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-0.5">
              <span className="font-mono text-[11px] opacity-65 shrink-0">{numMatch[1]}.</span>
              <span className="flex-1">{renderInlineMarkdown(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

function parseFriendlyError(message, keyAttempts = []) {
  const raw = String(message || "Unknown error");
  const lower = raw.toLowerCase();
  const cleanBody = raw
    .replace(/^All \d+ API keys failed\.\s*Last error:\s*/i, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\(\s*\)/g, "")
    .trim();

  const suggestedMatch = /models\/([a-z0-9._-]+)/i.exec(raw.split(/use\s+/i)[1] || "");
  const suggestedModelId = suggestedMatch ? suggestedMatch[1] : null;

  let headline = "Request could not be completed";
  if (lower.includes("no longer available") || lower.includes("deprecated")) {
    headline = "Selected model unavailable for this key";
  } else if (lower.includes("api key not valid") || lower.includes("invalid api key") || lower.includes("401")) {
    headline = "API key authentication failed";
  } else if (lower.includes("rate limit") || lower.includes("quota") || lower.includes("429")) {
    headline = "Rate limit or quota reached";
  }

  return {
    headline,
    detail: cleanBody || raw,
    suggestedModelId,
    attemptsSummary:
      keyAttempts.length > 0
        ? `${keyAttempts.length} key${keyAttempts.length === 1 ? "" : "s"} tried`
        : "",
  };
}

function ThinkingAccordion({
  thinking = "",
  stage = "",
  isStreaming = false,
  durationMs = null,
  startedAt = null,
  thinkingStartedAt = null,
  thinkingEndedAt = null,
  actionCount = 0,
  layerCount = 0,
  targetedLayers = [],
}) {
  const [manualOpen, setManualOpen] = useState(null);
  const [elapsedSec, setElapsedSec] = useState("0.0s");
  const [planOpen, setPlanOpen] = useState(true);
  const scrollBodyRef = useRef(null);

  const open = manualOpen !== null ? manualOpen : isStreaming;

  useEffect(() => {
    if (!isStreaming) return;
    const baseTime = thinkingStartedAt || startedAt;
    if (!baseTime) return;
    const tick = () => {
      const end = thinkingEndedAt || Date.now();
      const s = Math.max(0, (end - baseTime) / 1000);
      setElapsedSec(`${s.toFixed(1)}s`);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [isStreaming, startedAt, thinkingStartedAt, thinkingEndedAt]);

  useEffect(() => {
    if (isStreaming && open && scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = scrollBodyRef.current.scrollHeight;
    }
  }, [thinking, stage, actionCount, layerCount, isStreaming, open]);

  const savedDurationLabel =
    typeof durationMs === "number" && durationMs > 0
      ? `Thought for ${(durationMs / 1000).toFixed(1)}s`
      : "Thought process";

  const headerTitle = isStreaming
    ? actionCount > 0
      ? `Preparing ${actionCount} change${actionCount === 1 ? "" : "s"}${layerCount > 0 ? ` (${layerCount} layers)` : ""}…`
      : thinking
        ? "Thinking…"
        : stage || "Thinking…"
    : savedDurationLabel;

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] overflow-hidden">
      <button
        type="button"
        onClick={() => setManualOpen((prev) => !(prev !== null ? prev : isStreaming))}
        aria-expanded={open}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--surface-hover)]/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isStreaming ? (
            <Loader2 size={11} className="animate-spin text-[var(--text-2)] shrink-0" />
          ) : open ? (
            <ChevronDown size={12} className="text-[var(--text-2)] shrink-0" />
          ) : (
            <ChevronRight size={12} className="text-[var(--text-2)] shrink-0" />
          )}
          <span className="text-[11px] font-medium text-[var(--text-1)] truncate">
            {headerTitle}
          </span>
          {targetedLayers.length > 0 && isStreaming && (
            <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--surface-content)] border border-[var(--line)] text-[9.5px] font-medium text-[var(--text-2)]">
              @{targetedLayers[0].name}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {(isStreaming || typeof durationMs === "number") && (
            <span className="text-[10px] font-mono tabular-nums text-[var(--text-2)] opacity-75">
              {isStreaming ? elapsedSec : `${(durationMs / 1000).toFixed(1)}s`}
            </span>
          )}
          {isStreaming && (
            open ? (
              <ChevronDown size={11} className="text-[var(--text-2)] shrink-0" />
            ) : (
              <ChevronRight size={11} className="text-[var(--text-2)] shrink-0" />
            )
          )}
        </div>
      </button>

      {open && (
        <div
          ref={scrollBodyRef}
          className="ai-chat-scroll max-h-[180px] overflow-y-auto border-t border-[var(--line)]/70 px-2.5 py-2 space-y-1.5 bg-[var(--surface-content)]/45"
        >
          {thinking ? (
            <div className="text-[11px] leading-[1.55] text-[var(--text-2)] whitespace-pre-wrap break-words">
              {thinking}
              {isStreaming && actionCount === 0 && (
                <span className="inline-block w-1.5 h-3 ml-0.5 align-middle bg-[var(--text-2)]/70 animate-pulse" />
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-2)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-1)] animate-pulse shrink-0" />
              <span>{stage || "Analyzing canvas structure and styles…"}</span>
            </div>
          )}

          {isStreaming && actionCount > 0 && (
            <div className="pt-1 flex items-center gap-1.5 text-[10.5px] text-emerald-600 dark:text-emerald-400 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0" />
              <span>
                Streaming {actionCount} operation{actionCount === 1 ? "" : "s"}
                {layerCount > 0 ? ` · ${layerCount} layer${layerCount === 1 ? "" : "s"} built so far` : ""}…
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WorkingStatusBubble({
  modelName,
  startedAt,
  stage,
  thinking = "",
  thinkingStartedAt = null,
  thinkingEndedAt = null,
  streamText = "",
  actionCount = 0,
  layerCount = 0,
  targetedLayers = [],
  plan = [],
}) {
  const [elapsedSec, setElapsedSec] = useState("0.0s");
  const [planOpen, setPlanOpen] = useState(true);

  useEffect(() => {
    if (!startedAt) return;
    const tick = () => {
      const s = Math.max(0, (Date.now() - startedAt) / 1000);
      setElapsedSec(`${s.toFixed(1)}s`);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [startedAt]);

  return (
    <div className="space-y-2 py-0.5">
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-2)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Loader2 size={12} className="animate-spin text-[var(--text-2)] shrink-0" />
          <span className="font-medium text-[var(--text-1)] truncate">
            {modelName || "Anchor AI"}
          </span>
          <span>streaming</span>
        </div>
        <span className="text-[10px] font-mono tabular-nums shrink-0 opacity-75">
          {elapsedSec}
        </span>
      </div>

      <ThinkingAccordion
        thinking={thinking}
        stage={stage}
        isStreaming={true}
        startedAt={startedAt}
        thinkingStartedAt={thinkingStartedAt}
        thinkingEndedAt={thinkingEndedAt}
        actionCount={actionCount}
        layerCount={layerCount}
        targetedLayers={targetedLayers}
      />

      {Array.isArray(plan) && plan.length > 0 && (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-content)] overflow-hidden">
          <button
            type="button"
            onClick={() => setPlanOpen((v) => !v)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-2)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <span>Build Steps</span>
              <span className="font-mono text-[10px] font-normal opacity-80">
                {plan.filter((s) => s.status === "done").length}/{plan.length}
              </span>
            </span>
            <ChevronDown
              size={12}
              className={`transition-transform duration-150 ${planOpen ? "" : "-rotate-90"}`}
            />
          </button>
          {planOpen && (
            <div className="px-2.5 pb-2 pt-0.5 space-y-1.5 border-t border-[var(--line)]/60">
              {plan.map((step, idx) => {
                const isDone = step.status === "done";
                const isRunning = step.status === "in_progress";
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 text-[11px] leading-snug transition-opacity ${
                      isDone ? "opacity-65" : isRunning ? "opacity-100" : "opacity-45"
                    }`}
                  >
                    {isDone ? (
                      <Check size={11} className="text-emerald-500 shrink-0" />
                    ) : isRunning ? (
                      <Loader2 size={11} className="animate-spin text-[var(--accent)] shrink-0" />
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full border border-[var(--text-2)]/60 shrink-0 inline-block ml-[0.5px]" />
                    )}
                    <span
                      className={`truncate flex-1 ${
                        isDone
                          ? "text-[var(--text-2)] line-through"
                          : isRunning
                            ? "text-[var(--text-1)] font-medium"
                            : "text-[var(--text-2)]"
                      }`}
                    >
                      {step.title}
                    </span>
                    {isRunning && (
                      <span className="text-[9.5px] text-[var(--accent)] font-medium shrink-0">
                        Running…
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {streamText && (
        <div className="text-[var(--text-1)] pt-0.5">
          <FormattedAiText text={streamText} />
        </div>
      )}
    </div>
  );
}

function ChatMessageList({
  messages,
  busy = false,
  busyModelName = "",
  busyStartedAt = null,
  busyStage = "",
  busyThinking = "",
  busyThinkingStartedAt = null,
  busyThinkingEndedAt = null,
  busyStreamText = "",
  busyActionCount = 0,
  busyLayerCount = 0,
  busyTargetedLayers = [],
  busyPlan = [],
  settings = null,
  onReapplyCanvas,
  onInsertSvg,
  onOpenSettings,
}) {
  const endRef = useRef(null);
  const [copiedId, setCopiedId] = useState(null);
  const [expandedUserMsgs, setExpandedUserMsgs] = useState({});
  const availableModels = useMemo(
    () => (settings ? getAvailableModels(settings) : []),
    [settings],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages?.length, busy, busyStage, busyThinking, busyStreamText]);

  if ((!messages || messages.length === 0) && !busy) return null;

  const copyText = async (id, text) => {
    try {
      await navigator.clipboard.writeText(String(text || ""));
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-4 select-text cursor-text">
      {(messages || []).map((m) => {
        const isUser = m.role === "user";

        if (isUser) {
          return (
            <div key={m.id} className="flex flex-col items-end">
              <div className="max-w-[90%] rounded-xl rounded-tr-xs px-3 py-2 text-[12.5px] leading-[1.5] bg-[var(--surface-panel)] border border-[var(--line)] text-[var(--text-1)]">
                {Array.isArray(m.mentionedLayers) && m.mentionedLayers.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1">
                    {m.mentionedLayers.map((layer) => (
                      <span
                        key={layer.id}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-content)] border border-[var(--line)] text-[10px] font-medium text-[var(--text-1)]"
                      >
                        <span>@{layer.name}</span>
                        {layer.dims && (
                          <span className="text-[var(--text-2)] font-mono">{layer.dims}</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {m.attachments.map((att) => {
                      const imgSrc = att.url || att.dataUrl;
                      if (att.kind === "image" && imgSrc) {
                        if (att.kind === "text" && att.textContent) {
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() =>
                              updateShared({
                                previewText: {
                                  id: att.id,
                                  name: att.name,
                                  textContent: att.textContent,
                                  editable: false,
                                },
                              })
                            }
                            title="Click to view pasted text"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[11px] text-[var(--text-1)] cursor-pointer"
                          >
                            <Paperclip size={11} className="text-[var(--accent)]" />
                            <span className="truncate max-w-[140px]">{att.name}</span>
                            {att.sizeLabel && <span className="text-[10px] text-[var(--text-2)]">{att.sizeLabel}</span>}
                          </button>
                        );
                      }
                      return (
                          <button
                            key={att.id}
                            type="button"
                            draggable
                            onClick={() =>
                              updateShared({
                                previewImage: {
                                  src: imgSrc,
                                  name: att.name || "Reference image",
                                },
                              })
                            }
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                CHAT_IMAGE_DRAG_MIME,
                                JSON.stringify({
                                  url: att.url || null,
                                  dataUrl: att.dataUrl || null,
                                  mimeType: att.mimeType || "image/png",
                                  name: att.name || "reference.png",
                                  size: att.size || 0,
                                }),
                              );
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            title="Click to preview · Drag to composer to reuse as reference"
                            className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-md bg-[var(--surface-content)] border border-[var(--line)] hover:border-indigo-400/70 text-[10px] text-[var(--text-1)] transition-colors cursor-pointer"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgSrc}
                              alt={att.name}
                              draggable={false}
                              className="w-5 h-5 rounded object-cover shrink-0"
                            />
                            <span className="truncate max-w-[100px]">{att.name}</span>
                          </button>
                        );
                      }
                      if (att.kind === "text" && att.textContent) {
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() =>
                              updateShared({
                                previewText: {
                                  id: att.id,
                                  name: att.name,
                                  textContent: att.textContent,
                                  editable: false,
                                },
                              })
                            }
                            title="Click to view pasted text"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[11px] text-[var(--text-1)] cursor-pointer"
                          >
                            <Paperclip size={11} className="text-[var(--accent)]" />
                            <span className="truncate max-w-[140px]">{att.name}</span>
                            {att.sizeLabel && <span className="text-[10px] text-[var(--text-2)]">{att.sizeLabel}</span>}
                          </button>
                        );
                      }
                      return (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-content)] border border-[var(--line)] text-[10px] text-[var(--text-2)]"
                        >
                          {att.kind === "image" ? <ImagePlus size={10} /> : <Paperclip size={10} />}
                          <span className="truncate max-w-[130px]">{att.name}</span>
                        </span>
                      );
                    })}
                  </div>
                )}

                {(() => {
                  const txt = String(m.text || "");
                  const isLong = txt.length > 220 || (txt.match(/\n/g) || []).length >= 4;
                  const isExpanded = Boolean(expandedUserMsgs[m.id]);
                  return (
                    <>
                      <div
                        className={`relative whitespace-pre-wrap break-words ${
                          isLong && !isExpanded ? "max-h-[84px] overflow-hidden" : ""
                        }`}
                      >
                        {txt}
                        {isLong && !isExpanded && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[var(--surface-panel)] to-transparent" />
                        )}
                      </div>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedUserMsgs((prev) => ({ ...prev, [m.id]: !isExpanded }))
                          }
                          className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <span>{isExpanded ? "Show less" : "Show more"}</span>
                          <ChevronDown
                            size={11}
                            className={`transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          />
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          );
        }

        if (m.error) {
          const parsedErr = parseFriendlyError(m.text, m.keyAttempts);
          const isModelError =
            parsedErr.headline.includes("unavailable") || Boolean(parsedErr.suggestedModelId);
          const matchingSuggested = isModelError
            ? parsedErr.suggestedModelId
              ? availableModels.find((am) =>
                  am.apiModelId.includes(parsedErr.suggestedModelId),
                )
              : availableModels.find((am) => am.modelKey !== m.modelKey)
            : null;

          return (
            <div key={m.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-2)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span className="font-medium text-[var(--text-1)] truncate">
                    {m.modelName || "AI"}
                  </span>
                  {parsedErr.attemptsSummary && (
                    <span className="opacity-75">· {parsedErr.attemptsSummary}</span>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-1)]">
                  <AlertTriangle size={13} className="text-amber-500 shrink-0" />
                  <span>{parsedErr.headline}</span>
                </div>
                <p className="text-[11.5px] text-[var(--text-2)] leading-relaxed break-words">
                  {parsedErr.detail}
                </p>

                <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
                  {matchingSuggested && m.promptText && (
                    <button
                      type="button"
                      onClick={() =>
                        sendAiPrompt(
                          m.promptText,
                          matchingSuggested.modelKey,
                          m.promptLayers,
                          m.promptAttachments,
                        )
                      }
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[11px] font-medium hover:opacity-90 cursor-pointer"
                    >
                      <span>Retry with {matchingSuggested.name}</span>
                      <ArrowRight size={11} />
                    </button>
                  )}
                  {m.promptText && (
                    <button
                      type="button"
                      onClick={() =>
                        sendAiPrompt(
                          m.promptText,
                          null,
                          m.promptLayers,
                          m.promptAttachments,
                        )
                      }
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[11px] font-medium text-[var(--text-1)] cursor-pointer"
                    >
                      <RefreshCw size={11} />
                      <span>Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                  >
                    <Settings size={11} />
                    <span>API Settings</span>
                  </button>
                </div>
              </div>
            </div>
          );
        }

        const durationLabel =
          typeof m.durationMs === "number"
            ? `${(m.durationMs / 1000).toFixed(1)}s`
            : "";

        return (
          <div key={m.id} className="group space-y-2">
            {/* Editorial Header Line */}
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-2)]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-medium text-[var(--text-1)] truncate">
                  {m.modelName || "Anchor AI"}
                </span>
                {m.failoverUsed && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface-panel)] border border-[var(--line)] text-[10px]">
                    Key #{m.keyAttemptsCount}
                  </span>
                )}
              </div>
              {durationLabel && (
                <span className="text-[10px] font-mono opacity-70 shrink-0">
                  {durationLabel}
                </span>
              )}
            </div>

            {/* Collapsible Thinking Accordion when reasoning was streamed */}
            {m.thinking && (
              <ThinkingAccordion
                thinking={m.thinking}
                isStreaming={false}
                durationMs={m.thinkingDurationMs}
              />
            )}

            {/* Clean Borderless Prose */}
            <div className="text-[var(--text-1)]">
              <FormattedAiText text={m.text} fallback={m.appliedBadge} />
            </div>

            {/* Structured Tool Step / Canvas Result Row */}
            {(m.appliedBadge || (!m.noCanvasChanges && (m.canvasPayload || m.svgMarkup || m.htmlMarkup))) && (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      m.undone
                        ? "bg-zinc-500/15 text-[var(--text-2)]"
                        : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    <Check size={10} strokeWidth={2.5} />
                  </span>
                  <span className="text-[11.5px] font-medium text-[var(--text-1)] truncate">
                    {m.undone
                      ? `Undid: ${m.appliedBadge || "AI canvas change"}`
                      : m.appliedBadge || "Canvas operation ready"}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {m.appliedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleMessageUndo(m)}
                      className="inline-flex items-center gap-1 h-6 px-2 rounded text-[10.5px] font-medium border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      {m.undone ? <Redo2 size={10} /> : <Undo2 size={10} />}
                      <span>{m.undone ? "Redo" : "Undo"}</span>
                    </button>
                  )}
                  {(m.canvasPayload || m.htmlMarkup) && (
                    <button
                      type="button"
                      onClick={() => reapplyMessageToCanvas(m)}
                      className="h-6 px-2 rounded text-[10.5px] font-medium border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      Re-apply
                    </button>
                  )}
                  {(m.svgMarkup || (Array.isArray(m.svgMarkups) && m.svgMarkups.length > 0)) && (
                    <button
                      type="button"
                      onClick={() =>
                        insertSvgMarkupsIntoCanvas(
                          m.svgMarkups?.length ? m.svgMarkups : [m.svgMarkup],
                          m.promptText?.slice(0, 36) || "AI SVG",
                        )
                      }
                      className="h-6 px-2 rounded text-[10.5px] font-medium border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      Insert SVG
                    </button>
                  )}
                </div>
              </div>
            )}

            {(m.jsonTruncated || m.partialRecovery) && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle size={12} className="text-amber-500 shrink-0" />
                  <span className="text-[11px] text-[var(--text-2)] truncate">
                    {m.partialReason || "Response hit output limit before finishing all sections."}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const targetRef = m.promptLayers?.[0];
                    const targetHint = targetRef
                      ? ` inside "${targetRef.name}" (parentId: "${targetRef.id}")`
                      : "";
                    sendAiPrompt(
                      `Continue from where your previous response stopped and build ONLY the remaining missing sections/elements${targetHint}. CRITICAL: DO NOT use replace_children, replace_node, or delete_node, and DO NOT remove or overwrite any sections that were already created! Keep the first half 100% intact and APPEND the missing sections using create_frame / add_node (reuse canvasContext.pageImages or imageQuery for any photos).`,
                      null,
                      m.promptLayers,
                      Array.isArray(m.promptAttachments) ? m.promptAttachments : [],
                    );
                  }}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded text-[10.5px] font-medium border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] shrink-0 cursor-pointer"
                >
                  <ArrowRight size={10} />
                  <span>Continue</span>
                </button>
              </div>
            )}

            {m.noCanvasChanges && !m.appliedBadge && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle size={12} className="text-amber-500 shrink-0" />
                  <span className="text-[11px] text-[var(--text-2)] truncate">
                    {m.applyError
                      ? `Canvas update skipped: ${m.applyError}`
                      : "Model replied in text only without canvas edits."}
                  </span>
                </div>
                {m.promptText && (
                  <button
                    type="button"
                    onClick={() =>
                      sendAiPrompt(
                        m.promptText,
                        null,
                        m.promptLayers,
                        m.promptAttachments,
                      )
                    }
                    className="inline-flex items-center gap-1 h-6 px-2 rounded text-[10.5px] font-medium border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] shrink-0 cursor-pointer"
                  >
                    <RefreshCw size={10} />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            {/* Quiet Copy / Regenerate Strip */}
            <div className="flex items-center gap-3 pt-0.5 text-[10.5px] text-[var(--text-2)] opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => copyText(m.id, m.text)}
                className="inline-flex items-center gap-1 hover:text-[var(--text-1)] cursor-pointer"
              >
                {copiedId === m.id ? <Check size={10} /> : <Copy size={10} />}
                <span>{copiedId === m.id ? "Copied" : "Copy"}</span>
              </button>
              {m.promptText && (
                <button
                  type="button"
                  onClick={() =>
                    sendAiPrompt(
                      m.promptText,
                      null,
                      m.promptLayers,
                      m.promptAttachments,
                    )
                  }
                  className="inline-flex items-center gap-1 hover:text-[var(--text-1)] cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Regenerate</span>
                </button>
              )}
            </div>
          </div>
        );
      })}

      {busy && (
        <WorkingStatusBubble
          modelName={busyModelName}
          startedAt={busyStartedAt}
          stage={busyStage}
          thinking={busyThinking}
          thinkingStartedAt={busyThinkingStartedAt}
          thinkingEndedAt={busyThinkingEndedAt}
          streamText={busyStreamText}
          actionCount={busyActionCount}
          layerCount={busyLayerCount}
          targetedLayers={busyTargetedLayers}
          plan={busyPlan}
        />
      )}

      <div ref={endRef} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom Model Selector (populated dynamically from active API keys)
// ---------------------------------------------------------------------------

function BuildModeMenu({ buildMode, onChange }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const isDeep = buildMode === "deep";

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] border-[var(--line)] text-[var(--text-1)]"
        title={isDeep ? "Deep Think: full reasoning for complex logic" : "Fast Build: low thinking cap + progressive sections"}
      >
        <span>{isDeep ? "Deep Think" : "Fast Build"}</span>
        <ChevronDown size={11} className="text-[var(--text-2)]" />
      </button>
      {open && (
        <div className="absolute bottom-full left-0 mb-1.5 z-50 w-52 rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] p-1 shadow-xl">
          {[
            { id: "fast", label: "Fast Build", desc: "Short thinking · live section-by-section" },
            { id: "deep", label: "Deep Think", desc: "Full reasoning for complex specs" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChange(opt.id);
                setOpen(false);
              }}
              className={`w-full text-left rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer ${
                buildMode === opt.id
                  ? "bg-[var(--accent)]/12 text-[var(--accent)]"
                  : "text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              <div className="text-[11.5px] font-medium">{opt.label}</div>
              <div className="text-[10px] text-[var(--text-2)] leading-snug">{opt.desc}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfiguredModelMenu({ settings, onOpenSettings }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const menuRef = useRef(null);

  const availableModels = useMemo(() => getAvailableModels(settings), [settings]);
  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableModels;
    return availableModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.apiModelId.toLowerCase().includes(q) ||
        m.providerLabel.toLowerCase().includes(q),
    );
  }, [availableModels, query]);

  const activeKey = resolveActiveModelKey(settings);
  const current = availableModels.find((m) => m.modelKey === activeKey) || null;

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    try {
      let curSettings = settings;
      for (const prov of AI_PROVIDERS) {
        if (getActiveKeysForProvider(curSettings, prov.id).length > 0) {
          await discoverModelsForProvider(prov.id, curSettings, (next) => {
            curSettings = next;
            updateSettingsEverywhere(next);
          });
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  if (!current) {
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] border-[var(--line)] text-[var(--text-1)]"
        title="Add an API key to populate available models"
      >
        <span>Add API key</span>
        <ChevronDown size={12} className="text-[var(--text-2)]" />
      </button>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer max-w-[205px] bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] border-[var(--line)] text-[var(--text-1)]"
        title={`${current.name} (${current.apiModelId})`}
      >
        <span className="truncate">{current.name}</span>
        {current.activeKeys.length > 1 && (
          <span className="shrink-0 text-[10px] text-[var(--text-2)] tabular-nums">
            {current.activeKeys.length}k
          </span>
        )}
        <ChevronDown size={12} className="shrink-0 text-[var(--text-2)]" />
      </button>

      {open && (
        <div className="absolute bottom-full left-0 mb-1.5 w-[285px] rounded-xl border p-1.5 shadow-xl z-50 bg-[var(--surface-content)] border-[var(--line)] text-[var(--text-1)]">
          <div className="px-1.5 pb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
            <span>Models ({availableModels.length})</span>
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="inline-flex items-center gap-1 hover:text-[var(--text-1)] cursor-pointer"
              title="Refresh models from your API key(s)"
            >
              <RefreshCw size={10} className={refreshing ? "animate-spin" : ""} />
              <span>Sync</span>
            </button>
          </div>

          {/* Model Search Input */}
          <div className="relative mb-1.5 px-1">
            <Search
              size={12}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
            />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models…"
              className="w-full h-7 pl-7 pr-6 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[11.5px] text-[var(--text-1)] placeholder:text-[var(--text-2)] outline-none focus:border-[var(--accent-focus)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="max-h-[225px] overflow-y-auto space-y-0.5 px-0.5">
            {filteredModels.length === 0 ? (
              <div className="px-2 py-4 text-center text-[11px] text-[var(--text-2)]">
                No models matching &ldquo;{query}&rdquo;
              </div>
            ) : (
              filteredModels.map((m) => {
                const selected = m.modelKey === current.modelKey;
                return (
                  <button
                    key={m.modelKey}
                    type="button"
                    onClick={() => {
                      updateSettingsEverywhere({
                        ...settings,
                        selectedModelKey: m.modelKey,
                      });
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[12px] cursor-pointer ${
                      selected
                        ? "bg-[var(--surface-hover)] text-[var(--text-1)]"
                        : "hover:bg-[var(--surface-hover)]/70"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium truncate">
                        <span className="truncate">{m.name}</span>
                        {m.isDefault && (
                          <span className="shrink-0 px-1 py-0.2 rounded text-[9.5px] font-medium border border-[var(--line)] text-[var(--text-2)]">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--text-2)] font-mono truncate">
                        {m.providerLabel} · {m.apiModelId}
                      </div>
                    </div>
                    {selected && <Check size={13} className="shrink-0 text-[var(--text-1)]" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-1.5 pt-1 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
            >
              <Settings size={12} />
              <span>Manage API keys & models…</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatThreadTime(ts) {
  if (!ts) return "";
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString();
}

function ChatThreadsDrawer({ threads, activeThreadId, onClose }) {
  const list = threads || [];
  return (
    <div className="border-b border-[var(--line)] bg-[var(--surface-panel)] max-h-[240px] flex flex-col">
      <div className="px-3 py-2 flex items-center justify-between border-b border-[var(--line)]/70">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-1)]">
          <MessageSquare size={12} className="text-[var(--text-2)]" />
          <span>File chats ({list.length})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={startNewChatThread}
            className="inline-flex items-center gap-1 h-6 px-2 rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[10.5px] font-medium hover:opacity-90 cursor-pointer"
          >
            <Plus size={11} />
            <span>New chat</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="Close chat list"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      <div className="ai-chat-scroll overflow-y-auto p-1.5 space-y-0.5">
        {list.map((t) => {
          const isActive = t.id === activeThreadId;
          const count = Array.isArray(t.messages) ? t.messages.length : 0;
          return (
            <div
              key={t.id}
              onClick={() => switchChatThread(t.id)}
              className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                isActive
                  ? "bg-[var(--surface-hover)] text-[var(--text-1)]"
                  : "hover:bg-[var(--surface-hover)]/60 text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11.5px] font-medium truncate">
                    {t.title || "New chat"}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--text-2)] flex items-center gap-1.5">
                  <span>{count} {count === 1 ? "msg" : "msgs"}</span>
                  {t.updatedAt ? <span>· {formatThreadTime(t.updatedAt)}</span> : null}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteChatThread(t.id);
                }}
                title="Delete chat"
                className="w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 text-[var(--text-2)] hover:text-red-500 hover:bg-[var(--surface-content)] cursor-pointer shrink-0"
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Floating Bottom Widget (matches screenshot composition)
// ---------------------------------------------------------------------------

export function AiChatFloating() {
  const aiChatOpen = useEditorStore((s) => s.aiChatOpen);
  const aiWidgetMode = useEditorStore((s) => s.aiWidgetMode);
  const storeFileId = useEditorStore((s) => s.fileId);
  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const selectedLayers = useMemo(
    () => getSelectedLayerSummaries(doc, selection),
    [doc, selection],
  );
  const selectionCount = selectedLayers.length;
  const activeFileId = String(storeFileId || doc?.id || "default");
  const {
    settings,
    threads,
    activeThreadId,
    threadDrawerOpen,
    messages,
    draft,
    attachments,
    busy,
    busyStartedAt,
    busyModelName,
    busyStage,
    busyThinking,
    busyThinkingStartedAt,
    busyThinkingEndedAt,
    busyStreamText,
    busyActionCount,
    busyLayerCount,
    busyTargetedLayers,
    historyExpanded,
  } = useSharedAiState();
  const fileInputRef = useRef(null);
  const floatScrollRef = useRef(null);
  const [floatAtBottom, setFloatAtBottom] = useState(true);

  useEffect(() => {
    if (aiChatOpen && activeFileId) {
      syncThreadsForFile(activeFileId);
    }
  }, [aiChatOpen, activeFileId]);

  const handleFloatScroll = useCallback(() => {
    const el = floatScrollRef.current;
    if (!el) return;
    setFloatAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 36);
  }, []);

  const scrollFloatToBottom = useCallback(() => {
    const el = floatScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  const handleFiles = useCallback(
    async (fileList) => {
      const picked = Array.from(fileList || []).filter((f) => {
        const n = f.name.toLowerCase();
        return f.type.startsWith("image/") || n.endsWith(".svg") || n.endsWith(".txt") || n.endsWith(".md");
      });
      if (picked.length === 0) return;
      const processed = await Promise.all(
        picked.map((f) => readFileAsAttachment(f, activeFileId)),
      );
      updateShared((prev) => ({
        ...prev,
        attachments: [...prev.attachments, ...processed],
      }));
    },
    [activeFileId],
  );

  if (!aiChatOpen || aiWidgetMode === "sidebar") return null;

  const activeSettings = settings || loadAiSettings();
  const floatW = activeSettings.floatingWidth || 620;
  const hasMessages = Array.isArray(messages) && messages.length > 0;
  const canSend = ((draft || "").trim().length > 0 || (attachments || []).length > 0) && !busy;
  const activeThread = getActiveThread({ threads, activeThreadId });
  const threadCount = threads?.length || 1;

  return (
    <div
      style={{ width: `${floatW}px`, maxWidth: "calc(100vw - 32px)" }}
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] flex flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-1)] shadow-[0_18px_48px_rgba(0,0,0,0.16)] dark:shadow-[0_22px_56px_rgba(0,0,0,0.55)]"
      onDragOver={(e) => {
        if (canAcceptComposerDrop(e)) e.preventDefault();
      }}
      onDrop={(e) => handleComposerDrop(e, handleFiles)}
    >
      {threadDrawerOpen && (
        <div className="rounded-t-2xl overflow-hidden">
          <ChatThreadsDrawer
            threads={threads}
            activeThreadId={activeThreadId}
            onClose={() => updateShared({ threadDrawerOpen: false })}
          />
        </div>
      )}

      {/* Expandable conversation history above composer */}
      {(hasMessages || busy) && (
        <div className="border-b border-[var(--line)]">
          <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-[var(--text-2)] bg-[var(--surface-panel)]/50 rounded-t-2xl">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => updateShared({ threadDrawerOpen: !threadDrawerOpen })}
                className="w-6 h-6 rounded-md flex items-center justify-center hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                title={`All chats for this file (${threadCount})`}
              >
                <Menu size={13} />
              </button>
              <button
                type="button"
                onClick={() => updateShared({ historyExpanded: !historyExpanded })}
                className="inline-flex items-center gap-1 hover:text-[var(--text-1)] cursor-pointer font-medium truncate"
              >
                {historyExpanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                <span className="truncate">
                  {activeThread?.title && activeThread.title !== "New chat"
                    ? activeThread.title
                    : "Conversation"}{" "}
                  ({messages.length})
                </span>
              </button>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={startNewChatThread}
                className="w-6 h-6 rounded-md flex items-center justify-center hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
                title="New chat"
                aria-label="New chat"
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          {historyExpanded && (
            <div className="relative">
              <div
                ref={floatScrollRef}
                onScroll={handleFloatScroll}
                className="ai-chat-scroll max-h-[290px] overflow-y-auto px-3.5 py-3"
              >
                <ChatMessageList
                  messages={messages}
                  busy={busy}
                  busyModelName={busyModelName}
                  busyStartedAt={busyStartedAt}
                  busyStage={busyStage}
                  busyThinking={busyThinking}
                  busyThinkingStartedAt={busyThinkingStartedAt}
                  busyThinkingEndedAt={busyThinkingEndedAt}
                  busyStreamText={busyStreamText}
                  busyActionCount={busyActionCount}
                  busyLayerCount={busyLayerCount}
                  busyTargetedLayers={busyTargetedLayers}
                  settings={activeSettings}
                  onReapplyCanvas={applyPayloadToLiveCanvas}
                  onInsertSvg={insertSvgMarkupIntoCanvas}
                  onOpenSettings={() => useEditorStore.getState().setAiSettingsOpen(true)}
                />
              </div>
              {!floatAtBottom && (hasMessages || busy) && (
                <button
                  type="button"
                  onClick={scrollFloatToBottom}
                  aria-label="Jump to latest message"
                  title="Jump to latest message"
                  className="absolute bottom-2.5 right-3.5 w-7 h-7 rounded-full border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--text-1)] shadow-md cursor-pointer"
                >
                  <ArrowDown size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Composer Body (matches active light/dark theme tokens cleanly) */}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-lg bg-[var(--surface-panel)] border border-[var(--line)] text-[11px]"
                  >
                    {att.kind === "image" && (att.url || att.dataUrl) ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateShared({
                            previewImage: {
                              src: att.url || att.dataUrl,
                              name: att.name || "Reference image",
                            },
                          })
                        }
                        title="Click to preview image"
                        className="shrink-0 rounded overflow-hidden cursor-zoom-in"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={att.url || att.dataUrl}
                          alt={att.name}
                          className="w-5 h-5 rounded object-cover block"
                        />
                      </button>
                    ) : (
                      <Paperclip size={12} className="text-[#0D99FF]" />
                    )}
                    <span
                      onClick={() => {
                        if (att.kind === "text") {
                          updateShared({
                            previewText: {
                              id: att.id,
                              name: att.name,
                              textContent: att.textContent || "",
                              editable: true,
                            },
                          });
                        }
                      }}
                      title={att.kind === "text" ? "Click to view or edit text" : att.name}
                      className={`truncate max-w-[120px] ${att.kind === "text" ? "cursor-pointer hover:text-[var(--accent)] underline decoration-dotted" : ""}`}
                    >
                      {att.name}
                    </span>
                    {att.kind === "svg" && att.svgText && (
                      <button
                        type="button"
                        onClick={() => {
                          insertSvgMarkupIntoCanvas(att.svgText, att.name.replace(/\.svg$/i, ""));
                          updateShared((prev) => ({
                            ...prev,
                            attachments: prev.attachments.filter((x) => x.id !== att.id),
                          }));
                        }}
                        className="px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[10px] cursor-pointer"
                        title="Place SVG directly on canvas"
                      >
                        Place
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateShared((prev) => ({
                          ...prev,
                          attachments: prev.attachments.filter((x) => x.id !== att.id),
                        }))
                      }
                      className="w-4 h-4 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <SelectedLayersStrip layers={selectedLayers} />

            <textarea
              rows={2}
              autoFocus
              value={draft}
              onChange={(e) => updateShared({ draft: e.target.value })}
              onPaste={(e) => {
                const items = Array.from(e.clipboardData?.files || []);
                if (items.length > 0) {
                  handleFiles(items);
                  return;
                }
                const pasted = e.clipboardData?.getData("text/plain") || "";
                if (pasted.length > 600 || (pasted.match(/\n/g) || []).length >= 10) {
                  e.preventDefault();
                  const nextIdx = (sharedState.attachments || []).filter((a) => a.kind === "text").length + 1;
                  const lines = pasted.split(/\r?\n/).length;
                  updateShared((prev) => ({
                    ...prev,
                    attachments: [
                      ...prev.attachments,
                      {
                        id: `txt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                        kind: "text",
                        name: `pasted-prompt-${nextIdx}.txt`,
                        mimeType: "text/plain",
                        sizeLabel: `${lines} lines · ${(pasted.length / 1024).toFixed(1)}KB`,
                        textContent: pasted,
                      },
                    ],
                  }));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendAiPrompt();
                }
                if (e.key === "Escape") {
                  useEditorStore.getState().setAiChatOpen(false);
                }
              }}
              placeholder={
                selectionCount > 0
                  ? `Command edits for @${selectedLayers[0]?.name} (e.g. change fill, text, spacing)…`
                  : "Describe a design, component, UI screen, or SVG to build on canvas…"
              }
              className="w-full resize-none bg-transparent text-[13px] leading-relaxed text-[var(--text-1)] placeholder:text-[var(--text-2)] outline-none"
            />
          </div>

          {/* Top-Right Action Buttons */}
          <div className="flex items-center gap-1 shrink-0 pt-0.5">
            {!hasMessages && !busy && (
              <>
                <button
                  type="button"
                  onClick={() => updateShared({ threadDrawerOpen: !threadDrawerOpen })}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  title={`All chats for this file (${threadCount})`}
                >
                  <Menu size={15} />
                </button>
                <button
                  type="button"
                  onClick={startNewChatThread}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  title="New chat"
                >
                  <Plus size={15} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() =>
                updateSettingsEverywhere({
                  ...activeSettings,
                  widgetMode: "sidebar",
                })
              }
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              title="Stack AI chat as right sidebar"
            >
              <PanelRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => useEditorStore.getState().setAiSettingsOpen(true)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              title="AI Settings (API keys & models)"
            >
              <Settings size={15} />
            </button>
            <button
              type="button"
              onClick={() => useEditorStore.getState().setAiChatOpen(false)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              title="Close AI bar (Esc)"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Bottom Control Row */}
        <div className="mt-2 pt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.svg,image/svg+xml"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] border border-[var(--line)] text-[12px] font-medium text-[var(--text-1)] transition-colors cursor-pointer shrink-0"
              title="Upload image or SVG"
            >
              <Paperclip size={12} />
              <span>Add files</span>
            </button>

            <ConfiguredModelMenu
              settings={activeSettings}
              onOpenSettings={() => useEditorStore.getState().setAiSettingsOpen(true)}
            />
          </div>

          <div className="shrink-0">
            {busy ? (
              <button
                type="button"
                onClick={stopAiPrompt}
                aria-label="Stop"
                title="Stop generating"
                className="w-7 h-7 rounded-full flex items-center justify-center border border-[var(--line)] bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] cursor-pointer"
              >
                <Square size={10} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => sendAiPrompt()}
                aria-label="Send"
                title="Send prompt"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-90 transition-opacity cursor-pointer"
              >
                <ArrowUp size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stacked Right Sidebar Mode (docks immediately beside RightSidebar)
// ---------------------------------------------------------------------------

export function AiChatSidebar() {
  const aiChatOpen = useEditorStore((s) => s.aiChatOpen);
  const aiWidgetMode = useEditorStore((s) => s.aiWidgetMode);
  const storeFileId = useEditorStore((s) => s.fileId);
  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const selectedLayers = useMemo(
    () => getSelectedLayerSummaries(doc, selection),
    [doc, selection],
  );
  const selectionCount = selectedLayers.length;
  const activeFileId = String(storeFileId || doc?.id || "default");
  const {
    settings,
    threads,
    activeThreadId,
    threadDrawerOpen,
    messages,
    draft,
    attachments,
    busy,
    busyStartedAt,
    busyModelName,
    busyStage,
    busyThinking,
    busyThinkingStartedAt,
    busyThinkingEndedAt,
    busyStreamText,
    busyActionCount,
    busyLayerCount,
    busyTargetedLayers,
    busyPlan,
  } = useSharedAiState();
  const fileInputRef = useRef(null);
  const sidebarScrollRef = useRef(null);
  const [sidebarAtBottom, setSidebarAtBottom] = useState(true);

  useEffect(() => {
    if (aiChatOpen && activeFileId) {
      syncThreadsForFile(activeFileId);
    }
  }, [aiChatOpen, activeFileId]);

  const handleSidebarScroll = useCallback(() => {
    const el = sidebarScrollRef.current;
    if (!el) return;
    setSidebarAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 36);
  }, []);

  const scrollSidebarToBottom = useCallback(() => {
    const el = sidebarScrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);
  const resizingRef = useRef(false);

  const handleFiles = useCallback(
    async (fileList) => {
      const picked = Array.from(fileList || []).filter((f) => {
        const n = f.name.toLowerCase();
        return f.type.startsWith("image/") || n.endsWith(".svg") || n.endsWith(".txt") || n.endsWith(".md");
      });
      if (picked.length === 0) return;
      const processed = await Promise.all(
        picked.map((f) => readFileAsAttachment(f, activeFileId)),
      );
      updateShared((prev) => ({
        ...prev,
        attachments: [...prev.attachments, ...processed],
      }));
    },
    [activeFileId],
  );

  const startResize = useCallback(
    (e) => {
      e.preventDefault();
      resizingRef.current = true;
      const startX = e.clientX;
      const startW = (settings || loadAiSettings()).sidebarWidth || 360;

      const onMove = (ev) => {
        if (!resizingRef.current) return;
        const delta = startX - ev.clientX;
        const nextW = Math.min(540, Math.max(280, Math.round(startW + delta)));
        const cur = sharedState.settings || loadAiSettings();
        updateSettingsEverywhere({ ...cur, sidebarWidth: nextW });
      };
      const onUp = () => {
        resizingRef.current = false;
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [settings],
  );

  if (!aiChatOpen || aiWidgetMode !== "sidebar") return null;

  const activeSettings = settings || loadAiSettings();
  const width = activeSettings.sidebarWidth || 360;
  const hasMessages = Array.isArray(messages) && messages.length > 0;
  const canSend = ((draft || "").trim().length > 0 || (attachments || []).length > 0) && !busy;
  const activeThread = getActiveThread({ threads, activeThreadId });
  const threadCount = threads?.length || 1;

  return (
    <aside
      style={{ width: `${width}px` }}
      className="relative h-full shrink-0 border-l border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-1)] flex flex-col select-text"
      onDragOver={(e) => {
        if (canAcceptComposerDrop(e)) e.preventDefault();
      }}
      onDrop={(e) => handleComposerDrop(e, handleFiles)}
    >
      {/* Left-edge drag resize handle */}
      <div
        onMouseDown={startResize}
        title="Drag to resize AI sidebar width"
        className="absolute left-0 top-0 bottom-0 w-1 cursor-ew-resize hover:bg-indigo-500/40 z-10"
      />

      {/* Sidebar Header — Left 3-bar chat drawer + Title + Top-right Plus & tools */}
      <div className="h-10 shrink-0 px-2.5 border-b border-[var(--line)] flex items-center justify-between gap-2 bg-[var(--surface-content)]">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => updateShared({ threadDrawerOpen: !threadDrawerOpen })}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
            title={`Show chats for this file (${threadCount})`}
            aria-label="Show chats for this file"
          >
            <Menu size={14} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand-logo-light.png"
            alt="Anchor"
            className="w-5 h-5 rounded-md border border-[#E4E4E7] object-cover shrink-0 block dark:hidden"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand-logo-dark.png"
            alt="Anchor"
            className="w-5 h-5 rounded-md border border-[#27272A] object-cover shrink-0 hidden dark:block"
          />
          <span
            className="text-[12.5px] font-semibold truncate"
            title={activeThread?.title || "Anchor AI"}
          >
            {activeThread?.title && activeThread.title !== "New chat"
              ? activeThread.title
              : "Anchor AI"}
          </span>
          {selectionCount > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-panel)] border border-[var(--line)] text-[10px] font-medium text-[var(--text-1)] truncate max-w-[115px]">
              @{selectedLayers[0]?.name}
              {selectionCount > 1 ? ` +${selectionCount - 1}` : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={startNewChatThread}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="New chat"
            aria-label="New chat"
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            onClick={() =>
              updateSettingsEverywhere({
                ...activeSettings,
                widgetMode: "floating",
              })
            }
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="Switch to floating bottom bar"
          >
            <PanelBottom size={14} />
          </button>
          <button
            type="button"
            onClick={() => useEditorStore.getState().setAiSettingsOpen(true)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="AI Settings (API keys, available models, width)"
          >
            <Settings size={14} />
          </button>
          <button
            type="button"
            onClick={() => useEditorStore.getState().setAiChatOpen(false)}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="Close AI sidebar"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {threadDrawerOpen && (
        <ChatThreadsDrawer
          threads={threads}
          activeThreadId={activeThreadId}
          onClose={() => updateShared({ threadDrawerOpen: false })}
        />
      )}

      {/* Scrollable Chat History with visible scrollbar + Jump-to-Last-Message button */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={sidebarScrollRef}
          onScroll={handleSidebarScroll}
          className="ai-chat-scroll flex-1 min-h-0 overflow-y-auto p-3"
        >
          {hasMessages || busy ? (
            <ChatMessageList
              messages={messages}
              busy={busy}
              busyModelName={busyModelName}
              busyStartedAt={busyStartedAt}
              busyStage={busyStage}
              busyThinking={busyThinking}
              busyThinkingStartedAt={busyThinkingStartedAt}
              busyThinkingEndedAt={busyThinkingEndedAt}
              busyStreamText={busyStreamText}
              busyActionCount={busyActionCount}
              busyLayerCount={busyLayerCount}
              busyTargetedLayers={busyTargetedLayers}
              busyPlan={busyPlan}
              settings={activeSettings}
              onReapplyCanvas={applyPayloadToLiveCanvas}
              onInsertSvg={insertSvgMarkupIntoCanvas}
              onOpenSettings={() => useEditorStore.getState().setAiSettingsOpen(true)}
            />
          ) : (
            <div className="h-full flex flex-col justify-center items-center text-center px-4 py-8 space-y-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand-logo-light.png"
                alt="Anchor"
                className="w-9 h-9 rounded-xl border border-[#E4E4E7] object-cover shrink-0 block dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand-logo-dark.png"
                alt="Anchor"
                className="w-9 h-9 rounded-xl border border-[#27272A] object-cover shrink-0 hidden dark:block"
              />
              <div className="space-y-1">
                <div className="text-[13px] font-semibold">Anchor AI</div>
                <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
                  Select any layer or upload images/SVGs to design and edit directly on your canvas.
                </p>
              </div>
              <div className="w-full space-y-1.5 text-left">
                {[
                  "Design a dark SaaS pricing section with 3 tiers",
                  "Create a modern dashboard analytics header bar",
                  "Generate a crisp geometric SVG brand mark",
                ].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => updateShared({ draft: starter })}
                    className="w-full text-left px-3 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[11px] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!sidebarAtBottom && (hasMessages || busy) && (
          <button
            type="button"
            onClick={scrollSidebarToBottom}
            aria-label="Jump to latest message"
            title="Jump to latest message"
            className="absolute bottom-3 right-3 w-7 h-7 rounded-full border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--text-1)] shadow-md cursor-pointer"
          >
            <ArrowDown size={14} />
          </button>
        )}
      </div>

      {/* Bottom Composer */}
      <div className="shrink-0 p-3 border-t border-[var(--line)] bg-[var(--surface-content)]">
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-lg bg-[var(--surface-hover)] border border-[var(--line)] text-[11px]"
              >
                {att.kind === "image" && (att.url || att.dataUrl) ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateShared({
                        previewImage: {
                          src: att.url || att.dataUrl,
                          name: att.name || "Reference image",
                        },
                      })
                    }
                    title="Click to preview image"
                    className="shrink-0 rounded overflow-hidden cursor-zoom-in"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.url || att.dataUrl}
                      alt={att.name}
                      className="w-4 h-4 rounded object-cover block"
                    />
                  </button>
                ) : (
                  <Paperclip size={11} className="text-indigo-400" />
                )}
                <span
                  onClick={() => {
                    if (att.kind === "text") {
                      updateShared({
                        previewText: {
                          id: att.id,
                          name: att.name,
                          textContent: att.textContent || "",
                          editable: true,
                        },
                      });
                    }
                  }}
                  title={att.kind === "text" ? "Click to view or edit text" : att.name}
                  className={`truncate max-w-[110px] ${att.kind === "text" ? "cursor-pointer hover:text-[var(--accent)] underline decoration-dotted" : ""}`}
                >
                  {att.name}
                </span>
                {att.kind === "svg" && att.svgText && (
                  <button
                    type="button"
                    onClick={() => {
                      insertSvgMarkupIntoCanvas(att.svgText, att.name.replace(/\.svg$/i, ""));
                      updateShared((prev) => ({
                        ...prev,
                        attachments: prev.attachments.filter((x) => x.id !== att.id),
                      }));
                    }}
                    className="px-1 py-0.5 rounded bg-[var(--surface-panel)] text-[10px] cursor-pointer"
                  >
                    Place
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateShared((prev) => ({
                      ...prev,
                      attachments: prev.attachments.filter((x) => x.id !== att.id),
                    }))
                  }
                  className="text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] p-2.5 focus-within:border-[var(--accent-focus)]">
          <SelectedLayersStrip layers={selectedLayers} compact />

          <textarea
            rows={3}
            value={draft}
            onChange={(e) => updateShared({ draft: e.target.value })}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.files || []);
              if (items.length > 0) handleFiles(items);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendAiPrompt();
              }
            }}
            placeholder={
              selectionCount > 0
                ? `Command edits on @${selectedLayers[0]?.name} (e.g. change color, text, padding)…`
                : "Describe a UI, component, or SVG…"
            }
            className="w-full resize-none bg-transparent text-[12px] leading-relaxed text-[var(--text-1)] placeholder:text-[var(--text-2)] outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.svg,image/svg+xml,.txt,.md"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] border border-[var(--line)] text-[var(--text-1)] cursor-pointer shrink-0"
                title="Upload image or SVG"
              >
                <Paperclip size={13} />
              </button>

              <ConfiguredModelMenu
                settings={activeSettings}
                onOpenSettings={() => useEditorStore.getState().setAiSettingsOpen(true)}
              />
              <BuildModeMenu
                buildMode={sharedState.buildMode || "fast"}
                onChange={(m) => updateShared({ buildMode: m })}
              />
            </div>

            {busy ? (
              <button
                type="button"
                onClick={stopAiPrompt}
                aria-label="Stop"
                title="Stop generating"
                className="w-7 h-7 rounded-full flex items-center justify-center border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] cursor-pointer shrink-0"
              >
                <Square size={10} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => sendAiPrompt()}
                aria-label="Send"
                title="Send prompt"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-90 transition-opacity cursor-pointer shrink-0"
              >
                <ArrowUp size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Global Modal Host (mounted once in EditorShell + auto-discovers on mount)
// ---------------------------------------------------------------------------

export function AiSettingsHost() {
  const aiSettingsOpen = useEditorStore((s) => s.aiSettingsOpen);
  const { settings } = useSharedAiState();
  const { status, user } = useSession();
  const lastSyncedIdentityRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined" || status === "loading") return;
    const identity = status === "signed-in" && user?.id ? user.id : "guest";
    if (lastSyncedIdentityRef.current === identity && autoDiscoveredOnce) return;
    lastSyncedIdentityRef.current = identity;
    autoDiscoveredOnce = true;

    (async () => {
      const { settings: synced } = await syncAiSettingsWithDb();
      let rolling = synced || loadAiSettings();
      useEditorStore.getState().setAiWidgetMode(rolling.widgetMode);
      useEditorStore.getState().setAiSidebarWidth(rolling.sidebarWidth);
      updateShared({ settings: rolling });
      for (const prov of AI_PROVIDERS) {
        const hasKeys = getActiveKeysForProvider(rolling, prov.id).length > 0;
        const cached = rolling.discoveredModelsByProvider?.[prov.id];
        if (hasKeys && (!Array.isArray(cached) || cached.length === 0)) {
          await discoverModelsForProvider(prov.id, rolling, (next) => {
            rolling = next;
            updateSettingsEverywhere(next);
          });
        }
      }
    })();
  }, [status, user?.id]);

  return (
    <>
      <AiSettingsModal
        isOpen={aiSettingsOpen}
        onClose={() => useEditorStore.getState().setAiSettingsOpen(false)}
        settings={settings || loadAiSettings()}
        onUpdateSettings={updateSettingsEverywhere}
        isDbSynced={Boolean(status === "signed-in" && user?.id)}
      />
      <AiImagePreviewModal />
      <AiTextPreviewModal />
    </>
  );
}

// ---------------------------------------------------------------------------
// Left Toolbar Trigger Button (compact proportions matching toolbar icons)
// ---------------------------------------------------------------------------

export default function AiCreateButtons() {
  const aiChatOpen = useEditorStore((s) => s.aiChatOpen);

  return (
    <div className="relative group w-8 h-8 flex items-center justify-center">
      <button
        type="button"
        onClick={() => useEditorStore.getState().toggleAiChatOpen()}
        className={`relative w-6 h-6 rounded-[7px] flex items-center justify-center transition-all duration-200 cursor-pointer overflow-hidden ring-1 ${
          aiChatOpen
            ? "ring-white/65 shadow-[0_2px_12px_rgba(99,91,255,0.55)] scale-105"
            : "ring-white/25 shadow-[0_1px_6px_rgba(99,91,255,0.28)] hover:shadow-[0_2px_12px_rgba(99,91,255,0.48)] hover:scale-105 active:scale-95"
        }`}
        style={{
          background:
            "radial-gradient(circle at 20% 20%, #00D4FF 0%, rgba(0,212,255,0) 55%), radial-gradient(circle at 85% 80%, #FF7AE5 0%, rgba(255,122,229,0) 60%), linear-gradient(135deg, #4F46E5 0%, #7C3AED 55%, #EC4899 100%)",
        }}
        title="AI Design Assistant"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/25 to-white/40 opacity-80 group-hover:opacity-100 transition-opacity"
        />
        <svg
          viewBox="0 0 24 24"
          width="13"
          height="13"
          fill="none"
          className="relative z-10 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        >
          <path
            d="M12 2.5L14.3 9.7L21.5 12L14.3 14.3L12 21.5L9.7 14.3L2.5 12L9.7 9.7L12 2.5Z"
            fill="currentColor"
            fillOpacity="0.92"
          />
          <circle cx="18.5" cy="5.5" r="1.4" fill="currentColor" fillOpacity="0.85" />
        </svg>
      </button>
      <div className="absolute left-10 top-1/2 -translate-y-1/2 bg-[var(--surface-content)] text-[var(--text-1)] border border-[var(--line)] px-2.5 py-1 rounded-md text-xs whitespace-nowrap shadow-md pointer-events-none z-50 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <span>AI Assistant</span>
      </div>
    </div>
  );
}
