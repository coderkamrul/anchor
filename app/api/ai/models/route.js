/**
 * Live AI Model Discovery Endpoint (POST /api/ai/models)
 *
 * Tests the supplied API key(s) in order against the chosen provider's model
 * listing API and returns the live, currently available models supported by
 * that API key — along with per-key health status.
 */

import { NextResponse } from "next/server";

const OPENAI_MODELS_ENDPOINTS = {
  openai: "https://api.openai.com/v1/models",
  xai: "https://api.x.ai/v1/models",
  deepseek: "https://api.deepseek.com/models",
  openrouter: "https://openrouter.ai/api/v1/models",
};

function normalizeModelsEndpoint(baseUrl) {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return OPENAI_MODELS_ENDPOINTS.openai;
  if (clean.endsWith("/models")) return clean;
  if (clean.endsWith("/v1")) return `${clean}/models`;
  return `${clean}/v1/models`;
}

function classifyKeyError(status, message) {
  const msg = String(message || "").toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    msg.includes("api key not valid") ||
    msg.includes("api_key_invalid") ||
    msg.includes("invalid api key") ||
    msg.includes("incorrect api key") ||
    msg.includes("authentication")
  ) {
    return "invalid";
  }
  if (
    status === 402 ||
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("billing") ||
    msg.includes("too many requests")
  ) {
    return "rate_limited";
  }
  return "error";
}

function scoreGeminiModel(id) {
  if (id.includes("3.8-flash") && !id.includes("lite")) return 120;
  if (id.includes("3.8-pro") || id.includes("3.5-pro")) return 115;
  if (id.includes("3.5-flash") && !id.includes("lite")) return 112;
  if (id.includes("3.5-flash-lite")) return 108;
  if (id.includes("3-flash") || id.includes("3.0-flash")) return 105;
  if (id.includes("3-pro") || id.includes("3.0-pro")) return 102;
  if (id.includes("2.5-flash") && !id.includes("lite") && !id.includes("image")) return 95;
  if (id.includes("2.5-pro")) return 90;
  if (id.includes("2.5-flash-lite")) return 85;
  if (id.includes("flash")) return 70;
  if (id.includes("pro")) return 65;
  return 40;
}

async function fetchGeminiModels(apiKey) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(
    apiKey,
  )}`;
  const res = await fetch(endpoint, { method: "GET" });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error:
        data?.error?.message ||
        data?.message ||
        `Gemini models lookup failed (HTTP ${res.status})`,
    };
  }

  const rawList = Array.isArray(data?.models) ? data.models : [];
  const filtered = rawList
    .filter((m) => {
      const methods = Array.isArray(m.supportedGenerationMethods)
        ? m.supportedGenerationMethods
        : [];
      const shortId = String(m.name || "").replace(/^models\//, "");
      if (!methods.includes("generateContent")) return false;
      if (
        shortId.includes("embedding") ||
        shortId.includes("aqa") ||
        shortId.includes("tts") ||
        shortId.includes("imagen") ||
        shortId.includes("veo") ||
        shortId.includes("gemini-1.0") ||
        shortId.includes("gemini-1.5") ||
        shortId.includes("gemini-2.0-flash-exp")
      ) {
        return false;
      }
      return shortId.includes("gemini") || shortId.includes("gemma");
    })
    .map((m) => {
      const shortId = String(m.name || "").replace(/^models\//, "");
      const displayName =
        m.displayName && m.displayName.trim()
          ? m.displayName.trim()
          : shortId;
      return {
        apiModelId: shortId,
        name: displayName,
        description: m.description || "",
        supportsVision: !shortId.includes("gemma"),
        badge: shortId.includes("2.5-flash") && !shortId.includes("lite")
          ? "Recommended"
          : shortId.includes("pro")
            ? "Pro"
            : shortId.includes("flash")
              ? "Fast"
              : "",
      };
    })
    .sort((a, b) => scoreGeminiModel(b.apiModelId) - scoreGeminiModel(a.apiModelId));

  return { ok: true, models: filtered };
}

async function fetchAnthropicModels(apiKey) {
  const res = await fetch("https://api.anthropic.com/v1/models", {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.error?.message || `Anthropic models lookup failed (${res.status})`,
    };
  }
  const models = (Array.isArray(data?.data) ? data.data : []).map((m) => ({
    apiModelId: m.id,
    name: m.display_name || m.id,
    description: "Anthropic Claude model",
    supportsVision: true,
    badge: m.id.includes("sonnet-4") ? "Recommended" : "",
  }));
  return { ok: true, models };
}

async function fetchOpenAICompatModels(endpoint, apiKey, provider) {
  const res = await fetch(endpoint, {
    method: "GET",
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: data?.error?.message || data?.message || `Models lookup failed (${res.status})`,
    };
  }
  const rawList = Array.isArray(data?.data) ? data.data : [];
  const models = rawList
    .filter((m) => {
      const id = String(m.id || "").toLowerCase();
      if (provider === "openai") {
        return (
          (id.startsWith("gpt-") || id.startsWith("o1") || id.startsWith("o3") || id.startsWith("o4")) &&
          !id.includes("audio") &&
          !id.includes("realtime") &&
          !id.includes("transcribe") &&
          !id.includes("tts") &&
          !id.includes("image") &&
          !id.includes("search")
        );
      }
      return true;
    })
    .slice(0, 60)
    .map((m) => ({
      apiModelId: m.id,
      name: m.name || m.id,
      description: "",
      supportsVision:
        provider !== "deepseek" && !String(m.id || "").includes("deepseek-reasoner"),
      badge: "",
    }));
  return { ok: true, models };
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
    }
    const { provider = "google", keys = [], baseUrl = "" } = body;
    const validKeys = Array.isArray(keys)
      ? keys.filter((k) => k && typeof k.key === "string" && k.key.trim().length > 0)
      : [];

    if (validKeys.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Add at least one API key first." },
        { status: 400 },
      );
    }

    const keyAttempts = [];
    let discoveredModels = null;
    let workingKeyId = null;

    // Validate EVERY key during discovery so the user gets exact health status per key,
    // while returning the model list from the first working key.
    for (const entry of validKeys) {
      const trimmed = entry.key.trim();
      let res;
      try {
        if (provider === "google") {
          res = await fetchGeminiModels(trimmed);
        } else if (provider === "anthropic") {
          res = await fetchAnthropicModels(trimmed);
        } else {
          const endpoint =
            provider === "custom"
              ? normalizeModelsEndpoint(baseUrl)
              : OPENAI_MODELS_ENDPOINTS[provider] || OPENAI_MODELS_ENDPOINTS.openai;
          res = await fetchOpenAICompatModels(endpoint, trimmed, provider);
        }
      } catch (err) {
        res = { ok: false, status: 502, error: err?.message || "Network error" };
      }

      if (res.ok) {
        keyAttempts.push({ keyId: entry.id, status: "ready", ok: true });
        if (!discoveredModels) {
          discoveredModels = res.models;
          workingKeyId = entry.id;
        }
      } else {
        keyAttempts.push({
          keyId: entry.id,
          status: classifyKeyError(res.status, res.error),
          error: res.error,
          ok: false,
        });
      }
    }

    if (!discoveredModels) {
      const last = keyAttempts[keyAttempts.length - 1];
      return NextResponse.json(
        {
          ok: false,
          error: last?.error || "Could not verify any API key for this provider.",
          keyAttempts,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      provider,
      usedKeyId: workingKeyId,
      models: discoveredModels,
      keyAttempts,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Model discovery error" },
      { status: 500 },
    );
  }
}
