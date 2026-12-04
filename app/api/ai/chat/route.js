/**
 * AI Chat API Route with Multi-Provider Support & Automatic Multi-Key Failover.
 *
 * Accepts:
 *  {
 *    provider: "anthropic" | "openai" | "google" | "xai" | "deepseek" | "openrouter" | "custom",
 *    apiModelId: string,
 *    baseUrl?: string,
 *    keys: [{ id: string, key: string, label?: string }],
 *    messages: [{ role: "user" | "assistant", text: string, attachments?: [...] }],
 *    attachments?: [{ id, name, kind: "image" | "svg", mimeType, dataUrl?, svgText? }],
 *    canvasContext?: object
 *  }
 */

import http from "node:http";
import https from "node:https";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Perform a JSON POST directly using Node http/https so large multimodal payloads
 * never hit Next.js dev-server fetch body inspection recursion (RangeError: Maximum call stack size exceeded).
 */
function postJsonNode(urlString, headers = {}, payloadObj = {}, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(payloadObj);
    const bodyBuf = Buffer.from(bodyStr, "utf8");
    const parsedUrl = new URL(urlString);
    const transport = parsedUrl.protocol === "http:" ? http : https;

    const req = transport.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || undefined,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: "POST",
        headers: {
          ...headers,
          "Content-Length": bodyBuf.length,
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            json = null;
          }
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode || 500,
            data: json,
            rawText: text,
          });
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`AI provider timed out after ${Math.round(timeoutMs / 1000)}s`));
    });
    req.on("error", (err) => reject(err));
    req.write(bodyBuf);
    req.end();
  });
}

