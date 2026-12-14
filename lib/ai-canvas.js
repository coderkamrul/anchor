/**
 * Pure client-safe AI <-> Canvas bridge helpers.
 *
 * Converts open document selection/page context into a compact JSON payload
 * for any LLM, extracts ```json-canvas``` or ```svg``` blocks from AI replies,
 * and applies create/patch/delete/token operations directly onto the canvas.
 */

import * as G from "./geometry.js";

const imageDimensionsByUrl = new Map();
const imageDimensionsByNodeId = new Map();
const pendingImageProbes = new Set();

function isLargeDataUrl(url) {
  return typeof url === "string" && url.startsWith("data:") && url.length > 220;
}

function safeDisplayUrl(url) {
  if (!url || typeof url !== "string") return undefined;
  if (isLargeDataUrl(url)) {
    const mimeMatch = url.match(/^data:([^;,]+)/i);
    return `[data-url:${mimeMatch?.[1] || "image"}:${url.length}chars]`;
  }
  return url;
}

/**
 * Cache intrinsic dimensions for an image URL/asset/node so AI context and
 * proportional resizing know exact naturalWidth/naturalHeight synchronously.
 */
export function recordImageIntrinsicSize(urlOrKey, width, height, nodeId = null) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const entry = {
    naturalWidth: Math.round(w),
    naturalHeight: Math.round(h),
    aspectRatio: Number((w / h).toFixed(4)),
  };
  if (urlOrKey) imageDimensionsByUrl.set(String(urlOrKey), entry);
  if (nodeId) imageDimensionsByNodeId.set(String(nodeId), entry);
  return entry;
}

/**
 * Start a non-blocking image load in the browser to capture intrinsic dimensions.
 */
export function probeImageIntrinsicSize(url, nodeId = null) {
  if (!url || typeof Image === "undefined") return null;
  const urlKey = String(url);
  const cached = imageDimensionsByUrl.get(urlKey);
  if (cached) {
    if (nodeId) imageDimensionsByNodeId.set(String(nodeId), cached);
    return cached;
  }
  if (!pendingImageProbes.has(urlKey)) {
    pendingImageProbes.add(urlKey);
    try {
      const img = new Image();
      img.onload = () => {
        pendingImageProbes.delete(urlKey);
        recordImageIntrinsicSize(urlKey, img.naturalWidth, img.naturalHeight, nodeId);
      };
      img.onerror = () => {
        pendingImageProbes.delete(urlKey);
      };
      img.src = urlKey;
    } catch {
      pendingImageProbes.delete(urlKey);
    }
  }
  return null;
}

function readDomImageDimensions(nodeId) {
  if (typeof document === "undefined" || !nodeId) return null;
  try {
    const el = document.querySelector(`[data-node-id="${String(nodeId).replace(/"/g, '\\"')}"]`);
    if (!el) return null;
    const imgEl = el.tagName === "IMG" ? el : el.querySelector("img");
    if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      return recordImageIntrinsicSize(imgEl.currentSrc || imgEl.src || null, imgEl.naturalWidth, imgEl.naturalHeight, nodeId);
    }
  } catch {
    return null;
  }
  return null;
}

function readDomRenderedBox(nodeId) {
  if (typeof document === "undefined" || !nodeId) return null;
  try {
    const el = document.querySelector(`[data-node-id="${String(nodeId).replace(/"/g, '\\"')}"]`);
    if (!el) return null;
    const w = el.offsetWidth || el.clientWidth || 0;
    const h = el.offsetHeight || el.clientHeight || 0;
    if (w > 0 || h > 0) return { w, h };
  } catch {
    return null;
  }
  return null;
}

function resolveNodeImageInfo(node, assets = null) {
  if (!node) return null;
  const fillsList = Array.isArray(node.style?.fills) ? node.style.fills : [];
  const imgFill =
    fillsList.find((f) => f && f.kind === "image" && f.visible !== false) ||
    (node.style?.fill?.kind === "image" ? node.style.fill : null);
  const assetId = node.image?.assetId || imgFill?.assetId || null;
  const resolvedUrl =
    (assetId && assets?.[assetId]) ||
    node.image?.url ||
    imgFill?.url ||
    node.src ||
    null;

  if (!resolvedUrl && !assetId && node.type !== "image") return null;

  const fit = imgFill?.fit || node.image?.fit || node.style?.fill?.fit || "cover";
  let dims = null;

  const storedW = Number(node.image?.naturalWidth ?? imgFill?.naturalWidth);
  const storedH = Number(node.image?.naturalHeight ?? imgFill?.naturalHeight);
  if (Number.isFinite(storedW) && Number.isFinite(storedH) && storedW > 0 && storedH > 0) {
    dims = recordImageIntrinsicSize(resolvedUrl || assetId, storedW, storedH, node.id);
  }
  if (!dims && node.id && imageDimensionsByNodeId.has(node.id)) {
    dims = imageDimensionsByNodeId.get(node.id);
  }
  if (!dims && resolvedUrl && imageDimensionsByUrl.has(String(resolvedUrl))) {
    dims = imageDimensionsByUrl.get(String(resolvedUrl));
  }
  if (!dims && assetId && imageDimensionsByUrl.has(String(assetId))) {
    dims = imageDimensionsByUrl.get(String(assetId));
  }
  if (!dims && node.id) {
    dims = readDomImageDimensions(node.id);
  }
  if (!dims && resolvedUrl) {
    probeImageIntrinsicSize(resolvedUrl, node.id);
  }

  return {
    ...(assetId ? { assetId } : {}),
    ...(resolvedUrl ? { url: safeDisplayUrl(resolvedUrl) } : {}),
    rawUrl: resolvedUrl,
    fit,
    ...(dims
      ? {
          naturalWidth: dims.naturalWidth,
          naturalHeight: dims.naturalHeight,
          aspectRatio: dims.aspectRatio,
        }
      : {}),
  };
}

/**
 * Preload intrinsic naturalWidth/naturalHeight for images inside selected
 * subtrees before building LLM context so height/aspect calculations succeed
 * immediately even if the user just pasted or opened the document.
 */
export async function preloadCanvasImageDimensions(st, timeoutMs = 600) {
  if (typeof Image === "undefined" || !st?.doc?.nodes) return;
  const nodes = st.doc.nodes;
  const assets = st.doc.assets || {};
  const targets = [];
  const seenIds = new Set();
  const stack = [...(st.selection || [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seenIds.has(id) || !nodes[id]) continue;
    seenIds.add(id);
    const info = resolveNodeImageInfo(nodes[id], assets);
    if (info?.rawUrl && !info.naturalWidth) {
      targets.push({ url: info.rawUrl, nodeId: id, assetId: info.assetId });
    }
    for (const cid of nodes[id].childIds || []) stack.push(cid);
  }
  if (targets.length === 0) return;

  await Promise.all(
    targets.map(
      ({ url, nodeId, assetId }) =>
        new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          const timer = setTimeout(finish, timeoutMs);
          try {
            const img = new Image();
            img.onload = () => {
              clearTimeout(timer);
              recordImageIntrinsicSize(url, img.naturalWidth, img.naturalHeight, nodeId);
              if (assetId) recordImageIntrinsicSize(assetId, img.naturalWidth, img.naturalHeight, nodeId);
              finish();
            };
            img.onerror = () => {
              clearTimeout(timer);
              finish();
            };
            img.src = url;
          } catch {
            clearTimeout(timer);
            finish();
          }
        }),
    ),
  );
}

const NODE_TYPES = new Set([
  "frame",
  "rect",
  "ellipse",
  "text",
  "image",
  "path",
  "svg",
  "shader",
  "video",
  "input",
  "group",
]);

function mapNodeType(rawType) {
  const t = String(rawType || "frame").toLowerCase().trim();
  if (NODE_TYPES.has(t)) return t;
  if (["textarea", "select", "checkbox", "radio", "switch", "toggle", "field"].includes(t)) {
    return "input";
  }
  if (["h1", "h2", "h3", "h4", "h5", "h6", "p", "span", "label", "heading", "paragraph", "typography"].includes(t)) {
    return "text";
  }
  if (["box", "section", "card", "button", "btn", "badge", "pill", "container", "div", "nav", "header", "footer", "row", "column", "stack", "grid"].includes(t)) {
    return "frame";
  }
  if (["circle", "oval", "dot"].includes(t)) return "ellipse";
  if (["rectangle", "square", "divider", "line"].includes(t)) return "rect";
  if (["vector", "icon"].includes(t)) return "svg";
  return "frame";
}

function nextId(doc) {
  let n = Object.keys(doc.nodes || {}).length + 1;
  while (doc.nodes?.[`node-${n}`]) n += 1;
  return `node-${n}`;
}

function nextName(doc, type) {
  const base = type.charAt(0).toUpperCase() + type.slice(1);
  let count = 1;
  for (const node of Object.values(doc.nodes || {})) {
    if (node?.type === type) count += 1;
  }
  return `${base} ${count}`;
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeSize(val, fallbackKind = "fixed", fallbackPx = 100, isRoot = false) {
  if (val == null) return { kind: fallbackKind, px: fallbackPx };
  if (typeof val === "number") return { kind: "fixed", px: Math.max(0, val) };
  if (val === "fill" || val === "100%") {
    return isRoot ? { kind: "fixed", px: fallbackPx } : { kind: "fill" };
  }
  if (val === "fit" || val === "hug" || val === "auto") return { kind: "fit" };
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed.endsWith("px")) {
      const px = parseFloat(trimmed);
      if (Number.isFinite(px)) return { kind: "fixed", px: Math.max(0, px) };
    }
    const px = parseFloat(trimmed);
    if (Number.isFinite(px)) return { kind: "fixed", px: Math.max(0, px) };
  }
  if (typeof val === "object") {
    if (val.kind === "fill") return isRoot ? { kind: "fixed", px: fallbackPx } : { kind: "fill" };
    if (val.kind === "fit" || val.kind === "hug" || val.kind === "auto") return { kind: "fit" };
    if (val.px != null) return { kind: "fixed", px: Math.max(0, num(val.px, fallbackPx)) };
  }
  return { kind: fallbackKind, px: fallbackPx };
}

function normalizeOpacityValue(raw, fallback = 1) {
  if (raw == null) return fallback;
  if (typeof raw === "string") {
    const t = raw.trim();
    if (t.endsWith("%")) {
      const p = parseFloat(t);
      return Number.isFinite(p) ? Math.min(1, Math.max(0, p / 100)) : fallback;
    }
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n > 1 && n <= 100) return Math.min(1, Math.max(0, n / 100));
  return Math.min(1, Math.max(0, n));
}

function splitCssTopLevelCommas(str) {
  const parts = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseCssGradientString(css) {
  const s = String(css || "").trim();
  const match = /^(linear-gradient|radial-gradient|conic-gradient)\s*\(([\s\S]+)\)$/i.exec(s);
  if (!match) return null;
  const fn = match[1].toLowerCase();
  const gradientType = fn.startsWith("radial") ? "radial" : fn.startsWith("conic") ? "conic" : "linear";
  const args = splitCssTopLevelCommas(match[2]);
  if (args.length === 0) return null;

  let angle = gradientType === "linear" ? 180 : 90;
  let stopStartIdx = 0;
  const first = args[0].toLowerCase();
  const degMatch = /^(-?\d+(?:\.\d+)?)\s*deg$/.exec(first);
  const fromDegMatch = /^from\s+(-?\d+(?:\.\d+)?)\s*deg\b/.exec(first);
  if (degMatch) {
    angle = Number(degMatch[1]);
    stopStartIdx = 1;
  } else if (fromDegMatch) {
    angle = Number(fromDegMatch[1]);
    stopStartIdx = 1;
  } else if (first.startsWith("to ")) {
    const dirMap = {
      "to top": 0,
      "to top right": 45,
      "to right top": 45,
      "to right": 90,
      "to bottom right": 135,
      "to right bottom": 135,
      "to bottom": 180,
      "to bottom left": 225,
      "to left bottom": 225,
      "to left": 270,
      "to top left": 315,
      "to left top": 315,
    };
    if (dirMap[first] != null) angle = dirMap[first];
    stopStartIdx = 1;
  } else if (gradientType === "radial" && /^(circle|ellipse|closest-|farthest-|at\s)/.test(first)) {
    stopStartIdx = 1;
  }

  const rawStops = args.slice(stopStartIdx);
  const stops = rawStops
    .map((entry, idx) => {
      const posMatch = /\s+(-?\d+(?:\.\d+)?)%\s*$/.exec(entry);
      const colorPart = (posMatch ? entry.slice(0, posMatch.index) : entry).trim();
      const at = posMatch
        ? Number(posMatch[1])
        : rawStops.length <= 1
          ? 0
          : Math.round((idx * 100) / (rawStops.length - 1));
      if (!colorPart) return null;
      return { color: colorPart, at };
    })
    .filter(Boolean);

  if (stops.length === 0) return null;
  return { kind: "gradient", gradientType, angle, stops };
}

function normalizeGradientPaint(raw) {
  if (typeof raw === "string") {
    return parseCssGradientString(raw);
  }
  if (!raw || typeof raw !== "object") return null;

  if (typeof raw.css === "string" && !Array.isArray(raw.stops) && !Array.isArray(raw.colors)) {
    const parsedCss = parseCssGradientString(raw.css);
    if (parsedCss) {
      return {
        ...parsedCss,
        ...(raw.blendMode ? { blendMode: raw.blendMode } : {}),
        ...(raw.visible === false || raw.hidden ? { hidden: true, visible: false } : {}),
      };
    }
    return { kind: "gradient", gradientType: raw.gradientType || "linear", css: raw.css };
  }

  const rawKind = String(raw.kind || "").toLowerCase();
  const rawType = String(raw.gradientType || raw.type || "").toLowerCase();
  const combinedType = rawType || (rawKind !== "gradient" ? rawKind : "linear");
  const gradientType = combinedType.includes("radial")
    ? "radial"
    : combinedType.includes("conic")
      ? "conic"
      : "linear";

  const angleRaw = raw.angle ?? raw.deg ?? raw.directionDeg ?? raw.rotation;
  const angle = Number.isFinite(Number(angleRaw)) ? Number(angleRaw) : 135;

  const srcStops = Array.isArray(raw.stops)
    ? raw.stops
    : Array.isArray(raw.colorStops)
      ? raw.colorStops
      : Array.isArray(raw.colors)
        ? raw.colors
        : [];

  if (srcStops.length === 0) return null;

  const stops = srcStops
    .map((s, idx) => {
      if (typeof s === "string") {
        const at = srcStops.length <= 1 ? 0 : Math.round((idx * 100) / (srcStops.length - 1));
        return { color: s, at };
      }
      if (!s || typeof s !== "object" || !s.color) return null;
      let at = s.at ?? s.position ?? s.pos ?? s.pct ?? s.stop;
      if (at == null && s.offset != null) {
        const n = Number(s.offset);
        at = Number.isFinite(n) ? (n >= 0 && n <= 1 ? Math.round(n * 100) : Math.round(n)) : null;
      }
      if (at == null || !Number.isFinite(Number(at))) {
        at = srcStops.length <= 1 ? 0 : Math.round((idx * 100) / (srcStops.length - 1));
      }
      const alpha =
        s.alpha != null
          ? normalizeOpacityValue(s.alpha, 1)
          : s.opacity != null
            ? normalizeOpacityValue(s.opacity, 1)
            : undefined;
      return {
        color: s.color,
        at: Math.max(0, Math.min(100, Number(at))),
        ...(alpha != null && alpha < 1 ? { alpha } : {}),
        ...(typeof s.midpoint === "number" ? { midpoint: s.midpoint } : {}),
      };
    })
    .filter(Boolean);

  if (stops.length === 0) return null;

  return {
    kind: "gradient",
    gradientType,
    angle,
    stops,
    ...(raw.blendMode ? { blendMode: raw.blendMode } : {}),
    ...(raw.visible === false || raw.hidden ? { hidden: true, visible: false } : {}),
  };
}

function resolveTokenRefId(rawRef, docTokens = []) {
  if (!rawRef) return null;
  if (!Array.isArray(docTokens) || docTokens.length === 0) return String(rawRef);
  const exact = docTokens.find((t) => t?.id === rawRef);
  if (exact) return exact.id;
  const clean = String(rawRef).trim().toLowerCase();
  const byName = docTokens.find((t) => String(t?.name || "").trim().toLowerCase() === clean);
  return byName ? byName.id : String(rawRef);
}

function normalizeSingleFill(raw, docTokens = []) {
  if (raw == null || raw === "none" || raw === "transparent") return null;
  if (Array.isArray(raw)) {
    return raw.length > 0 ? normalizeSingleFill(raw[0], docTokens) : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^(linear|radial|conic)-gradient\(/i.test(trimmed)) {
      return parseCssGradientString(trimmed);
    }
    return { kind: "solid", color: trimmed };
  }
  if (typeof raw === "object") {
    const kind = String(raw.kind || raw.type || "").toLowerCase();
    const sharedMeta = {
      ...(raw.blendMode ? { blendMode: raw.blendMode } : {}),
      ...(raw.visible === false || raw.hidden ? { hidden: true, visible: false } : {}),
    };
    if (
      kind === "gradient" ||
      kind === "linear" ||
      kind === "radial" ||
      kind === "conic" ||
      kind === "linear-gradient" ||
      kind === "radial-gradient" ||
      kind === "conic-gradient" ||
      Array.isArray(raw.stops) ||
      Array.isArray(raw.colorStops) ||
      Array.isArray(raw.colors) ||
      typeof raw.css === "string"
    ) {
      return normalizeGradientPaint(raw);
    }
    if (raw.gradient && typeof raw.gradient === "object") {
      return normalizeGradientPaint({ ...raw.gradient, ...sharedMeta });
    }
    if (kind === "token" || raw.tokenId || raw.tokenName) {
      const tid = resolveTokenRefId(raw.tokenId || raw.tokenName || raw.token, docTokens);
      return tid ? { kind: "token", tokenId: tid, ...sharedMeta } : null;
    }
    if (kind === "image" || raw.assetId || raw.url) {
      return {
        kind: "image",
        ...(raw.assetId ? { assetId: raw.assetId } : {}),
        ...(raw.url ? { url: raw.url } : {}),
        fit: raw.fit || "cover",
        ...sharedMeta,
      };
    }
    if (kind === "solid" || raw.color) {
      const c = String(raw.color || "#FFFFFF").trim();
      if (/^(linear|radial|conic)-gradient\(/i.test(c)) {
        return normalizeGradientPaint({ css: c, ...sharedMeta });
      }
      const alpha =
        raw.alpha != null
          ? normalizeOpacityValue(raw.alpha, 1)
          : raw.opacity != null
            ? normalizeOpacityValue(raw.opacity, 1)
            : undefined;
      return {
        kind: "solid",
        color: c,
        ...(alpha != null && alpha < 1 ? { alpha } : {}),
        ...sharedMeta,
      };
    }
  }
  return null;
}

function normalizeFillsList(raw, docTokens = []) {
  if (raw == null || raw === "none" || raw === "transparent") return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => normalizeSingleFill(item, docTokens)).filter(Boolean);
  }
  const single = normalizeSingleFill(raw, docTokens);
  return single ? [single] : [];
}

function normalizeRadiusValue(raw, docTokens = []) {
  if (raw == null) return undefined;
  if (typeof raw === "number") return Math.max(0, raw);
  if (typeof raw === "string") {
    const px = parseFloat(raw);
    return Number.isFinite(px) ? Math.max(0, px) : undefined;
  }
  if (Array.isArray(raw)) {
    return {
      tl: Math.max(0, num(raw[0], 0)),
      tr: Math.max(0, num(raw[1] ?? raw[0], 0)),
      br: Math.max(0, num(raw[2] ?? raw[0], 0)),
      bl: Math.max(0, num(raw[3] ?? raw[1] ?? raw[0], 0)),
    };
  }
  if (typeof raw === "object") {
    if (raw.tokenId || raw.tokenName) {
      return { tokenId: resolveTokenRefId(raw.tokenId || raw.tokenName, docTokens) };
    }
    return {
      tl: Math.max(0, num(raw.tl ?? raw.topLeft, 0)),
      tr: Math.max(0, num(raw.tr ?? raw.topRight, 0)),
      br: Math.max(0, num(raw.br ?? raw.bottomRight, 0)),
      bl: Math.max(0, num(raw.bl ?? raw.bottomLeft, 0)),
    };
  }
  return undefined;
}

