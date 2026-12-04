"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  AI_PROVIDERS,
  createKeyEntry,
  getActiveKeysForProvider,
  getKeysForProvider,
  makeModelKey,
  maskApiKey,
} from "@/lib/ai-models";

const STATUS_DOT = {
  ready: { label: "Ready", cls: "text-emerald-600 dark:text-emerald-400" },
  rate_limited: { label: "Rate limit", cls: "text-amber-600 dark:text-amber-400" },
  invalid: { label: "Invalid", cls: "text-rose-600 dark:text-rose-400" },
  error: { label: "Failed", cls: "text-rose-600 dark:text-rose-400" },
};

export async function discoverModelsForProvider(providerId, settings, onUpdateSettings) {
  const keys = getActiveKeysForProvider(settings, providerId);
  if (keys.length === 0) return { ok: false, error: "No active keys" };
  const customCfg = settings?.customConfigByProvider?.[providerId] || {};

  const res = await fetch("/api/ai/models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: providerId,
      baseUrl: customCfg.baseUrl || "",
      keys: keys.map((k) => ({ id: k.id, key: k.key })),
    }),
  });
  const data = await res.json().catch(() => null);

  const currentKeys = getKeysForProvider(settings, providerId);
  const attemptMap = new Map((data?.keyAttempts || []).map((a) => [a.keyId, a]));
  const nextKeys = currentKeys.map((k) => {
    const att = attemptMap.get(k.id);
    if (!att) return k;
    return att.ok
      ? { ...k, status: "ready", lastError: "" }
      : { ...k, status: att.status || "error", lastError: att.error || "" };
  });

  if (res.ok && data?.ok && Array.isArray(data.models)) {
    const discovered = data.models;
    const firstModelKey =
      discovered[0] ? makeModelKey(providerId, discovered[0].apiModelId) : null;
    const validKeySet = new Set(
      discovered.map((m) => makeModelKey(providerId, m.apiModelId)),
    );

    let nextDefault = settings.defaultModelKey;
    if (!nextDefault || (nextDefault.startsWith(`${providerId}::`) && !validKeySet.has(nextDefault))) {
      nextDefault = firstModelKey;
    }
    let nextSelected = settings.selectedModelKey;
    if (!nextSelected || (nextSelected.startsWith(`${providerId}::`) && !validKeySet.has(nextSelected))) {
      nextSelected = nextDefault || firstModelKey;
    }

    onUpdateSettings({
      ...settings,
      keysByProvider: {
        ...(settings.keysByProvider || {}),
        [providerId]: nextKeys,
      },
      discoveredModelsByProvider: {
        ...(settings.discoveredModelsByProvider || {}),
        [providerId]: discovered,
      },
      defaultModelKey: nextDefault,
      selectedModelKey: nextSelected,
    });
    return { ok: true, models: discovered };
  }

  onUpdateSettings({
    ...settings,
    keysByProvider: {
      ...(settings.keysByProvider || {}),
      [providerId]: nextKeys,
    },
  });
  return { ok: false, error: data?.error || "Could not verify API key" };
}