const OPENAI_COMPAT_ENDPOINTS = {
  openai: "https://api.openai.com/v1/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};

function normalizeChatEndpoint(baseUrl) {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) return OPENAI_COMPAT_ENDPOINTS.openai;
  if (clean.endsWith("/chat/completions")) return clean;
  if (clean.endsWith("/v1")) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function buildSystemPrompt(canvasContext) {
  return [
    "You are an expert UI/UX & graphic design copilot inside Anchor Studio (a precision vector & web design canvas).",
    "CRITICAL RULE: You do NOT have hidden tool calls. The ONLY way Anchor Studio changes anything on the canvas is by parsing a ```json-canvas ... ``` block (or ```svg ... ``` block) inside your text reply. NEVER claim \"I've styled...\" or \"I've added...\" unless you output the actual ```json-canvas ... ``` JSON block in that same reply.",
    "When the user asks to create, design, modify, style, move, or delete elements on their canvas (or targets a selected layer like `@Desktop`), you MUST emit a ```json-canvas ... ``` block matching this schema:",
    "",
    "### Schema for Canvas Actions (wrap inside ```json-canvas ... ``` with strictly valid JSON, no comments):",
    "{",
    '  "summary": "Short 1-line description of canvas changes",',
    '  "operations": [',
    "    {",
    '      "action": "create_frame",',
    '      "parentId": null,',
    '      "node": {',
    '        "type": "frame",',
    '        "name": "Pricing Section",',
    '        "w": 1120,',
    '        "h": 620,',
    '        "layout": { "mode": "flex", "direction": "column", "gap": 24, "padding": { "t": 48, "r": 48, "b": 48, "l": 48 }, "alignMain": "start", "alignCross": "center" },',
    '        "style": { "fill": { "kind": "solid", "color": "#111114" }, "radius": 24, "border": { "width": 1, "color": "#27272A" } },',
    '        "children": [',
    "          {",
    '            "type": "text",',
    '            "name": "Headline",',
    '            "size": { "w": "fill", "h": "fit" },',
    '            "text": { "content": "Simple transparent pricing", "fontSize": 40, "fontWeight": 700, "fontFamily": "Inter", "color": "#FFFFFF", "lineHeight": 1.15, "align": "center" }',
    "          }",
    "        ]",
    "      }",
    "    }",
    "  ]",
    "}",
    "",
    "Supported actions inside `operations`:",
    '1. `create_frame` / `create_node`: `{ "action": "create_frame", "parentId": null | "<existingFrameId>", "node": { ... } }`',
    '   - Node types: `frame`, `rect`, `ellipse`, `text`, `svg` (`viewBox`, `svgMarkup` string), `shader` (`shader: { colors: ["#111114","#312e81","#6366f1","#ec4899"], params: { scale: 50, rotation: 0, distortion: 50, softness: 50, grain: 20 } }`), `image`.',
    '   - For transparent wrapper containers (headers, rows, pricing card grids, stat columns), set `"fill": null`.',
    '2. `patch_node`: `{ "action": "patch_node", "nodeId": "<targetIdFromContext>", "patch": { "name"?: "...", "x"?: 0, "y"?: 0, "w"?: 320, "h"?: 120, "rotation"?: 0, "clipContent"?: true, "layout"?: {...}, "style"?: { ... }, "text"?: { "content"?: "...", "fontSize"?: 24, "fontWeight"?: 600, "fontFamily"?: "...", "lineHeight"?: 1.3, "letterSpacing"?: 0, "align"?: "left"|"center"|"right", "italic"?: false, "underline"?: false, "textTransform"?: "none"|"uppercase", "color"?: "#..." } } }`',
    '3. `delete_node`: `{ "action": "delete_node", "nodeId": "<targetIdFromContext>" }`',
    '4. `add_token`: `{ "action": "add_token", "name": "accent/primary", "category": "color", "value": "#6366F1" }`',
    "",
    "Supported `style` properties (full Anchor Studio styling):",
    '- Gradient fill: `{ "kind": "gradient", "gradientType": "linear"|"radial"|"conic", "angle": 135, "stops": [{ "color": "#FFAE38", "at": 0, "alpha": 1 }, { "color": "#FF7A00", "at": 50 }, { "color": "#E84D00", "at": 100 }] }`',
    '- Solid / token / multi-fill: `"fill": { "kind": "solid", "color": "#111114", "alpha": 0.9 }`, `"fill": { "kind": "token", "tokenId": "..." }`, or `"fills": [ ...layeredPaints ]` (with optional `"blendMode"`).',
    '- Radius: number `16` or per-corner `{ "tl": 16, "tr": 16, "br": 0, "bl": 0 }`.',
    '- Borders & Outline: `"border": { "width": 1, "style": "solid"|"dashed"|"dotted", "side": "all"|"top"|"right"|"bottom"|"left", "color": "#27272A", "alpha": 1 }`, `"borders": [...]`, `"outline": { "width": 2, "offset": 2, "style": "solid", "color": "#6366F1" }`.',
    '- Shadows & Inner Shadows: `"shadows": [{ "x": 0, "y": 12, "blur": 32, "spread": -4, "color": "#000000", "alpha": 0.45 }]`, `"innerShadows": [...]`, `"shadowType": "box"|"drop"`.',
    '- Filters & Glassmorphism Blur: `"filters": { "blur": 0, "brightness": 100, "contrast": 100, "saturate": 100 }`, `"backdropFilters": { "blur": 16, "saturate": 160 }`, `"blendMode": "normal"|"multiply"|"screen"|"overlay"`, `"opacity": 0.95`.',
    "",
    "- If the user asks ONLY for a standalone vector icon or SVG artwork, you may output a ```svg ... ``` block containing valid `<svg viewBox=\"...\">...</svg>` markup.",
    "- If layers are selected in `canvasContext.selection` and the user asks to edit/modify/restyle/rewrite/delete them, target those exact node IDs via `patch_node` / `delete_node` or `create_node` with `parentId`.",
    "- Format the json-canvas JSON on compact minimal lines (single-line or no excessive indentation/zero fields) so large multi-section designs finish quickly and close with ```.",
    "- Always include a short 1-2 sentence explanation outside the ```json-canvas``` fence.",
    "",
    canvasContext
      ? `Current Open Canvas State:\n${JSON.stringify(canvasContext)}`
      : "No active canvas context provided.",
  ].join("\n");
}

function classifyFailure(status, message) {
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
    msg.includes("insufficient") ||
    msg.includes("billing") ||
    msg.includes("credit") ||
    msg.includes("too many requests") ||
    msg.includes("overloaded")
  ) {
    return "rate_limited";
  }
  return "error";
}

function parseDataUrl(dataUrl) {
  const s = String(dataUrl || "");
  if (!s.startsWith("data:")) return null;
  const marker = ";base64,";
  const idx = s.indexOf(marker);
  if (idx < 5) return null;
  const mimeType = s.slice(5, idx).trim();
  const base64 = s.slice(idx + marker.length);
  if (!mimeType || !base64) return null;
  return { mimeType, base64 };
}