function normalizeBorderEntry(b, docTokens = []) {
  if (!b || b === "none") return null;
  if (typeof b === "string") {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s+(solid|dashed|dotted|double)\s+(.+?)\s*$/i.exec(b);
    if (!m) return null;
    const w = Number(m[1]);
    if (!(w > 0)) return null;
    return {
      width: w,
      style: m[2].toLowerCase(),
      side: "all",
      color: m[3].trim(),
      paint: { kind: "solid", color: m[3].trim() },
    };
  }
  if (typeof b !== "object") return null;
  const width = num(b.width, 1);
  if (width <= 0 && !b.hidden) return null;
  const paint = b.paint
    ? normalizeSingleFill(b.paint, docTokens)
    : b.color
      ? normalizeSingleFill({ color: b.color, alpha: b.alpha ?? b.opacity }, docTokens)
      : { kind: "solid", color: "#E4E4E7" };
  const color = paint?.color || b.color || "#E4E4E7";
  const alpha =
    b.alpha != null
      ? normalizeOpacityValue(b.alpha, 1)
      : b.opacity != null
        ? normalizeOpacityValue(b.opacity, 1)
        : undefined;
  return {
    width,
    style: b.style || "solid",
    side: (b.side || "all").toLowerCase(),
    color,
    paint: paint || { kind: "solid", color },
    ...(alpha != null && alpha < 1 ? { alpha } : {}),
    ...(b.hidden ? { hidden: true } : {}),
  };
}

function normalizeBordersList(raw, docTokens = []) {
  if (raw == null || raw === "none") return [];
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr.map((b) => normalizeBorderEntry(b, docTokens)).filter(Boolean);
}

function normalizeOutlineEntry(raw, docTokens = []) {
  if (!raw || raw === "none") return null;
  if (typeof raw === "string") {
    const b = normalizeBorderEntry(raw, docTokens);
    return b ? { width: b.width, style: b.style, offset: 0, paint: b.paint } : null;
  }
  if (typeof raw !== "object") return null;
  const width = num(raw.width, 1);
  if (width <= 0 && !raw.hidden) return null;
  const paint = raw.paint
    ? normalizeSingleFill(raw.paint, docTokens)
    : raw.color
      ? normalizeSingleFill({ color: raw.color, alpha: raw.alpha ?? raw.opacity }, docTokens)
      : { kind: "solid", color: "#6366F1" };
  return {
    width,
    style: raw.style || "solid",
    offset: num(raw.offset, 0),
    paint: paint || { kind: "solid", color: "#6366F1" },
    ...(raw.hidden ? { hidden: true } : {}),
  };
}

function parseCssShadowString(css) {
  const parts = splitCssTopLevelCommas(String(css || ""));
  return parts
    .map((entry) => {
      const tokens = entry.trim();
      if (!tokens || tokens === "none") return null;
      const isInset = /\binset\b/i.test(tokens);
      const cleaned = tokens.replace(/\binset\b/gi, "").trim();
      const colorMatch = /(rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|#[0-9a-f]{3,8})/i.exec(cleaned);
      const color = colorMatch ? colorMatch[1] : "#000000";
      const rest = colorMatch ? cleaned.replace(colorMatch[0], " ") : cleaned;
      const nums = rest
        .trim()
        .split(/\s+/)
        .map((v) => parseFloat(v))
        .filter((v) => Number.isFinite(v));
      if (nums.length < 2) return null;
      return {
        x: nums[0] ?? 0,
        y: nums[1] ?? 0,
        blur: Math.max(0, nums[2] ?? 0),
        spread: nums[3] ?? 0,
        color,
        alpha: colorMatch ? 1 : 0.25,
        ...(isInset ? { inset: true } : {}),
      };
    })
    .filter(Boolean);
}

function normalizeShadowList(raw) {
  if (raw == null || raw === "none") return [];
  if (typeof raw === "string") return parseCssShadowString(raw);
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr
    .map((sh) => {
      if (!sh || typeof sh !== "object") return null;
      const alphaRaw = sh.alpha ?? sh.opacity;
      return {
        x: num(sh.x ?? sh.offsetX, 0),
        y: num(sh.y ?? sh.offsetY, 4),
        blur: Math.max(0, num(sh.blur ?? sh.blurRadius, 12)),
        spread: num(sh.spread ?? sh.spreadRadius, 0),
        color: sh.color || "#000000",
        alpha: alphaRaw != null ? normalizeOpacityValue(alphaRaw, 0.25) : 0.25,
        ...(sh.hidden ? { hidden: true } : {}),
      };
    })
    .filter(Boolean);
}

function normalizeFilterSet(raw) {
  if (!raw || raw === "none") return null;
  if (typeof raw === "string") {
    const out = {};
    const rx = /([a-z-]+)\(\s*(-?\d+(?:\.\d+)?)(px|%|deg)?\s*\)/gi;
    let m;
    while ((m = rx.exec(raw)) !== null) {
      const fn = m[1].toLowerCase();
      let val = Number(m[2]);
      const unit = (m[3] || "").toLowerCase();
      if (unit === "%" && val <= 3 && !fn.includes("blur")) {
        // leave % as percentage number
      } else if (!unit && ["brightness", "contrast", "saturate", "grayscale", "invert", "sepia"].includes(fn) && val <= 3) {
        val = Math.round(val * 100);
      }
      const key = fn === "hue-rotate" ? "hueRotate" : fn;
      out[key] = val;
    }
    return Object.keys(out).length > 0 ? out : null;
  }
  if (typeof raw === "object") {
    const out = {};
    const map = {
      blur: "blur",
      brightness: "brightness",
      contrast: "contrast",
      grayscale: "grayscale",
      hueRotate: "hueRotate",
      "hue-rotate": "hueRotate",
      invert: "invert",
      saturate: "saturate",
      sepia: "sepia",
    };
    for (const [k, v] of Object.entries(raw)) {
      const targetKey = map[k];
      if (!targetKey || v == null) continue;
      const parsed = typeof v === "string" ? parseFloat(v) : Number(v);
      if (Number.isFinite(parsed)) out[targetKey] = parsed;
    }
    return Object.keys(out).length > 0 ? out : null;
  }
  return null;
}

function buildNormalizedStylePatch(rawStyle = {}, extra = {}, docTokens = []) {
  const s = rawStyle && typeof rawStyle === "object" ? rawStyle : {};
  const out = {};

  const rawFill =
    extra.fills !== undefined
      ? extra.fills
      : extra.fill !== undefined
        ? extra.fill
        : extra.gradient !== undefined
          ? extra.gradient
          : extra.background !== undefined
            ? extra.background
            : extra.backgroundColor !== undefined
              ? extra.backgroundColor
              : extra.backgroundImage !== undefined
                ? extra.backgroundImage
                : s.fills !== undefined
                  ? s.fills
                  : s.fill !== undefined
                    ? s.fill
                    : s.gradient !== undefined
                      ? s.gradient
                      : s.background !== undefined
                        ? s.background
                        : s.backgroundColor !== undefined
                          ? s.backgroundColor
                          : s.backgroundImage;

  if (rawFill !== undefined) {
    const fills = normalizeFillsList(rawFill, docTokens);
    out.fills = fills;
    out.fill = fills[0] || null;
  }

  const rawRadius = s.radius ?? s.borderRadius ?? extra.radius ?? extra.borderRadius;
  if (rawRadius !== undefined) {
    const r = normalizeRadiusValue(rawRadius, docTokens);
    if (r !== undefined) out.radius = r;
  }

  const rawBorders =
    s.borders !== undefined
      ? s.borders
      : s.border !== undefined
        ? s.border
        : extra.borders !== undefined
          ? extra.borders
          : extra.border;
  if (rawBorders !== undefined) {
    const borders = normalizeBordersList(rawBorders, docTokens);
    out.borders = borders;
    out.border = borders[0] || null;
  }

  const rawOutline = s.outline !== undefined ? s.outline : extra.outline;
  if (rawOutline !== undefined) {
    out.outline = normalizeOutlineEntry(rawOutline, docTokens);
  }

  const rawShadow = s.shadows ?? s.shadow ?? s.boxShadow ?? extra.shadows ?? extra.shadow ?? extra.boxShadow;
  if (rawShadow !== undefined) {
    const shadows = normalizeShadowList(rawShadow);
    const dropShadows = shadows.filter((sh) => !sh.inset);
    const insetFromBox = shadows.filter((sh) => sh.inset).map(({ inset: _i, ...rest }) => rest);
    out.shadows = dropShadows;
    out.shadow = dropShadows;
    if (insetFromBox.length > 0 && s.innerShadows === undefined && s.innerShadow === undefined) {
      out.innerShadows = insetFromBox;
      out.innerShadow = insetFromBox;
    }
  }

  const rawInnerShadow = s.innerShadows ?? s.innerShadow ?? extra.innerShadows ?? extra.innerShadow;
  if (rawInnerShadow !== undefined) {
    const inner = normalizeShadowList(rawInnerShadow);
    out.innerShadows = inner;
    out.innerShadow = inner;
  }

  if (s.shadowType || extra.shadowType) {
    out.shadowType = (s.shadowType || extra.shadowType) === "drop" ? "drop" : "box";
  }

  const rawFilters = s.filters ?? s.filter ?? extra.filters ?? extra.filter;
  if (rawFilters !== undefined) {
    out.filters = normalizeFilterSet(rawFilters) || {};
  }

  const rawBackdrop =
    s.backdropFilters ?? s.backdropFilter ?? extra.backdropFilters ?? extra.backdropFilter;
  if (rawBackdrop !== undefined) {
    out.backdropFilters = normalizeFilterSet(rawBackdrop) || {};
  }

  const rawBlend = s.blendMode ?? s.mixBlendMode ?? extra.blendMode ?? extra.mixBlendMode;
  if (rawBlend !== undefined) {
    out.blendMode = String(rawBlend || "normal");
  }

  const rawOpacity = s.opacity ?? extra.opacity;
  if (rawOpacity !== undefined) {
    out.opacity = normalizeOpacityValue(rawOpacity, 1);
  }

  if (s.overflow !== undefined) out.overflow = s.overflow;
  if (s.borderStyle !== undefined) out.borderStyle = s.borderStyle;
  if (s.color !== undefined) out.color = s.color;

  return out;
}

function normalizeLayout(raw) {
  if (!raw || typeof raw !== "object") return { mode: "none" };
  const rawMode = String(raw.mode || "").toLowerCase();
  const isImplicitFlex = !rawMode && (raw.direction || raw.gap != null || raw.padding != null);
  if (rawMode === "flex" || isImplicitFlex) {
    const rawPad = raw.padding;
    const pad =
      typeof rawPad === "number"
        ? { t: rawPad, r: rawPad, b: rawPad, l: rawPad }
        : Array.isArray(rawPad)
          ? {
              t: rawPad[0] ?? 0,
              r: rawPad[1] ?? rawPad[0] ?? 0,
              b: rawPad[2] ?? rawPad[0] ?? 0,
              l: rawPad[3] ?? rawPad[1] ?? rawPad[0] ?? 0,
            }
          : rawPad || {};
    const normAlignMain = (v) => {
      const s = String(v || "").toLowerCase().trim();
      if (s === "space-between" || s === "spacebetween" || s === "between") return "space-between";
      if (s === "space-around" || s === "spacearound" || s === "around") return "space-around";
      if (s === "space-evenly" || s === "spaceevenly" || s === "evenly") return "space-evenly";
      if (s === "center") return "center";
      if (s === "end" || s === "flex-end" || s === "right" || s === "bottom") return "end";
      return "start";
    };
    const normAlignCross = (v) => {
      const s = String(v || "").toLowerCase().trim();
      if (s === "center") return "center";
      if (s === "end" || s === "flex-end" || s === "right" || s === "bottom") return "end";
      if (s === "stretch") return "stretch";
      if (s === "baseline") return "baseline";
      return "start";
    };
    return {
      mode: "flex",
      direction: raw.direction === "row" ? "row" : "column",
      gap: Math.max(0, num(raw.gap, 12)),
      alignMain: normAlignMain(raw.alignMain ?? raw.justify ?? raw.justifyContent),
      alignCross: normAlignCross(raw.alignCross ?? raw.align ?? raw.alignItems),
      wrap: Boolean(raw.wrap),
      padding: {
        t: Math.max(0, num(pad.t ?? pad.top ?? pad.v ?? 0)),
        r: Math.max(0, num(pad.r ?? pad.right ?? pad.h ?? 0)),
        b: Math.max(0, num(pad.b ?? pad.bottom ?? pad.v ?? 0)),
        l: Math.max(0, num(pad.l ?? pad.left ?? pad.h ?? 0)),
      },
      ...(raw.flexGrow != null ? { flexGrow: Number(raw.flexGrow) } : {}),
      ...(raw.flexShrink != null ? { flexShrink: Number(raw.flexShrink) } : {}),
      ...(raw.alignSelf ? { alignSelf: String(raw.alignSelf) } : {}),
    };
  }
  if (rawMode === "grid") {
    const rawPad = raw.padding;
    const pad =
      typeof rawPad === "number"
        ? { t: rawPad, r: rawPad, b: rawPad, l: rawPad }
        : rawPad || {};
    const cols = Array.isArray(raw.grid?.columns)
      ? raw.grid.columns
      : Array.from({ length: Math.max(1, num(raw.columns, 2)) }, () => ({ size: "1fr" }));
    return {
      mode: "grid",
      padding: {
        t: Math.max(0, num(pad.t ?? pad.top ?? pad.v ?? 0)),
        r: Math.max(0, num(pad.r ?? pad.right ?? pad.h ?? 0)),
        b: Math.max(0, num(pad.b ?? pad.bottom ?? pad.v ?? 0)),
        l: Math.max(0, num(pad.l ?? pad.left ?? pad.h ?? 0)),
      },
      grid: {
        columns: cols,
        rows: Array.isArray(raw.grid?.rows) ? raw.grid.rows : [{ size: "auto" }],
        colGap: Math.max(0, num(raw.grid?.colGap ?? raw.gap, 16)),
        rowGap: Math.max(0, num(raw.grid?.rowGap ?? raw.gap, 16)),
        autoFlow: raw.grid?.autoFlow || "row",
      },
    };
  }
  return { mode: "none" };
}

function normalizeStyle(rawStyle = {}, type, spec = {}, parentId = null, docTokens = []) {
  const normalized = buildNormalizedStylePatch(rawStyle, spec, docTokens);

  if (normalized.fills === undefined) {
    let defaultFill = null;
    if (type === "video") {
    const v = spec.video && typeof spec.video === "object" ? spec.video : {};
    const vidUrl = String(v.url || spec.videoUrl || spec.src || "").trim();
    node.video = {
      url: vidUrl,
      ...(v.assetId ? { assetId: v.assetId } : {}),
      ...(v.poster ? { poster: String(v.poster) } : {}),
      fit: v.fit || rawFit || "cover",
      autoplay: v.autoplay !== undefined ? Boolean(v.autoplay) : true,
      loop: v.loop !== undefined ? Boolean(v.loop) : true,
      muted: v.muted !== undefined ? Boolean(v.muted) : true,
      controls: Boolean(v.controls),
      playsInline: v.playsInline !== undefined ? Boolean(v.playsInline) : true,
      playbackRate: v.playbackRate != null ? Number(v.playbackRate) : 1,
      scrollPlay: Boolean(v.scrollPlay),
      ...(v.scrollStart ? { scrollStart: String(v.scrollStart) } : {}),
      ...(v.scrollEnd ? { scrollEnd: String(v.scrollEnd) } : {}),
      ...(v.scrollScrub != null ? { scrollScrub: Number(v.scrollScrub) } : {}),
      ...(v.scrollPin !== undefined ? { scrollPin: Boolean(v.scrollPin) } : {}),
      ...(v.overlay && typeof v.overlay === "object" ? { overlay: { ...v.overlay } } : {}),
    };
  }

  if (type === "frame") {
      defaultFill = parentId == null ? { kind: "solid", color: "#FFFFFF" } : null;
    } else if (type === "rect" || type === "ellipse") {
      defaultFill = { kind: "solid", color: "#E4E4E7" };
    } else if (type === "text") {
      defaultFill = { kind: "solid", color: spec.text?.color || "#171717" };
    }
    if (defaultFill) {
      normalized.fill = defaultFill;
      normalized.fills = [defaultFill];
    }
  }

  return normalized;
}

function buildSubtreeIntoDoc(doc, page, spec, parentId = null, placementOrigin = null) {
  const inlineCompRef = spec?.componentId || spec?.componentName || spec?.componentRef?.componentId;
  if (inlineCompRef && Array.isArray(doc?.components)) {
    const cleanRef = String(inlineCompRef).replace(/^@/, "").trim().toLowerCase();
    const comp = doc.components.find(
      (c) => c.id === inlineCompRef || String(c.name || "").trim().toLowerCase() === cleanRef,
    );
    if (comp) {
      const inst = instantiateComponentInDoc(doc, page, comp, spec, parentId, placementOrigin || { x: 0, y: 0 });
      if (inst) return inst;
    }
  }
  const type = mapNodeType(spec?.type);
  const id = nextId(doc);
  if (activeAiSpecIdMap && typeof spec.id === "string" && spec.id.trim()) {
    activeAiSpecIdMap.set(spec.id.trim(), id);
  }
  const isRoot = parentId == null;

  const wVal = spec.size?.w ?? spec.w ?? spec.width;
  const hVal = spec.size?.h ?? spec.h ?? spec.height;
  const posX =
    isRoot && placementOrigin
      ? Math.round(placementOrigin.x + num(spec.x, 0))
      : Math.round(num(spec.x, 0));
  const posY =
    isRoot && placementOrigin
      ? Math.round(placementOrigin.y + num(spec.y, 0))
      : Math.round(num(spec.y, 0));

  const parentNode = parentId ? doc.nodes?.[parentId] : null;
  const parentIsFlex = parentNode?.layout?.mode === "flex";
  const parentFixedW = num(parentNode?.size?.w?.px, 0);

  const defaultWKind = type === "text" && wVal == null ? "fit" : !isRoot && type === "frame" && parentIsFlex ? "fill" : "fixed";
  const defaultHKind =
    type === "text" || (type === "frame" && !isRoot && spec.layout?.mode === "flex")
      ? "fit"
      : "fixed";

  let normW = normalizeSize(wVal, defaultWKind, type === "frame" ? (isRoot ? 1120 : parentFixedW || 480) : 200, isRoot);
  if (!isRoot && !parentIsFlex && normW.kind === "fill" && parentFixedW > 0) {
    normW = { kind: "fixed", px: parentFixedW };
  }

  const rawImageUrl =
    (typeof spec.image === "string" && !spec.image.startsWith("asset-") ? spec.image : spec.image?.url) ||
    spec.url ||
    spec.src ||
    spec.imageUrl ||
    null;
  const rawImageAssetId =
    (typeof spec.image === "string" && spec.image.startsWith("asset-") ? spec.image : spec.image?.assetId) ||
    spec.assetId ||
    null;
  const rawFit = (typeof spec.image === "object" ? spec.image?.fit : null) || spec.fit || null;

  const childrenList = Array.isArray(spec.children)
    ? spec.children
    : Array.isArray(spec.items)
      ? spec.items
      : [];
  const hasExplicitLayout = Boolean(spec.layout && typeof spec.layout === "object" && spec.layout.mode);
  const hasManualChildCoords = childrenList.some(
    (c) =>
      c &&
      typeof c === "object" &&
      (c.position?.absolute || c.absolute || Number(c.x ?? c.position?.x ?? 0) > 0 || Number(c.y ?? c.position?.y ?? 0) > 0),
  );
  const effectiveLayoutSpec =
    !hasExplicitLayout && type === "frame" && childrenList.length > 0 && !hasManualChildCoords
      ? {
          mode: "flex",
          direction: "row",
          alignMain: "center",
          alignCross: "center",
          gap: childrenList.length > 1 ? 8 : 0,
        }
      : spec.layout;

  const node = {
    id,
    type,
    name:
      typeof spec.name === "string" && spec.name.trim()
        ? spec.name.trim()
        : nextName(doc, type),
    parentId: parentId ?? null,
    childIds: [],
    layout: {
      ...normalizeLayout(effectiveLayoutSpec),
      ...(spec.flexGrow != null ? { flexGrow: Number(spec.flexGrow) } : {}),
      ...(spec.flexShrink != null ? { flexShrink: Number(spec.flexShrink) } : {}),
      ...(spec.alignSelf ? { alignSelf: String(spec.alignSelf) } : {}),
    },
    position: {
      x: posX,
      y: posY,
      ...(spec.position?.mode ? { mode: String(spec.position.mode) } : {}),
      ...(spec.position?.absolute || spec.absolute || spec.position?.mode === "absolute" ? { absolute: true } : {}),
      ...(spec.position?.top !== undefined ? { top: spec.position.top } : {}),
      ...(spec.position?.right !== undefined ? { right: spec.position.right } : {}),
      ...(spec.position?.bottom !== undefined ? { bottom: spec.position.bottom } : {}),
      ...(spec.position?.left !== undefined ? { left: spec.position.left } : {}),
      ...(spec.position?.constraints || spec.constraints
        ? { constraints: { ...(spec.position?.constraints || spec.constraints) } }
        : {}),
    },
    size: {
      w: normW,
      h: normalizeSize(
        hVal,
        defaultHKind,
        type === "frame" ? 320 : type === "text" ? 32 : 140,
        isRoot,
      ),
    },
    style: normalizeStyle(spec.style, type, spec, parentId, doc.tokens),
    ...(spec.rawStyle && typeof spec.rawStyle === "object" ? { rawStyle: { ...spec.rawStyle } } : {}),
    ...(spec.visible === false ? { visible: false } : {}),
    ...(spec.hidden === true ? { hidden: true } : {}),
    ...(spec.rotation != null ? { rotation: num(spec.rotation, 0) } : {}),
    ...(spec.zIndex != null && Number.isFinite(Number(spec.zIndex)) ? { zIndex: Math.round(Number(spec.zIndex)) } : {}),
    ...(spec.minWidth != null ? { minWidth: spec.minWidth } : {}),
    ...(spec.maxWidth != null ? { maxWidth: spec.maxWidth } : {}),
    ...(spec.minHeight != null ? { minHeight: spec.minHeight } : {}),
    ...(spec.maxHeight != null ? { maxHeight: spec.maxHeight } : {}),
  };

  if (type === "image") {
    const wNat = spec.image?.naturalWidth ?? spec.naturalWidth;
    const hNat = spec.image?.naturalHeight ?? spec.naturalHeight;
    node.image = {
      ...(rawImageAssetId ? { assetId: rawImageAssetId } : {}),
      ...(rawImageUrl ? { url: rawImageUrl } : {}),
      fit: rawFit || "cover",
      ...(wNat > 0 && hNat > 0 ? { naturalWidth: num(wNat), naturalHeight: num(hNat) } : {}),
      ...(spec.image?.overlay && typeof spec.image.overlay === "object" ? { overlay: { ...spec.image.overlay } } : {}),
      ...(spec.image?.mask && typeof spec.image.mask === "object" ? { mask: { ...spec.image.mask } } : {}),
    };
    const imgInfo = resolveNodeImageInfo(node, doc.assets);
    if (imgInfo?.naturalWidth && imgInfo?.naturalHeight) {
      if (isAspectSizeToken(hVal) || spec.matchImageAspectRatio) {
        const wPx = node.size.w?.px ?? imgInfo.naturalWidth;
        const calcH =
          String(hVal).toLowerCase() === "natural"
            ? imgInfo.naturalHeight
            : Math.round((wPx / imgInfo.naturalWidth) * imgInfo.naturalHeight * 100) / 100;
        node.size.h = { kind: "fixed", px: calcH };
      }
      if (isAspectSizeToken(wVal)) {
        const hPx = node.size.h?.px ?? imgInfo.naturalHeight;
        const calcW =
          String(wVal).toLowerCase() === "natural"
            ? imgInfo.naturalWidth
            : Math.round((hPx / imgInfo.naturalHeight) * imgInfo.naturalWidth * 100) / 100;
        node.size.w = { kind: "fixed", px: calcW };
      }
    }
  }

  if (type === "video") {
    const v = spec.video && typeof spec.video === "object" ? spec.video : {};
    const vidUrl = String(v.url || spec.videoUrl || spec.src || "").trim();
    node.video = {
      url: vidUrl,
      ...(v.assetId ? { assetId: v.assetId } : {}),
      ...(v.poster ? { poster: String(v.poster) } : {}),
      fit: v.fit || rawFit || "cover",
      autoplay: v.autoplay !== undefined ? Boolean(v.autoplay) : true,
      loop: v.loop !== undefined ? Boolean(v.loop) : true,
      muted: v.muted !== undefined ? Boolean(v.muted) : true,
      controls: Boolean(v.controls),
      playsInline: v.playsInline !== undefined ? Boolean(v.playsInline) : true,
      playbackRate: v.playbackRate != null ? Number(v.playbackRate) : 1,
      scrollPlay: Boolean(v.scrollPlay),
      ...(v.scrollStart ? { scrollStart: String(v.scrollStart) } : {}),
      ...(v.scrollEnd ? { scrollEnd: String(v.scrollEnd) } : {}),
      ...(v.scrollScrub != null ? { scrollScrub: Number(v.scrollScrub) } : {}),
      ...(v.scrollPin !== undefined ? { scrollPin: Boolean(v.scrollPin) } : {}),
      ...(v.overlay && typeof v.overlay === "object" ? { overlay: { ...v.overlay } } : {}),
    };
  }

  if (type === "frame") {
    node.clipContent = typeof spec.clipContent === "boolean" ? spec.clipContent : isRoot;
    if (node.clipContent && !node.style.overflow) node.style.overflow = "hidden";
  }

  if (type === "input") {
    const inp = spec.input && typeof spec.input === "object" ? spec.input : {};
    const inferredKind =
      inp.kind ||
      (["textarea", "select", "checkbox", "radio", "switch"].includes(String(spec.type || "").toLowerCase())
        ? String(spec.type).toLowerCase()
        : "text");
    node.input = {
      kind: inferredKind,
      ...(inp.placeholder != null ? { placeholder: String(inp.placeholder) } : spec.placeholder != null ? { placeholder: String(spec.placeholder) } : {}),
      ...(inp.value != null ? { value: inp.value } : {}),
      ...(inp.label != null ? { label: String(inp.label) } : {}),
      ...(inp.name != null ? { name: String(inp.name) } : {}),
      ...(Array.isArray(inp.options) ? { options: inp.options.map(String) } : {}),
      ...(inp.min != null ? { min: Number(inp.min) } : {}),
      ...(inp.max != null ? { max: Number(inp.max) } : {}),
      ...(inp.step != null ? { step: Number(inp.step) } : {}),
      ...(inp.rows != null ? { rows: Number(inp.rows) } : {}),
      ...(inp.accept != null ? { accept: String(inp.accept) } : {}),
      ...(typeof inp.checked === "boolean" ? { checked: inp.checked } : {}),
      ...(inp.placeholderColor ? { placeholderColor: String(inp.placeholderColor) } : {}),
      ...(inp.accentColor ? { accentColor: String(inp.accentColor) } : {}),
      ...(inp.caretColor ? { caretColor: String(inp.caretColor) } : {}),
      ...(inp.focusBorderColor ? { focusBorderColor: String(inp.focusBorderColor) } : {}),
      ...(inp.focusRingColor ? { focusRingColor: String(inp.focusRingColor) } : {}),
      ...(typeof inp.iconSvg === "string" && inp.iconSvg.trim() ? { iconSvg: inp.iconSvg.trim() } : {}),
      ...(inp.chevronColor ? { chevronColor: String(inp.chevronColor) } : {}),
      required: Boolean(inp.required),
      disabled: Boolean(inp.disabled),
    };
  }

  const rawLink = spec.link ?? (spec.href ? { url: spec.href, target: spec.target || "_blank" } : null);
  if (rawLink && typeof rawLink === "object" && rawLink.url) {
    node.link = {
      url: String(rawLink.url).trim(),
      target: rawLink.target === "_self" ? "_self" : "_blank",
    };
  } else if (typeof rawLink === "string" && rawLink.trim()) {
    node.link = { url: rawLink.trim(), target: "_blank" };
  }

  if (spec.rawStyle && typeof spec.rawStyle === "object") {
    node.rawStyle = { ...spec.rawStyle };
  }
  if (typeof spec.tag === "string" && spec.tag.trim()) {
    node.tag = spec.tag.trim().toLowerCase();
  }
  if (typeof spec.anchorId === "string" && spec.anchorId.trim()) {
    node.anchorId = spec.anchorId
      .trim()
      .replace(/^#+/, "")
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9_-]/g, "");
  }
  if (spec.animation && typeof spec.animation === "object") {
    node.animation = { ...spec.animation, enabled: spec.animation.enabled !== false };
  }
  if (Array.isArray(spec.interactions) && spec.interactions.length > 0) {
    node.interactions = spec.interactions
      .filter((it) => it && typeof it === "object" && it.action)
      .map((it, idx) => ({
        id: it.id || `int_${Date.now().toString(36)}_${idx}`,
        trigger: it.trigger || "click",
        action: it.action,
        ...(it.targetId ? { targetId: String(it.targetId) } : {}),
        ...(it.variation ? { variation: String(it.variation) } : {}),
      }));
  }
  if (spec.formConfig && typeof spec.formConfig === "object") {
    node.formConfig = { ...spec.formConfig };
  }
  if (spec.responsive && typeof spec.responsive === "object") {
    node.responsive = { ...spec.responsive };
  }
  if (spec.bpOverrides && typeof spec.bpOverrides === "object") {
    const cleanBp = {};
    for (const bpKey of ["laptop", "phone"]) {
      const ov = spec.bpOverrides[bpKey];
      if (!ov || typeof ov !== "object") continue;
      const entry = { ...ov };
      if (ov.size && typeof ov.size === "object") {
        const s = {};
        if (ov.size.w !== undefined) s.w = normalizeSize(ov.size.w, "fixed", node.size?.w?.px ?? 100, false);
        if (ov.size.h !== undefined) s.h = normalizeSize(ov.size.h, "fixed", node.size?.h?.px ?? 100, false);
        entry.size = s;
      }
      if (ov.layout && typeof ov.layout === "object") {
        const l = { ...ov.layout };
        if (typeof l.padding === "number") {
          const p = Math.max(0, l.padding);
          l.padding = { t: p, r: p, b: p, l: p };
        }
        if (l.justify !== undefined && l.alignMain === undefined) {
          const s = String(l.justify || "").toLowerCase().trim();
          l.alignMain = s === "between" || s === "spacebetween" ? "space-between" : s === "flex-start" ? "start" : s === "flex-end" ? "end" : s;
          delete l.justify;
        }
        if (l.align !== undefined && l.alignCross === undefined) {
          const s = String(l.align || "").toLowerCase().trim();
          l.alignCross = s === "flex-start" ? "start" : s === "flex-end" ? "end" : s;
          delete l.align;
        }
        entry.layout = l;
      }
      cleanBp[bpKey] = entry;
    }
    if (Object.keys(cleanBp).length > 0) node.bpOverrides = cleanBp;
  }
  const normalizedStates = normalizeNodeStatesSpec(
    spec.states || (spec.hover || spec.pressed ? { hover: spec.hover, pressed: spec.pressed } : null),
    doc.tokens,
  );
  if (normalizedStates) {
    node.states = normalizedStates;
  }

  if (type === "text") {
    const t = spec.text && typeof spec.text === "object" ? spec.text : {};
    const existingFillColor = node.style?.fill?.color;
    const color = t.color || existingFillColor || "#171717";
    node.text = {
      content: String(t.content ?? spec.content ?? spec.text ?? "Text"),
      fontSize: num(t.fontSize, 16),
      fontWeight: num(t.fontWeight, 400),
      fontFamily: t.fontFamily || "Inter",
      lineHeight: num(t.lineHeight, 1.35),
      ...(t.letterSpacing != null ? { letterSpacing: num(t.letterSpacing, 0) } : {}),
      align: t.align || "left",
      ...(t.verticalAlign ? { verticalAlign: t.verticalAlign } : {}),
      ...(t.italic != null ? { italic: Boolean(t.italic) } : {}),
      ...(t.underline != null ? { underline: Boolean(t.underline) } : {}),
      ...(t.textTransform ? { textTransform: t.textTransform } : {}),
      color,
    };
    if (!node.style?.fill || (node.style.fill.kind === "solid" && t.color)) {
      node.style.fill = { kind: "solid", color };
      node.style.fills = [{ kind: "solid", color }];
    }
  }

  if (type === "svg") {
    const markup =
      spec.svgMarkup ||
      spec.svgOuterHtml ||
      spec.rawSvg ||
      (typeof spec.svg === "string" ? spec.svg : "") ||
      (typeof spec.markup === "string" ? spec.markup : "");
    const dims = svgMarkupDimensions(markup);
    node.viewBox = spec.viewBox || dims.viewBox || "0 0 24 24";
    if (markup) node.svgMarkup = String(markup).replace(/<script[\s\S]*?<\/script>/gi, "");
  }

  if (type === "shader") {
    node.shader =
      spec.shader && typeof spec.shader === "object"
        ? spec.shader
        : {
            colors: ["#09090B", "#312E81", "#6366F1", "#EC4899"],
            scale: 1,
            speed: 0.4,
          };
  }

  doc.nodes[id] = node;
  if (parentId && doc.nodes[parentId]) {
    doc.nodes[parentId].childIds = [...(doc.nodes[parentId].childIds || []), id];
  } else {
    page.rootNodeIds = [...(page.rootNodeIds || []), id];
  }

  if (childrenList.length > 0 && (type === "frame" || type === "svg" || type === "group")) {
    for (const childSpec of childrenList) {
      buildSubtreeIntoDoc(doc, page, childSpec, id, null);
    }
  }

  return node;
}

