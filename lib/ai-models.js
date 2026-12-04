/**
 * AI Provider Registry, Multi-Key Pool, Live Discovered Models, and Widget Preferences.
 *
 * Users configure API keys per provider (starting with Google Gemini). Once a key is
 * added, /api/ai/models validates it and populates the live list of available models
 * for the chat widget dropdown. Multiple keys per provider rotate automatically on
 * failure, rate limit, or quota exhaustion.
 */

export const AI_SETTINGS_STORAGE_KEY = "canvastool:ai-settings:v1";
export const AI_CHAT_STORAGE_KEY = "canvastool:ai-chat-history:v1";
export const AI_THREADS_PREFIX = "canvastool:ai-threads:v2:";

export const AI_PROVIDERS = [
  {
    id: "google",
    name: "Google Gemini",
    shortName: "Gemini",
    keyPlaceholder: "AIzaSy...",
    description:
      "Add one or more Gemini API keys from Google AI Studio to unlock live Gemini 2.5 / 3 models.",
    fallbackModels: [
      {
        apiModelId: "gemini-3.5-flash-lite",
        name: "Gemini 3.5 Flash-Lite",
        badge: "Recommended",
        supportsVision: true,
        description: "Fast multimodal model ideal for interactive canvas designs & SVGs.",
      },
      {
        apiModelId: "gemini-2.5-flash",
        name: "Gemini 2.5 Flash",
        badge: "Fast",
        supportsVision: true,
        description: "Multimodal model for interactive canvas designs & SVGs.",
      },
      {
        apiModelId: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        badge: "Pro",
        supportsVision: true,
        description: "High-reasoning multimodal model for complex layouts & screenshots.",
      },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    shortName: "Claude",
    keyPlaceholder: "sk-ant-api03-...",
    description: "Optional: add Anthropic API keys to use Claude Sonnet / Opus / Haiku models.",
    fallbackModels: [
      {
        apiModelId: "claude-sonnet-4-20250514",
        name: "Claude Sonnet 4",
        badge: "UI Pro",
        supportsVision: true,
        description: "Precise structured UI & SVG generation.",
      },
      {
        apiModelId: "claude-3-5-haiku-20241022",
        name: "Claude 3.5 Haiku",
        badge: "Fast",
        supportsVision: true,
        description: "Fast design iterations.",
      },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    keyPlaceholder: "sk-proj-...",
    description: "Optional: add OpenAI API keys to use GPT-4.1, GPT-4o, and o3 models.",
    fallbackModels: [
      {
        apiModelId: "gpt-4.1",
        name: "GPT-4.1",
        supportsVision: true,
        description: "High-precision UI layout generation.",
      },
      {
        apiModelId: "gpt-4o",
        name: "GPT-4o",
        supportsVision: true,
        description: "Multimodal vision & canvas creation.",
      },
    ],
  },
  {
    id: "xai",
    name: "xAI Grok",
    shortName: "Grok",
    keyPlaceholder: "xai-...",
    description: "Optional: add xAI API keys for Grok models.",
    fallbackModels: [
      { apiModelId: "grok-3", name: "Grok 3", supportsVision: true },
      { apiModelId: "grok-3-mini", name: "Grok 3 Mini", supportsVision: false },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    keyPlaceholder: "sk-...",
    description: "Optional: add DeepSeek API keys for V3 / R1.",
    fallbackModels: [
      { apiModelId: "deepseek-chat", name: "DeepSeek V3", supportsVision: false },
      { apiModelId: "deepseek-reasoner", name: "DeepSeek R1", supportsVision: false },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    shortName: "OpenRouter",
    keyPlaceholder: "sk-or-v1-...",
    description: "Optional: route across multiple hosted models with one key.",
    fallbackModels: [
      {
        apiModelId: "google/gemini-2.5-flash",
        name: "Gemini 2.5 Flash (OpenRouter)",
        supportsVision: true,
      },
      {
        apiModelId: "anthropic/claude-sonnet-4",
        name: "Claude Sonnet 4 (OpenRouter)",
        supportsVision: true,
      },
    ],
  },
  {
    id: "custom",
    name: "Custom OpenAI-Compatible",
    shortName: "Custom",
    keyPlaceholder: "sk-...",
    supportsCustomBaseUrl: true,
    description: "Connect any OpenAI-compatible server (Ollama, Groq, Together, LM Studio).",
    fallbackModels: [
      { apiModelId: "gpt-4o", name: "Custom Model", supportsVision: true },
    ],
  },
];

// Keep legacy export name working for any references
export const AI_MODEL_CATALOG = AI_PROVIDERS.flatMap((p) =>
  (p.fallbackModels || []).map((m) => ({
    id: `${p.id}/${m.apiModelId}`,
    provider: p.id,
    providerLabel: p.name,
    ...m,
  })),
);

export const DEFAULT_AI_SETTINGS = {
  ownerUserId: null,
  keysByProvider: {},
  discoveredModelsByProvider: {},
  customConfigByProvider: {},
  keysByModel: {}, // legacy v1 storage (auto-migrated cleanly)
  defaultModelKey: null, // `${provider}::${apiModelId}`
  selectedModelKey: null,
  widgetMode: "floating", // "floating" | "sidebar"
  floatingWidth: 620,
  sidebarWidth: 360,
};

export function makeModelKey(provider, apiModelId) {
  return `${provider}::${apiModelId}`;
}

export function splitModelKey(modelKey) {
  const s = String(modelKey || "");
  const idx = s.indexOf("::");
  if (idx < 0) return { provider: "google", apiModelId: s };
  return { provider: s.slice(0, idx), apiModelId: s.slice(idx + 2) };
}

export function findProvider(providerId) {
  return AI_PROVIDERS.find((p) => p.id === providerId) || AI_PROVIDERS[0];
}

/**
 * Migrate any old per-model keys (e.g. from `keysByModel["google/gemini-2.0-flash"]`)
 * into provider-level `keysByProvider` so user never loses already-pasted keys.
 */
function migrateLegacySettings(parsed) {
  const base = {
    ...DEFAULT_AI_SETTINGS,
    ...(parsed && typeof parsed === "object" ? parsed : {}),
  };

  const keysByProvider = {
    ...(base.keysByProvider && typeof base.keysByProvider === "object"
      ? base.keysByProvider
      : {}),
  };

  if (base.keysByModel && typeof base.keysByModel === "object") {
    for (const [legacyId, list] of Object.entries(base.keysByModel)) {
      if (!Array.isArray(list) || list.length === 0) continue;
      const slashIdx = legacyId.indexOf("/");
      const provider = slashIdx > 0 ? legacyId.slice(0, slashIdx) : "google";
      const existing = Array.isArray(keysByProvider[provider])
        ? keysByProvider[provider]
        : [];
      const existingSecrets = new Set(existing.map((k) => k?.key?.trim()).filter(Boolean));
      const merged = [...existing];
      for (const item of list) {
        if (item?.key?.trim() && !existingSecrets.has(item.key.trim())) {
          existingSecrets.add(item.key.trim());
          merged.push({ ...item, status: "ready", lastError: "" });
        }
      }
      keysByProvider[provider] = merged;
    }
    delete base.keysByModel;
  }

  return {
    ...base,
    ownerUserId: typeof base.ownerUserId === "string" ? base.ownerUserId : null,
    keysByProvider,
    discoveredModelsByProvider:
      base.discoveredModelsByProvider && typeof base.discoveredModelsByProvider === "object"
        ? base.discoveredModelsByProvider
        : {},
    customConfigByProvider:
      base.customConfigByProvider && typeof base.customConfigByProvider === "object"
        ? base.customConfigByProvider
        : {},
    floatingWidth: Math.min(880, Math.max(400, Number(base.floatingWidth) || 620)),
    sidebarWidth: Math.min(540, Math.max(280, Number(base.sidebarWidth) || 360)),
    widgetMode: base.widgetMode === "sidebar" ? "sidebar" : "floating",
  };
}

export async function fetchAiSettingsFromDb() {
  if (typeof window === "undefined") {
    return { persistence: "local", userId: null, settings: null };
  }
  try {
    const res = await fetch("/api/ai/settings", { cache: "no-store" });
    if (!res.ok) return { persistence: "local", userId: null, settings: null };
    const data = await res.json().catch(() => null);
    if (!data?.ok) return { persistence: "local", userId: null, settings: null };
    return {
      persistence: data.persistence || "local",
      userId: data.userId || null,
      settings: data.settings ? migrateLegacySettings(data.settings) : null,
    };
  } catch {
    return { persistence: "local", userId: null, settings: null };
  }
}

export async function saveAiSettingsToDb(nextSettings) {
  if (typeof window === "undefined") return false;
  const clean = migrateLegacySettings(nextSettings);
  try {
    const res = await fetch("/api/ai/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: clean }),
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    if (data?.persistence === "d1" && data?.settings) {
      saveAiSettings({ ...data.settings, ownerUserId: data.userId || clean.ownerUserId });
    }
    return true;
  } catch {
    return false;
  }
}

export async function syncAiSettingsWithDb() {
  const local = loadAiSettings();
  const remote = await fetchAiSettingsFromDb();
  if (remote.persistence !== "d1" || !remote.userId) {
    return { persistence: "local", userId: null, settings: local };
  }

  if (remote.settings) {
    const merged = saveAiSettings({
      ...remote.settings,
      ownerUserId: remote.userId,
    });
    return { persistence: "d1", userId: remote.userId, settings: merged };
  }

  const hasLocalKeys = Object.values(local.keysByProvider || {}).some(
    (list) => Array.isArray(list) && list.length > 0,
  );
  const canAdoptLocal =
    !local.ownerUserId || local.ownerUserId === remote.userId;

  if (hasLocalKeys && canAdoptLocal) {
    const migrated = saveAiSettings({ ...local, ownerUserId: remote.userId });
    await saveAiSettingsToDb(migrated);
    return { persistence: "d1", userId: remote.userId, settings: migrated };
  }

  const fresh = saveAiSettings({
    ...DEFAULT_AI_SETTINGS,
    ownerUserId: remote.userId,
  });
  return { persistence: "d1", userId: remote.userId, settings: fresh };
}

export function loadAiSettings() {
  if (typeof window === "undefined") return { ...DEFAULT_AI_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    const migrated = migrateLegacySettings(JSON.parse(raw));
    return migrated;
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(nextSettings) {
  const clean = migrateLegacySettings(nextSettings);
  if (typeof window === "undefined") return clean;
  try {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent("canvastool:ai-settings-changed", { detail: clean }));
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getKeysForProvider(settings, providerId) {
  const list = settings?.keysByProvider?.[providerId];
  return Array.isArray(list) ? list : [];
}

export function getActiveKeysForProvider(settings, providerId) {
  return getKeysForProvider(settings, providerId).filter(
    (k) => k && k.enabled !== false && typeof k.key === "string" && k.key.trim().length > 0,
  );
}

/**
 * Return all available models across every provider that currently has >= 1 active key.
 * Uses the live discovered list fetched from the provider's API key when present,
 * falling back cleanly to current verified fallback models if discovery hasn't run yet.
 */
export function getAvailableModels(settings) {
  const result = [];
  for (const provider of AI_PROVIDERS) {
    const keys = getKeysForProvider(settings, provider.id);
    const activeKeys = keys.filter((k) => k && k.enabled !== false && k.key?.trim());
    if (activeKeys.length === 0) continue;

    const discovered = settings?.discoveredModelsByProvider?.[provider.id];
    const modelList =
      Array.isArray(discovered) && discovered.length > 0
        ? discovered
        : provider.fallbackModels || [];

    const customCfg = settings?.customConfigByProvider?.[provider.id] || {};
    const customModelId = customCfg.modelId?.trim();
    const listWithCustom =
      provider.id === "custom" && customModelId
        ? [{ apiModelId: customModelId, name: customModelId, supportsVision: true }, ...modelList]
        : modelList;

    for (const m of listWithCustom) {
      const modelKey = makeModelKey(provider.id, m.apiModelId);
      result.push({
        modelKey,
        provider: provider.id,
        providerLabel: provider.shortName || provider.name,
        providerFullName: provider.name,
        apiModelId: m.apiModelId,
        name: m.name || m.apiModelId,
        description: m.description || "",
        badge: m.badge || "",
        supportsVision: m.supportsVision !== false,
        baseUrl: customCfg.baseUrl?.trim() || "",
        keys,
        activeKeys,
        isDiscovered: Array.isArray(discovered) && discovered.length > 0,
        isDefault: settings?.defaultModelKey === modelKey,
      });
    }
  }
  return result;
}

// Keep alias exported cleanly
export const getConfiguredModels = getAvailableModels;

export function resolveActiveModelKey(settings) {
  const models = getAvailableModels(settings);
  if (models.length === 0) return null;
  if (settings?.selectedModelKey && models.some((m) => m.modelKey === settings.selectedModelKey)) {
    return settings.selectedModelKey;
  }
  if (settings?.defaultModelKey && models.some((m) => m.modelKey === settings.defaultModelKey)) {
    return settings.defaultModelKey;
  }
  return models[0].modelKey;
}

export function createKeyEntry(rawKey, label = "") {
  const key = String(rawKey || "").trim();
  return {
    id: `key-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    key,
    label: String(label || "").trim(),
    enabled: true,
    status: "ready",
    lastError: "",
    failures: 0,
    lastUsedAt: null,
  };
}

export function maskApiKey(key) {
  const s = String(key || "").trim();
  if (!s) return "";
  if (s.length <= 10) return `${s.slice(0, 3)}••••`;
  return `${s.slice(0, 7)}••••••${s.slice(-4)}`;
}

export function createEmptyChatThread(fileId = "default", title = "New chat") {
  const now = Date.now();
  return {
    id: `chat-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    fileId: String(fileId || "default"),
    title: String(title || "New chat"),
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function sanitizeMessagesForPersistence(messages = [], { preserveMedia = true } = {}) {
  return (messages || []).slice(-60).map((m) => ({
    ...m,
    ...(typeof m.thinking === "string" && m.thinking.length > 16000
      ? { thinking: `${m.thinking.slice(0, 16000)}…` }
      : {}),
    attachments: Array.isArray(m.attachments)
      ? m.attachments.map((a) => ({
          id: a.id,
          name: a.name,
          kind: a.kind,
          sizeLabel: a.sizeLabel,
          ...(a.url ? { url: a.url } : {}),
          ...(preserveMedia && a.dataUrl && a.dataUrl.length <= 350000 ? { dataUrl: a.dataUrl } : {}),
          ...(preserveMedia && a.svgText && a.svgText.length <= 24000 ? { svgText: a.svgText } : {}),
        }))
      : undefined,
    promptAttachments: Array.isArray(m.promptAttachments)
      ? m.promptAttachments.map((a) => ({
          id: a.id,
          name: a.name,
          kind: a.kind,
          sizeLabel: a.sizeLabel,
          ...(a.url ? { url: a.url } : {}),
        }))
      : undefined,
  }));
}

export function loadAiThreadsLocal(fileId = "default") {
  if (typeof window === "undefined") return [];
  const key = `${AI_THREADS_PREFIX}${fileId || "default"}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    // Migrate legacy single-list history into the first thread once if present
    const legacyRaw = window.localStorage.getItem(AI_CHAT_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
        const firstUser = legacyParsed.find((m) => m?.role === "user" && m?.text);
        const migratedThread = {
          ...createEmptyChatThread(fileId, deriveLocalChatTitle(firstUser?.text)),
          messages: legacyParsed,
        };
        window.localStorage.setItem(key, JSON.stringify([migratedThread]));
        window.localStorage.removeItem(AI_CHAT_STORAGE_KEY);
        return [migratedThread];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveAiThreadsLocal(fileId = "default", threads = []) {
  if (typeof window === "undefined") return;
  const key = `${AI_THREADS_PREFIX}${fileId || "default"}`;
  try {
    const compact = (threads || []).slice(0, 40).map((t) => ({
      id: t.id,
      fileId: t.fileId || fileId,
      title: t.title || "New chat",
      createdAt: t.createdAt || Date.now(),
      updatedAt: t.updatedAt || Date.now(),
      messages: sanitizeMessagesForPersistence(t.messages, { preserveMedia: true }),
    }));
    window.localStorage.setItem(key, JSON.stringify(compact));
  } catch {
    // Retry without inline base64 dataUrls if localStorage quota exceeded
    try {
      const lean = (threads || []).slice(0, 40).map((t) => ({
        id: t.id,
        fileId: t.fileId || fileId,
        title: t.title || "New chat",
        createdAt: t.createdAt || Date.now(),
        updatedAt: t.updatedAt || Date.now(),
        messages: sanitizeMessagesForPersistence(t.messages, { preserveMedia: false }),
      }));
      window.localStorage.setItem(key, JSON.stringify(lean));
    } catch {
      // ignore
    }
  }
}

export function deriveLocalChatTitle(rawText = "") {
  const clean = String(rawText || "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "New chat";
  const words = clean.split(" ").slice(0, 6).join(" ");
  return words.length > 42 ? `${words.slice(0, 39)}…` : words;
}

export async function fetchAiThreadsFromDb(fileId) {
  if (!fileId) return { persistence: "local", chats: [] };
  try {
    const res = await fetch(`/api/ai/chats?fileId=${encodeURIComponent(fileId)}`, {
      cache: "no-store",
    });
    if (!res.ok) return { persistence: "local", chats: [] };
    const data = await res.json().catch(() => null);
    if (!data?.ok || !Array.isArray(data.chats)) return { persistence: "local", chats: [] };
    return { persistence: data.persistence || "d1", chats: data.chats };
  } catch {
    return { persistence: "local", chats: [] };
  }
}

export async function saveAiThreadToDb(fileId, thread) {
  if (!fileId || !thread?.id) return false;
  try {
    const res = await fetch("/api/ai/chats", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileId,
        id: thread.id,
        title: thread.title || "New chat",
        createdAt: thread.createdAt || Date.now(),
        updatedAt: thread.updatedAt || Date.now(),
        messages: sanitizeMessagesForPersistence(thread.messages, { preserveMedia: true }),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteAiThreadFromDb(fileId, chatId) {
  if (!fileId) return false;
  try {
    const q = chatId
      ? `?fileId=${encodeURIComponent(fileId)}&chatId=${encodeURIComponent(chatId)}`
      : `?fileId=${encodeURIComponent(fileId)}`;
    const res = await fetch(`/api/ai/chats${q}`, { method: "DELETE" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function uploadChatImageToCloud(file, fileId, attId) {
  if (!file || typeof FormData === "undefined") return null;
  try {
    const form = new FormData();
    form.append("file", file);
    if (attId) form.append("id", attId);
    if (fileId) form.append("projectId", fileId);
    const res = await fetch("/api/assets", { method: "POST", body: form });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.url || null;
  } catch {
    return null;
  }
}

export function loadAiChatHistory() {
  return loadAiThreadsLocal("default")[0]?.messages || [];
}

export function saveAiChatHistory(messages) {
  const existing = loadAiThreadsLocal("default");
  const head = existing[0] || createEmptyChatThread("default");
  saveAiThreadsLocal("default", [
    { ...head, messages, updatedAt: Date.now() },
    ...existing.slice(1),
  ]);
}