function formatAttachmentsText(attachments = []) {
  const parts = [];
  for (const att of attachments) {
    if (att.kind === "svg" && att.svgText) {
      parts.push(`\n[Attached SVG file: ${att.name}]\n\`\`\`svg\n${att.svgText.slice(0, 24000)}\n\`\`\``);
    } else if (att.kind === "image") {
      parts.push(`\n[Attached Image: ${att.name}]`);
    }
  }
  return parts.join("");
}

async function callOpenAICompatible({ endpoint, apiKey, model, systemPrompt, messages, attachments, timeoutMs = 180000 }) {
  const formattedMessages = [
    { role: "system", content: systemPrompt },
    ...messages.map((m, idx) => {
      const isLastUser = idx === messages.length - 1 && m.role === "user";
      const currentAtts = isLastUser ? attachments || [] : [];
      const imageAtts = currentAtts.filter((a) => a.kind === "image" && a.dataUrl);
      const extraText = isLastUser ? formatAttachmentsText(currentAtts) : "";
      const textBody = `${m.text || ""}${extraText}`.trim();

      if (imageAtts.length > 0) {
        return {
          role: m.role === "assistant" ? "assistant" : "user",
          content: [
            ...(textBody ? [{ type: "text", text: textBody }] : []),
            ...imageAtts.map((img) => ({
              type: "image_url",
              image_url: { url: img.dataUrl },
            })),
          ],
        };
      }
      return {
        role: m.role === "assistant" ? "assistant" : "user",
        content: textBody || " ",
      };
    }),
  ];

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (endpoint.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = "https://anchor.studio";
    headers["X-Title"] = "Anchor Studio";
  }

  const res = await postJsonNode(
    endpoint,
    headers,
    {
      model,
      messages: formattedMessages,
      temperature: 0.5,
    },
    timeoutMs,
  );

  const data = res.data;
  if (!res.ok) {
    const errMsg =
      data?.error?.message ||
      data?.message ||
      `Provider returned HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }

  const content = data?.choices?.[0]?.message?.content;
  const reply = Array.isArray(content)
    ? content.map((c) => c?.text || "").join("\n")
    : String(content || "");
  return { ok: true, reply };
}

async function callAnthropic({ apiKey, model, systemPrompt, messages, attachments, timeoutMs = 180000 }) {
  const formattedMessages = messages.map((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === "user";
    const currentAtts = isLastUser ? attachments || [] : [];
    const imageAtts = currentAtts.filter((a) => a.kind === "image" && a.dataUrl);
    const extraText = isLastUser ? formatAttachmentsText(currentAtts) : "";
    const textBody = `${m.text || ""}${extraText}`.trim();

    if (imageAtts.length > 0) {
      const blocks = [];
      for (const img of imageAtts) {
        const parsed = parseDataUrl(img.dataUrl);
        if (parsed) {
          blocks.push({
            type: "image",
            source: {
              type: "base64",
              media_type: parsed.mimeType,
              data: parsed.base64,
            },
          });
        }
      }
      if (textBody) blocks.push({ type: "text", text: textBody });
      return {
        role: m.role === "assistant" ? "assistant" : "user",
        content: blocks,
      };
    }

    return {
      role: m.role === "assistant" ? "assistant" : "user",
      content: textBody || " ",
    };
  });

  const res = await postJsonNode(
    "https://api.anthropic.com/v1/messages",
    {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    {
      model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: formattedMessages,
    },
    timeoutMs,
  );

  const data = res.data;
  if (!res.ok) {
    const errMsg =
      data?.error?.message ||
      data?.message ||
      `Anthropic returned HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }

  const reply = Array.isArray(data?.content)
    ? data.content
        .filter((b) => b?.type === "text")
        .map((b) => b.text)
        .join("\n")
    : "";
  return { ok: true, reply };
}