function removeSubtreeFromDoc(doc, id) {
  const node = doc.nodes?.[id];
  if (!node) return false;
  for (const cid of [...(node.childIds || [])]) {
    removeSubtreeFromDoc(doc, cid);
  }
  if (node.parentId && doc.nodes?.[node.parentId]) {
    const p = doc.nodes[node.parentId];
    p.childIds = (p.childIds || []).filter((x) => x !== id);
  }
  for (const pg of doc.pages || []) {
    pg.rootNodeIds = (pg.rootNodeIds || []).filter((x) => x !== id);
  }
  delete doc.nodes[id];
  return true;
}

function findFirstDescendantTextNode(doc, rootId) {
  const queue = [rootId];
  const seen = new Set();
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const n = doc.nodes?.[id];
    if (!n) continue;
    if (n.type === "text") return n;
    for (const cid of n.childIds || []) queue.push(cid);
  }
  return null;
}

function computeEstimatedWorldBounds(doc, nodeId) {
  const node = doc.nodes?.[nodeId];
  if (!node) return null;

  let originX = 0;
  let originY = 0;
  let cur = node;
  const guard = new Set();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    originX += Number(cur.position?.x ?? cur.x ?? 0);
    originY += Number(cur.position?.y ?? cur.y ?? 0);
    // Estimate vertical offset inside flex column parent if child has 0,0 flex coords
    if (cur.parentId && doc.nodes?.[cur.parentId]) {
      const parent = doc.nodes[cur.parentId];
      if (parent.layout?.mode === "flex" && parent.layout.direction !== "row" && !cur.position?.absolute) {
        const idx = (parent.childIds || []).indexOf(cur.id);
        const padT = Number(parent.layout.padding?.t ?? 0);
        const gap = Number(parent.layout.gap ?? 16);
        let yOffset = padT;
        for (let i = 0; i < idx; i += 1) {
          const sib = doc.nodes[parent.childIds[i]];
          const sibH = Number(sib?.size?.h?.px ?? 420);
          yOffset += sibH + gap;
        }
        originY += yOffset;
      }
      cur = parent;
    } else {
      break;
    }
  }

  const w = Number(node.size?.w?.px ?? (node.parentId ? doc.nodes[node.parentId]?.size?.w?.px : null) ?? 1120);
  const h = Number(node.size?.h?.px ?? 520);
  return { x: originX, y: originY, w: Math.max(240, w), h: Math.max(160, h) };
}

function resolveTargetNodeId(doc, targetRef, preferredIds = []) {
  if (targetRef === undefined || targetRef === null) return null;
  const raw = String(targetRef).trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (
    lower === "selection" ||
    lower === "selected" ||
    lower === "@selection" ||
    lower === "@selected" ||
    lower === "current"
  ) {
    return preferredIds.find((id) => doc.nodes?.[id]) || null;
  }
  if (doc.nodes?.[raw]) return raw;

  // Handle LLM references formatted like "Metrics & Logos Band 1920 (node-445)" or "[node-445]"
  const embeddedIdMatch = /\(([^()]+)\)\s*$|\[([^\[\]]+)\]\s*$/.exec(raw);
  const embeddedId = (embeddedIdMatch?.[1] || embeddedIdMatch?.[2] || "").trim();
  if (embeddedId && doc.nodes?.[embeddedId]) return embeddedId;

  const cleanRef = raw
    .replace(/^@/, "")
    .replace(/\s*\([^()]+\)\s*$/, "")
    .replace(/\s*\[[^\[\]]+\]\s*$/, "")
    .trim()
    .toLowerCase();
  if (!cleanRef) return null;
  if (doc.nodes?.[cleanRef]) return cleanRef;

  for (const id of preferredIds) {
    const n = doc.nodes?.[id];
    if (n && String(n.name || "").trim().toLowerCase() === cleanRef) {
      return id;
    }
  }
  for (const n of Object.values(doc.nodes || {})) {
    if (n && String(n.name || "").trim().toLowerCase() === cleanRef) {
      return n.id;
    }
  }

  // Unique partial match fallback inside preferred selection first, then document
  const preferredPartial = preferredIds.filter((id) => {
    const name = String(doc.nodes?.[id]?.name || "").trim().toLowerCase();
    return name && (name.includes(cleanRef) || cleanRef.includes(name));
  });
  if (preferredPartial.length === 1) return preferredPartial[0];

  const docPartial = Object.values(doc.nodes || {}).filter((n) => {
    const name = String(n?.name || "").trim().toLowerCase();
    return name && name.includes(cleanRef);
  });
  if (docPartial.length === 1) return docPartial[0].id;

  return null;
}

function nextPageId(doc) {
  let idx = (doc.pages?.length || 0) + 1;
  while ((doc.pages || []).some((p) => p?.id === `page-${idx}`)) {
    idx += 1;
  }
  return `page-${idx}-${Math.random().toString(36).slice(2, 6)}`;
}

function resolveTargetPage(doc, pageRef, fallbackPage = null) {
  const pages = (doc?.pages || []).filter((p) => p && !p.isDivider);
  if (pageRef === undefined || pageRef === null || pageRef === "") {
    return fallbackPage || pages[0] || null;
  }
  const raw = String(pageRef).trim();
  const clean = raw.replace(/^@/, "").trim().toLowerCase();
  if (clean === "active" || clean === "current") {
    return fallbackPage || pages[0] || null;
  }
  const byId = pages.find((p) => String(p.id).toLowerCase() === raw.toLowerCase() || String(p.id).toLowerCase() === clean);
  if (byId) return byId;
  const byExactName = pages.find((p) => String(p.name || "").trim().toLowerCase() === clean);
  if (byExactName) return byExactName;
  const byPartial = pages.filter((p) => String(p.name || "").trim().toLowerCase().includes(clean));
  if (byPartial.length === 1) return byPartial[0];
  return null;
}

function findPageOwningNode(doc, nodeId, fallbackPage = null) {
  if (!doc || !nodeId) return fallbackPage || null;
  let cur = doc.nodes?.[nodeId];
  const seen = new Set();
  while (cur && cur.parentId && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (!doc.nodes?.[cur.parentId]) break;
    cur = doc.nodes[cur.parentId];
  }
  const rootId = cur?.id || nodeId;
  const owning = (doc.pages || []).find(
    (pg) => !pg?.isDivider && Array.isArray(pg.rootNodeIds) && pg.rootNodeIds.includes(rootId),
  );
  return owning || fallbackPage || null;
}

function compactFillForContext(fill, assets = null) {
  if (!fill || typeof fill !== "object") return fill;
  if (fill.kind === "image") {
    const rawUrl = (fill.assetId && assets?.[fill.assetId]) || fill.url;
    const cached =
      (rawUrl && imageDimensionsByUrl.get(String(rawUrl))) ||
      (fill.assetId && imageDimensionsByUrl.get(String(fill.assetId))) ||
      null;
    const nw = Number(fill.naturalWidth ?? cached?.naturalWidth);
    const nh = Number(fill.naturalHeight ?? cached?.naturalHeight);
    return {
      ...fill,
      ...(fill.url ? { url: safeDisplayUrl(fill.url) } : {}),
      ...(Number.isFinite(nw) && Number.isFinite(nh) && nw > 0 && nh > 0
        ? {
            naturalWidth: Math.round(nw),
            naturalHeight: Math.round(nh),
            aspectRatio: Number((nw / nh).toFixed(4)),
          }
        : {}),
    };
  }
  return fill;
}

