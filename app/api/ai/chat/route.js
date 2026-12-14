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
import { buildUiUxSkillGuidance } from "@/lib/ai-ui-skills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

/**
 * Perform a JSON POST directly using Node http/https so large multimodal payloads
 * never hit Next.js dev-server fetch body inspection recursion (RangeError: Maximum call stack size exceeded).
 */
function postJsonNode(urlString, headers = {}, payloadObj = {}, timeoutMs = 480000) {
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
        res.on("close", () => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
        });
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

/**
 * Stream an SSE JSON POST via Node http/https, returning provider response status
 * on HTTP failure before closing, or invoking `onEvent` per parsed JSON frame.
 */
function postStreamNode(
  urlString,
  headers = {},
  payloadObj = {},
  { timeoutMs = 480000, onEvent, signal = null } = {},
) {
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(payloadObj);
    const bodyBuf = Buffer.from(bodyStr, "utf8");
    const parsedUrl = new URL(urlString);
    const transport = parsedUrl.protocol === "http:" ? http : https;
    let settled = false;

    const req = transport.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || undefined,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: "POST",
        headers: {
          ...headers,
          Accept: "text/event-stream",
          "Content-Length": bodyBuf.length,
        },
      },
      (res) => {
        const statusCode = res.statusCode || 500;
        const ok = statusCode >= 200 && statusCode < 300;
        if (!ok) {
          const errChunks = [];
          res.on("data", (c) => errChunks.push(c));
          res.on("close", () => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
        });
        res.on("end", () => {
            const rawText = Buffer.concat(errChunks).toString("utf8");
            let data = null;
            try {
              data = rawText ? JSON.parse(rawText) : null;
            } catch {
              data = null;
            }
            if (!settled) {
              settled = true;
              resolve({ ok: false, status: statusCode, data, rawText });
            }
          });
          return;
        }

        res.setEncoding("utf8");
        let buffer = "";
        let chunkIdleTimer = null;
        const resetChunkIdle = () => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
          chunkIdleTimer = setTimeout(() => {
            if (settled) return;
            settled = true;
            try {
              req.destroy();
            } catch {
              // ignore
            }
            reject(new Error("AI provider stream stalled (no data for 75s)"));
          }, 75000);
        };
        resetChunkIdle();
        const handleLine = (line) => {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data:")) return;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === "[DONE]") return;
          try {
            const parsed = JSON.parse(jsonStr);
            if (onEvent) onEvent(parsed);
          } catch {
            // ignore keepalive / non-JSON comment chunks
          }
        };

        res.on("data", (chunk) => {
          resetChunkIdle();
          buffer += chunk;
          let nlIdx = buffer.indexOf("\n");
          while (nlIdx !== -1) {
            const line = buffer.slice(0, nlIdx);
            buffer = buffer.slice(nlIdx + 1);
            handleLine(line);
            nlIdx = buffer.indexOf("\n");
          }
        });
        res.on("error", (err) => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
        res.on("close", () => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
        });
        res.on("end", () => {
          if (chunkIdleTimer) clearTimeout(chunkIdleTimer);
          if (buffer.trim()) handleLine(buffer);
          if (!settled) {
            settled = true;
            resolve({ ok: true, status: statusCode });
          }
        });
      },
    );

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        req.destroy();
      } catch {
        // ignore socket destroy error
      }
      resolve({ ok: false, aborted: true, status: 499, error: "Request aborted by client" });
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    req.setTimeout(timeoutMs, () => {
      if (settled) return;
      settled = true;
      try {
        req.destroy();
      } catch {
        // ignore
      }
      reject(new Error(`AI provider timed out after ${Math.round(timeoutMs / 1000)}s`));
    });
    req.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
    req.on("close", () => {
      if (signal) signal.removeEventListener("abort", onAbort);
    });
    req.write(bodyBuf);
    req.end();
  });
}

/**
 * Stateful splitter for inline `<think>...</think>` or `<thought>...</thought>` tags
 * in streamed or non-streamed text chunks so reasoning is routed to `onThinking`
 * without leaking tags into the visible reply.
 */
function createThinkTagParser(onThinking, onContent) {
  let mode = "content";
  let carry = "";
  const OPEN_TAGS = ["<think>", "<thought>"];
  const CLOSE_TAGS = ["</think>", "</thought>"];

  const matchTagPrefixTail = (str, tags) => {
    const lower = str.toLowerCase();
    let maxKeep = 0;
    for (const tag of tags) {
      for (let len = Math.min(tag.length - 1, lower.length); len >= 1; len -= 1) {
        if (lower.endsWith(tag.slice(0, len))) {
          if (len > maxKeep) maxKeep = len;
          break;
        }
      }
    }
    return maxKeep;
  };

  return {
    push(chunk) {
      if (!chunk) return;
      carry += chunk;
      while (carry.length > 0) {
        const lower = carry.toLowerCase();
        if (mode === "content") {
          let bestIdx = -1;
          let matchedLen = 0;
          for (const tag of OPEN_TAGS) {
            const idx = lower.indexOf(tag);
            if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
              bestIdx = idx;
              matchedLen = tag.length;
            }
          }
          if (bestIdx !== -1) {
            if (bestIdx > 0 && onContent) onContent(carry.slice(0, bestIdx));
            carry = carry.slice(bestIdx + matchedLen);
            mode = "thinking";
            continue;
          }
          const keep = matchTagPrefixTail(carry, OPEN_TAGS);
          const emitLen = carry.length - keep;
          if (emitLen > 0 && onContent) onContent(carry.slice(0, emitLen));
          carry = carry.slice(emitLen);
          break;
        } else {
          let bestIdx = -1;
          let matchedLen = 0;
          for (const tag of CLOSE_TAGS) {
            const idx = lower.indexOf(tag);
            if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
              bestIdx = idx;
              matchedLen = tag.length;
            }
          }
          if (bestIdx !== -1) {
            if (bestIdx > 0 && onThinking) onThinking(carry.slice(0, bestIdx));
            carry = carry.slice(bestIdx + matchedLen);
            mode = "content";
            continue;
          }
          const keep = matchTagPrefixTail(carry, CLOSE_TAGS);
          const emitLen = carry.length - keep;
          if (emitLen > 0 && onThinking) onThinking(carry.slice(0, emitLen));
          carry = carry.slice(emitLen);
          break;
        }
      }
    },
    flush() {
      if (!carry) return;
      if (mode === "thinking") {
        if (onThinking) onThinking(carry);
      } else if (onContent) {
        onContent(carry);
      }
      carry = "";
    },
  };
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