export default function AiSettingsModal({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  isDbSynced = false,
}) {
  const [selectedProviderId, setSelectedProviderId] = useState("google");
  const [newKeyValue, setNewKeyValue] = useState("");
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [showNewKey, setShowNewKey] = useState(false);
  const [revealedIds, setRevealedIds] = useState(() => new Set());
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [discoverError, setDiscoverError] = useState("");
  const [modelQuery, setModelQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const runDiscovery = useCallback(
    async (providerId, latestSettings) => {
      setDiscoverBusy(true);
      setDiscoverError("");
      try {
        const res = await discoverModelsForProvider(
          providerId,
          latestSettings,
          onUpdateSettings,
        );
        if (!res.ok) {
          setDiscoverError(res.error || "Could not verify keys");
        }
      } catch (err) {
        setDiscoverError(err?.message || "Failed to fetch models");
      } finally {
        setDiscoverBusy(false);
      }
    },
    [onUpdateSettings],
  );

  useEffect(() => {
    if (!isOpen) return;
    const activeKeys = getActiveKeysForProvider(settings, selectedProviderId);
    const cached = settings?.discoveredModelsByProvider?.[selectedProviderId];
    if (activeKeys.length > 0 && (!Array.isArray(cached) || cached.length === 0)) {
      runDiscovery(selectedProviderId, settings);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedProviderId]);

  if (!isOpen) return null;

  const activeProvider =
    AI_PROVIDERS.find((p) => p.id === selectedProviderId) || AI_PROVIDERS[0];
  const providerKeys = getKeysForProvider(settings, activeProvider.id);
  const discoveredList = settings?.discoveredModelsByProvider?.[activeProvider.id];
  const providerModels =
    Array.isArray(discoveredList) && discoveredList.length > 0
      ? discoveredList
      : getActiveKeysForProvider(settings, activeProvider.id).length > 0
        ? activeProvider.fallbackModels || []
        : [];
  const customCfg = settings?.customConfigByProvider?.[activeProvider.id] || {};
  const hasFailures = providerKeys.some((k) => k.status && k.status !== "ready");

  const saveProviderKeys = (nextList) => {
    const nextSettings = {
      ...settings,
      keysByProvider: {
        ...(settings.keysByProvider || {}),
        [activeProvider.id]: nextList,
      },
    };
    const hasActive = nextList.some((k) => k.enabled !== false && k.key?.trim());
    if (!hasActive) {
      const nextDiscovered = { ...(nextSettings.discoveredModelsByProvider || {}) };
      delete nextDiscovered[activeProvider.id];
      nextSettings.discoveredModelsByProvider = nextDiscovered;
      if (nextSettings.defaultModelKey?.startsWith(`${activeProvider.id}::`)) {
        nextSettings.defaultModelKey = null;
      }
      if (nextSettings.selectedModelKey?.startsWith(`${activeProvider.id}::`)) {
        nextSettings.selectedModelKey = null;
      }
    }
    onUpdateSettings(nextSettings);
    return nextSettings;
  };

  const handleAddKey = async (e) => {
    e.preventDefault();
    const raw = newKeyValue.trim();
    if (!raw) return;
    const entry = createKeyEntry(raw, newKeyLabel);
    const nextList = [...providerKeys, entry];
    const nextSettings = saveProviderKeys(nextList);
    setNewKeyValue("");
    setNewKeyLabel("");
    await runDiscovery(activeProvider.id, nextSettings);
  };

  const moveKey = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= providerKeys.length) return;
    const copy = [...providerKeys];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    saveProviderKeys(copy);
  };

  const toggleKeyEnabled = async (keyId) => {
    const nextList = providerKeys.map((k) =>
      k.id === keyId ? { ...k, enabled: k.enabled === false } : k,
    );
    const nextSettings = saveProviderKeys(nextList);
    if (nextList.some((k) => k.enabled !== false && k.key?.trim())) {
      await runDiscovery(activeProvider.id, nextSettings);
    }
  };

  const removeKey = (keyId) => {
    saveProviderKeys(providerKeys.filter((k) => k.id !== keyId));
  };

  const resetStatuses = async () => {
    const nextList = providerKeys.map((k) => ({ ...k, status: "ready", lastError: "" }));
    const nextSettings = saveProviderKeys(nextList);
    await runDiscovery(activeProvider.id, nextSettings);
  };

  const toggleReveal = (id) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const updateCustomConfig = (patch) => {
    onUpdateSettings({
      ...settings,
      customConfigByProvider: {
        ...(settings.customConfigByProvider || {}),
        [activeProvider.id]: {
          ...customCfg,
          ...patch,
        },
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-[100020] flex items-center justify-center bg-black/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI API Keys & Models"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[82vh] flex flex-col rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-1)] shadow-2xl overflow-hidden"
      >
        {/* Clean Minimal Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--line)] bg-[var(--surface-content)]">
          <div className="flex items-center gap-2.5">
            <KeyRound size={15} className="text-[var(--text-2)]" />
            <h2 className="text-[13px] font-semibold">AI Models & API Keys</h2>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                isDbSynced || settings?.ownerUserId
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-2)]"
              }`}
            >
              {isDbSynced || settings?.ownerUserId ? "Cloud DB synced" : "Local browser"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Two-Pane Body */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
          {/* Provider List */}
          <div className="sm:w-[195px] shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--line)] p-2 space-y-0.5 bg-[var(--surface-panel)] overflow-y-auto">
            {AI_PROVIDERS.map((prov) => {
              const activeCount = getActiveKeysForProvider(settings, prov.id).length;
              const modelCount =
                settings?.discoveredModelsByProvider?.[prov.id]?.length || 0;
              const selected = prov.id === activeProvider.id;
              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => {
                    setSelectedProviderId(prov.id);
                    setDiscoverError("");
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    selected
                      ? "bg-[var(--surface-content)] text-[var(--text-1)] border border-[var(--line)] shadow-2xs"
                      : "border border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <span className="text-[12px] font-medium truncate">
                    {prov.name}
                  </span>
                  {activeCount > 0 && (
                    <span className="shrink-0 text-[10px] font-mono text-[var(--text-2)]">
                      {activeCount}k{modelCount > 0 ? ` · ${modelCount}` : ""}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Provider Keys + Discovered Models */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-[var(--surface-content)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-semibold">{activeProvider.name}</h3>
                <p className="text-[11px] text-[var(--text-2)]">
                  Keys fail over automatically from #1 down. Available models sync from your key.
                </p>
              </div>
              {getActiveKeysForProvider(settings, activeProvider.id).length > 0 && (
                <button
                  type="button"
                  disabled={discoverBusy}
                  onClick={() => runDiscovery(activeProvider.id, settings)}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {discoverBusy ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <RefreshCw size={12} />
                  )}
                  <span>Sync models</span>
                </button>
              )}
            </div>

            {activeProvider.supportsCustomBaseUrl && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customCfg.baseUrl || ""}
                  onChange={(e) => updateCustomConfig({ baseUrl: e.target.value })}
                  placeholder="Base URL (e.g. https://api.groq.com/openai/v1)"
                  className="h-8 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-mono outline-none focus:border-[var(--accent-focus)]"
                />
                <input
                  type="text"
                  value={customCfg.modelId || ""}
                  onChange={(e) => updateCustomConfig({ modelId: e.target.value })}
                  placeholder="Model ID (optional)"
                  className="h-8 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-mono outline-none focus:border-[var(--accent-focus)]"
                />
              </div>
            )}

            {/* Add Key Bar */}
            <form onSubmit={handleAddKey} className="flex flex-col sm:flex-row gap-1.5">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Label (optional)"
                className="sm:w-[125px] h-8 px-2.5 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] outline-none focus:border-[var(--accent-focus)]"
              />
              <div className="relative flex-1">
                <input
                  type={showNewKey ? "text" : "password"}
                  value={newKeyValue}
                  onChange={(e) => setNewKeyValue(e.target.value)}
                  placeholder={activeProvider.keyPlaceholder || "Paste API key…"}
                  className="w-full h-8 pl-2.5 pr-8 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-mono outline-none focus:border-[var(--accent-focus)]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewKey((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                  title={showNewKey ? "Hide" : "Show"}
                >
                  {showNewKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={!newKeyValue.trim() || discoverBusy}
                className="inline-flex items-center justify-center gap-1 h-8 px-3 rounded-md bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[12px] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
              >
                {discoverBusy ? <Loader2 size={12} className="animate-spin" /> : <Plus size={13} />}
                <span>Add</span>
              </button>
            </form>

            {discoverError && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-2">
                <AlertCircle size={13} className="shrink-0" />
                <span>{discoverError}</span>
              </div>
            )}

            {/* Key List */}
            {providerKeys.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-2)]">
                  <span>API Keys ({providerKeys.length})</span>
                  {hasFailures && (
                    <button
                      type="button"
                      onClick={resetStatuses}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-1)] cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      <span>Reset status</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface-panel)]">
                  {providerKeys.map((item, idx) => {
                    const revealed = revealedIds.has(item.id);
                    const statusInfo = STATUS_DOT[item.status || "ready"] || STATUS_DOT.ready;
                    return (
                      <div
                        key={item.id}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-[12px] ${
                          item.enabled === false ? "opacity-55" : ""
                        }`}
                      >
                        <div className="min-w-0 flex-1 flex items-center gap-2">
                          <span className="text-[10px] font-mono text-[var(--text-2)] shrink-0">
                            #{idx + 1}
                          </span>
                          <span className="font-medium truncate max-w-[95px]">
                            {item.label || `Key ${idx + 1}`}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-2)] truncate">
                            {revealed ? item.key : maskApiKey(item.key)}
                          </span>
                          <span className={`text-[10px] font-medium shrink-0 ${statusInfo.cls}`}>
                            · {statusInfo.label}
                          </span>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveKey(idx, -1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === providerKeys.length - 1}
                            onClick={() => moveKey(idx, 1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleReveal(item.id)}
                            className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            {revealed ? <EyeOff size={12} /> : <Eye size={12} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleKeyEnabled(item.id)}
                            className="h-6 px-1.5 rounded text-[10px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            {item.enabled === false ? "Paused" : "On"}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeKey(item.id)}
                            className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Models List */}
            {providerModels.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--text-2)]">
                    Available Models ({providerModels.length})
                  </span>
                  {providerModels.length > 6 && (
                    <div className="relative w-[190px]">
                      <Search
                        size={11}
                        className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
                      />
                      <input
                        type="text"
                        value={modelQuery}
                        onChange={(e) => setModelQuery(e.target.value)}
                        placeholder="Search models…"
                        className="w-full h-6 pl-6 pr-5 rounded border border-[var(--line)] bg-[var(--surface-panel)] text-[11px] outline-none focus:border-[var(--accent-focus)]"
                      />
                      {modelQuery && (
                        <button
                          type="button"
                          onClick={() => setModelQuery("")}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[230px] overflow-y-auto pr-0.5">
                  {providerModels
                    .filter((m) => {
                      const q = modelQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        m.name.toLowerCase().includes(q) ||
                        m.apiModelId.toLowerCase().includes(q)
                      );
                    })
                    .map((m) => {
                    const mKey = makeModelKey(activeProvider.id, m.apiModelId);
                    const isDef = settings?.defaultModelKey === mKey;
                    return (
                      <div
                        key={mKey}
                        className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                          isDef
                            ? "border-[var(--accent-focus)] bg-[var(--surface-panel)]"
                            : "border-[var(--line)] bg-[var(--surface-panel)]/70"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium truncate">{m.name}</div>
                          <div className="text-[10px] font-mono text-[var(--text-2)] truncate">
                            {m.apiModelId}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              defaultModelKey: mKey,
                              selectedModelKey: mKey,
                            })
                          }
                          className={`shrink-0 inline-flex items-center gap-1 h-6 px-2 rounded text-[10px] font-medium border cursor-pointer ${
                            isDef
                              ? "border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-400"
                              : "border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                          }`}
                        >
                          <Star size={10} className={isDef ? "fill-current" : ""} />
                          <span>{isDef ? "Default" : "Set default"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