function compactStyleForContext(style, assets = null) {
  if (!style || typeof style !== "object") return undefined;
  const out = {};
  if (style.fill !== undefined && style.fill !== null) {
    out.fill =
      style.fill.kind === "solid" && (style.fill.alpha == null || style.fill.alpha === 1) && !style.fill.blendMode
        ? style.fill.color
        : compactFillForContext(style.fill, assets);
  } else if (style.fill === null && (!Array.isArray(style.fills) || style.fills.length === 0)) {
    out.fill = null;
  }
  if (Array.isArray(style.fills) && style.fills.length > 0) {
    out.fills = style.fills.map((f) => compactFillForContext(f, assets));
  }
  if (style.radius !== undefined && style.radius !== 0) out.radius = style.radius;
  if (style.border) out.border = style.border;
  if (Array.isArray(style.borders) && style.borders.length > 0) out.borders = style.borders;
  if (style.outline) out.outline = style.outline;
  if (Array.isArray(style.shadows) && style.shadows.length > 0) out.shadows = style.shadows;
  else if (Array.isArray(style.shadow) && style.shadow.length > 0) out.shadows = style.shadow;
  if (Array.isArray(style.innerShadows) && style.innerShadows.length > 0) out.innerShadows = style.innerShadows;
  else if (Array.isArray(style.innerShadow) && style.innerShadow.length > 0) out.innerShadows = style.innerShadow;
  if (style.shadowType && style.shadowType !== "box") out.shadowType = style.shadowType;
  if (style.filters && Object.keys(style.filters).length > 0) out.filters = style.filters;
  if (style.backdropFilters && Object.keys(style.backdropFilters).length > 0) {
    out.backdropFilters = style.backdropFilters;
  }
  if (style.blendMode && style.blendMode !== "normal") out.blendMode = style.blendMode;
  if (style.opacity !== undefined && style.opacity !== 1) out.opacity = style.opacity;
  if (style.overflow && style.overflow !== "visible") out.overflow = style.overflow;
  if (style.borderStyle) out.borderStyle = style.borderStyle;
  return Object.keys(out).length > 0 ? out : undefined;
}

const NOISE_RAW_STYLE_KEYS = new Set([
  "boxSizing",
  "pointerEvents",
  "userSelect",
  "WebkitFontSmoothing",
  "MozOsxFontSmoothing",
  "outlineStyle",
  "outlineWidth",
  "outlineOffset",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
]);

function compactRawStyleForContext(rawStyle, lean = false) {
  if (!rawStyle || typeof rawStyle !== "object") return undefined;
  const entries = Object.entries(rawStyle).filter(([k, v]) => {
    if (v === undefined || v === null || v === "") return false;
    if (lean && NOISE_RAW_STYLE_KEYS.has(k)) return false;
    return true;
  });
  if (entries.length === 0) return undefined;
  const out = {};
  for (const [k, v] of entries) {
    out[k] = typeof v === "string" && v.length > 260 ? `${v.slice(0, 260)}...` : v;
  }
  return out;
}

function countSubtreeNodes(nodes, rootIds) {
  let count = 0;
  const seen = new Set();
  const stack = [...(rootIds || [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seen.has(id) || !nodes?.[id]) continue;
    seen.add(id);
    count += 1;
    for (const cid of nodes[id].childIds || []) stack.push(cid);
  }
  return count;
}

function collectPageImages(nodes, page, assets) {
  const images = [];
  const seenKeys = new Set();
  for (const rootId of page?.rootNodeIds || []) {
    const rootNode = nodes?.[rootId];
    if (!rootNode) continue;
    const stack = [rootId];
    const visited = new Set();
    while (stack.length > 0) {
      const id = stack.pop();
      if (!id || visited.has(id) || !nodes[id]) continue;
      visited.add(id);
      const n = nodes[id];
      const info = resolveNodeImageInfo(n, assets);
      if (info && (info.rawUrl || info.assetId)) {
        const dedupKey = String(info.assetId || info.rawUrl);
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          images.push({
            nodeId: n.id,
            name: n.name,
            rootFrameId: rootNode.id,
            rootFrameName: rootNode.name,
            ...(info.assetId ? { assetId: info.assetId } : {}),
            ...(info.url ? { url: info.url } : {}),
            fit: info.fit,
            w: n.size?.w?.px ?? n.size?.w?.kind,
            h: n.size?.h?.px ?? n.size?.h?.kind,
            ...(info.naturalWidth ? { naturalWidth: info.naturalWidth } : {}),
            ...(info.naturalHeight ? { naturalHeight: info.naturalHeight } : {}),
            ...(info.aspectRatio ? { aspectRatio: info.aspectRatio } : {}),
          });
          if (images.length >= 90) return images;
        }
      }
      const children = n.childIds || [];
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i]);
      }
    }
  }
  return images;
}

function collectFrameDesignSummary(nodes, rootId) {
  const colors = new Set();
  const fonts = new Set();
  const seen = new Set();
  const stack = [rootId];
  let nodeCount = 0;

  while (stack.length > 0 && nodeCount < 450) {
    const id = stack.pop();
    if (!id || seen.has(id) || !nodes?.[id]) continue;
    seen.add(id);
    nodeCount += 1;
    const n = nodes[id];
    const fillColor = n.style?.fill?.color;
    if (typeof fillColor === "string" && fillColor && colors.size < 12) {
      colors.add(fillColor);
    }
    if (Array.isArray(n.style?.fills)) {
      for (const f of n.style.fills) {
        if (f?.color && colors.size < 12) colors.add(f.color);
      }
    }
    if (n.type === "text") {
      if (n.text?.color && colors.size < 12) colors.add(n.text.color);
      if (n.text?.fontFamily && fonts.size < 8) {
        fonts.add(n.text.fontSize ? `${n.text.fontFamily} ${n.text.fontSize}px` : n.text.fontFamily);
      }
    }
    for (const cid of n.childIds || []) stack.push(cid);
  }
  return {
    nodeCount,
    ...(colors.size > 0 ? { colors: [...colors] } : {}),
    ...(fonts.size > 0 ? { fonts: [...fonts] } : {}),
  };
}

function summarizeNodeSubtree(nodes, assets, id, opts = {}, visited = new Set()) {
  const {
    depth = 0,
    detailed = false,
    maxDepth = Infinity,
    maxChildren = Infinity,
    leanMode = false,
  } = opts;
  const n = nodes[id];
  if (!n || depth > maxDepth || visited.has(id)) return null;
  const branchVisited = new Set(visited);
  branchVisited.add(id);

  const renderedBox = detailed && !n.size?.w?.px ? readDomRenderedBox(n.id) : null;
  const imageInfo = detailed || n.type === "image" ? resolveNodeImageInfo(n, assets) : null;
  const styleObj = detailed ? compactStyleForContext(n.style, assets) : undefined;
  const skipDeepRawStyle = leanMode && depth > 2;
  const rawStyleObj =
    detailed && !skipDeepRawStyle ? compactRawStyleForContext(n.rawStyle, leanMode) : undefined;

  const childIds = Array.isArray(n.childIds) ? n.childIds : [];
  const effectiveMaxChildren =
    detailed && n.type === "svg" && childIds.length > 12 ? 12 : maxChildren;
  const sliceChildren = Number.isFinite(effectiveMaxChildren)
    ? childIds.slice(0, effectiveMaxChildren)
    : childIds;

  const wVal = n.size?.w?.px ?? n.size?.w?.kind;
  const hVal = n.size?.h?.px ?? n.size?.h?.kind;

  return {
    id: n.id,
    type: n.type,
    name: n.name,
    ...(detailed && n.parentId && !leanMode ? { parentId: n.parentId } : {}),
    ...(detailed || depth === 0
      ? {
          x: n.position?.x,
          y: n.position?.y,
          ...(detailed && n.position?.absolute ? { absolute: true } : {}),
          ...(detailed && n.position?.mode ? { positionMode: n.position.mode } : {}),
          ...(detailed && n.position?.top !== undefined ? { top: n.position.top } : {}),
          ...(detailed && n.position?.right !== undefined ? { right: n.position.right } : {}),
          ...(detailed && n.position?.bottom !== undefined ? { bottom: n.position.bottom } : {}),
          ...(detailed && n.position?.left !== undefined ? { left: n.position.left } : {}),
          ...(detailed && n.position?.constraints ? { constraints: n.position.constraints } : {}),
          w: wVal,
          h: hVal,
          ...(detailed && n.size?.w?.kind && n.size?.w?.kind !== "fixed" && n.size?.w?.kind !== wVal
            ? { wMode: n.size.w.kind }
            : {}),
          ...(detailed && n.size?.h?.kind && n.size?.h?.kind !== "fixed" && n.size?.h?.kind !== hVal
            ? { hMode: n.size.h.kind }
            : {}),
          ...(renderedBox?.w ? { renderedW: renderedBox.w } : {}),
          ...(renderedBox?.h ? { renderedH: renderedBox.h } : {}),
          ...(detailed && n.minWidth != null ? { minWidth: n.minWidth } : {}),
          ...(detailed && n.maxWidth != null ? { maxWidth: n.maxWidth } : {}),
          ...(detailed && n.minHeight != null ? { minHeight: n.minHeight } : {}),
          ...(detailed && n.maxHeight != null ? { maxHeight: n.maxHeight } : {}),
          ...(detailed && n.zIndex != null ? { zIndex: n.zIndex } : {}),
          ...(detailed && n.tag ? { tag: n.tag } : {}),
          ...(detailed && n.anchorId ? { anchorId: n.anchorId } : {}),
          ...(detailed && n.rotation ? { rotation: n.rotation } : {}),
          ...(detailed && n.clipContent ? { clipContent: true } : {}),
          ...(detailed && n.visible === false ? { visible: false } : {}),
          ...(detailed && n.hidden === true ? { hidden: true } : {}),
          ...(n.layout?.mode && n.layout.mode !== "none" ? { layout: n.layout } : {}),
          ...(detailed && (n.layout?.flexGrow != null || n.layout?.flexShrink != null || n.layout?.alignSelf)
            ? {
                ...(n.layout.flexGrow != null ? { flexGrow: n.layout.flexGrow } : {}),
                ...(n.layout.flexShrink != null ? { flexShrink: n.layout.flexShrink } : {}),
                ...(n.layout.alignSelf ? { alignSelf: n.layout.alignSelf } : {}),
              }
            : {}),
          ...(detailed && n.animation ? { animation: n.animation } : {}),
          ...(detailed && Array.isArray(n.interactions) && n.interactions.length > 0 ? { interactions: n.interactions } : {}),
          ...(detailed && n.responsive ? { responsive: n.responsive } : {}),
          ...(detailed && n.bpOverrides ? { bpOverrides: n.bpOverrides } : {}),
          ...(detailed && n.states ? { states: n.states } : {}),
          ...(detailed && n.componentRef ? { componentRef: n.componentRef } : {}),
        }
      : {}),
    ...(styleObj ? { style: styleObj } : {}),
    ...(rawStyleObj ? { rawStyle: rawStyleObj } : {}),
    ...(n.type === "text"
      ? {
          text: detailed ? n.text?.content?.slice(0, 2000) : n.text?.content?.slice(0, 180),
          ...(detailed
            ? {
                fontSize: n.text?.fontSize,
                fontWeight: n.text?.fontWeight,
                fontFamily: n.text?.fontFamily,
                lineHeight: n.text?.lineHeight,
                ...(n.text?.letterSpacing != null ? { letterSpacing: n.text.letterSpacing } : {}),
                color: n.text?.color,
                align: n.text?.align,
                ...(n.text?.verticalAlign ? { verticalAlign: n.text.verticalAlign } : {}),
                ...(n.text?.italic ? { italic: true } : {}),
                ...(n.text?.underline ? { underline: true } : {}),
                ...(n.text?.textTransform ? { textTransform: n.text.textTransform } : {}),
                ...(n.text?.whiteSpace ? { whiteSpace: n.text.whiteSpace } : {}),
                ...(n.text?.textOverflow ? { textOverflow: n.text.textOverflow } : {}),
                ...(n.text?.truncate ? { truncate: true } : {}),
              }
            : {}),
        }
      : {}),
    ...(imageInfo
      ? {
          image: {
            ...(imageInfo.assetId ? { assetId: imageInfo.assetId } : {}),
            ...(imageInfo.url ? { url: imageInfo.url } : {}),
            fit: imageInfo.fit,
            ...(imageInfo.naturalWidth ? { naturalWidth: imageInfo.naturalWidth } : {}),
            ...(imageInfo.naturalHeight ? { naturalHeight: imageInfo.naturalHeight } : {}),
            ...(imageInfo.aspectRatio ? { aspectRatio: imageInfo.aspectRatio } : {}),
          },
        }
      : {}),
    ...(detailed && n.type === "svg"
      ? {
          viewBox: n.viewBox || "0 0 24 24",
          ...(n.svgMarkup
            ? {
                svgMarkup:
                  n.svgMarkup.length > (leanMode ? 240 : 600)
                    ? `${n.svgMarkup.slice(0, leanMode ? 240 : 600)}...`
                    : n.svgMarkup,
              }
            : {}),
        }
      : {}),
    ...(detailed && n.type === "shader" && n.shader ? { shader: n.shader } : {}),
    ...(detailed && n.type === "video" && n.video ? { video: n.video } : {}),
    ...(childIds.length > 0
      ? {
          childCount: childIds.length,
          ...(depth < maxDepth
            ? {
                children: sliceChildren
                  .map((cid) =>
                    summarizeNodeSubtree(
                      nodes,
                      assets,
                      cid,
                      { ...opts, depth: depth + 1 },
                      branchVisited,
                    ),
                  )
                  .filter(Boolean),
                ...(childIds.length > sliceChildren.length ? { truncatedVectorChildren: true } : {}),
              }
            : {}),
        }
      : {}),
  };
}

/**
 * Resolve full subtrees & styles for unselected frames/elements/pages requested on demand by AI.
 */
export function buildDetailedInspectContext(st, nodeRefs = [], pageRefs = []) {
  if (!st?.doc) return [];
  const doc = st.doc;
  const nodes = doc.nodes || {};
  const assets = doc.assets || {};
  const activePage = doc.pages?.find((p) => p.id === st.activePageId) || doc.pages?.[0];
  const resolvedIds = new Set();

  for (const ref of Array.isArray(nodeRefs) ? nodeRefs : []) {
    const clean = String(ref || "").trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (lower === "all" || lower === "all_frames" || lower === "*") {
      for (const rid of activePage?.rootNodeIds || []) resolvedIds.add(rid);
      continue;
    }
    const targetId = resolveTargetNodeId(doc, clean, st.selection || []);
    if (targetId) resolvedIds.add(targetId);
  }

  for (const pref of Array.isArray(pageRefs) ? pageRefs : []) {
    const rawClean = String(pref || "").trim();
    const lower = rawClean.replace(/^@/, "").trim().toLowerCase();
    if (!lower) continue;
    if (lower === "all" || lower === "all_pages" || lower === "*") {
      for (const pg of doc.pages || []) {
        if (pg?.isDivider) continue;
        for (const rid of pg.rootNodeIds || []) resolvedIds.add(rid);
      }
      continue;
    }
    const pg = resolveTargetPage(doc, rawClean, null);
    if (pg) {
      for (const rid of pg.rootNodeIds || []) resolvedIds.add(rid);
    }
  }

  const ids = [...resolvedIds].slice(0, 18);
  const totalCount = countSubtreeNodes(nodes, ids);
  const leanMode = totalCount > 110;
  return ids
    .map((id) => {
      const ownerPg = findPageOwningNode(doc, id, activePage);
      const tree = summarizeNodeSubtree(nodes, assets, id, {
        depth: 0,
        detailed: true,
        maxDepth: Infinity,
        maxChildren: Infinity,
        leanMode,
      });
      if (!tree) return null;
      return ownerPg ? { ...tree, pageId: ownerPg.id, pageName: ownerPg.name } : tree;
    })
    .filter(Boolean);
}

/**
 * Rich document context for LLM canvas commands.
 * Selected nodes expose their COMPLETE descendant tree, full style layers,
 * layout, constraints, rawStyle, intrinsic image dimensions, plus a cross-frame
 * `rootFrames` design summary, multi-page `pages` index with frame summaries,
 * and `pageImages` catalog.
 */
export function buildCanvasContext(st) {
  if (!st?.doc) return null;
  const page = st.doc.pages?.find((p) => p.id === st.activePageId) || st.doc.pages?.[0];
  if (!page) return null;
  const nodes = st.doc.nodes || {};
  const assets = st.doc.assets || {};
  const totalSelectedCount = countSubtreeNodes(nodes, st.selection || []);
  const leanSelectionMode = totalSelectedCount > 110;

  return {
    title: st.doc.title,
    activePage: { id: page.id, name: page.name, background: page.background },
    pages: (st.doc.pages || [])
      .filter((p) => p && !p.isDivider)
      .map((p) => ({
        id: p.id,
        name: p.name,
        active: p.id === page.id,
        background: p.background,
        frames: (p.rootNodeIds || []).slice(0, 16).map((rid) => ({
          id: rid,
          name: nodes[rid]?.name || rid,
          w: nodes[rid]?.size?.w?.px ?? nodes[rid]?.size?.w?.kind,
          h: nodes[rid]?.size?.h?.px ?? nodes[rid]?.size?.h?.kind,
          ...collectFrameDesignSummary(nodes, rid),
        })),
      })),
    selection: (st.selection || [])
      .slice(0, 40)
      .map((id) =>
        summarizeNodeSubtree(nodes, assets, id, {
          depth: 0,
          detailed: true,
          maxDepth: Infinity,
          maxChildren: Infinity,
          leanMode: leanSelectionMode,
        }),
      )
      .filter(Boolean),
    rootFrames: (page.rootNodeIds || [])
      .slice(0, 24)
      .map((id) => {
        const summary = summarizeNodeSubtree(nodes, assets, id, {
          depth: 0,
          detailed: false,
          maxDepth: 3,
          maxChildren: 24,
        });
        if (!summary) return null;
        return {
          ...summary,
          ...collectFrameDesignSummary(nodes, id),
        };
      })
      .filter(Boolean),
    pageImages: collectPageImages(nodes, page, assets),
    components: (st.doc.components || []).slice(0, 60).map((c) => ({
      id: c.id,
      name: c.name,
      variations: (Array.isArray(c.variations) ? c.variations : []).map((v) => ({
        id: v.id,
        name: v.name,
        states: {
          initial: Boolean(v.states?.initial?.enabled ?? true),
          hover: Boolean(v.states?.hover?.enabled),
          pressed: Boolean(v.states?.pressed?.enabled),
        },
      })),
    })),
    tokens: (st.doc.tokens || []).slice(0, 120).map((t) => ({
      id: t.id,
      name: t.name,
      type: t.type || t.category || "color",
      value: t.value,
      ...(t.alpha != null ? { alpha: t.alpha } : {}),
    })),
  };
}

