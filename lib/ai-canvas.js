/**
 * Pure client-safe AI <-> Canvas bridge helpers.
 *
 * Converts open document selection/page context into a compact JSON payload
 * for any LLM, extracts ```json-canvas``` or ```svg``` blocks from AI replies,
 * and applies create/patch/delete/token operations directly onto the canvas.
 */

import * as G from "./geometry.js";

const NODE_TYPES = new Set([
  "frame",
  "rect",
  "ellipse",
  "text",
  "image",
  "path",
  "svg",
  "shader",
  "group",
]);

function mapNodeType(rawType) {
  const t = String(rawType || "frame").toLowerCase().trim();
  if (NODE_TYPES.has(t)) return t;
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
    return {
      mode: "flex",
      direction: raw.direction === "row" ? "row" : "column",
      gap: Math.max(0, num(raw.gap, 12)),
      alignMain: raw.alignMain || "start",
      alignCross: raw.alignCross || "start",
      wrap: Boolean(raw.wrap),
      padding: {
        t: Math.max(0, num(pad.t ?? pad.top ?? pad.v ?? 0)),
        r: Math.max(0, num(pad.r ?? pad.right ?? pad.h ?? 0)),
        b: Math.max(0, num(pad.b ?? pad.bottom ?? pad.v ?? 0)),
        l: Math.max(0, num(pad.l ?? pad.left ?? pad.h ?? 0)),
      },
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
  const type = mapNodeType(spec?.type);
  const id = nextId(doc);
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

  const node = {
    id,
    type,
    name:
      typeof spec.name === "string" && spec.name.trim()
        ? spec.name.trim()
        : nextName(doc, type),
    parentId: parentId ?? null,
    childIds: [],
    layout: normalizeLayout(spec.layout),
    position: {
      x: posX,
      y: posY,
      ...(spec.position?.absolute || spec.absolute ? { absolute: true } : {}),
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
    ...(spec.rotation != null ? { rotation: num(spec.rotation, 0) } : {}),
    ...(spec.minWidth != null ? { minWidth: spec.minWidth } : {}),
    ...(spec.maxWidth != null ? { maxWidth: spec.maxWidth } : {}),
    ...(spec.minHeight != null ? { minHeight: spec.minHeight } : {}),
    ...(spec.maxHeight != null ? { maxHeight: spec.maxHeight } : {}),
  };

  if (type === "frame") {
    node.clipContent = typeof spec.clipContent === "boolean" ? spec.clipContent : isRoot;
    if (node.clipContent && !node.style.overflow) node.style.overflow = "hidden";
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
    const markup = spec.svgMarkup || "";
    const dims = svgMarkupDimensions(markup);
    node.viewBox = spec.viewBox || dims.viewBox || "0 0 24 24";
    if (markup) node.svgMarkup = markup;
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

  const childrenList = Array.isArray(spec.children)
    ? spec.children
    : Array.isArray(spec.items)
      ? spec.items
      : [];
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
  if (!targetRef) return null;
  if (doc.nodes?.[targetRef]) return targetRef;
  const cleanRef = String(targetRef).replace(/^@/, "").trim().toLowerCase();
  if (!cleanRef) return null;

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
  return null;
}

/**
 * Rich document context for LLM canvas commands.
 */
export function buildCanvasContext(st) {
  if (!st?.doc) return null;
  const page = st.doc.pages?.find((p) => p.id === st.activePageId) || st.doc.pages?.[0];
  if (!page) return null;
  const nodes = st.doc.nodes || {};
  const summarize = (id, depth = 0, detailed = false, maxDepth = 3, maxChildren = 14) => {
    const n = nodes[id];
    if (!n || depth > maxDepth) return null;
    return {
      id: n.id,
      type: n.type,
      name: n.name,
      ...(detailed || depth === 0
        ? {
            x: n.position?.x,
            y: n.position?.y,
            w: n.size?.w?.px ?? n.size?.w?.kind,
            h: n.size?.h?.px ?? n.size?.h?.kind,
            layout: n.layout?.mode !== "none" ? n.layout : undefined,
          }
        : {}),
      ...(detailed && n.style
        ? {
            fill: n.style.fill?.color || (n.style.fill?.kind === "gradient" ? n.style.fill : null),
            radius: n.style.radius,
            border: n.style.border,
            opacity: n.style.opacity,
          }
        : {}),
      ...(n.type === "text"
        ? {
            text: n.text?.content?.slice(0, 180),
            ...(detailed
              ? {
                  fontSize: n.text?.fontSize,
                  fontWeight: n.text?.fontWeight,
                  fontFamily: n.text?.fontFamily,
                  color: n.text?.color,
                  align: n.text?.align,
                }
              : {}),
          }
        : {}),
      ...(detailed && n.type === "shader" && n.shader ? { shader: n.shader } : {}),
      ...(n.childIds?.length && depth < maxDepth
        ? {
            children: n.childIds
              .slice(0, maxChildren)
              .map((cid) => summarize(cid, depth + 1, detailed, maxDepth, maxChildren))
              .filter(Boolean),
          }
        : {}),
    };
  };

  return {
    title: st.doc.title,
    activePage: { id: page.id, name: page.name },
    selection: (st.selection || [])
      .slice(0, 8)
      .map((id) => summarize(id, 0, true, 6, 40))
      .filter(Boolean),
    rootFrames: (page.rootNodeIds || [])
      .slice(0, 10)
      .map((id) => summarize(id, 0, false, 2, 10))
      .filter(Boolean),
    tokens: (st.doc.tokens || []).slice(0, 24).map((t) => ({
      name: t.name,
      category: t.category,
      value: t.value,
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
 * Repair a JSON string that may have been truncated mid-stream before all closing
 * brackets were emitted, or followed by trailing prose/fences, preserving completed nodes.
 */
function repairTruncatedJson(raw) {
  let s = stripJsonCommentsOutsideStrings(String(raw || ""))
    .trim()
    .replace(/,\s*([}\]])/g, "$1");
  if (!s.startsWith("{") && !s.startsWith("[")) return null;

  const tryDirect = (txt) => {
    try {
      return JSON.parse(txt);
    } catch {
      return null;
    }
  };
  const direct = tryDirect(s);
  if (direct) return direct;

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
          if (exactParsed) return exactParsed;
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
    if (parsed) return parsed;
  }

  return null;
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
  let canvasPayload = null;
  const svgMarkups = [];
  let htmlMarkup = null;
  const strippedSegments = [];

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
    const parsed = repairTruncatedJson(m[1]);
    const extracted = extractOpsFromObject(parsed);
    if (extracted) {
      strippedSegments.push(m[0]);
      if (extracted.summary) summaries.push(extracted.summary);
      if (Array.isArray(extracted.operations)) allOps.push(...extracted.operations);
      if (parsed?.pageBackground) pageBackground = parsed.pageBackground;
    }
  }

  if (allOps.length === 0) {
    const unclosedJson = /```(?:json-canvas|canvas-json|jsonc|json)?\s*([\[{][\s\S]*)$/i.exec(text);
    if (unclosedJson) {
      const parsed = repairTruncatedJson(unclosedJson[1]);
      const extracted = extractOpsFromObject(parsed);
      if (extracted) {
        strippedSegments.push(unclosedJson[0]);
        if (extracted.summary) summaries.push(extracted.summary);
        if (Array.isArray(extracted.operations)) allOps.push(...extracted.operations);
      }
    }
  }

  // 2. Fall back to unfenced JSON in prose if no fenced JSON succeeded
  if (allOps.length === 0) {
    let searchFrom = 0;
    while (searchFrom >= 0 && searchFrom < text.length) {
      const idx = text.indexOf("{", searchFrom);
      if (idx < 0) break;
      const parsed = repairTruncatedJson(text.slice(idx));
      const extracted = extractOpsFromObject(parsed);
      if (extracted && Array.isArray(extracted.operations) && extracted.operations.length > 0) {
        if (extracted.summary) summaries.push(extracted.summary);
        allOps.push(...extracted.operations);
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

  if (allOps.length > 0 || pageBackground) {
    canvasPayload = {
      summary: summaries[0] || "",
      operations: allOps,
      ...(pageBackground ? { pageBackground } : {}),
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
    svgMarkup: svgMarkups[0] || null,
    svgMarkups,
    htmlMarkup,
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

/**
 * Apply parsed `canvasPayload` operations into a cloned doc cleanly.
 * Returns { appliedCount, createdRootIds, createdNodeIds, createdBounds, summary }.
 */
export function applyCanvasPayloadToDoc(
  doc,
  page,
  payload,
  viewportOrigin = { x: 100, y: 100 },
  preferredIds = [],
) {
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
  const createdRootIds = [];
  const createdNodeIds = [];
  let createdBounds = null;

  if (payload?.pageBackground && page) {
    page.background = payload.pageBackground;
    appliedCount += 1;
  }

  for (const op of ops) {
    const action = String(op?.action || "create_frame").toLowerCase();
    if (
      (action === "create_frame" ||
        action === "create_node" ||
        action === "create" ||
        action === "add" ||
        action === "insert" ||
        action === "insert_frame" ||
        action === "append") &&
      op.node
    ) {
      const parentId = resolveTargetNodeId(doc, op.parentId, preferredIds);
      const specW = num(op.node.size?.w?.px ?? op.node.size?.w ?? op.node.w ?? op.node.width, 600);
      const specH = num(op.node.size?.h?.px ?? op.node.size?.h ?? op.node.h ?? op.node.height, 400);
      const origin =
        parentId == null
          ? {
              x: Math.round(viewportOrigin.x - specW / 2) + createdRootIds.length * 48,
              y: Math.round(viewportOrigin.y - specH / 2),
            }
          : null;

      const created = buildSubtreeIntoDoc(doc, page, op.node, parentId, origin);
      if (parentId && doc.nodes[parentId] && typeof op.index === "number") {
        const siblings = doc.nodes[parentId].childIds.filter((cid) => cid !== created.id);
        siblings.splice(Math.max(0, Math.min(siblings.length, op.index)), 0, created.id);
        doc.nodes[parentId].childIds = siblings;
      }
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
        createdBounds = computeEstimatedWorldBounds(doc, created.id);
      }
      appliedCount += 1;
    } else if (
      action === "patch_node" ||
      action === "update_node" ||
      action === "update" ||
      action === "style_node" ||
      action === "restyle"
    ) {
      const explicitRef = op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0];
      const targetId = resolveTargetNodeId(doc, explicitRef, preferredIds);
      const target = targetId ? doc.nodes?.[targetId] : null;
      const p = op.patch ?? op.updates ?? op.changes ?? op.props ?? null;
      if (target && p) {
        if (p.name) target.name = p.name;
        if (p.visible !== undefined) target.visible = Boolean(p.visible);
        if (p.hidden !== undefined) target.hidden = Boolean(p.hidden);
        if (p.x != null || p.y != null) {
          target.position = {
            ...(target.position || {}),
            ...(p.x != null ? { x: num(p.x, target.position?.x ?? 0) } : {}),
            ...(p.y != null ? { y: num(p.y, target.position?.y ?? 0) } : {}),
          };
        }
        if (p.w != null || p.h != null || p.size) {
          target.size = {
            ...(target.size || {}),
            ...(p.w != null ? { w: normalizeSize(p.w) } : {}),
            ...(p.h != null ? { h: normalizeSize(p.h) } : {}),
            ...(p.size?.w != null ? { w: normalizeSize(p.size.w) } : {}),
            ...(p.size?.h != null ? { h: normalizeSize(p.size.h) } : {}),
          };
        }
        if (p.layout) {
          target.layout = normalizeLayout({ ...(target.layout || {}), ...p.layout });
        }
        if (p.clipContent !== undefined) {
          target.clipContent = Boolean(p.clipContent);
        }
        if (p.rotation != null) target.rotation = num(p.rotation, 0);
        if (p.minWidth !== undefined) target.minWidth = p.minWidth;
        if (p.maxWidth !== undefined) target.maxWidth = p.maxWidth;
        if (p.minHeight !== undefined) target.minHeight = p.minHeight;
        if (p.maxHeight !== undefined) target.maxHeight = p.maxHeight;

        const stylePatch = buildNormalizedStylePatch(p.style, p, doc.tokens);
        if (Object.keys(stylePatch).length > 0) {
          target.style = {
            ...(target.style || {}),
            ...stylePatch,
          };
          if (target.type === "text" && stylePatch.fill?.color && !p.text?.color) {
            target.text = { ...(target.text || {}), color: stylePatch.fill.color };
          }
        }
        if (p.shader && target.type === "shader") {
          target.shader = {
            ...(target.shader || {}),
            ...p.shader,
            ...(p.shader.params
              ? { params: { ...(target.shader?.params || {}), ...p.shader.params } }
              : {}),
          };
        }
        if (p.text) {
          if (target.type === "text") {
            target.text = { ...(target.text || {}), ...p.text };
            if (p.text.content !== undefined && p.text.html === undefined) {
              delete target.text.html;
            }
            if (p.text.color) {
              const cf = { kind: "solid", color: p.text.color };
              target.style = { ...(target.style || {}), fill: cf, fills: [cf] };
            }
          } else {
            const innerText = findFirstDescendantTextNode(doc, target.id);
            if (innerText) {
              innerText.text = { ...(innerText.text || {}), ...p.text };
              if (p.text.content !== undefined && p.text.html === undefined) {
                delete innerText.text.html;
              }
              if (p.text.color) {
                const cf = { kind: "solid", color: p.text.color };
                innerText.style = { ...(innerText.style || {}), fill: cf, fills: [cf] };
              }
            }
          }
        }
        appliedCount += 1;
      }
    } else if (action === "move_node" || action === "reparent_node" || action === "reorder_node") {
      const targetId = resolveTargetNodeId(doc, op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0], preferredIds);
      const target = targetId ? doc.nodes?.[targetId] : null;
      if (target) {
        const nextParentId =
          op.parentId !== undefined ? resolveTargetNodeId(doc, op.parentId, preferredIds) : target.parentId;
        if (nextParentId !== target.parentId) {
          if (target.parentId && doc.nodes[target.parentId]) {
            doc.nodes[target.parentId].childIds = (doc.nodes[target.parentId].childIds || []).filter((c) => c !== targetId);
          } else if (page) {
            page.rootNodeIds = (page.rootNodeIds || []).filter((c) => c !== targetId);
          }
          target.parentId = nextParentId ?? null;
          if (nextParentId && doc.nodes[nextParentId]) {
            const list = doc.nodes[nextParentId].childIds || [];
            const idx = typeof op.index === "number" ? Math.max(0, Math.min(list.length, op.index)) : list.length;
            list.splice(idx, 0, targetId);
            doc.nodes[nextParentId].childIds = list;
          } else if (page) {
            const list = page.rootNodeIds || [];
            const idx = typeof op.index === "number" ? Math.max(0, Math.min(list.length, op.index)) : list.length;
            list.splice(idx, 0, targetId);
            page.rootNodeIds = list;
          }
        } else if (typeof op.index === "number") {
          if (target.parentId && doc.nodes[target.parentId]) {
            const list = (doc.nodes[target.parentId].childIds || []).filter((c) => c !== targetId);
            list.splice(Math.max(0, Math.min(list.length, op.index)), 0, targetId);
            doc.nodes[target.parentId].childIds = list;
          } else if (page) {
            const list = (page.rootNodeIds || []).filter((c) => c !== targetId);
            list.splice(Math.max(0, Math.min(list.length, op.index)), 0, targetId);
            page.rootNodeIds = list;
          }
        }
        if (op.x != null || op.y != null) {
          target.position = {
            ...(target.position || {}),
            ...(op.x != null ? { x: num(op.x, target.position?.x ?? 0) } : {}),
            ...(op.y != null ? { y: num(op.y, target.position?.y ?? 0) } : {}),
          };
        }
        appliedCount += 1;
      }
    } else if (action === "duplicate_node" || action === "clone_node") {
      const targetId = resolveTargetNodeId(doc, op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0], preferredIds);
      if (targetId && doc.nodes?.[targetId]) {
        const parentId =
          op.parentId !== undefined ? resolveTargetNodeId(doc, op.parentId, preferredIds) : doc.nodes[targetId].parentId;
        const cloned = cloneSubtreeIntoDoc(doc, page, targetId, parentId ?? null, {
          x: op.dx ?? 40,
          y: op.dy ?? 40,
        });
        if (cloned) {
          createdNodeIds.push(cloned.id);
          if (!parentId) createdRootIds.push(cloned.id);
          createdBounds = computeEstimatedWorldBounds(doc, cloned.id);
          appliedCount += 1;
        }
      }
    } else if (action === "replace_node" && op.node) {
      const targetId = resolveTargetNodeId(doc, op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0], preferredIds);
      const oldNode = targetId ? doc.nodes?.[targetId] : null;
      if (oldNode) {
        const parentId = oldNode.parentId ?? null;
        const idx =
          parentId && doc.nodes[parentId]
            ? doc.nodes[parentId].childIds.indexOf(targetId)
            : page
              ? (page.rootNodeIds || []).indexOf(targetId)
              : -1;
        const created = buildSubtreeIntoDoc(doc, page, op.node, parentId, oldNode.position || viewportOrigin);
        removeSubtreeFromDoc(doc, targetId);
        if (idx >= 0) {
          if (parentId && doc.nodes[parentId]) {
            const list = doc.nodes[parentId].childIds.filter((c) => c !== created.id);
            list.splice(Math.min(idx, list.length), 0, created.id);
            doc.nodes[parentId].childIds = list;
          } else if (page) {
            const list = page.rootNodeIds.filter((c) => c !== created.id);
            list.splice(Math.min(idx, list.length), 0, created.id);
            page.rootNodeIds = list;
          }
        }
        createdNodeIds.push(created.id);
        if (!parentId) createdRootIds.push(created.id);
        createdBounds = computeEstimatedWorldBounds(doc, created.id);
        appliedCount += 1;
      }
    } else if ((action === "update_page" || action === "set_page_background") && page) {
      const bg = op.background ?? op.patch?.background ?? op.color ?? op.value;
      if (bg) {
        page.background = bg;
        appliedCount += 1;
      }
    } else if (action === "delete_node" || action === "delete" || action === "remove") {
      const targetId = resolveTargetNodeId(doc, op.nodeId ?? op.targetId ?? op.id ?? preferredIds[0], preferredIds);
      if (targetId && removeSubtreeFromDoc(doc, targetId)) {
        appliedCount += 1;
      }
    } else if ((action === "add_token" || action === "update_token") && op.name && op.value != null) {
      if (!Array.isArray(doc.tokens)) doc.tokens = [];
      const existing = doc.tokens.find((t) => t.name === op.name);
      if (existing) {
        existing.value = op.value;
      } else {
        const tokType = op.type || op.category || "color";
        doc.tokens.push({
          id: `tok-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: op.name,
          type: tokType,
          category: op.category || tokType,
          value: op.value,
        });
      }
      appliedCount += 1;
    } else if (action === "delete_token" && (op.tokenId || op.name)) {
      if (Array.isArray(doc.tokens)) {
        const before = doc.tokens.length;
        doc.tokens = doc.tokens.filter((t) => t.id !== op.tokenId && t.name !== op.name);
        if (doc.tokens.length !== before) appliedCount += 1;
      }
    }
  }

  return {
    appliedCount,
    createdRootIds,
    createdNodeIds,
    createdBounds,
    summary: payload?.summary || (appliedCount ? `Applied ${appliedCount} change(s) to canvas` : ""),
  };
}