async function callGemini({ apiKey, model, systemPrompt, messages, attachments, timeoutMs = 180000 }) {
  const contents = messages.map((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === "user";
    const currentAtts = isLastUser ? attachments || [] : [];
    const imageAtts = currentAtts.filter((a) => a.kind === "image" && a.dataUrl);
    const extraText = isLastUser ? formatAttachmentsText(currentAtts) : "";
    const textBody = `${m.text || ""}${extraText}`.trim();

    const parts = [];
    for (const img of imageAtts) {
      const parsed = parseDataUrl(img.dataUrl);
      if (parsed) {
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }
    }
    if (textBody) parts.push({ text: textBody });
    if (parts.length === 0) parts.push({ text: " " });

    return {
      role: m.role === "assistant" ? "model" : "user",
      parts,
    };
  });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await postJsonNode(
    endpoint,
    { "Content-Type": "application/json" },
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 16384 },
    },
    timeoutMs,
  );

  const data = res.data;
  if (!res.ok) {
    const errMsg =
      data?.error?.message ||
      data?.message ||
      `Gemini returned HTTP ${res.status}`;
    return { ok: false, status: res.status, error: errMsg };
  }

  const partsList = data?.candidates?.[0]?.content?.parts || [];
  const answerParts = partsList.filter((p) => !p?.thought && typeof p?.text === "string");
  const fallbackParts = answerParts.length > 0 ? answerParts : partsList;
  const reply = fallbackParts.map((p) => p?.text || "").join("\n") || "";
  return { ok: true, reply };
}