function stripJsonCommentsOutsideStrings(raw) {
  let out = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "/") {
      while (i < raw.length && raw[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && raw[i + 1] === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Escape raw control characters (\n, \r, \t) accidentally placed inside JSON
 * string literals by LLMs (common in multiline svgMarkup/HTML strings).
 */
function escapeRawControlCharsInJsonStrings(raw) {
  let out = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inStr) {
      if (esc) {
        out += ch;
        esc = false;
      } else if (ch === "\\") {
        out += ch;
        esc = true;
      } else if (ch === '"') {
        out += ch;
        inStr = false;
      } else if (ch === "\n") {
        out += "\\n";
      } else if (ch === "\r") {
        out += "\\r";
      } else if (ch === "\t") {
        out += "\\t";
      } else {
        out += ch;
      }
    } else {
      if (ch === '"') inStr = true;
      out += ch;
    }
  }
  return out;
}

/**
 * Repair a JSON string that may have been truncated mid-stream before all closing
 * brackets were emitted, or followed by trailing prose/fences, preserving completed nodes.
 */
function repairTruncatedJsonWithMeta(raw) {
  let s = escapeRawControlCharsInJsonStrings(stripJsonCommentsOutsideStrings(String(raw || "")))
    .trim()
    .replace(/,\s*([}\]])/g, "$1");
  if (!s.startsWith("{") && !s.startsWith("[")) return { parsed: null, wasTruncated: false };

  const tryDirect = (txt) => {
    try {
      return JSON.parse(txt);
    } catch {
      return null;
    }
  };
  const direct = tryDirect(s);
  if (direct) return { parsed: direct, wasTruncated: false };

  // Walk to record last balanced candidate boundaries & stop immediately on top-level close
  let inString = false;
  let escaped = false;
  const stack = [];
  let lastValidCut = -1;

  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{" || ch === "[") {
      stack.push(ch);
    } else if (ch === "}" || ch === "]") {
      const top = stack[stack.length - 1];
      if ((ch === "}" && top === "{") || (ch === "]" && top === "[")) {
        stack.pop();
        lastValidCut = i;
        if (stack.length === 0) {
          const exactParsed = tryDirect(s.slice(0, i + 1).replace(/,\s*([}\]])/g, "$1"));
          if (exactParsed) return { parsed: exactParsed, wasTruncated: false };
          s = s.slice(0, i + 1);
          break;
        }
      }
    } else if (ch === ",") {
      lastValidCut = i - 1;
    }
  }

  // Try closing from either the trimmed string or the last completed comma/bracket boundary
  const candidates = [];
  if (lastValidCut > 0) candidates.push(s.slice(0, lastValidCut + 1));
  candidates.push(s);

  for (const cand of candidates) {
    let trimmed = cand.trim().replace(/,\s*$/, "");
    // Recompute stack + string state on candidate
    let str = false;
    let esc = false;
    const st = [];
    for (let i = 0; i < trimmed.length; i += 1) {
      const c = trimmed[i];
      if (str) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') str = false;
        continue;
      }
      if (c === '"') str = true;
      else if (c === "{" || c === "[") st.push(c);
      else if ((c === "}" && st[st.length - 1] === "{") || (c === "]" && st[st.length - 1] === "[")) {
        st.pop();
      }
    }
    if (str) trimmed += '"';
    trimmed = trimmed.replace(/,\s*([}\]])/g, "$1").replace(/,\s*$/, "");
    // Strip dangling `"key":` if cut after colon
    trimmed = trimmed.replace(/,?\s*"[^"]*"\s*:\s*$/, "");
    let closing = "";
    for (let i = st.length - 1; i >= 0; i -= 1) {
      closing += st[i] === "{" ? "}" : "]";
    }
    const parsed = tryDirect(trimmed + closing);
    if (parsed) return { parsed, wasTruncated: true };
  }

  return { parsed: null, wasTruncated: false };
}

function repairTruncatedJson(raw) {
  return repairTruncatedJsonWithMeta(raw).parsed;
}

/**
 * Parse a CSS rule/declaration snippet (e.g. from ```css ... ```) into a patch_node patch.
 */