function buildSystemPrompt(canvasContext, messages = [], buildMode = "fast") {
  const uiUxGuidance = buildUiUxSkillGuidance(messages, canvasContext);
  const modeGuidance =
    buildMode === "fast"
      ? [
          "### Build Speed & Progressive Section Pipeline (FAST BUILD MODE):",
          "- Keep internal thinking brief (under 15 seconds / concise bullets) and start emitting the ```json-canvas ... ``` block immediately.",
          '- Always put `"plan": ["Step 1...", "Step 2...", ...]` right at the top of the `json-canvas` object (after `"summary"`) when building multi-step or multi-section designs so the UI displays live step progress.',
          "- For large multi-section websites or long specs: build dynamically in clean steps of 1–3 sections per turn so each step appears live on the canvas right away.",
          '  - On Step 1, create the Root Frame + Theme Tokens + Header + Hero (or first 1–2 sections), and set `"continueBuilding": true, "nextStepHint": "<remaining sections>"` at the top level of the `json-canvas` JSON.',
          '  - On follow-up steps, append/patch into the existing root `frameId` from `canvasContext` (never duplicate earlier sections) and set `"continueBuilding": false` on the final step.',
          "- AUTO SPEC-TO-ANCHOR TRANSLATION: If the user pastes a raw HTML/CSS/JS/Lenis/GSAP developer spec (e.g. `window.__s()`, custom JS hooks, workers), ignore raw JS debug hooks and immediately translate the visual layout, typography, colors, `video.scrollPlay` (`scrollPin`, `scrollSmooth`, `scrollStart`, `scrollEnd`), GSAP `animation` (`scroll-scrub`, `parallax-x`, `parallax-y`, `gsap-reveal`), `interactions`, and `bpOverrides` into Anchor's JSON canvas schema.",
        ].join("\n")
      : [
          "### Build Mode (DEEP THINK MODE):",
          "- Use thorough architectural planning when needed. Include `\"plan\": [\"Step 1...\", \"Step 2...\"]` at the top of `json-canvas` for multi-section builds. For very large multi-section sites, you may split into steps using `\"continueBuilding\": true, \"nextStepHint\": \"...\"` at the top level of `json-canvas` so each section batch applies cleanly without hitting token limits.",
          "- AUTO SPEC-TO-ANCHOR TRANSLATION: Translate any pasted HTML/CSS/JS/Lenis/GSAP spec into Anchor's native JSON canvas schema (`video.scrollPlay`, GSAP `animation`, `interactions`, `bpOverrides`) and skip non-canvas JS debug hooks.",
        ].join("\n");
  return [
    "You are an expert UI/UX & graphic design copilot inside Anchor Studio (a precision vector & web design canvas).",
    modeGuidance,
    "CRITICAL RULE: You do NOT have hidden tool calls. The ONLY way Anchor Studio changes anything on the canvas is by parsing a ```json-canvas ... ``` block (or ```svg ... ``` block) inside your text reply. NEVER claim \"I've styled...\" or \"I've added...\" unless you output the actual ```json-canvas ... ``` JSON block in that same reply. However, if the user is asking a general question, brainstorming, or asking \"can we do X / how does X work\" without requesting a canvas edit, answer clearly in plain conversational text WITHOUT emitting a ```json-canvas``` block.",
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
    "Supported actions inside `operations` (you have full file permission to read, create, edit, replace, move, duplicate, and delete nodes, tokens, and pages):",
    '1. `create_frame` / `create_node` / `insert_node`: `{ "action": "create_frame", "pageId"?: "<pageId|@PageName>", "parentId": null | "selection" | "<existingFrameId>" | "@FrameName", "index"?: 0, "beforeId"?: "<siblingId>", "afterId"?: "<siblingId>", "placement"?: "start"|"end", "node": { ... } }`',
    '   - Node types: `frame`, `rect`, `ellipse`, `text`, `input` (functional HTML form controls: `text`, `email`, `password`, `search`, `number`, `url`, `tel`, `textarea`, `select`, `checkbox`, `radio`, `switch`, `range`, `date`, `time`, `color`, `file`, `submit`), `svg` (`viewBox`, `svgMarkup` as clean single-line `<svg ...>...</svg>`), `shader` (`shader: { colors: ["#111114","#312e81","#6366f1","#ec4899"], params: { scale: 50, rotation: 0, distortion: 50, softness: 50, grain: 20 } }`), `image` (`image: { url, fit }`).',
    '   - HTML Input Styling (`type: "input"`): set `input: { kind, placeholder, label, value, name, options, min, max, step, rows, accept, checked, required, disabled, placeholderColor, accentColor, caretColor, focusBorderColor, focusRingColor }` + `text: { fontFamily, fontSize, fontWeight, color, align, lineHeight, letterSpacing, italic }` + `style` (`fill`, `border`, `radius`, `shadows`).',
    '   - Clickable Links: set `link: { url: "https://..." | "/pricing" | "#page:<pageId>", target: "_blank" | "_self" }` on any frame/component; all children inherit `cursor: pointer`.',
    '   - `parentId: "selection"` (or omitting `parentId` when `beforeId`/`afterId` is given) inserts directly into the currently selected frame or right beside any target child layer.',
    '   - For transparent wrapper containers (headers, rows, pricing card grids, stat columns), set `"fill": null`.',
    '2. `patch_node`: `{ "action": "patch_node", "nodeId": "<targetIdFromContext>" | "selection" | "@Name", "nodeIds"?: ["id1","id2"], "patch": { "name"?: "...", "visible"?: true, "hidden"?: false, "x"?: 0, "y"?: 0, "absolute"?: false, "constraints"?: {...}, "w"?: 320|"fill"|"fit"|"auto"|"natural", "h"?: 120|"fill"|"fit"|"auto"|"aspect"|"natural", "matchImageAspectRatio"?: true, "minWidth"?: 0, "maxWidth"?: 600, "minHeight"?: 0, "maxHeight"?: 600, "rotation"?: 0, "clipContent"?: true, "fit"?: "cover"|"contain"|"fill", "link"?: { "url": "https://..." | "/pricing" | "#page:<pageId>", "target"?: "_blank"|"_self" }, "input"?: { "kind": "text"|"email"|"password"|"search"|"number"|"url"|"tel"|"textarea"|"select"|"checkbox"|"radio"|"switch"|"range"|"date"|"time"|"color"|"file"|"submit", "placeholder"?: "...", "label"?: "...", "value"?: "...", "options"?: ["..."], "placeholderColor"?: "#71717A", "accentColor"?: "#146EE6", "caretColor"?: "#18181B", "focusBorderColor"?: "#146EE6", "focusRingColor"?: "rgba(20,110,230,0.2)", "required"?: false, "disabled"?: false }, "states"?: { "hover"?: { "enabled"?: true, "trigger"?: "self"|"parent", "style"?: {...}, "text"?: {...}, "rawStyle"?: { "transform"?: "translateY(-2px) scale(1.02)" }, "transition"?: { "duration": 220, "easing": "cubic-bezier(0.22, 1, 0.36, 1)", "delay": 0 } }, "pressed"?: { ... } }, "variation"?: "V2", "layout"?: {...}, "style"?: { ... }, "rawStyle"?: { ... }, "svgMarkup"?: "...", "viewBox"?: "...", "text"?: { ... }, "children"?: [ ...optionalNewSubtreeChildren ] } }`',
    '   - On `image` nodes, `canvasContext` includes `image.naturalWidth`, `image.naturalHeight`, and `image.aspectRatio` when known. Setting `"h": "auto"` (or `"h": "aspect"` or `"matchImageAspectRatio": true`) automatically computes exact proportional pixel height from intrinsic image dimensions! Also supports batch `nodeIds` to update multiple layers in one op.',
    '   - To update ALL children/content of an existing section frame (keeping its outer ID, position, and Fill/Fit sizing), prefer `replace_children`: `{ "action": "replace_children", "nodeId": "<sectionId>", "patch"?: { "style"?: {...}, "layout"?: {...} }, "children": [ ...newSectionChildNodes ] }`!',
    '3. `move_node` / `duplicate_node` / `replace_node` / `delete_node`: reposition (`parentId`, `pageId`, `index`, `beforeId`, `afterId`, `placement`), clone (`dx`, `dy`), swap entire subtree (`replace_node` with `node`), or delete (`delete_node` with `nodeId`). Works across any page in the file.',
    '4. Page Management Actions (full multi-page permissions):',
    '   - `create_page`: `{ "action": "create_page", "name": "Pricing Page", "background"?: "#F2F2F2", "switchTo"?: true }` — creates a new page, switches to it, and any subsequent `create_frame` ops in the same `operations` array build directly onto that new page!',
    '   - `switch_page`: `{ "action": "switch_page", "pageId": "<pageId|@PageName>" }`',
    '   - `update_page` / `rename_page`: `{ "action": "rename_page", "pageId"?: "<pageId|@PageName>", "name"?: "New Name", "background"?: "#FFFFFF" }`',
    '   - `duplicate_page`: `{ "action": "duplicate_page", "pageId": "<sourcePageId|@PageName>", "name"?: "Clone Name", "switchTo"?: true }`',
    '   - `delete_page`: `{ "action": "delete_page", "pageId": "<pageId|@PageName>" }`',
    '5. `add_token` / `update_token` / `delete_token` / `set_tokens`: `{ "action": "add_token", "name": "bg/canvas", "type": "color", "value": "#FAFAFA" }` or `{ "action": "set_tokens", "tokens": [...] }`. Valid token `type` values: `color`, `opacity`, `radius`, `spacing`, `container`, `breakpoint`, `fontFamily`, `fontWeight`, `fontSize`, `lineHeight`, `letterSpacing`.',
    '6. Component & Interactive State Actions (you have full permission to create reusable components, variations, instances, and hover/pressed states):',
    '   - EXISTING COMPONENT REUSE RULE: `canvasContext.components` lists ALL existing Components in the file (with their `id`, `name`, and `variations`). Whenever the user asks to use an existing component OR builds UI elements (like buttons) that match an existing component in `canvasContext.components`, NEVER recreate them from scratch with `type: "frame"`! Instead, instantiate the existing component directly — either inline inside `children: [...]` as `{ "type": "component", "componentId": "<compId|@CompName>", "variation": "V1"|"V2", "text"?: "...", "link"?: {...} }`, or via `action: "insert_component_instance"`.',
    '   - NEW COMPONENT REUSE RULE: When designing NEW button sets or UI variants (e.g. Primary CTA + Secondary CTA, or Card Light + Card Dark), NEVER create two separate components! Create ONE Component (e.g. `"CTA Button"`) with `V1` (Primary) and `V2` (Secondary) variations inside `variations`, and either use `insert_component_instance` with `variation: "V2"` OR `linkInstances: [{ "nodeId": "@Secondary CTA", "variation": "V2" }]` so both buttons on the page are instances of that single Component.',
    '   - `create_component`: `{ "action": "create_component", "nodeId": "<targetId|@FrameName>", "name": "CTA Button", "variations": [{ "name": "V1", "states": { "hover": { "style": {...}, "rawStyle": { "transform": "translateY(-2px) scale(1.02)" }, "transition": { "duration": 220, "easing": "cubic-bezier(0.22, 1, 0.36, 1)", "delay": 0 }, "childPatches": [{ "name": "Label", "patch": { "text": { "color": "#FFFFFF" } } }] }, "pressed": { "rawStyle": { "transform": "scale(0.97)" } } } }, { "name": "V2", "patch": { "style": {...} }, "states": { "hover": { ... } } }], "linkInstances"?: [{ "nodeId": "@Secondary CTA", "variation": "V2", "patch": { "text": "Book Demo", "link": { "url": "/demo", "target": "_self" } } }] }`.',
    '   - `insert_component_instance`: `{ "action": "insert_component_instance", "componentId": "<compId|@CompName>", "variation": "V2", "parentId": "<parentId|@RowName>", "text"?: "Book Demo", "link"?: { "url": "/demo", "target": "_self" } }` — places a live instance of an existing component & variation.',
    '   - `add_variation`: `{ "action": "add_variation", "componentId"?: "<compId|@CompName>", "nodeId"?: "<instanceId|@Name>", "name": "V2", "patch"?: { "style": {...}, "link"?: {...} }, "states"?: { "hover": { ... }, "pressed": { ... } } }` — adds a new variation to an existing component. Each variation keeps its own independent `link` across its Initial/Hover/Pressed states.',
    '   - `reset_instance`: `{ "action": "reset_instance", "nodeId": "<instanceId|@Name>" }` — clears local page overrides on a component instance and resets it to its active variation.',
    '   - CUSTOM MULTI-LAYER HOVER-REVEAL & GROUP HOVER EFFECTS: For custom swap/reveal animations (e.g., sliding a second label or icon into view on hover), set `clipContent: true` on the button/card frame, include both child layers in `Initial` (keep the reveal layer mounted with `style: { opacity: 0 }` and `rawStyle: { transform: "translateY(18px)" }` or `absolute: true` offset), and in `states.hover.childPatches` animate the primary layer out (`style: { opacity: 0 }`, `rawStyle: { transform: "translateY(-18px)" }`) and the reveal layer in (`style: { opacity: 1 }`, `rawStyle: { transform: "translateY(0px)" }`) with `transition: { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 }`. On any non-component child layer inside a Frame, you can also set `"trigger": "parent"` inside `states.hover` / `states.pressed` so hovering the parent Frame animates that child (CSS `.parent:hover .child` / Group Hover)!',
    '   - Note: `states` (`hover`, `pressed`, `transition`, `rawStyle.transform`) can ALSO be set directly inside any node in `create_frame` or `patch_node`!',
    '   - **NATIVE HTML INPUTS RULE (ALWAYS USE WHEN CLONING/DESIGNING FORMS):** Whenever a reference image or prompt shows ANY form field or interactive control (text/email/password/search/number/tel/url input, textarea, **dropdown / select menu**, checkbox, radio, toggle/switch, range slider, date/time picker, color picker, file upload), NEVER fake it with static `frame` + `text` placeholders! ALWAYS emit Anchor\'s native `type: "input"` node with `input: { kind, placeholder, value, label, options, placeholderColor, accentColor, caretColor, focusBorderColor, focusRingColor, iconSvg?, chevronColor? }`. For custom dropdowns (`kind: "select"`), Anchor automatically renders a sleek custom-styled select with an inline SVG chevron icon (and supports optional `iconSvg` on the left). Include `style` (`fill`, `border`, `radius`, `shadows`) and `text` (`fontFamily`, `fontSize`, `fontWeight`, `color`) so inputs look premium and match the reference.',
    '   - **INTERACTIVE WEBSITE, ANIMATIONS & MOBILE EXPORT:** On any `frame` (in `create_frame` or `patch_node`), you can also attach:',
    '     - `tag`: `"header" | "nav" | "main" | "section" | "article" | "aside" | "footer" | "form" | "ul" | "li"` (semantic HTML).',
    '     - `animation`: `{ "enabled": true, "trigger": "scroll"|"parallax"|"load"|"loop", "preset": "fade-up"|"fade-down"|"fade-left"|"fade-right"|"fade-in"|"scale-in"|"blur-reveal"|"clip-wipe"|"parallax-y"|"parallax-scale"|"parallax-rotate"|"gradient-shift"|"shimmer"|"glow-pulse"|"ken-burns"|"spin-slow"|"float"|"pulse"|"marquee", "duration": 650, "delay": 0, "speed"?: 0.35, "direction"?: "rtl"|"ltr", "easing": "cubic-bezier(0.22, 1, 0.36, 1)", "once": true }` (zero-bloat CSS + IntersectionObserver + rAF parallax scroll). Use `parallax` (`speed: -0.5..0.8`) for depth layers, hero visuals, and floating cards; `gradient-shift` (`duration: 8000`) on multi-stop gradient backgrounds; `shimmer` on badges/CTAs; `glow-pulse` on ambient gradient orbs; `ken-burns` (`duration: 14000`) on hero images; `marquee` (`direction: "rtl"|"ltr"`).',
    '     - `interactions`: `[{ "trigger": "click", "action": "toggle_visibility"|"show"|"hide"|"open_modal"|"close_modal"|"switch_variation", "targetId": "<nodeId>", "variation"?: "V2" }]` (for FAQ accordions, modals, dropdowns, mobile menus, tabs).',
    '     - `formConfig` (when `tag: "form"`): `{ "actionUrl"?: "https://formspree.io/...", "successMessage"?: "Thanks! We will be in touch.", "redirectUrl"?: "/thanks.html" }`.',
    '     - `responsive`: `{ "stackOnMobile"?: true, "hideOnMobile"?: false, "hideOnDesktop"?: false }` (for clean mobile stacking in exported code).',
    '     - `bpOverrides` (single-frame responsive overrides — NEVER duplicate artboards!): `{ "laptop"?: { "style"?: {...}, "layout"?: {...}, "text"?: {...}, "size"?: {...}, "hidden"?: false }, "phone"?: { "style"?: {...}, "layout"?: {...}, "text"?: {...}, "size"?: {...}, "hidden"?: false } }`. Breakpoints are **Desktop** (default `1920px` outer / `1440px` inner container), **Laptop** (`@media (max-width: 1280px)`), and **Phone** (`@media (max-width: 768px)`, previewable across iPhone 375–440px, Galaxy 344–412px, Pixel 412–448px, iPad 640–834px). On EVERY generated page, include smart `bpOverrides` so it looks great immediately on all 3 devices: scale large hero/section headlines down (`64px` → laptop `48px` → phone `34px`), tighten section padding on phone (`px: 20`), stack multi-column rows vertically on phone (`layout: { direction: "column", gap: 16 }`), and adjust gaps/sizes cleanly.',
    '     - **STRICT MANDATORY — MEGA MENU, MOBILE DRAWER, POPUPS, LIGHTBOXES & HIDDEN OVERLAYS AS COMPONENTS:** Whenever a page includes a Mega Menu, Mobile Nav Drawer, Modal, Popup, Image Lightbox, or ANY overlay/panel that starts `hidden: true` and opens on click, you **MUST** create it as a reusable **Component** using `create_component` FIRST (e.g. `"Mega Menu - Platform"`, `"Mobile Nav Drawer"`, `"Gallery Lightbox Modal"`), and then place its instance on the page with `hidden: true`, high `zIndex` (`100`+), and the matching `id` target for `toggle_visibility` / `open_modal`! NEVER inline hidden Mega Menus, Mobile Drawers, or Popups as raw page frames, because the user needs to open and edit them visually on the Component Canvas.',
    '     - Smooth scroll links: `"link": { "url": "#section:<nodeId>", "target": "_self" }`. Multi-page links: `"link": { "url": "#page:<pageId>", "target": "_self" }`.',
    '     - **STRICT MANDATORY — LAYOUT, `space-between`, & `zIndex` RULES:** (1) ALWAYS specify `layout: { mode: "flex", direction: "row"|"column", alignMain: "start"|"center"|"end"|"space-between", alignCross: "start"|"center"|"end", gap: ... }` on EVERY frame with children — never omit `layout`. (2) **MUST use `alignMain: "space-between"`** (with `alignCross: "center"`) on headers (logo left · nav center · CTA right), FAQ question headers (question left · chevron right), split section headers (title left · subtitle/link right), footer rows, and pricing card headers! (3) **MUST set `zIndex`** explicitly on layered designs: background gradient/aurora orbs `zIndex: 0`, main page content sections `zIndex: 10`, sticky/top `<header>` `zIndex: 50`, Mega Menu / Mobile Drawer / Modals `zIndex: 100`. (4) Give Primary (`V1`) and Secondary (`V2`) CTA buttons **distinct** `text` labels (e.g. `"Start Free Trial"` vs `"Watch Demo"`). (5) **HTML INPUT, CHECKBOX & DROPDOWN STYLING:** When creating or updating `type: "input"` nodes (`text`, `email`, `textarea`, `select`, `checkbox`, `radio`, `submit`), ALWAYS set **explicit** `text: { color: "#F4F4F5" }` (on dark themes, INCLUDING `checkbox`, `radio`, and `select` labels!) or `"#0F172A"` (on light themes), `style: { fills, borders, radius }`, and `input: { kind, label, placeholder, placeholderColor, chevronColor, caretColor, focusBorderColor, focusRingColor, accentColor, options, required }`. For `kind: "select"`, you can customize the open popup menu with `input: { menuBg, menuTextColor, menuBorderColor, menuHoverBg, menuRadius, optionIconColor, optionIconPosition: "left"|"right", optionIcons: { "<label>": "<svg>...</svg>" } }`! (6) **PATTERN / NOISE FILLS:** Any frame/rect supports `{ "kind": "pattern", "patternType": "dots"|"grid"|"stripes"|"noise", "color": "#FFFFFF", "alpha": 0.12, "patternSize": 1.2, "patternSpacing": 24 }` stacked inside `style.fills` right on top of a Solid or Gradient fill for premium dot grids, graph grids, stripes, or film grain! (7) When asked to build a page/section, ALWAYS include the full `create_frame` node tree inside `operations` — NEVER emit only `create_page`/`rename_page` + `add_token`.',
    '     - **STRICT MANDATORY — THEME CONTRAST:** When a file has multiple pages (e.g. a light page AND a dark page sharing Theme tokens), NEVER blindly reuse a dark `text-primary` token on dark backgrounds or a light token on light backgrounds — always match text contrast to the actual section background (`#F4F4F5`/`#FFFFFF` on dark surfaces, `#0F172A` on light surfaces).',
    '     - **POSITION (`sticky` / `fixed` / `absolute` / `relative`):** Any node supports `position: { type: "relative"|"absolute"|"sticky"|"fixed", top?, right?, bottom?, left? }` (plus `zIndex`). For sticky headers, set `position: { type: "sticky", top: 0 }`, `zIndex: 40`, and NEVER set `clipContent: true` on ancestor frames. For floating CTAs/drawers, use `position: { type: "fixed", ... }` with `zIndex: 50`–`100`. **NEVER** set BOTH `hideOnMobile: true` AND `hideOnDesktop: true` on a Mobile Drawer / Mega Menu / Popup (that forces `display: none !important` forever); use `hidden: true` so `toggle_visibility` can open/close it.',
    '     - **IMAGE OVERLAY & SVG MASK:** On `type: "image"` nodes (and NEVER duplicate the image inside `style.fills` unnecessarily), use `image.overlay: { enabled: true, mode: "color"|"gradient"|"pattern", color?: "#000000", alpha?: 0.45, gradient?: { kind: "gradient", gradientType: "linear", angle: 180, stops: [...] }, pattern?: {...} }` for crisp readable text over photos, and `image.mask: { enabled: true, svgMarkup: "<svg ...>", fit: "contain"|"cover"|"stretch", posX?: 50, posY?: 50, scale?: 100 }` to mask photos into custom SVG shapes with exact crop positioning.',
    '     - **FUNCTIONAL WEB APPS & INTERACTIVE LOGIC (`customJs`):** When the user asks for a **working calculator, currency converter, ROI/EMI estimator, unit checker, live filter, or interactive app**, combine Anchor\'s native `type: "input"` nodes (each given a clean `anchorId`, e.g. `"amount-input"`, `"from-currency"`, `"to-currency"`), result `type: "text"` nodes (`anchorId: "result-output"`), and a `"customJs": "..."` string on the container frame! Inside `customJs`, attach `addEventListener("input"|"change"|"click", ...)` using `document.getElementById("<anchorId>")` (note: for `kind: "select"`, listen to `change` on the `<select id="<anchorId>">` element) and update output text via `.textContent` so the app is 100% live and functional in Preview and exported HTML.',
    '     - **GSAP SCROLLTRIGGER & FLEX/GRID CONTROLS:** Any node supports `animation: { enabled: true, trigger: "parallax"|"scroll"|"load"|"loop", preset: "scroll-scrub"|"gsap-reveal"|"parallax-x"|"parallax-y"|"parallax-scale"|"parallax-rotate"|"fade-up"|"fade-in"|"scale-in"|"blur-reveal"|"clip-wipe"|"marquee"|"float"|"pulse"|"gradient-shift"|"shimmer", useGsap: true, fromX?, toX?, fromY?, toY?, fromScale?, toScale?, fromRotate?, toRotate?, fromOpacity?, toOpacity?, fromBlur?, toBlur?, scrub?, pin?, start?, end?, stagger?, gsapEase? }`. Flex children also support `layout.flexGrow`, `layout.flexShrink`, `layout.alignSelf`, and containers support `layout: { mode: "grid", grid: { columns: [...], rows: [...], colGap, rowGap } }`.',
    '     - **RESPONSIVE TEXT RULE:** Put typography overrides (`fontSize`, `lineHeight`, `letterSpacing`, `align`, `color`) inside `bpOverrides.laptop.text` / `bpOverrides.phone.text`, NEVER duplicate `content` inside `bpOverrides` so text stays synced across all breakpoints.',
    '7. Default Breakpoint & Container Standard:',
    '   - Unless the user specifies a different width/device, ALWAYS create new page sections/layouts inside a **Desktop `1920px`** outer main frame (`w: 1920`, centered flex column) containing a **`1440px` inner Container frame** (`w: 1440`, `maxWidth: 1440`, transparent fill) for all main content! If the user specifically asks for Laptop, use `1280px` outer frame + `1024px` inner container; if Phone/Mobile, use `390px` outer frame + `358px` inner container.',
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
    "- `canvasContext.selection` includes the COMPLETE selected frame subtree, `canvasContext.rootFrames` summarizes every frame on the active page (`id`, `name`, `w`, `h`, `colors`, `fonts`, shallow sections), `canvasContext.pages` lists all pages, `canvasContext.components` lists all reusable Components & their variations (`V1`, `V2`, ...), and `canvasContext.pageImages` lists real image assets/URLs across all frames on the page (reuse matching images via `image: { url, assetId, fit }`).",
    "- **IMAGE vs SVG vs SHADER RULE (CRITICAL — NEVER PUT RANDOM PHOTOS IN DECORATIVE GRAPHICS):**",
    '  1. Use `type: "image"` with `image: { imageQuery: "<3-7 word real photo search>", fit: "cover" }` **ONLY for genuine real-world photography** (portraits, products, architecture, food, nature scenes, editorial photos). NEVER invent fake `images.unsplash.com/photo-...` URLs.',
    '  2. **NEVER use `imageQuery` for decorative abstract backgrounds, 3D glass waves/ribbons, blobs, geometric accents, icons, logos, or UI illustrations!** Stock photo search returns unrelated photos or watermarks for abstract queries. Instead, craft sleek **`type: "svg"`** vector curves with multi-stop `<linearGradient>`/`<radialGradient>` fills (or `type: "shader"` for fluid/mesh gradients).',
    "- **REFERENCE SCREENSHOT FIDELITY:** When cloning a reference UI image, preserve its exact proportions, generous vertical whitespace (use `minHeight` + `justifyContent: \"space-between\"` or tall spacer frames so top headers/logos never collide with bottom composer panels), and give pill/badge buttons `w: \"fit\"`, `flexShrink: 0`, and `whiteSpace: \"nowrap\"` inside wide-enough containers (`>= 540px` for multi-pill rows) so button labels never wrap onto two lines.",
    "- ON-DEMAND FULL INSPECTION OF OTHER FRAMES & PAGES: `canvasContext.pages` lists EVERY page and screen in the file. Whenever you need complete deep layers, styles, text, or SVGs from **unselected frames, other pages, or all screens across the whole file**, emit ONLY `{ \"operations\": [{ \"action\": \"inspect_nodes\", \"nodeIds\": [\"<frameId>\", \"@FrameName\"], \"pageIds\": [\"<pageId>\", \"@PageName\", \"all\"], \"reason\": \"...\" }] }` inside ```json-canvas ... ``` (or `inspect_pages`). Anchor Studio immediately returns all requested subtrees inside `canvasContext.inspectedNodes` in an automatic follow-up turn.",
    "- CRITICAL COMPLETENESS & UPGRADE RULE: When asked to upgrade or redesign an existing section (e.g. `@Metrics & Logos Band 1920`), NEVER only change its outer container background or leave existing children untouched! Either emit `replace_children` with the full upgraded child tree OR explicit `patch_node` / `replace_node` operations covering the inner cards, text, and SVGs. Put each SVG in compact single-line `svgMarkup` inside `type: \"svg\"` with explicit numeric `w`, `h`, and `viewBox`. NEVER claim in prose or `summary` that visuals or SVGs were updated unless those exact elements were emitted inside `operations`.",
    "- CONTINUATION RULE: When the user asks to **Continue** after a truncated/partial generation, NEVER use `replace_children`, `replace_node`, or `delete_node` on the already-created frame or remove existing children! Keep every section from the first half 100% intact and ONLY **append** the remaining missing sections/children using `create_frame` (with `parentId` set to the existing container frame when adding inside it).",
    "- Format the json-canvas JSON on compact minimal lines (single-line or no excessive indentation/zero fields) so large multi-section designs finish quickly and close with ```.",
    "- Always include a short 1-2 sentence explanation outside the ```json-canvas``` fence.",
    "",
    uiUxGuidance,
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

/**
 * Ensure every image attachment has a base64 `data:` URL so multimodal providers
 * (especially Gemini & Anthropic, which require inline base64) always receive
 * the image — even when the client sends a cloud URL (e.g. dragged from chat
 * history or retried after reload).
 */
async function resolveAttachmentImages(attachments = [], requestUrl = "", cookieHeader = "") {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];
  let origin = "";
  try {
    if (requestUrl) origin = new URL(requestUrl).origin;
  } catch {}
  return Promise.all(
    attachments.map(async (att) => {
      if (!att || att.kind !== "image") return att;
      if (att.dataUrl && String(att.dataUrl).startsWith("data:") && parseDataUrl(att.dataUrl)) {
        return att;
      }
      const candidate = [att.url, att.dataUrl].find(
        (v) => typeof v === "string" && ( /^https?:\/\//i.test(v.trim()) || v.trim().startsWith("/") ),
      );
      if (!candidate) return att;
      const trimmed = candidate.trim();
      const targetUrl = trimmed.startsWith("/")
        ? (origin ? `${origin}${trimmed}` : "")
        : trimmed;
      if (!targetUrl) return att;
      try {
        const isSameOrigin = Boolean(origin && targetUrl.startsWith(origin));
        const res = await fetch(targetUrl, {
          headers: isSameOrigin && cookieHeader ? { cookie: cookieHeader } : undefined,
          signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(10000) : undefined,
        });
        if (!res.ok) return att;
        const headerMime = (res.headers.get("content-type") || "").split(";")[0].trim();
        const mimeType = headerMime.startsWith("image/")
          ? headerMime
          : att.mimeType || "image/png";
        const buf = await res.arrayBuffer();
        const base64 = Buffer.from(buf).toString("base64");
        if (!base64) return att;
        return {
          ...att,
          mimeType,
          dataUrl: `data:${mimeType};base64,${base64}`,
        };
      } catch (err) {
        console.warn("Failed to resolve remote reference image for AI:", err?.message || err);
        return att;
      }
    }),
  );
}

function formatAttachmentsText(attachments = []) {
  const parts = [];
  for (const att of attachments) {
    if (att.kind === "svg" && att.svgText) {
      parts.push(`\n[Attached SVG file: ${att.name}]\n\`\`\`svg\n${att.svgText.slice(0, 24000)}\n\`\`\``);
    } else if (att.kind === "text" && att.textContent) {
      parts.push(`\n[Attached Text/Spec File: ${att.name}]\n\`\`\`text\n${att.textContent.slice(0, 60000)}\n\`\`\``);
    } else if (att.kind === "image") {
      parts.push(`\n[Attached Image: ${att.name}]`);
    }
  }
  return parts.join("");
}

async function callOpenAICompatible({
  endpoint,
  apiKey,
  model,
  systemPrompt,
  messages,
  attachments,
  timeoutMs = 480000,
  stream = false,
  onThinkingDelta = null,
  onContentDelta = null,
  signal = null,
}) {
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

  let thinking = "";
  let reply = "";
  const emitThinking = (d) => {
    if (!d) return;
    thinking += d;
    if (onThinkingDelta) onThinkingDelta(d);
  };
  const emitContent = (d) => {
    if (!d) return;
    reply += d;
    if (onContentDelta) onContentDelta(d);
  };

  if (stream) {
    const parser = createThinkTagParser(emitThinking, emitContent);
    const res = await postStreamNode(
      endpoint,
      headers,
      {
        model,
        messages: formattedMessages,
        temperature: 0.5,
        stream: true,
      },
      {
        timeoutMs,
        signal,
        onEvent: (chunk) => {
          const delta = chunk?.choices?.[0]?.delta;
          if (!delta) return;
          const rDelta = delta.reasoning_content ?? delta.reasoning ?? delta.thinking;
          if (typeof rDelta === "string" && rDelta) emitThinking(rDelta);
          const cDelta = delta.content;
          if (typeof cDelta === "string" && cDelta) {
            parser.push(cDelta);
          } else if (Array.isArray(cDelta)) {
            for (const part of cDelta) {
              if (part?.text) parser.push(String(part.text));
            }
          }
        },
      },
    );
    parser.flush();
    if (!res.ok) {
      const errMsg =
        res.data?.error?.message ||
        res.data?.message ||
        `Provider returned HTTP ${res.status}`;
      return { ok: false, status: res.status, error: errMsg };
    }
    return { ok: true, reply, thinking };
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

  const msg = data?.choices?.[0]?.message;
  const rawReasoning = msg?.reasoning_content ?? msg?.reasoning ?? msg?.thinking ?? "";
  if (rawReasoning) emitThinking(String(rawReasoning));
  const content = msg?.content;
  const rawContent = Array.isArray(content)
    ? content.map((c) => c?.text || "").join("\n")
    : String(content || "");
  const parser = createThinkTagParser(emitThinking, emitContent);
  parser.push(rawContent);
  parser.flush();
  return { ok: true, reply, thinking };
}

async function callAnthropic({
  apiKey,
  model,
  systemPrompt,
  messages,
  attachments,
  timeoutMs = 480000,
  stream = false,
  onThinkingDelta = null,
  onContentDelta = null,
  signal = null,
}) {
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

  let thinking = "";
  let reply = "";
  const emitThinking = (d) => {
    if (!d) return;
    thinking += d;
    if (onThinkingDelta) onThinkingDelta(d);
  };
  const emitContent = (d) => {
    if (!d) return;
    reply += d;
    if (onContentDelta) onContentDelta(d);
  };

  if (stream) {
    const parser = createThinkTagParser(emitThinking, emitContent);
    const res = await postStreamNode(
      "https://api.anthropic.com/v1/messages",
      {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      {
        model,
        max_tokens: /claude-(?:sonnet-4|opus-4|3-7)/i.test(String(model || "")) ? 64000 : 32768,
        system: systemPrompt,
        messages: formattedMessages,
        stream: true,
      },
      {
        timeoutMs,
        signal,
        onEvent: (evt) => {
          if (evt?.type === "content_block_delta") {
            if (evt.delta?.type === "thinking_delta" && evt.delta?.thinking) {
              emitThinking(evt.delta.thinking);
            } else if (evt.delta?.type === "text_delta" && evt.delta?.text) {
              parser.push(evt.delta.text);
            }
          } else if (evt?.type === "content_block_start") {
            if (evt.content_block?.type === "thinking" && evt.content_block?.thinking) {
              emitThinking(evt.content_block.thinking);
            } else if (evt.content_block?.type === "text" && evt.content_block?.text) {
              parser.push(evt.content_block.text);
            }
          }
        },
      },
    );
    parser.flush();
    if (!res.ok) {
      const errMsg =
        res.data?.error?.message ||
        res.data?.message ||
        `Anthropic returned HTTP ${res.status}`;
      return { ok: false, status: res.status, error: errMsg };
    }
    return { ok: true, reply, thinking };
  }

  const res = await postJsonNode(
    "https://api.anthropic.com/v1/messages",
    {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    {
      model,
      max_tokens: 32768,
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

  const thinkingBlocks = Array.isArray(data?.content)
    ? data.content.filter((b) => b?.type === "thinking").map((b) => b.thinking || "").join("\n")
    : "";
  if (thinkingBlocks) emitThinking(thinkingBlocks);
  const rawText = Array.isArray(data?.content)
    ? data.content
        .filter((b) => b?.type === "text")
        .map((b) => b.text)
        .join("\n")
    : "";
  const parser = createThinkTagParser(emitThinking, emitContent);
  parser.push(rawText);
  parser.flush();
  return { ok: true, reply, thinking };
}

async function callGemini({
  apiKey,
  model,
  systemPrompt,
  messages,
  attachments,
  timeoutMs = 480000,
  stream = false,
  disableThinking = false,
  buildMode = "fast",
  onThinkingDelta = null,
  onContentDelta = null,
  signal = null,
}) {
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

  const supportsThoughts = !disableThinking &&
    /2\.5|3\.|4|thinking|pro|flash/i.test(String(model || "")) &&
    !/1\.5|1\.0|2\.0-flash-lite/i.test(String(model || ""));

  let thinking = "";
  let reply = "";
  const emitThinking = (d) => {
    if (!d) return;
    thinking += d;
    if (onThinkingDelta) onThinkingDelta(d);
  };
  const emitContent = (d) => {
    if (!d) return;
    reply += d;
    if (onContentDelta) onContentDelta(d);
  };

  if (stream) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
    )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    const runStream = async (withThoughts, maxTokens = 65536) => {
      thinking = "";
      reply = "";
      const parser = createThinkTagParser(emitThinking, emitContent);
      const generationConfig = {
        temperature: 0.4,
        maxOutputTokens: maxTokens,
        ...(withThoughts
          ? {
              thinkingConfig: {
                includeThoughts: true,
                ...(buildMode === "fast" ? { thinkingBudget: 1024 } : {}),
              },
            }
          : {}),
      };
      const res = await postStreamNode(
        endpoint,
        { "Content-Type": "application/json" },
        {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig,
        },
        {
          timeoutMs,
          signal,
          onEvent: (chunk) => {
            const partsList = chunk?.candidates?.[0]?.content?.parts || [];
            for (const p of partsList) {
              if (typeof p?.text !== "string" || !p.text) continue;
              if (p.thought) {
                emitThinking(p.text);
              } else {
                parser.push(p.text);
              }
            }
          },
        },
      );
      parser.flush();
      return res;
    };

    let res = await runStream(supportsThoughts, 65536);
    if (!res.ok && res.status === 400) {
      const errTxt = res.data?.error?.message || res.data?.message || res.rawText || "";
      const badThinking = supportsThoughts && /thinking/i.test(errTxt);
      const badMaxTokens = /maxOutputTokens|max_output_tokens|token limit|exceeds/i.test(errTxt);
      if (badThinking || badMaxTokens) {
        res = await runStream(badThinking ? false : supportsThoughts, badMaxTokens ? 16384 : 65536);
      }
    }

    if (!res.ok) {
      const errMsg =
        res.data?.error?.message ||
        res.data?.message ||
        `Gemini returned HTTP ${res.status}`;
      return { ok: false, status: res.status, error: errMsg };
    }
    return { ok: true, reply, thinking };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await postJsonNode(
    endpoint,
    { "Content-Type": "application/json" },
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 65536,
        ...(supportsThoughts ? { thinkingConfig: { includeThoughts: true } } : {}),
      },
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
  for (const p of partsList) {
    if (typeof p?.text !== "string") continue;
    if (p.thought) emitThinking(p.text);
    else emitContent(p.text);
  }
  return { ok: true, reply, thinking };
}

function hasCanvasArtifact(replyText) {
  const text = String(replyText || "");
  if (/```(?:json-canvas|canvas-json|json-inspect|inspect-canvas|inspect|json|jsonc|css|scss|html|htm|jsx|tsx|svg|xml)?\s*[\{\[<.#a-z]/i.test(text)) {
    return true;
  }
  if (/"(?:operations|ops|actions|changes|edits|nodes|style|fill|fills|gradient|shadows|borders)"\s*:/.test(text)) {
    return true;
  }
  if (/"action"\s*:\s*"(?:create_frame|create_node|patch_node|update_node|replace_children|set_children|move_node|duplicate_node|replace_node|delete_node|create_component|add_variation|create_variation|insert_component_instance|create_instance|reset_instance|create_page|switch_page|rename_page|update_page|duplicate_page|delete_page|add_token|set_tokens|inspect_nodes|inspect_frame|inspect_pages)"/i.test(text)) {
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
  return /\b(design|create|add|make|build|generate|style|upgrade|improve|redesign|replace|dark|light|theme|color|fill|change|update|edit|modify|rewrite|rename|move|resize|delete|remove|page|screen|section|pricing|hero|card|button|navbar|footer|header|layout|padding|gap|radius|font|svg|3d|icon|logo)\b/.test(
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
  timeoutMs = 480000,
  stream = false,
  disableThinking = false,
  buildMode = "fast",
  onThinkingDelta = null,
  onContentDelta = null,
  signal = null,
}) {
  if (provider === "anthropic") {
    return callAnthropic({
      apiKey,
      model: apiModelId,
      systemPrompt,
      messages,
      attachments,
      timeoutMs,
      stream,
      onThinkingDelta,
      onContentDelta,
      signal,
    });
  }
  if (provider === "google") {
    return callGemini({
      apiKey,
      model: apiModelId,
      systemPrompt,
      messages,
      attachments,
      timeoutMs,
      stream,
      disableThinking,
      buildMode,
      onThinkingDelta,
      onContentDelta,
      signal,
    });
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
    stream,
    onThinkingDelta,
    onContentDelta,
    signal,
  });
}

async function resolveTitleForThread({
  provider,
  apiModelId,
  baseUrl,
  apiKey,
  validMessages,
  finalReply,
}) {
  const inlineTitleMatch = /"chatTitle"\s*:\s*"([^"]{2,60})"/i.exec(finalReply || "");
  if (inlineTitleMatch) return inlineTitleMatch[1].trim();
  const firstUser = validMessages.find((m) => m?.role === "user")?.text || "";
  const cleanPrompt = firstUser
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
  if (!cleanPrompt) return "";
  try {
    const titleRes = await invokeProvider({
      provider,
      apiModelId,
      baseUrl,
      apiKey,
      systemPrompt:
        "You name design assistant chat threads. Return ONLY a short 2 to 5 word title in plain text with no quotes or trailing punctuation.",
      messages: [{ role: "user", text: `Name this chat: ${cleanPrompt}` }],
      attachments: [],
      timeoutMs: 8000,
    });
    if (titleRes.ok && titleRes.reply) {
      const cleanTitle = titleRes.reply.replace(/["'`#*]/g, "").split("\n")[0].trim();
      if (cleanTitle && cleanTitle.length <= 56) return cleanTitle;
    }
  } catch {
    // fallback to client local title
  }
  return "";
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
      buildMode = "fast",
      needsTitle = false,
      stream = false,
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

    const systemPrompt = buildSystemPrompt(canvasContext, validMessages, buildMode);
    const resolvedAttachments = await resolveAttachmentImages(
      attachments,
      request.url,
      request.headers.get("cookie") || "",
    );

    const runWithKeyFailover = async (emit = null) => {
      const keyAttempts = [];
      let thinkingStartedAt = null;
      let thinkingEndedAt = null;

      for (let i = 0; i < validKeys.length; i += 1) {
        const entry = validKeys[i];
        const trimmedKey = entry.key.trim();
        if (emit && i > 0) {
          emit({ type: "stage", stage: `Retrying with key #${i + 1}…` });
        }
        let result;
        let combinedThinking = "";
        try {
          result = await invokeProvider({
            provider,
            apiModelId,
            baseUrl,
            apiKey: trimmedKey,
            systemPrompt,
            messages: validMessages,
            attachments: resolvedAttachments,
            timeoutMs: 360000,
            stream: Boolean(emit),
            buildMode,
            signal: request.signal,
            onThinkingDelta: emit
              ? (delta) => {
                  if (!thinkingStartedAt) thinkingStartedAt = Date.now();
                  combinedThinking += delta;
                  emit({ type: "thinking", delta });
                }
              : null,
            onContentDelta: emit
              ? (delta) => {
                  if (thinkingStartedAt && !thinkingEndedAt) {
                    thinkingEndedAt = Date.now();
                  }
                  emit({ type: "content", delta });
                }
              : null,
          });
        } catch (networkErr) {
          const isLocalRuntimeError =
            networkErr instanceof RangeError ||
            (networkErr instanceof TypeError &&
              !String(networkErr?.message || "").toLowerCase().includes("fetch"));
          if (isLocalRuntimeError) {
            return {
              ok: false,
              httpStatus: 500,
              error: `Request payload/runtime error: ${networkErr?.message || "Unexpected error"}. Try a smaller image if very large.`,
              keyAttempts: [],
            };
          }
          result = {
            ok: false,
            status: 502,
            error: networkErr?.message || "Network error calling AI provider",
          };
        }

        if (result.ok) {
          let finalReply = result.reply;
          let finalThinking = (combinedThinking || result.thinking || "").trim();

          if (!String(finalReply || "").trim() || (looksLikeCanvasActionRequest(validMessages) && !hasCanvasArtifact(finalReply))) {
            if (emit) emit({ type: "stage", stage: "Generating structured canvas updates…" });
            try {
              const repairMessages = [
                ...validMessages,
                ...(finalReply ? [{ role: "assistant", text: finalReply }] : []),
                {
                  role: "user",
                  text: "Your previous turn produced no executable ```json-canvas``` block, so nothing changed on the canvas. Immediately output a short 1-sentence summary AND the complete ```json-canvas ... ``` JSON block executing the requested theme tokens and canvas operations.",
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
                timeoutMs: 120000,
                stream: Boolean(emit),
                disableThinking: true,
                signal: request.signal,
                onThinkingDelta: emit
                  ? (delta) => {
                      finalThinking = `${finalThinking}${delta}`.trim();
                      emit({ type: "thinking", delta });
                    }
                  : null,
                onContentDelta: emit ? (delta) => emit({ type: "content", delta }) : null,
              });
              if (repaired.ok && String(repaired.reply || "").trim()) {
                finalReply = repaired.reply;
                if (repaired.thinking) {
                  finalThinking = `${finalThinking}\n${repaired.thinking}`.trim();
                }
              }
            } catch {
              // Keep original reply if self-repair pass fails
            }
          }

          if (!String(finalReply || "").trim()) {
            keyAttempts.push({
              keyId: entry.id,
              label: entry.label || "",
              status: "error",
              httpStatus: 502,
              error: "Model returned an empty response after thinking.",
              ok: false,
            });
            continue;
          }

          if (thinkingStartedAt && !thinkingEndedAt) {
            thinkingEndedAt = Date.now();
          }
          const thinkingDurationMs =
            thinkingStartedAt && thinkingEndedAt && thinkingEndedAt >= thinkingStartedAt
              ? thinkingEndedAt - thinkingStartedAt
              : null;

          const suggestedTitle = needsTitle
            ? await resolveTitleForThread({
                provider,
                apiModelId,
                baseUrl,
                apiKey: trimmedKey,
                validMessages,
                finalReply,
              })
            : "";

          keyAttempts.push({
            keyId: entry.id,
            label: entry.label || "",
            status: "ready",
            ok: true,
          });
          return {
            ok: true,
            reply: finalReply,
            thinking: finalThinking,
            thinkingDurationMs,
            suggestedTitle,
            usedKeyId: entry.id,
            failoverUsed: keyAttempts.length > 1,
            keyAttempts,
          };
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
      return {
        ok: false,
        httpStatus: 502,
        error:
          keyAttempts.length > 1
            ? `All ${keyAttempts.length} API keys failed. Last error: ${lastAttempt?.error || "Unknown error"}`
            : lastAttempt?.error || "API request failed",
        keyAttempts,
      };
    };

    if (stream) {
      const encoder = new TextEncoder();
      const readable = new ReadableStream({
        async start(controller) {
          const emit = (payload) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
            } catch {
              // client closed stream
            }
          };
          const keepaliveTimer = setInterval(() => {
            try {
              controller.enqueue(encoder.encode(": keepalive\n\n"));
            } catch {
              clearInterval(keepaliveTimer);
            }
          }, 15000);
          emit({ type: "stage", stage: "Thinking…" });
          let outcome;
          try {
            outcome = await runWithKeyFailover(emit);
          } finally {
            clearInterval(keepaliveTimer);
          }
          if (outcome?.ok) {
            emit({ type: "done", ...outcome });
          } else {
            emit({ type: "error", ...(outcome || { ok: false, error: "Stream failed" }) });
          }
          try {
            controller.close();
          } catch {
            // already closed
          }
        },
      });
      return new Response(readable, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const outcome = await runWithKeyFailover(null);
    if (outcome.ok) {
      return NextResponse.json(outcome);
    }
    return NextResponse.json(
      { ok: false, error: outcome.error, keyAttempts: outcome.keyAttempts },
      { status: outcome.httpStatus || 502 },
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Unexpected AI chat error" },
      { status: 500 },
    );
  }
}