function hasCanvasArtifact(replyText) {
  const text = String(replyText || "");
  if (/```(?:json-canvas|canvas-json|json|jsonc|css|scss|html|htm|jsx|tsx|svg|xml)?\s*[\{\[<.#a-z]/i.test(text)) {
    return true;
  }
  if (/"(?:operations|ops|actions|changes|edits|nodes|style|fill|fills|gradient|shadows|borders)"\s*:/.test(text)) {
    return true;
  }
  if (/"action"\s*:\s*"(?:create_frame|create_node|patch_node|update_node|move_node|duplicate_node|replace_node|delete_node|add_token)"/i.test(text)) {
    return true;
  }
  if (text.includes("<svg") && text.includes("</svg>")) return true;
  return false;
}

function looksLikeCanvasActionRequest(messages) {
  const lastUser = [...(messages || [])].reverse().find((m) => m?.role === "user");
  const txt = String(lastUser?.text || "").trim().toLowerCase();
  if (!txt) return false;
  if (txt.includes("[target selected layer")) return true;
  if (/^(hi|hello|hey|thanks|thank you|ok|okay|what is|how do|why|explain|who are)\b/.test(txt) && txt.length < 40) {
    return false;
  }
  return /\b(design|create|add|make|build|generate|style|dark|light|theme|color|fill|change|update|edit|modify|rewrite|rename|move|resize|delete|remove|section|pricing|hero|card|button|navbar|footer|header|layout|padding|gap|radius|font|svg|icon|logo)\b/.test(
    txt,
  );
}

async function invokeProvider({
  provider,
  apiModelId,
  baseUrl,
  apiKey,
  systemPrompt,
  messages,
  attachments,
  timeoutMs = 180000,
}) {
  if (provider === "anthropic") {
    return callAnthropic({ apiKey, model: apiModelId, systemPrompt, messages, attachments, timeoutMs });
  }
  if (provider === "google") {
    return callGemini({ apiKey, model: apiModelId, systemPrompt, messages, attachments, timeoutMs });
  }
  const endpoint =
    provider === "custom"
      ? normalizeChatEndpoint(baseUrl)
      : OPENAI_COMPAT_ENDPOINTS[provider] || OPENAI_COMPAT_ENDPOINTS.openai;
  return callOpenAICompatible({
    endpoint,
    apiKey,
    model: apiModelId,
    systemPrompt,
    messages,
    attachments,
    timeoutMs,
  });
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const {
      provider = "openai",
      apiModelId = "gpt-4o",
      baseUrl = "",
      keys = [],
      messages = [],
      attachments = [],
      canvasContext = null,
      needsTitle = false,
    } = body;

    const validKeys = Array.isArray(keys)
      ? keys.filter((k) => k && typeof k.key === "string" && k.key.trim().length > 0)
      : [];

    if (validKeys.length === 0) {
      return NextResponse.json(
        { error: "No active API keys supplied for this model." },
        { status: 400 },
      );
    }

    const validMessages = Array.isArray(messages) ? messages : [];
    if (validMessages.length === 0) {
      return NextResponse.json({ error: "Messages array is empty." }, { status: 400 });
    }

    const systemPrompt = buildSystemPrompt(canvasContext);
    const keyAttempts = [];

    for (const entry of validKeys) {
      const trimmedKey = entry.key.trim();
      let result;
      try {
        result = await invokeProvider({
          provider,
          apiModelId,
          baseUrl,
          apiKey: trimmedKey,
          systemPrompt,
          messages: validMessages,
          attachments,
          timeoutMs: 180000,
        });
      } catch (networkErr) {
        const isLocalRuntimeError =
          networkErr instanceof RangeError ||
          networkErr instanceof TypeError && !String(networkErr?.message || "").toLowerCase().includes("fetch");
        if (isLocalRuntimeError) {
          return NextResponse.json(
            {
              ok: false,
              error: `Request payload/runtime error: ${networkErr?.message || "Unexpected error"}. Try a smaller image if very large.`,
              keyAttempts: [],
            },
            { status: 500 },
          );
        }
        result = {
          ok: false,
          status: 502,
          error: networkErr?.message || "Network error calling AI provider",
        };
      }

      if (result.ok) {
        let finalReply = result.reply;
        if (looksLikeCanvasActionRequest(validMessages) && !hasCanvasArtifact(finalReply)) {
          try {
            const repairMessages = [
              ...validMessages,
              ...(finalReply ? [{ role: "assistant", text: finalReply }] : []),
              {
                role: "user",
                text: "Your previous message only described edits in text without emitting a ```json-canvas``` block, so nothing changed on the canvas. Output a concise 1-sentence summary AND the complete ```json-canvas ... ``` JSON block executing those exact changes right now.",
              },
            ];
            const repaired = await invokeProvider({
              provider,
              apiModelId,
              baseUrl,
              apiKey: trimmedKey,
              systemPrompt,
              messages: repairMessages,
              attachments: [],
              timeoutMs: 60000,
            });
            if (repaired.ok && hasCanvasArtifact(repaired.reply)) {
              finalReply = repaired.reply;
            }
          } catch {
            // Keep original reply if self-repair pass fails
          }
        }

        let suggestedTitle = "";
        if (needsTitle) {
          const inlineTitleMatch = /"chatTitle"\s*:\s*"([^"]{2,60})"/i.exec(finalReply);
          if (inlineTitleMatch) {
            suggestedTitle = inlineTitleMatch[1].trim();
          } else {
            const firstUser = validMessages.find((m) => m?.role === "user")?.text || "";
            const cleanPrompt = firstUser
              .replace(/\[[^\]]+\]/g, "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 220);
            if (cleanPrompt) {
              try {
                const titleRes = await invokeProvider({
                  provider,
                  apiModelId,
                  baseUrl,
                  apiKey: trimmedKey,
                  systemPrompt:
                    "You name design assistant chat threads. Return ONLY a short 2 to 5 word title in plain text with no quotes or trailing punctuation.",
                  messages: [{ role: "user", text: `Name this chat: ${cleanPrompt}` }],
                  attachments: [],
                  timeoutMs: 8000,
                });
                if (titleRes.ok && titleRes.reply) {
                  const cleanTitle = titleRes.reply
                    .replace(/["'`#*]/g, "")
                    .split("\n")[0]
                    .trim();
                  if (cleanTitle && cleanTitle.length <= 56) {
                    suggestedTitle = cleanTitle;
                  }
                }
              } catch {
                // fallback to client local title if fast naming call fails
              }
            }
          }
        }

        keyAttempts.push({
          keyId: entry.id,
          label: entry.label || "",
          status: "ready",
          ok: true,
        });
        return NextResponse.json({
          ok: true,
          reply: finalReply,
          suggestedTitle,
          usedKeyId: entry.id,
          failoverUsed: keyAttempts.length > 1,
          keyAttempts,
        });
      }

      const failStatus = classifyFailure(result.status, result.error);
      keyAttempts.push({
        keyId: entry.id,
        label: entry.label || "",
        status: failStatus,
        httpStatus: result.status,
        error: result.error,
        ok: false,
      });
    }

    const lastAttempt = keyAttempts[keyAttempts.length - 1];
    return NextResponse.json(
      {
        ok: false,
        error:
          keyAttempts.length > 1
            ? `All ${keyAttempts.length} API keys failed. Last error: ${lastAttempt?.error || "Unknown error"}`
            : lastAttempt?.error || "API request failed",
        keyAttempts,
      },
      { status: 502 },
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Unexpected AI chat error" },
      { status: 500 },
    );
  }
}