function parseCssDeclarationBlockToPatch(cssRaw) {
  let body = String(cssRaw || "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();
  const braceMatch = /\{([\s\S]*?)\}/.exec(body);
  if (braceMatch) body = braceMatch[1];

  const declarations = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "(") depth += 1;
    else if (ch === ")" && depth > 0) depth -= 1;
    if (ch === ";" && depth === 0) {
      if (cur.trim()) declarations.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) declarations.push(cur.trim());

  const style = {};
  const layout = {};
  const text = {};
  const nodeExtras = {};

  for (const decl of declarations) {
    const colon = decl.indexOf(":");
    if (colon <= 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!val) continue;

    if (prop === "background" || prop === "background-image" || prop === "background-color") {
      if (prop === "background-image" && val.toLowerCase() === "none") continue;
      style.fill = val;
    } else if (prop === "border-radius") {
      const nums = val.split(/\s+/).map((x) => parseFloat(x)).filter(Number.isFinite);
      if (nums.length === 1) style.radius = nums[0];
      else if (nums.length >= 2) {
        style.radius = {
          tl: nums[0],
          tr: nums[1],
          br: nums[2] ?? nums[0],
          bl: nums[3] ?? nums[1],
        };
      }
    } else if (prop === "border") {
      style.border = val;
    } else if (prop === "outline") {
      style.outline = val;
    } else if (prop === "box-shadow") {
      style.shadows = val;
    } else if (prop === "filter") {
      style.filters = val;
    } else if (prop === "backdrop-filter" || prop === "-webkit-backdrop-filter") {
      style.backdropFilters = val;
    } else if (prop === "mix-blend-mode") {
      style.blendMode = val;
    } else if (prop === "opacity") {
      style.opacity = val;
    } else if (prop === "color") {
      text.color = val;
    } else if (prop === "font-size") {
      const px = parseFloat(val);
      if (Number.isFinite(px)) text.fontSize = px;
    } else if (prop === "font-weight") {
      const w = parseInt(val, 10);
      if (Number.isFinite(w)) text.fontWeight = w;
    } else if (prop === "font-family") {
      text.fontFamily = val.replace(/["']/g, "").split(",")[0].trim();
    } else if (prop === "letter-spacing") {
      const px = parseFloat(val);
      if (Number.isFinite(px)) text.letterSpacing = px;
    } else if (prop === "line-height") {
      const lh = parseFloat(val);
      if (Number.isFinite(lh)) text.lineHeight = lh;
    } else if (prop === "text-align") {
      text.align = val;
    } else if (prop === "text-transform") {
      text.textTransform = val;
    } else if (prop === "padding") {
      const nums = val.split(/\s+/).map((x) => parseFloat(x)).filter(Number.isFinite);
      if (nums.length === 1) layout.padding = nums[0];
      else if (nums.length >= 2) layout.padding = nums;
    } else if (prop === "gap") {
      const px = parseFloat(val);
      if (Number.isFinite(px)) layout.gap = px;
    } else if (prop === "transform") {
      const rot = /rotate\(\s*(-?\d+(?:\.\d+)?)deg\s*\)/i.exec(val);
      if (rot) nodeExtras.rotation = Number(rot[1]);
    }
  }

  const patch = {
    ...nodeExtras,
    ...(Object.keys(style).length ? { style } : {}),
    ...(Object.keys(layout).length ? { layout } : {}),
    ...(Object.keys(text).length ? { text } : {}),
  };
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Tolerantly parse ALL canvas-compatible artifacts from an AI reply:
 * - ```json-canvas```, ```json```, untagged JSON blocks, style-only JSON patches, raw JSON
 * - ```css``` / ```scss``` style snippets
 * - ```svg``` / inline `<svg>` artwork (single or multiple)
 * - ```html``` / inline HTML component snippets
 */
export function parseAiCanvasArtifacts(replyText) {
  const text = String(replyText || "");
  const allOps = [];
  const summaries = [];
  let pageBackground = null;
  let plan = null;
  let continueBuilding = false;
  let nextStepHint = "";
  const captureMeta = (p) => {
    if (!p || typeof p !== "object") return;
    if (Array.isArray(p.plan) && p.plan.length > 0) plan = p.plan.map(String);
    if (p.continueBuilding === true) continueBuilding = true;
    else if (p.continueBuilding === false) continueBuilding = false;
    if (typeof p.nextStepHint === "string" && p.nextStepHint.trim()) nextStepHint = p.nextStepHint.trim();
  };
  let canvasPayload = null;
  const svgMarkups = [];
  let htmlMarkup = null;
  const strippedSegments = [];
  let jsonTruncated = false;
  let inspectRequest = null;

  const inspectFenceRx = /```(?:json-inspect|inspect-canvas|inspect)\s*([\s\S]*?)```/gi;
  let im;
  while ((im = inspectFenceRx.exec(text)) !== null) {
    const parsedInspect = repairTruncatedJson(im[1]);
    if (parsedInspect && typeof parsedInspect === "object") {
      const nodeIds = Array.isArray(parsedInspect.nodeIds)
        ? parsedInspect.nodeIds
        : parsedInspect.nodeId
          ? [parsedInspect.nodeId]
          : Array.isArray(parsedInspect.frames)
            ? parsedInspect.frames
            : [];
      const pageIds = Array.isArray(parsedInspect.pageIds)
        ? parsedInspect.pageIds
        : parsedInspect.pageId
          ? [parsedInspect.pageId]
          : [];
      if (nodeIds.length > 0 || pageIds.length > 0) {
        inspectRequest = {
          nodeIds: [...(inspectRequest?.nodeIds || []), ...nodeIds],
          pageIds: [...(inspectRequest?.pageIds || []), ...pageIds],
          reason: parsedInspect.reason || inspectRequest?.reason || "",
        };
        strippedSegments.push(im[0]);
      }
    }
  }

  const extractOpsFromObject = (parsed) => {
    if (!parsed || typeof parsed !== "object") return null;
    if (Array.isArray(parsed)) {
      const ops = parsed
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          if (item.action) return item;
          if (item.type || item.name || item.children) return { action: "create_frame", node: item };
          return null;
        })
        .filter(Boolean);
      return ops.length > 0 ? { summary: "", operations: ops } : null;
    }
    const opsArray =
      (Array.isArray(parsed.operations) && parsed.operations) ||
      (Array.isArray(parsed.ops) && parsed.ops) ||
      (Array.isArray(parsed.actions) && parsed.actions) ||
      (Array.isArray(parsed.changes) && parsed.changes) ||
      (Array.isArray(parsed.edits) && parsed.edits) ||
      null;
    if (opsArray) {
      return { ...parsed, operations: opsArray };
    }
    if (Array.isArray(parsed.tokens) && parsed.tokens.length > 0) {
      return {
        summary: parsed.summary || "",
        operations: [{ action: "set_tokens", tokens: parsed.tokens }],
      };
    }
    if (Array.isArray(parsed.nodes) || parsed.node || parsed.action) {
      if (parsed.nodes && !parsed.operations) {
        return {
          summary: parsed.summary || "",
          operations: parsed.nodes.map((node) => ({ action: "create_frame", node })),
        };
      }
      if (parsed.node && !parsed.action) {
        return {
          summary: parsed.summary || "",
          operations: [{ action: "create_frame", parentId: parsed.parentId ?? null, node: parsed.node }],
        };
      }
      return parsed.action && !parsed.operations
        ? { summary: parsed.summary || "", operations: [parsed] }
        : parsed;
    }
    if (parsed.frame && typeof parsed.frame === "object") {
      return { summary: parsed.summary || "", operations: [{ action: "create_frame", node: parsed.frame }] };
    }
    if (parsed.patch && typeof parsed.patch === "object") {
      return {
        summary: parsed.summary || "",
        operations: [
          {
            action: "patch_node",
            nodeId: parsed.nodeId ?? parsed.targetId ?? parsed.id ?? null,
            patch: parsed.patch,
          },
        ],
      };
    }
    // Style/layout/text-only JSON response (target selected node cleanly)
    const styleKeys = [
      "style",
      "fill",
      "fills",
      "background",
      "backgroundColor",
      "gradient",
      "radius",
      "border",
      "borders",
      "outline",
      "shadows",
      "innerShadows",
      "filters",
      "backdropFilters",
      "blendMode",
      "opacity",
      "text",
      "layout",
    ];
    if (styleKeys.some((k) => parsed[k] !== undefined)) {
      return {
        summary: parsed.summary || "",
        operations: [
          {
            action: "patch_node",
            nodeId: parsed.nodeId ?? parsed.targetId ?? parsed.id ?? null,
            patch: parsed,
          },
        ],
      };
    }
    return null;
  };

  // 1. Extract all JSON / json-canvas fenced blocks (closed or trailing unclosed)
  const closedJsonRx = /```(?:json-canvas|canvas-json|jsonc|json)?\s*([\[{][\s\S]*?)```/gi;
  let m;
  while ((m = closedJsonRx.exec(text)) !== null) {
    const { parsed, wasTruncated } = repairTruncatedJsonWithMeta(m[1]);
    const extracted = extractOpsFromObject(parsed);
    if (extracted) {
      strippedSegments.push(m[0]);
      if (wasTruncated) jsonTruncated = true;
      if (extracted.summary) summaries.push(extracted.summary);
      if (Array.isArray(extracted.operations)) allOps.push(...extracted.operations);
      if (parsed?.pageBackground) pageBackground = parsed.pageBackground;
      captureMeta(parsed);
    }
  }

  if (allOps.length === 0) {
    const unclosedJson = /```(?:json-canvas|canvas-json|jsonc|json)?\s*([\[{][\s\S]*)$/i.exec(text);
    if (unclosedJson) {
      const { parsed, wasTruncated } = repairTruncatedJsonWithMeta(unclosedJson[1]);
      const extracted = extractOpsFromObject(parsed);
      if (extracted) {
        strippedSegments.push(unclosedJson[0]);
        jsonTruncated = true;
        if (wasTruncated || true) jsonTruncated = true;
        if (extracted.summary) summaries.push(extracted.summary);
        if (Array.isArray(extracted.operations)) allOps.push(...extracted.operations);
        captureMeta(parsed);
      }
    }
  }

  // 2. Fall back to unfenced JSON in prose if no fenced JSON succeeded
  if (allOps.length === 0) {
    let searchFrom = 0;
    while (searchFrom >= 0 && searchFrom < text.length) {
      const idx = text.indexOf("{", searchFrom);
      if (idx < 0) break;
      const { parsed, wasTruncated } = repairTruncatedJsonWithMeta(text.slice(idx));
      const extracted = extractOpsFromObject(parsed);
      if (extracted && Array.isArray(extracted.operations) && extracted.operations.length > 0) {
        if (wasTruncated) jsonTruncated = true;
        if (extracted.summary) summaries.push(extracted.summary);
        allOps.push(...extracted.operations);
        captureMeta(parsed);
        break;
      }
      searchFrom = idx + 1;
    }
  }

  // 3. Extract CSS blocks (```css / ```scss) when no JSON operations exist
  if (allOps.length === 0) {
    const cssRx = /```(?:css|scss)\s*([\s\S]*?)```/gi;
    while ((m = cssRx.exec(text)) !== null) {
      const patch = parseCssDeclarationBlockToPatch(m[1]);
      if (patch) {
        allOps.push({ action: "patch_node", nodeId: null, patch });
        strippedSegments.push(m[0]);
      }
    }
  }

  const remainingOps = [];
  for (const op of allOps) {
    const act = String(op?.action || "").toLowerCase();
    if (
      act === "inspect_nodes" ||
      act === "inspect_frame" ||
      act === "inspect_frames" ||
      act === "inspect_pages" ||
      act === "inspect_page" ||
      act === "inspect_file" ||
      act === "read_nodes" ||
      act === "read_canvas" ||
      act === "read_pages" ||
      act === "read_page" ||
      act === "read_file"
    ) {
      const nIds = Array.isArray(op.nodeIds)
        ? op.nodeIds
        : op.nodeId
          ? [op.nodeId]
          : Array.isArray(op.frames)
            ? op.frames
            : [];
      let pIds = Array.isArray(op.pageIds)
        ? op.pageIds
        : Array.isArray(op.pages)
          ? op.pages
          : op.pageId
            ? [op.pageId]
            : op.pageName
              ? [op.pageName]
              : [];
      if (
        pIds.length === 0 &&
        (act === "inspect_pages" || act === "inspect_file" || act === "read_pages" || act === "read_file")
      ) {
        pIds = ["all"];
      }
      if (nIds.length > 0 || pIds.length > 0) {
        inspectRequest = {
          nodeIds: [...(inspectRequest?.nodeIds || []), ...nIds],
          pageIds: [...(inspectRequest?.pageIds || []), ...pIds],
          reason: op.reason || inspectRequest?.reason || "",
        };
      }
    } else {
      remainingOps.push(op);
    }
  }

  if (remainingOps.length > 0 || pageBackground) {
    canvasPayload = {
      summary: summaries[0] || "",
      operations: remainingOps,
      ...(pageBackground ? { pageBackground } : {}),
      ...(plan ? { plan } : {}),
      ...(continueBuilding ? { continueBuilding: true } : {}),
      ...(nextStepHint ? { nextStepHint } : {}),
    };
  }

  // 4. Extract all SVG blocks (fenced first, then inline if no JSON operations)
  const svgFenceRx = /```(?:svg|xml)\s*([\s\S]*?)```/gi;
  while ((m = svgFenceRx.exec(text)) !== null) {
    if (m[1].includes("<svg")) {
      const raw = m[1];
      const s = raw.indexOf("<svg");
      const e = raw.lastIndexOf("</svg>");
      if (s >= 0 && e >= 0) {
        svgMarkups.push(raw.slice(s, e + 6).replace(/<script[\s\S]*?<\/script>/gi, ""));
        strippedSegments.push(m[0]);
      }
    }
  }
  if (svgMarkups.length === 0 && !canvasPayload && text.includes("<svg") && text.includes("</svg>")) {
    const s = text.indexOf("<svg");
    const e = text.lastIndexOf("</svg>");
    if (s >= 0 && e >= 0) {
      svgMarkups.push(text.slice(s, e + 6).replace(/<script[\s\S]*?<\/script>/gi, ""));
    }
  }

  // 5. Extract HTML component blocks when neither JSON nor SVG handled it
  if (!canvasPayload && svgMarkups.length === 0) {
    const htmlFence = /```(?:html|htm|jsx|tsx)\s*([\s\S]*?)```/i.exec(text);
    if (htmlFence && /<[a-z][\s\S]{0,2000}>/i.test(htmlFence[1].slice(0, 2000))) {
      htmlMarkup = htmlFence[1]
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/className=/g, "class=")
        .trim();
      strippedSegments.push(htmlFence[0]);
    } else {
      const lowerText = text.toLowerCase();
      for (const hTag of ["section", "div", "header", "footer", "main", "article", "nav", "button", "form"]) {
        const openIdx = lowerText.indexOf(`<${hTag}`);
        if (openIdx >= 0) {
          const closeTag = `</${hTag}>`;
          const closeIdx = lowerText.lastIndexOf(closeTag);
          if (closeIdx > openIdx) {
            const rawHtml = text.slice(openIdx, closeIdx + closeTag.length);
            htmlMarkup = rawHtml.replace(/<script[\s\S]*?<\/script>/gi, "").trim();
            strippedSegments.push(rawHtml);
            break;
          }
        }
      }
    }
  }

  let displayText = text;
  for (const seg of strippedSegments) {
    displayText = displayText.replace(seg, "");
  }
  const rawJsonMatch = /\{\s*"(?:summary|operations|ops|actions|changes|edits|action|nodes|node)"[\s\S]*$/i.exec(
    displayText,
  );
  if (rawJsonMatch) {
    displayText = displayText.slice(0, rawJsonMatch.index);
  }
  displayText = displayText.trim();

  if (!displayText && canvasPayload?.summary) {
    displayText = canvasPayload.summary;
  }

  return {
    canvasPayload,
    inspectRequest,
    svgMarkup: svgMarkups[0] || null,
    svgMarkups,
    htmlMarkup,
    jsonTruncated,
    displayText:
      displayText ||
      (canvasPayload
        ? "Updated canvas design."
        : htmlMarkup
          ? "Converted HTML response into canvas layers."
          : svgMarkups.length > 0
            ? "Added SVG artwork to canvas."
            : text),
  };
}

export function svgMarkupDimensions(markup) {
  const vb = /viewBox\s*=\s*["']([^"']+)["']/i.exec(markup || "");
  if (vb) {
    const nums = vb[1].trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      return { w: Math.round(nums[2]), h: Math.round(nums[3]), viewBox: vb[1].trim() };
    }
  }
  const wM = /\bwidth\s*=\s*["'](\d+(?:\.\d+)?)/i.exec(markup || "");
  const hM = /\bheight\s*=\s*["'](\d+(?:\.\d+)?)/i.exec(markup || "");
  const w = wM ? Math.round(Number(wM[1])) : 400;
  const h = hM ? Math.round(Number(hM[1])) : 300;
  return { w, h, viewBox: `0 0 ${w} ${h}` };
}

export function getViewportInsertOrigin(st, width = 800, height = 500) {
  if (!st?.viewport || !st?.canvasSize) return { x: 120, y: 120 };
  const center = G.screenToCanvas(st.viewport, {
    x: st.canvasSize.w / 2,
    y: st.canvasSize.h / 2,
  });
  return {
    x: Math.round(center.x - width / 2),
    y: Math.round(center.y - height / 2),
  };
}

function cloneSubtreeIntoDoc(doc, page, srcId, targetParentId = null, offset = { x: 40, y: 40 }) {
  const src = doc.nodes?.[srcId];
  if (!src) return null;
  const newId = nextId(doc);
  const copy = structuredClone(src);
  copy.id = newId;
  copy.name = `${src.name || "Layer"} Copy`;
  copy.parentId = targetParentId;
  copy.childIds = [];
  if (targetParentId == null) {
    copy.position = {
      ...(copy.position || {}),
      x: Math.round((copy.position?.x ?? 0) + (offset.x ?? 40)),
      y: Math.round((copy.position?.y ?? 0) + (offset.y ?? 40)),
    };
  }
  doc.nodes[newId] = copy;
  if (targetParentId && doc.nodes[targetParentId]) {
    doc.nodes[targetParentId].childIds = [...(doc.nodes[targetParentId].childIds || []), newId];
  } else if (page) {
    page.rootNodeIds = [...(page.rootNodeIds || []), newId];
  }
  for (const cid of src.childIds || []) {
    cloneSubtreeIntoDoc(doc, page, cid, newId, { x: 0, y: 0 });
  }
  return copy;
}

function isAspectSizeToken(val) {
  if (val == null) return false;
  if (typeof val === "string") {
    const t = val.trim().toLowerCase();
    return t === "auto" || t === "aspect" || t === "natural" || t === "ratio" || t === "intrinsic";
  }
  if (typeof val === "object") {
    const k = String(val.kind || "").trim().toLowerCase();
    return k === "auto" || k === "aspect" || k === "natural" || k === "ratio" || k === "intrinsic";
  }
  return false;
}

function estimateNodePx(doc, node, axis = "w") {
  const sz = node?.size?.[axis];
  if (sz?.px != null && Number.isFinite(Number(sz.px)) && Number(sz.px) > 0) {
    return Number(sz.px);
  }
  const domBox = readDomRenderedBox(node?.id);
  if (domBox && domBox[axis] > 0) return domBox[axis];
  const bounds = computeEstimatedWorldBounds(doc, node?.id);
  if (bounds && bounds[axis] > 0) return bounds[axis];
  return axis === "w" ? 320 : 200;
}

function resolveSiblingPlacementIndex(list, op, selfId) {
  if (!Array.isArray(list)) return 0;
  const filtered = list.filter((cid) => cid !== selfId);
  if (op?.beforeId) {
    const beforeIdx = filtered.indexOf(op.beforeId);
    if (beforeIdx >= 0) return beforeIdx;
  }
  if (op?.afterId) {
    const afterIdx = filtered.indexOf(op.afterId);
    if (afterIdx >= 0) return afterIdx + 1;
  }
  const placement = String(op?.placement || "").toLowerCase();
  if (placement === "start" || placement === "first" || placement === "prepend") return 0;
  if (placement === "end" || placement === "last" || placement === "append") return filtered.length;
  if (typeof op?.index === "number" && Number.isFinite(op.index)) {
    return Math.max(0, Math.min(filtered.length, Math.round(op.index)));
  }
  return filtered.length;
}

function positionNodeInList(doc, page, parentId, nodeId, op) {
  if (!op) return;
  const beforeTargetId = op.beforeId ? resolveTargetNodeId(doc, op.beforeId, []) : null;
  const afterTargetId = op.afterId ? resolveTargetNodeId(doc, op.afterId, []) : null;
  const resolvedOp = {
    ...op,
    ...(beforeTargetId ? { beforeId: beforeTargetId } : {}),
    ...(afterTargetId ? { afterId: afterTargetId } : {}),
  };
  if (
    beforeTargetId ||
    afterTargetId ||
    op.placement !== undefined ||
    typeof op.index === "number"
  ) {
    if (parentId && doc.nodes[parentId]) {
      const siblings = (doc.nodes[parentId].childIds || []).filter((cid) => cid !== nodeId);
      const idx = resolveSiblingPlacementIndex(siblings, resolvedOp, nodeId);
      siblings.splice(idx, 0, nodeId);
      doc.nodes[parentId].childIds = siblings;
    } else if (page) {
      const roots = (page.rootNodeIds || []).filter((cid) => cid !== nodeId);
      const idx = resolveSiblingPlacementIndex(roots, resolvedOp, nodeId);
      roots.splice(idx, 0, nodeId);
      page.rootNodeIds = roots;
    }
  }
}

function normalizeNodeStatesSpec(rawStates, tokens = []) {
  if (!rawStates || typeof rawStates !== "object") return null;
  const out = {};
  for (const key of ["hover", "pressed"]) {
    const st = rawStates[key];
    if (!st || typeof st !== "object") continue;
    const enabled = st.enabled !== false;
    const normStyle = st.style ? buildNormalizedStylePatch(st.style, st, tokens) : null;
    const normTr = st.transition && typeof st.transition === "object"
      ? {
          duration: Math.max(0, Number(st.transition.duration ?? (key === "pressed" ? 140 : 220))),
          easing: st.transition.easing || "cubic-bezier(0.22, 1, 0.36, 1)",
          delay: Math.max(0, Number(st.transition.delay ?? 0)),
        }
      : undefined;
    const rawStyle = st.rawStyle && typeof st.rawStyle === "object"
      ? { ...st.rawStyle }
      : st.transform
        ? { transform: String(st.transform) }
        : undefined;
    out[key] = {
      enabled,
      ...(st.trigger === "parent" ? { trigger: "parent" } : {}),
      ...(normStyle && Object.keys(normStyle).length > 0 ? { style: normStyle } : {}),
      ...(st.text && typeof st.text === "object" ? { text: { ...st.text } } : {}),
      ...(rawStyle ? { rawStyle } : {}),
      ...(normTr ? { transition: normTr } : {}),
      ...(st.rotation != null ? { rotation: Number(st.rotation) } : {}),
      ...(st.clipContent != null ? { clipContent: Boolean(st.clipContent) } : {}),
    };
  }
  return Object.keys(out).length > 0 ? out : null;
}

function cloneSubtreeForComponent(doc, srcRootId, { tagMaster = false } = {}) {
  const ids = G.subtreeIds(doc.nodes, srcRootId);
  const idMap = new Map();
  for (const oldId of ids) {
    idMap.set(oldId, `cnode_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
  }
  for (const oldId of ids) {
    const src = doc.nodes[oldId];
    if (!src) continue;
    const newId = idMap.get(oldId);
    const cloned = structuredClone(src);
    cloned.id = newId;
    cloned.parentId = src.parentId && idMap.has(src.parentId) ? idMap.get(src.parentId) : null;
    cloned.childIds = (src.childIds || []).map((cid) => idMap.get(cid)).filter(Boolean);
    if (oldId === srcRootId) {
      cloned.x = 0;
      cloned.y = 0;
      cloned.position = { x: 0, y: 0 };
      delete cloned.componentRef;
    }
    if (tagMaster) {
      cloned.masterNodeId = src.masterNodeId || oldId;
    }
    doc.nodes[newId] = cloned;
  }
  return { rootId: idMap.get(srcRootId), idMap };
}

function applyComponentStatePatch(doc, stateRootId, stSpec) {
  const root = doc.nodes[stateRootId];
  if (!root || !stSpec || typeof stSpec !== "object") return;
  const rootPatch = stSpec.patch && typeof stSpec.patch === "object"
    ? stSpec.patch
    : {
        ...(stSpec.style ? { style: stSpec.style } : {}),
        ...(stSpec.fill !== undefined ? { fill: stSpec.fill } : {}),
        ...(stSpec.border !== undefined ? { border: stSpec.border } : {}),
        ...(stSpec.shadows !== undefined ? { shadows: stSpec.shadows } : {}),
        ...(stSpec.shadow !== undefined ? { shadow: stSpec.shadow } : {}),
        ...(stSpec.opacity !== undefined ? { opacity: stSpec.opacity } : {}),
        ...(stSpec.radius !== undefined ? { radius: stSpec.radius } : {}),
        ...(stSpec.text ? { text: stSpec.text } : {}),
        ...(stSpec.rawStyle ? { rawStyle: stSpec.rawStyle } : {}),
        ...(stSpec.transform ? { rawStyle: { ...(stSpec.rawStyle || {}), transform: stSpec.transform } } : {}),
        ...(stSpec.rotation != null ? { rotation: stSpec.rotation } : {}),
      };
  if (Object.keys(rootPatch).length > 0) {
    applySingleNodePatch(doc, root, rootPatch, null);
  }
  if (Array.isArray(stSpec.childPatches)) {
    for (const cp of stSpec.childPatches) {
      if (!cp || !cp.patch) continue;
      const subIds = G.subtreeIds(doc.nodes, stateRootId);
      const matchId = subIds.find((sid) => {
        const sn = doc.nodes[sid];
        if (!sn) return false;
        if (cp.nodeId && (sn.id === cp.nodeId || sn.masterNodeId === cp.nodeId)) return true;
        if (cp.name && String(sn.name || "").toLowerCase() === String(cp.name).toLowerCase()) return true;
        return false;
      });
      if (matchId && doc.nodes[matchId]) {
        applySingleNodePatch(doc, doc.nodes[matchId], cp.patch, null);
      }
    }
  }
}

function createComponentFromNodeInDoc(doc, nodeId, op = {}) {
  const srcRoot = doc.nodes?.[nodeId];
  if (!srcRoot) return null;

  const compId = `comp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const { rootId: masterRootId, idMap } = cloneSubtreeForComponent(doc, nodeId, { tagMaster: false });

  // Tag the original instance subtree with masterNodeId and componentRef
  for (const [oldId, newMasterId] of idMap.entries()) {
    const orig = doc.nodes[oldId];
    if (!orig) continue;
    orig.masterNodeId = newMasterId;
    if (oldId === nodeId) {
      orig.componentRef = { componentId: compId, variantId: "initial", variationId: "v1" };
    }
  }
  // Ensure master nodes also have consistent masterNodeId = their own id
  for (const newMasterId of idMap.values()) {
    if (doc.nodes[newMasterId]) doc.nodes[newMasterId].masterNodeId = newMasterId;
  }

  const buildStateEntry = (stKey, stSpec, pos) => {
    if (!stSpec || typeof stSpec !== "object" || stSpec.enabled === false) {
      return { enabled: false, rootNodeId: null, overrides: {} };
    }
    const { rootId: stRootId } = cloneSubtreeForComponent(doc, masterRootId, { tagMaster: true });
    if (doc.nodes[stRootId] && pos) {
      doc.nodes[stRootId].x = pos.x;
      doc.nodes[stRootId].y = pos.y;
      doc.nodes[stRootId].position = { x: pos.x, y: pos.y };
    }
    applyComponentStatePatch(doc, stRootId, stSpec);
    return {
      enabled: true,
      rootNodeId: stRootId,
      overrides: {},
      ...(stSpec.transition
        ? {
            transition: {
              duration: Math.max(0, Number(stSpec.transition.duration ?? (stKey === "pressed" ? 140 : 220))),
              easing: stSpec.transition.easing || "cubic-bezier(0.22, 1, 0.36, 1)",
              delay: Math.max(0, Number(stSpec.transition.delay ?? 0)),
            },
          }
        : {}),
    };
  };

  const rootBox = G.absoluteRect(doc.nodes, masterRootId);
  const cellW = Math.max(120, Math.round(rootBox?.w || srcRoot?.size?.w?.px || 220));
  const cellH = Math.max(48, Math.round(rootBox?.h || srcRoot?.size?.h?.px || 52));
  const COL_GAP = 80;
  const ROW_GAP = 48;

  const varSpecs = Array.isArray(op.variations) && op.variations.length > 0
    ? op.variations
    : [
        {
          name: "V1",
          states: op.states || (op.hover || op.pressed ? { hover: op.hover, pressed: op.pressed } : {}),
        },
      ];

  const variations = varSpecs.map((vs, idx) => {
    const vId = `v${idx + 1}`;
    const colX = idx * (cellW + COL_GAP);
    let vInitRootId = masterRootId;
    if (idx > 0) {
      const { rootId: clonedVInit } = cloneSubtreeForComponent(doc, masterRootId, { tagMaster: true });
      vInitRootId = clonedVInit;
      if (doc.nodes[vInitRootId]) {
        doc.nodes[vInitRootId].x = colX;
        doc.nodes[vInitRootId].y = 0;
        doc.nodes[vInitRootId].position = { x: colX, y: 0 };
      }
      if (vs.patch || vs.style || vs.text) {
        applyComponentStatePatch(doc, vInitRootId, vs);
      }
    }
    const vStates = vs.states || (vs.hover || vs.pressed ? { hover: vs.hover, pressed: vs.pressed } : {});
    return {
      id: vId,
      name: vs.name || `V${idx + 1}`,
      states: {
        initial: { enabled: true, rootNodeId: vInitRootId, overrides: {} },
        hover: buildStateEntry("hover", vStates.hover, { x: colX, y: cellH + ROW_GAP }),
        pressed: buildStateEntry("pressed", vStates.pressed, { x: colX, y: 2 * (cellH + ROW_GAP) }),
      },
    };
  });

  const newComp = {
    id: compId,
    name: op.name || srcRoot.name || "Component",
    rootNodeId: masterRootId,
    variants: [{ id: "initial", name: "Initial", trigger: "initial", overrides: {} }],
    variations,
    createdAt: Date.now(),
  };
  doc.components = [...(doc.components || []), newComp];

  if (Array.isArray(op.linkInstances)) {
    for (const li of op.linkInstances) {
      if (!li) continue;
      const instTargetId = resolveTargetNodeId(doc, li.nodeId || li.targetId || li.target, []);
      const instNode = instTargetId ? doc.nodes?.[instTargetId] : null;
      if (!instNode) continue;
      const matchedVar =
        variations.find(
          (v) =>
            v.id === li.variationId ||
            v.id === li.variation ||
            String(v.name || "").toLowerCase() === String(li.variation || li.variationId || "").toLowerCase(),
        ) || variations[0];
      instNode.masterNodeId = masterRootId;
      instNode.componentRef = {
        componentId: compId,
        variantId: "initial",
        variationId: matchedVar.id,
      };
      const subIds = G.subtreeIds(doc.nodes, instTargetId);
      const masterSubIds = G.subtreeIds(doc.nodes, masterRootId);
      for (let i = 1; i < subIds.length && i < masterSubIds.length; i += 1) {
        if (doc.nodes[subIds[i]]) {
          doc.nodes[subIds[i]].masterNodeId = masterSubIds[i];
        }
      }
      if (li.patch) applySingleNodePatch(doc, instNode, li.patch, null);
    }
  }
  return newComp;
}

function instantiateComponentInDoc(doc, page, comp, op = {}, parentId = null, fallbackPos = { x: 0, y: 0 }) {
  if (!doc || !comp) return null;
  const vars = Array.isArray(comp.variations) ? comp.variations : [];
  const reqVar = op.variationId || op.variation || op.componentRef?.variationId;
  const vr = reqVar
    ? vars.find(
        (v) =>
          v.id === reqVar ||
          String(v.name || "").toLowerCase() === String(reqVar).toLowerCase(),
      ) || vars[0]
    : vars[0];
  const srcRootId = vr?.states?.initial?.rootNodeId || comp.rootNodeId;
  if (!srcRootId || !doc.nodes?.[srcRootId]) return null;

  const cloned = cloneSubtreeIntoDoc(doc, page, srcRootId, parentId ?? null, {
    x: op.x ?? fallbackPos?.x ?? 0,
    y: op.y ?? fallbackPos?.y ?? 0,
  });
  if (!cloned) return null;

  const instIds = G.subtreeIds(doc.nodes, cloned.id);
  const srcIds = G.subtreeIds(doc.nodes, srcRootId);
  for (let i = 0; i < instIds.length && i < srcIds.length; i += 1) {
    const instN = doc.nodes[instIds[i]];
    const srcN = doc.nodes[srcIds[i]];
    if (instN && srcN) {
      instN.masterNodeId = srcN.masterNodeId || srcN.id;
    }
  }
  cloned.componentRef = {
    componentId: comp.id,
    variantId: "initial",
    variationId: vr?.id || "v1",
  };
  cloned.name = op.name || comp.name || doc.nodes?.[srcRootId]?.name || "Component";
  if (op.patch) applySingleNodePatch(doc, cloned, op.patch, page);
  if (op.text) applySingleNodePatch(doc, cloned, { text: op.text }, page);
  if (op.link) applySingleNodePatch(doc, cloned, { link: op.link }, page);
  return cloned;
}

function addVariationToComponentInDoc(doc, comp, op = {}) {
  if (!doc || !comp) return null;
  if (!Array.isArray(comp.variations)) comp.variations = [];
  const baseInitRootId = comp.variations[0]?.states?.initial?.rootNodeId || comp.rootNodeId;
  if (!baseInitRootId || !doc.nodes?.[baseInitRootId]) return null;

  const { rootId: newInitRootId } = cloneSubtreeForComponent(doc, baseInitRootId, { tagMaster: true });
  applyComponentStatePatch(doc, newInitRootId, op);

  const nextIdx = comp.variations.length + 1;
  const baseInitBox = G.absoluteRect(doc.nodes, baseInitRootId);
  const cellW = Math.max(120, Math.round(baseInitBox?.w || doc.nodes[baseInitRootId]?.size?.w?.px || 220));
  const cellH = Math.max(48, Math.round(baseInitBox?.h || doc.nodes[baseInitRootId]?.size?.h?.px || 52));
  const colX = (nextIdx - 1) * (cellW + 80);
  if (doc.nodes[newInitRootId]) {
    doc.nodes[newInitRootId].x = colX;
    doc.nodes[newInitRootId].y = 0;
    doc.nodes[newInitRootId].position = { x: colX, y: 0 };
  }

  const stSpec = op.states || (op.hover || op.pressed ? { hover: op.hover, pressed: op.pressed } : {});
  const buildSt = (stKey, s, rowIdx) => {
    if (!s || typeof s !== "object" || s.enabled === false) {
      return { enabled: false, rootNodeId: null, overrides: {} };
    }
    const { rootId: stRootId } = cloneSubtreeForComponent(doc, newInitRootId, { tagMaster: true });
    const rowY = rowIdx * (cellH + 48);
    if (doc.nodes[stRootId]) {
      doc.nodes[stRootId].x = colX;
      doc.nodes[stRootId].y = rowY;
      doc.nodes[stRootId].position = { x: colX, y: rowY };
    }
    applyComponentStatePatch(doc, stRootId, s);
    return {
      enabled: true,
      rootNodeId: stRootId,
      overrides: {},
      ...(s.transition
        ? {
            transition: {
              duration: Math.max(0, Number(s.transition.duration ?? (stKey === "pressed" ? 140 : 220))),
              easing: s.transition.easing || "cubic-bezier(0.22, 1, 0.36, 1)",
              delay: Math.max(0, Number(s.transition.delay ?? 0)),
            },
          }
        : {}),
    };
  };

  const newVar = {
    id: `v${Date.now().toString(36)}_${nextIdx}`,
    name: op.name || `V${nextIdx}`,
    states: {
      initial: { enabled: true, rootNodeId: newInitRootId, overrides: {} },
      hover: buildSt("hover", stSpec.hover, 1),
      pressed: buildSt("pressed", stSpec.pressed, 2),
    },
  };
  comp.variations.push(newVar);
  return newVar;
}

function replaceNodeChildren(doc, page, target, childrenSpec = []) {
  if (!doc || !target || !Array.isArray(childrenSpec)) return [];
  const owningPage = findPageOwningNode(doc, target.id, page);
  for (const cid of [...(target.childIds || [])]) {
    removeSubtreeFromDoc(doc, cid);
  }
  target.childIds = [];
  const addedIds = [];
  for (const childSpec of childrenSpec) {
    if (!childSpec || typeof childSpec !== "object") continue;
    const created = buildSubtreeIntoDoc(doc, owningPage, childSpec, target.id, null);
    addedIds.push(created.id);
  }
  return addedIds;
}

function applySingleNodePatch(doc, target, p, page = null) {
  if (!target || !p || typeof p !== "object") return false;
  let mutated = false;
  if (p.name !== undefined && String(p.name).trim()) {
    target.name = String(p.name).trim();
    mutated = true;
  }
  if (p.visible !== undefined) {
    target.visible = Boolean(p.visible);
    mutated = true;
  }
  if (p.hidden !== undefined) {
    target.hidden = Boolean(p.hidden);
    mutated = true;
  }
  if (p.zIndex !== undefined) {
    const z = Number(p.zIndex);
    target.zIndex = Number.isFinite(z) ? Math.round(z) : undefined;
    mutated = true;
  }
  if (
    p.x != null ||
    p.y != null ||
    p.absolute !== undefined ||
    p.position?.absolute !== undefined ||
    p.constraints !== undefined ||
    p.position?.constraints !== undefined
  ) {
    const nextConstraints = p.position?.constraints ?? p.constraints;
    target.position = {
      ...(target.position || {}),
      ...(p.x != null ? { x: num(p.x, target.position?.x ?? 0) } : {}),
      ...(p.y != null ? { y: num(p.y, target.position?.y ?? 0) } : {}),
      ...(p.position?.absolute !== undefined
        ? { absolute: Boolean(p.position.absolute) }
        : p.absolute !== undefined
          ? { absolute: Boolean(p.absolute) }
          : {}),
      ...(nextConstraints && typeof nextConstraints === "object"
        ? { constraints: { ...(target.position?.constraints || {}), ...nextConstraints } }
        : {}),
    };
    mutated = true;
  }

  const rawW = p.size?.w !== undefined ? p.size.w : p.w !== undefined ? p.w : p.width;
  const rawH = p.size?.h !== undefined ? p.size.h : p.h !== undefined ? p.h : p.height;
  const imgInfo = resolveNodeImageInfo(target, doc.assets);
  const wantAspectH = Boolean(p.matchImageAspectRatio) || isAspectSizeToken(rawH);
  const wantAspectW = isAspectSizeToken(rawW);

  if (rawW !== undefined || rawH !== undefined || wantAspectH || wantAspectW) {
    const nextSize = { ...(target.size || {}) };
    if (rawW !== undefined && !wantAspectW) {
      nextSize.w = normalizeSize(rawW);
    }
    if (rawH !== undefined && !wantAspectH) {
      nextSize.h = normalizeSize(rawH);
    }
    if (imgInfo?.naturalWidth && imgInfo?.naturalHeight) {
      const natW = imgInfo.naturalWidth;
      const natH = imgInfo.naturalHeight;
      if (wantAspectH) {
        if (String(rawH || "").trim().toLowerCase() === "natural") {
          nextSize.h = { kind: "fixed", px: natH };
        } else {
          const basisW =
            nextSize.w?.px != null && Number(nextSize.w.px) > 0
              ? Number(nextSize.w.px)
              : estimateNodePx(doc, target, "w");
          nextSize.h = {
            kind: "fixed",
            px: Math.round((basisW / natW) * natH * 100) / 100,
          };
        }
      } else if (wantAspectW) {
        if (String(rawW || "").trim().toLowerCase() === "natural") {
          nextSize.w = { kind: "fixed", px: natW };
        } else {
          const basisH =
            nextSize.h?.px != null && Number(nextSize.h.px) > 0
              ? Number(nextSize.h.px)
              : estimateNodePx(doc, target, "h");
          nextSize.w = {
            kind: "fixed",
            px: Math.round((basisH / natH) * natW * 100) / 100,
          };
        }
      }
    } else {
      if (wantAspectW && rawW !== undefined) nextSize.w = normalizeSize(rawW);
      if (wantAspectH && rawH !== undefined) nextSize.h = normalizeSize(rawH);
    }
    target.size = nextSize;
    mutated = true;
  }

  if (p.layout) {
    target.layout = normalizeLayout({ ...(target.layout || {}), ...p.layout });
    mutated = true;
  }
  if (p.clipContent !== undefined) {
    target.clipContent = Boolean(p.clipContent);
    if (target.clipContent) {
      target.style = { ...(target.style || {}), overflow: "hidden" };
    }
    mutated = true;
  }
  if (p.rotation != null) {
    target.rotation = num(p.rotation, 0);
    mutated = true;
  }
  if (p.minWidth !== undefined) {
    target.minWidth = p.minWidth;
    mutated = true;
  }
  if (p.maxWidth !== undefined) {
    target.maxWidth = p.maxWidth;
    mutated = true;
  }
  if (p.minHeight !== undefined) {
    target.minHeight = p.minHeight;
    mutated = true;
  }
  if (p.maxHeight !== undefined) {
    target.maxHeight = p.maxHeight;
    mutated = true;
  }
  if (p.input && typeof p.input === "object") {
    target.input = { ...(target.input || {}), ...p.input };
    mutated = true;
  }
  if (p.link !== undefined || p.href !== undefined) {
    const rawLink = p.link ?? (p.href ? { url: p.href, target: p.target || "_blank" } : null);
    if (!rawLink || (typeof rawLink === "object" && !rawLink.url)) {
      delete target.link;
    } else if (typeof rawLink === "string") {
      target.link = { url: rawLink.trim(), target: "_blank" };
    } else if (typeof rawLink === "object" && rawLink.url) {
      target.link = {
        url: String(rawLink.url).trim(),
        target: rawLink.target === "_self" ? "_self" : "_blank",
      };
    }
    mutated = true;
  }

  if (p.rawStyle && typeof p.rawStyle === "object") {
    const mergedRaw = { ...(target.rawStyle || {}) };
    for (const [k, v] of Object.entries(p.rawStyle)) {
      if (v === null) delete mergedRaw[k];
      else if (v !== undefined) mergedRaw[k] = v;
    }
    target.rawStyle = mergedRaw;
    mutated = true;
  }

  if (p.image || p.fit !== undefined) {
    target.image = {
      ...(target.image || {}),
      ...(p.image && typeof p.image === "object" ? p.image : {}),
      ...(p.image?.overlay ? { overlay: { ...(target.image?.overlay || {}), ...p.image.overlay } } : {}),
      ...(p.image?.mask ? { mask: { ...(target.image?.mask || {}), ...p.image.mask } } : {}),
      ...(p.fit !== undefined ? { fit: p.fit } : {}),
    };
    mutated = true;
  }
  if (p.zIndex !== undefined) {
    if (p.zIndex === null) delete target.zIndex;
    else if (Number.isFinite(Number(p.zIndex))) target.zIndex = Math.round(Number(p.zIndex));
    mutated = true;
  }
  if (p.hidden !== undefined) {
    target.hidden = Boolean(p.hidden);
    target.visible = !target.hidden;
    mutated = true;
  } else if (p.visible !== undefined) {
    target.visible = Boolean(p.visible);
    target.hidden = !target.visible;
    mutated = true;
  }
  if (p.tag !== undefined) {
    if (!p.tag) delete target.tag;
    else target.tag = String(p.tag).trim().toLowerCase();
    mutated = true;
  }
  if (p.anchorId !== undefined) {
    if (!p.anchorId) delete target.anchorId;
    else target.anchorId = String(p.anchorId).trim().replace(/^#+/, "").replace(/\s+/g, "-").replace(/[^a-zA-Z0-9_-]/g, "");
    mutated = true;
  }
  if (p.flexGrow !== undefined || p.flexShrink !== undefined || p.alignSelf !== undefined) {
    target.layout = {
      ...(target.layout || { mode: "none" }),
      ...(p.flexGrow !== undefined ? { flexGrow: p.flexGrow === null ? undefined : Number(p.flexGrow) } : {}),
      ...(p.flexShrink !== undefined ? { flexShrink: p.flexShrink === null ? undefined : Number(p.flexShrink) } : {}),
      ...(p.alignSelf !== undefined ? { alignSelf: p.alignSelf || undefined } : {}),
    };
    mutated = true;
  }
  if (p.animation !== undefined) {
    if (p.animation === null || p.animation === false) {
      delete target.animation;
    } else if (typeof p.animation === "object") {
      target.animation = {
        ...(target.animation || {}),
        ...p.animation,
        enabled: p.animation.enabled !== false,
      };
    }
    mutated = true;
  }
  if (p.interactions !== undefined) {
    if (!Array.isArray(p.interactions) || p.interactions.length === 0) {
      delete target.interactions;
    } else {
      target.interactions = p.interactions
        .filter((it) => it && typeof it === "object" && it.action)
        .map((it, idx) => ({
          id: it.id || `int_${Date.now().toString(36)}_${idx}`,
          trigger: it.trigger || "click",
          action: it.action,
          ...(it.targetId ? { targetId: String(it.targetId) } : {}),
          ...(it.variation ? { variation: String(it.variation) } : {}),
        }));
    }
    mutated = true;
  }
  if (p.responsive && typeof p.responsive === "object") {
    target.responsive = { ...(target.responsive || {}), ...p.responsive };
    mutated = true;
  }
  if (p.formConfig && typeof p.formConfig === "object") {
    target.formConfig = { ...(target.formConfig || {}), ...p.formConfig };
    mutated = true;
  }
  if (p.bpOverrides && typeof p.bpOverrides === "object") {
    const nextBp = { ...(target.bpOverrides || {}) };
    for (const bpKey of ["laptop", "phone"]) {
      const ov = p.bpOverrides[bpKey];
      if (ov === null) {
        delete nextBp[bpKey];
      } else if (ov && typeof ov === "object") {
        nextBp[bpKey] = {
          ...(nextBp[bpKey] || {}),
          ...ov,
          ...(ov.layout ? { layout: { ...(nextBp[bpKey]?.layout || {}), ...ov.layout } } : {}),
          ...(ov.size ? { size: { ...(nextBp[bpKey]?.size || {}), ...ov.size } } : {}),
          ...(ov.style ? { style: { ...(nextBp[bpKey]?.style || {}), ...ov.style } } : {}),
          ...(ov.text ? { text: { ...(nextBp[bpKey]?.text || {}), ...ov.text } } : {}),
        };
      }
    }
    target.bpOverrides = nextBp;
    mutated = true;
  }

  if (p.video && typeof p.video === "object") {
    target.video = {
      ...(target.video || {}),
      ...p.video,
      ...(p.video.overlay ? { overlay: { ...(target.video?.overlay || {}), ...p.video.overlay } } : {}),
    };
    mutated = true;
  }

  if (target.type === "svg") {
    if (p.viewBox !== undefined) {
      target.viewBox = String(p.viewBox);
      mutated = true;
    }
    const nextSvgMarkup =
      p.svgMarkup !== undefined
        ? p.svgMarkup
        : p.svgOuterHtml !== undefined
          ? p.svgOuterHtml
          : p.rawSvg !== undefined
            ? p.rawSvg
            : typeof p.svg === "string"
              ? p.svg
              : typeof p.markup === "string"
                ? p.markup
                : undefined;
    if (nextSvgMarkup !== undefined) {
      const cleanSvg = String(nextSvgMarkup).replace(/<script[\s\S]*?<\/script>/gi, "");
      target.svgMarkup = cleanSvg;
      // Clear legacy imported vector fields/children so CanvasNode renders updated svgMarkup immediately
      delete target.svgOuterHtml;
      delete target.rawSvg;
      delete target.svgInnerHtml;
      for (const cid of [...(target.childIds || [])]) {
        removeSubtreeFromDoc(doc, cid);
      }
      target.childIds = [];
      if (!p.viewBox) {
        target.viewBox = svgMarkupDimensions(cleanSvg).viewBox || target.viewBox;
      }
      mutated = true;
    }
  }

  const stylePatch = buildNormalizedStylePatch(p.style, p, doc.tokens);
  if (Object.keys(stylePatch).length > 0) {
    target.style = {
      ...(target.style || {}),
      ...stylePatch,
    };
    if (target.type === "text" && stylePatch.fill?.color && !p.text?.color) {
      target.text = { ...(target.text || {}), color: stylePatch.fill.color };
    }
    mutated = true;
  }
  if (p.shader && target.type === "shader") {
    target.shader = {
      ...(target.shader || {}),
      ...p.shader,
      ...(p.shader.params
        ? { params: { ...(target.shader?.params || {}), ...p.shader.params } }
        : {}),
    };
    mutated = true;
  }
  const rawStatesPatch =
    p.states || (p.hover || p.pressed ? { hover: p.hover, pressed: p.pressed } : null);
  if (rawStatesPatch) {
    const normSt = normalizeNodeStatesSpec(rawStatesPatch, doc.tokens);
    if (normSt) {
      target.states = {
        ...(target.states || {}),
        ...(normSt.hover
          ? {
              hover: {
                ...(target.states?.hover || {}),
                ...normSt.hover,
                ...(normSt.hover.style
                  ? { style: { ...(target.states?.hover?.style || {}), ...normSt.hover.style } }
                  : {}),
                ...(normSt.hover.text
                  ? { text: { ...(target.states?.hover?.text || {}), ...normSt.hover.text } }
                  : {}),
                ...(normSt.hover.rawStyle
                  ? { rawStyle: { ...(target.states?.hover?.rawStyle || {}), ...normSt.hover.rawStyle } }
                  : {}),
              },
            }
          : {}),
        ...(normSt.pressed
          ? {
              pressed: {
                ...(target.states?.pressed || {}),
                ...normSt.pressed,
                ...(normSt.pressed.style
                  ? { style: { ...(target.states?.pressed?.style || {}), ...normSt.pressed.style } }
                  : {}),
                ...(normSt.pressed.text
                  ? { text: { ...(target.states?.pressed?.text || {}), ...normSt.pressed.text } }
                  : {}),
                ...(normSt.pressed.rawStyle
                  ? { rawStyle: { ...(target.states?.pressed?.rawStyle || {}), ...normSt.pressed.rawStyle } }
                  : {}),
              },
            }
          : {}),
      };
      mutated = true;
    }
  }
  if ((p.componentRef || p.variationId || p.variation) && target.componentRef?.componentId) {
    const comp = (doc.components || []).find((c) => c.id === target.componentRef.componentId);
    const reqVar = p.componentRef?.variationId || p.variationId || p.variation;
    const matchedVar = comp && reqVar
      ? (comp.variations || []).find(
          (v) =>
            v.id === reqVar ||
            String(v.name || "").toLowerCase() === String(reqVar).toLowerCase(),
        )
      : null;
    target.componentRef = {
      ...target.componentRef,
      ...(p.componentRef && typeof p.componentRef === "object" ? p.componentRef : {}),
      ...(matchedVar ? { variationId: matchedVar.id } : {}),
    };
    mutated = true;
  }
  if (p.text) {
    const textUpdates =
      typeof p.text === "string" ? { content: p.text } : p.text;
    if (target.type === "text") {
      target.text = { ...(target.text || {}), ...textUpdates };
      if (textUpdates.content !== undefined && textUpdates.html === undefined) {
        delete target.text.html;
      }
      if (textUpdates.color) {
        const cf = { kind: "solid", color: textUpdates.color };
        target.style = { ...(target.style || {}), fill: cf, fills: [cf] };
      }
      mutated = true;
    } else {
      const innerText = findFirstDescendantTextNode(doc, target.id);
      if (innerText) {
        innerText.text = { ...(innerText.text || {}), ...textUpdates };
        if (textUpdates.content !== undefined && textUpdates.html === undefined) {
          delete innerText.text.html;
        }
        if (textUpdates.color) {
          const cf = { kind: "solid", color: textUpdates.color };
          innerText.style = { ...(innerText.style || {}), fill: cf, fills: [cf] };
        }
        mutated = true;
      }
    }
  }

  if (Array.isArray(p.children) && (target.type === "frame" || target.type === "group")) {
    replaceNodeChildren(doc, page, target, p.children);
    mutated = true;
  } else if (Array.isArray(p.items) && (target.type === "frame" || target.type === "group")) {
    replaceNodeChildren(doc, page, target, p.items);
    mutated = true;
  }

  return mutated;
}

function normalizeTokenType(rawType, rawCategory) {
  const t = String(rawType || rawCategory || "color").trim();
  const lower = t.toLowerCase();
  if (lower === "font" || lower === "font-family" || lower === "fontfamily") return "fontFamily";
  if (lower === "font-weight" || lower === "fontweight" || lower === "weight") return "fontWeight";
  if (lower === "font-size" || lower === "fontsize" || lower === "size") return "fontSize";
  if (lower === "line-height" || lower === "lineheight") return "lineHeight";
  if (lower === "letter-spacing" || lower === "letterspacing" || lower === "tracking") return "letterSpacing";
  if (
    [
      "color",
      "opacity",
      "radius",
      "spacing",
      "container",
      "breakpoint",
      "fontFamily",
      "fontWeight",
      "fontSize",
      "lineHeight",
      "letterSpacing",
    ].includes(t)
  ) {
    return t;
  }
  return t || "color";
}

function upsertDocToken(doc, tokSpec) {
  if (!tokSpec || tokSpec.value == null) return false;
  if (!Array.isArray(doc.tokens)) doc.tokens = [];
  const rawId = tokSpec.tokenId || tokSpec.id || null;
  const rawName = tokSpec.name ? String(tokSpec.name).trim() : "";
  if (!rawId && !rawName) return false;

  const existing = doc.tokens.find(
    (t) =>
      (rawId && t.id === rawId) ||
      (rawName && String(t.name || "").trim().toLowerCase() === rawName.toLowerCase()),
  );
  const nextType = normalizeTokenType(tokSpec.type, tokSpec.category);
  if (existing) {
    if (rawName) existing.name = rawName;
    existing.value = String(tokSpec.value);
    if (tokSpec.type || tokSpec.category) {
      existing.type = nextType;
      existing.category = tokSpec.category || nextType;
    }
    if (tokSpec.alpha !== undefined) existing.alpha = tokSpec.alpha;
  } else {
    let id = rawId || `tok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    while (doc.tokens.some((t) => t.id === id)) {
      id = `tok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    }
    doc.tokens.push({
      id,
      name: rawName || id,
      type: nextType,
      category: tokSpec.category || nextType,
      value: String(tokSpec.value),
      ...(tokSpec.alpha !== undefined ? { alpha: tokSpec.alpha } : {}),
    });
  }
  return true;
}

/**
 * Apply parsed `canvasPayload` operations into a cloned doc cleanly.
 * Supports full file read/create/patch/replace/delete across nodes, tokens, and pages.
 * Returns { appliedCount, failedOps, nextActivePageId, createdRootIds, createdNodeIds, createdBounds, summary }.
 */
let activeAiSpecIdMap = null;

export function applyCanvasPayloadToDoc(
  doc,
  page,
  payload,
  viewportOrigin = { x: 100, y: 100 },
  preferredIds = [],
) {
  activeAiSpecIdMap = new Map();
  const ops = Array.isArray(payload?.operations)
    ? payload.operations
    : Array.isArray(payload?.ops)
      ? payload.ops
      : Array.isArray(payload?.actions)
        ? payload.actions
        : Array.isArray(payload?.changes)
          ? payload.changes
          : Array.isArray(payload?.edits)
            ? payload.edits
            : Array.isArray(payload?.nodes)
              ? payload.nodes.map((node) => ({ action: "create_frame", node }))
              : payload?.node
                ? [{ action: "create_frame", node: payload.node }]
                : [];

  let appliedCount = 0;
  let workingPage = page;
  let nextActivePageId = null;
  const failedOps = [];
  const createdRootIds = [];
  const createdNodeIds = [];
  let createdBounds = null;

  if (payload?.pageBackground && workingPage) {
    workingPage.background = payload.pageBackground;
    appliedCount += 1;
  }
  if (Array.isArray(payload?.tokens)) {
    for (const tokSpec of payload.tokens) {
      if (upsertDocToken(doc, tokSpec)) appliedCount += 1;
    }
  }

  for (const op of ops) {
    const action = String(op?.action || "create_frame").toLowerCase();
    const opPageRef = op?.pageId ?? op?.pageName ?? op?.page;
    const explicitTargetPage =
      opPageRef !== undefined && opPageRef !== null && opPageRef !== ""
        ? resolveTargetPage(doc, opPageRef, workingPage)
        : null;

    if (action === "create_page" || action === "add_page" || action === "new_page") {
      const pageName =
        String(op.name ?? op.pageName ?? op.title ?? `Page ${(doc.pages?.length || 0) + 1}`).trim() ||
        `Page ${(doc.pages?.length || 0) + 1}`;
      const newPage = {
        id: nextPageId(doc),
        name: pageName,
        background: op.background || workingPage?.background || "#F2F2F2",
        rootNodeIds: [],
      };
      if (!Array.isArray(doc.pages)) doc.pages = [];
      doc.pages.push(newPage);
      workingPage = newPage;
      if (op.switchTo !== false) {
        nextActivePageId = newPage.id;
      }
      appliedCount += 1;
    } else if (
      action === "switch_page" ||
      action === "select_page" ||
      action === "open_page" ||
      action === "set_active_page"
    ) {
      const targetPg = resolveTargetPage(doc, opPageRef ?? op.target ?? op.name, null);
      if (targetPg) {
        workingPage = targetPg;
        nextActivePageId = targetPg.id;
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: opPageRef || op.name, reason: "Target page not found" });
      }
    } else if (action === "duplicate_page" || action === "clone_page") {
      const srcPg = resolveTargetPage(doc, opPageRef ?? op.sourcePageId, workingPage);
      if (srcPg) {
        const clonedPage = {
          id: nextPageId(doc),
          name: String(op.name || op.newName || `${srcPg.name} Copy`).trim(),
          background: op.background || srcPg.background || "#F2F2F2",
          rootNodeIds: [],
        };
        doc.pages.push(clonedPage);
        for (const rootId of srcPg.rootNodeIds || []) {
          cloneSubtreeIntoDoc(doc, clonedPage, rootId, null, { x: 0, y: 0 });
        }
        workingPage = clonedPage;
        if (op.switchTo !== false) {
          nextActivePageId = clonedPage.id;
        }
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: opPageRef, reason: "Source page not found" });
      }
    } else if (action === "delete_page" || action === "remove_page") {
      const actualPages = (doc.pages || []).filter((p) => p && !p.isDivider);
      const targetPg = resolveTargetPage(doc, opPageRef ?? op.target ?? op.name, null);
      if (!targetPg) {
        failedOps.push({ action, target: opPageRef || op.name, reason: "Target page not found" });
      } else if (actualPages.length <= 1) {
        failedOps.push({ action, target: targetPg.name, reason: "Cannot delete the only page" });
      } else {
        for (const rid of [...(targetPg.rootNodeIds || [])]) {
          removeSubtreeFromDoc(doc, rid);
        }
        doc.pages = doc.pages.filter((p) => p.id !== targetPg.id);
        if (workingPage?.id === targetPg.id) {
          workingPage = doc.pages.find((p) => p && !p.isDivider) || doc.pages[0] || null;
          nextActivePageId = workingPage?.id || null;
        }
        appliedCount += 1;
      }
    } else if (
      (action === "create_frame" ||
        action === "create_node" ||
        action === "create" ||
        action === "add" ||
        action === "add_node" ||
        action === "insert" ||
        action === "insert_node" ||
        action === "insert_frame" ||
        action === "append") &&
      op.node
    ) {
      let parentId = resolveTargetNodeId(doc, op.parentId ?? op.parent, preferredIds);
      if (!parentId && (op.beforeId || op.afterId)) {
        const refSibId = resolveTargetNodeId(doc, op.beforeId || op.afterId, preferredIds);
        if (refSibId && doc.nodes?.[refSibId]) {
          parentId = doc.nodes[refSibId].parentId ?? null;
        }
      }
      const targetPage =
        explicitTargetPage ||
        (parentId ? findPageOwningNode(doc, parentId, workingPage) : workingPage);
      if (!targetPage) {
        failedOps.push({ action, target: opPageRef, reason: "Target page not found" });
        continue;
      }
      const specW = num(op.node.size?.w?.px ?? op.node.size?.w ?? op.node.w ?? op.node.width, 600);
      const specH = num(op.node.size?.h?.px ?? op.node.size?.h ?? op.node.h ?? op.node.height, 400);
      let origin =
        parentId == null
          ? {
              x: Math.round(viewportOrigin.x - specW / 2) + createdRootIds.length * 48,
              y: Math.round(viewportOrigin.y - specH / 2),
            }
          : null;
      if (parentId == null && op.x == null && op.node.x == null && targetPage) {
        const existingRoots = (targetPage.rootNodeIds || [])
          .map((rid) => doc.nodes?.[rid])
          .filter(Boolean);
        const overlapsExisting = existingRoots.some((r) => {
          const rx = Number(r.position?.x ?? r.x ?? 0);
          const ry = Number(r.position?.y ?? r.y ?? 0);
          const rw = Number(r.size?.w?.px ?? r.w ?? 600);
          const rh = Number(r.size?.h?.px ?? r.h ?? 400);
          return (
            origin.x < rx + rw &&
            origin.x + specW > rx &&
            origin.y < ry + rh &&
            origin.y + specH > ry
          );
        });
        if (overlapsExisting) {
          let maxR = -Infinity;
          let alignY = origin.y;
          for (const r of existingRoots) {
            const rx = Number(r.position?.x ?? r.x ?? 0);
            const ry = Number(r.position?.y ?? r.y ?? 0);
            const rw = Number(r.size?.w?.px ?? r.w ?? 600);
            if (rx + rw > maxR) {
              maxR = rx + rw;
              alignY = ry;
            }
          }
          if (Number.isFinite(maxR)) {
            origin = { x: Math.round(maxR + 80), y: Math.round(alignY) };
          }
        }
      }

      const created = buildSubtreeIntoDoc(doc, targetPage, op.node, parentId, origin);
      positionNodeInList(doc, targetPage, parentId, created.id, op);
      createdNodeIds.push(created.id);
      if (parentId == null) {
        createdRootIds.push(created.id);
        createdBounds = {
          x: created.position.x,
          y: created.position.y,
          w: specW,
          h: specH,
        };
      } else {
        const parent = doc.nodes[parentId];
        if (parent && parent.layout?.mode === "flex" && parent.size?.h?.kind === "fixed") {
          parent.size = { ...parent.size, h: { kind: "fit" } };
        }
      }
      appliedCount += 1;
    } else if (
      action === "patch_node" ||
      action === "update_node" ||
      action === "update" ||
      action === "edit_node" ||
      action === "modify_node" ||
      action === "style_node" ||
      action === "restyle" ||
      action === "batch_patch"
    ) {
      let p = op.patch ?? op.updates ?? op.changes ?? op.props ?? null;
      if (!p) {
        const {
          action: _a,
          nodeId: _n,
          nodeIds: _ns,
          targetId: _t,
          target: _tg,
          targets: _tgs,
          id: _id,
          pageId: _pid,
          pageName: _pn,
          page: _pg,
          ...restProps
        } = op;
        if (Object.keys(restProps).length > 0) p = restProps;
      } else if ((Array.isArray(op.children) || Array.isArray(op.items)) && !p.children && !p.items) {
        p = {
          ...p,
          ...(Array.isArray(op.children) ? { children: op.children } : {}),
          ...(Array.isArray(op.items) ? { items: op.items } : {}),
        };
      }

      const batchRefs = Array.isArray(op.nodeIds)
        ? op.nodeIds
        : Array.isArray(op.targets)
          ? op.targets
          : null;
      if (batchRefs && p) {
        for (const ref of batchRefs) {
          const targetId = resolveTargetNodeId(doc, ref, preferredIds);
          const target = targetId ? doc.nodes?.[targetId] : null;
          const targetPage = findPageOwningNode(doc, targetId, explicitTargetPage || workingPage);
          if (target && applySingleNodePatch(doc, target, p, targetPage)) {
            appliedCount += 1;
          } else {
            failedOps.push({
              action,
              target: ref,
              reason: target ? "Patch had no recognized fields" : "Target node not found",
            });
          }
        }
      } else {
        const explicitRef = op.nodeId ?? op.targetId ?? op.target ?? op.id ?? preferredIds[0];
        const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
        const target = targetId ? doc.nodes?.[targetId] : null;
        const targetPage = findPageOwningNode(doc, targetId, explicitTargetPage || workingPage);
        if (target && p && applySingleNodePatch(doc, target, p, targetPage)) {
          appliedCount += 1;
        } else {
          failedOps.push({
            action,
            target: explicitRef,
            reason: !p
              ? "Missing patch properties"
              : target
                ? "Patch had no recognized fields"
                : "Target node not found",
          });
        }
      }
    } else if (
      (action === "replace_children" || action === "set_children") &&
      Array.isArray(op.children || op.nodes || op.items)
    ) {
      const explicitRef =
        op.nodeId ?? op.parentId ?? op.targetId ?? op.target ?? op.id ?? preferredIds[0];
      const parentId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const target = parentId ? doc.nodes?.[parentId] : null;
      if (target) {
        const targetPage = findPageOwningNode(doc, target.id, explicitTargetPage || workingPage);
        const containerPatch = op.patch ?? op.updates ?? null;
        if (containerPatch) {
          applySingleNodePatch(doc, target, containerPatch, targetPage);
        } else if (op.style || op.layout || op.name) {
          applySingleNodePatch(
            doc,
            target,
            {
              ...(op.style ? { style: op.style } : {}),
              ...(op.layout ? { layout: op.layout } : {}),
              ...(op.name ? { name: op.name } : {}),
            },
            targetPage,
          );
        }
        const nextChildren = op.children || op.nodes || op.items || [];
        replaceNodeChildren(doc, targetPage, target, nextChildren);
        createdNodeIds.push(target.id);
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target container not found" });
      }
    } else if (action === "move_node" || action === "reparent_node" || action === "reorder_node") {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const target = targetId ? doc.nodes?.[targetId] : null;
      if (target) {
        const oldPage = findPageOwningNode(doc, targetId, workingPage);
        let nextParentId =
          op.parentId !== undefined ? resolveTargetNodeId(doc, op.parentId, preferredIds) : target.parentId;
        if (op.parentId === undefined && (op.beforeId || op.afterId)) {
          const sibId = resolveTargetNodeId(doc, op.beforeId || op.afterId, preferredIds);
          if (sibId && doc.nodes?.[sibId]) nextParentId = doc.nodes[sibId].parentId ?? null;
        }
        const destPage =
          explicitTargetPage ||
          (nextParentId ? findPageOwningNode(doc, nextParentId, oldPage) : oldPage);
        if (nextParentId !== target.parentId || destPage !== oldPage) {
          if (target.parentId && doc.nodes[target.parentId]) {
            doc.nodes[target.parentId].childIds = (doc.nodes[target.parentId].childIds || []).filter((c) => c !== targetId);
          } else if (oldPage) {
            oldPage.rootNodeIds = (oldPage.rootNodeIds || []).filter((c) => c !== targetId);
          }
          target.parentId = nextParentId ?? null;
          if (nextParentId && doc.nodes[nextParentId]) {
            const list = doc.nodes[nextParentId].childIds || [];
            doc.nodes[nextParentId].childIds = [...list, targetId];
          } else if (destPage) {
            const list = destPage.rootNodeIds || [];
            destPage.rootNodeIds = [...list, targetId];
          }
        }
        positionNodeInList(doc, destPage, target.parentId, targetId, op);
        if (op.x != null || op.y != null) {
          target.position = {
            ...(target.position || {}),
            ...(op.x != null ? { x: num(op.x, target.position?.x ?? 0) } : {}),
            ...(op.y != null ? { y: num(op.y, target.position?.y ?? 0) } : {}),
          };
        }
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target node not found" });
      }
    } else if (action === "duplicate_node" || action === "clone_node") {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      if (targetId && doc.nodes?.[targetId]) {
        const parentId =
          op.parentId !== undefined ? resolveTargetNodeId(doc, op.parentId, preferredIds) : doc.nodes[targetId].parentId;
        const targetPage = findPageOwningNode(doc, targetId, explicitTargetPage || workingPage);
        const cloned = cloneSubtreeIntoDoc(doc, targetPage, targetId, parentId ?? null, {
          x: op.dx ?? 40,
          y: op.dy ?? 40,
        });
        if (cloned) {
          createdNodeIds.push(cloned.id);
          if (!parentId) {
            createdRootIds.push(cloned.id);
            createdBounds = computeEstimatedWorldBounds(doc, cloned.id);
          }
          appliedCount += 1;
        }
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target node not found" });
      }
    } else if (action === "replace_node" && op.node) {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const oldNode = targetId ? doc.nodes?.[targetId] : null;
      if (oldNode) {
        const ownerPage = findPageOwningNode(doc, targetId, explicitTargetPage || workingPage);
        const parentId = oldNode.parentId ?? null;
        const idx =
          parentId && doc.nodes[parentId]
            ? doc.nodes[parentId].childIds.indexOf(targetId)
            : ownerPage
              ? (ownerPage.rootNodeIds || []).indexOf(targetId)
              : -1;
        // Preserve existing sizing when replacement spec omits w/h (e.g. Fill x Fit sections)
        const replacementSpec = {
          ...op.node,
          ...(op.node.w === undefined && op.node.width === undefined && op.node.size?.w === undefined && oldNode.size?.w
            ? { size: { ...(op.node.size || {}), w: oldNode.size.w, h: op.node.h ?? op.node.size?.h ?? oldNode.size.h } }
            : {}),
        };
        const created = buildSubtreeIntoDoc(doc, ownerPage, replacementSpec, parentId, oldNode.position || viewportOrigin);
        removeSubtreeFromDoc(doc, targetId);
        if (idx >= 0) {
          if (parentId && doc.nodes[parentId]) {
            const list = doc.nodes[parentId].childIds.filter((c) => c !== created.id);
            list.splice(Math.min(idx, list.length), 0, created.id);
            doc.nodes[parentId].childIds = list;
          } else if (ownerPage) {
            const list = ownerPage.rootNodeIds.filter((c) => c !== created.id);
            list.splice(Math.min(idx, list.length), 0, created.id);
            ownerPage.rootNodeIds = list;
          }
        }
        createdNodeIds.push(created.id);
        if (!parentId) {
          createdRootIds.push(created.id);
          createdBounds = computeEstimatedWorldBounds(doc, created.id);
        }
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target node not found" });
      }
    } else if (
      action === "update_page" ||
      action === "rename_page" ||
      action === "set_page_background"
    ) {
      const targetPg = resolveTargetPage(doc, opPageRef, workingPage);
      if (targetPg) {
        let didPageEdit = false;
        const nextName = op.name ?? op.newName ?? op.patch?.name;
        if (typeof nextName === "string" && nextName.trim()) {
          targetPg.name = nextName.trim();
          didPageEdit = true;
        }
        const bg = op.background ?? op.patch?.background ?? op.color ?? op.value;
        if (bg) {
          targetPg.background = bg;
          didPageEdit = true;
        }
        if (didPageEdit) appliedCount += 1;
        else failedOps.push({ action, target: targetPg.name, reason: "No page changes specified" });
      } else {
        failedOps.push({ action, target: opPageRef, reason: "Target page not found" });
      }
    } else if (action === "delete_node" || action === "delete" || action === "remove") {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      if (targetId && removeSubtreeFromDoc(doc, targetId)) {
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target node not found" });
      }
    } else if (action === "create_component") {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const comp = targetId ? createComponentFromNodeInDoc(doc, targetId, op) : null;
      if (comp) {
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Target node not found" });
      }
    } else if (action === "add_variation" || action === "create_variation") {
      let comp = null;
      if (op.componentId && Array.isArray(doc.components)) {
        comp = doc.components.find(
          (c) =>
            c.id === op.componentId ||
            String(c.name || "").toLowerCase() === String(op.componentId).toLowerCase(),
        );
      }
      if (!comp) {
        const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
        const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
        const target = targetId ? doc.nodes?.[targetId] : null;
        if (target?.componentRef?.componentId && Array.isArray(doc.components)) {
          comp = doc.components.find((c) => c.id === target.componentRef.componentId) || null;
        } else if (op.name && Array.isArray(doc.components)) {
          comp = doc.components.find((c) => c.name === op.componentName) || null;
        }
      }
      const added = comp ? addVariationToComponentInDoc(doc, comp, op) : null;
      if (added) {
        appliedCount += 1;
      } else {
        // Fallback: if AI called add_variation on a regular Page frame (not a Component),
        // clone that frame side-by-side and apply the variation patch/children to it.
        const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
        const fallbackId = resolveTargetNodeId(doc, explicitRef, preferredIds);
        const fallbackNode = fallbackId ? doc.nodes?.[fallbackId] : null;
        if (fallbackNode) {
          const ownerPg = findPageOwningNode(doc, fallbackId, explicitTargetPage || workingPage);
          const fw = Number(fallbackNode.size?.w?.px ?? fallbackNode.w ?? 600);
          const cloned = cloneSubtreeIntoDoc(doc, ownerPg, fallbackId, fallbackNode.parentId ?? null, {
            x: fw + 80,
            y: 0,
          });
          if (cloned) {
            if (op.name) cloned.name = op.name;
            const vPatch = op.patch || (op.style || op.layout || op.children ? op : null);
            if (vPatch) applySingleNodePatch(doc, cloned, vPatch, ownerPg);
            createdNodeIds.push(cloned.id);
            if (!fallbackNode.parentId) {
              createdRootIds.push(cloned.id);
              createdBounds = computeEstimatedWorldBounds(doc, cloned.id);
            }
            appliedCount += 1;
          }
        } else {
          failedOps.push({
            action,
            target: op.componentId || op.nodeId || op.name,
            reason: "Target component not found",
          });
        }
      }
    } else if (action === "insert_component_instance" || action === "create_instance") {
      const compRef = op.componentId || op.componentName || op.component;
      const comp = Array.isArray(doc.components)
        ? doc.components.find(
            (c) =>
              c.id === compRef ||
              String(c.name || "").toLowerCase() === String(compRef || "").replace(/^@/, "").toLowerCase(),
          )
        : null;
      const parentId = op.parentId != null ? resolveTargetNodeId(doc, op.parentId, preferredIds) : null;
      const targetPg = explicitTargetPage || (parentId ? findPageOwningNode(doc, parentId, workingPage) : workingPage);
      const inst = comp ? instantiateComponentInDoc(doc, targetPg, comp, op, parentId, viewportOrigin) : null;
      if (inst) {
        positionNodeInList(doc, targetPg, parentId, inst.id, op);
        createdNodeIds.push(inst.id);
        if (!parentId) {
          createdRootIds.push(inst.id);
          createdBounds = computeEstimatedWorldBounds(doc, inst.id);
        }
        appliedCount += 1;
      } else {
        failedOps.push({
          action,
          target: compRef,
          reason: "Target component not found",
        });
      }
    } else if (action === "reset_instance") {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const instId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const inst = instId ? doc.nodes?.[instId] : null;
      const comp = inst?.componentRef?.componentId
        ? (doc.components || []).find((c) => c.id === inst.componentRef.componentId)
        : null;
      const vars = comp && Array.isArray(comp.variations) ? comp.variations : [];
      const vr = vars.find((v) => v.id === inst?.componentRef?.variationId) || vars[0];
      const initRootId = vr?.states?.initial?.rootNodeId || comp?.rootNodeId;
      if (inst && initRootId && doc.nodes?.[initRootId]) {
        const masterByKey = {};
        for (const sid of G.subtreeIds(doc.nodes, initRootId)) {
          const sn = doc.nodes[sid];
          if (sn) masterByKey[sn.masterNodeId || sn.id] = sn;
        }
        for (const nid of G.subtreeIds(doc.nodes, instId)) {
          const cur = doc.nodes[nid];
          if (!cur) continue;
          delete cur.instanceOverrides;
          const src = masterByKey[cur.masterNodeId || cur.id];
          if (src) {
            cur.style = structuredClone(src.style);
            if (src.text) cur.text = structuredClone(src.text);
            if (src.layout) cur.layout = structuredClone(src.layout);
            if (src.size) cur.size = structuredClone(src.size);
            if (src.rawStyle) cur.rawStyle = structuredClone(src.rawStyle);
            if (src.input) cur.input = structuredClone(src.input);
            cur.link = src.link ? structuredClone(src.link) : null;
          }
        }
        appliedCount += 1;
      } else {
        failedOps.push({ action, target: explicitRef, reason: "Component instance not found" });
      }
    } else if (action === "add_token" || action === "update_token") {
      if (upsertDocToken(doc, op)) appliedCount += 1;
      else failedOps.push({ action, target: op.name || op.tokenId, reason: "Invalid token spec" });
    } else if (
      (action === "set_tokens" || action === "update_tokens" || action === "add_tokens" || action === "replace_tokens") &&
      Array.isArray(op.tokens)
    ) {
      if (action === "replace_tokens") doc.tokens = [];
      for (const tokSpec of op.tokens) {
        if (upsertDocToken(doc, tokSpec)) appliedCount += 1;
      }
    } else if (action === "delete_token" && (op.tokenId || op.id || op.name)) {
      if (Array.isArray(doc.tokens)) {
        const before = doc.tokens.length;
        doc.tokens = doc.tokens.filter(
          (t) =>
            t.id !== op.tokenId &&
            t.id !== op.id &&
            String(t.name || "").trim().toLowerCase() !== String(op.name || "").trim().toLowerCase(),
        );
        if (doc.tokens.length !== before) appliedCount += 1;
        else failedOps.push({ action, target: op.name || op.tokenId, reason: "Token not found" });
      }
    } else {
      failedOps.push({
        action,
        target: op?.nodeId || op?.targetId || op?.pageId || "",
        reason: `Unsupported or incomplete operation: ${action}`,
      });
    }
  }

  // Remap logical AI spec IDs (e.g. "faq-answer-1", "contact-section") to real generated node IDs.
  if (activeAiSpecIdMap && activeAiSpecIdMap.size > 0 && doc?.nodes) {
    for (const n of Object.values(doc.nodes)) {
      if (!n) continue;
      if (Array.isArray(n.interactions)) {
        for (const it of n.interactions) {
          if (it?.targetId && activeAiSpecIdMap.has(it.targetId)) {
            it.targetId = activeAiSpecIdMap.get(it.targetId);
          }
        }
      }
      if (typeof n.link?.url === "string" && n.link.url.startsWith("#section:")) {
        const ref = n.link.url.slice(9).trim();
        if (activeAiSpecIdMap.has(ref)) {
          n.link = { ...n.link, url: `#section:${activeAiSpecIdMap.get(ref)}` };
        }
      }
    }
  }
  activeAiSpecIdMap = null;

  return {
    appliedCount,
    failedOps,
    nextActivePageId,
    createdRootIds,
    createdNodeIds,
    createdBounds,
    summary: payload?.summary || (appliedCount ? `Applied ${appliedCount} change(s) to canvas` : ""),
  };
}
