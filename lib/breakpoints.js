/**
 * Lightweight Framer/Webflow-style single-frame breakpoint overrides.
 * Zero duplicate nodes or trees: base node is always Desktop, and edits
 * made on Laptop/Phone save only changed properties into `node.bpOverrides`.
 */

export const BREAKPOINTS = [
  { id: "desktop", label: "Desktop", short: "D", maxW: null, previewW: null },
  { id: "laptop", label: "Laptop (1280px)", short: "L", maxW: 1280, previewW: 1280 },
  { id: "phone", label: "Phone (390px)", short: "P", maxW: 768, previewW: 390 },
];

export const PHONE_PRESET_GROUPS = [
  {
    id: "iphone",
    label: "iPhone",
    items: [
      { id: "iphone-se", label: "iPhone SE", width: 375 },
      { id: "iphone-14-15", label: "iPhone 14 / 15", width: 390 },
      { id: "iphone-15-pro", label: "iPhone 15 Pro", width: 393 },
      { id: "iphone-16-pro", label: "iPhone 16 Pro", width: 402 },
      { id: "iphone-plus", label: "iPhone 14 / 15 Plus", width: 428 },
      { id: "iphone-15-pro-max", label: "iPhone 15 Pro Max", width: 430 },
      { id: "iphone-16-pro-max", label: "iPhone 16 Pro Max", width: 440 },
    ],
  },
  {
    id: "samsung",
    label: "Samsung Galaxy",
    items: [
      { id: "galaxy-z-fold-cover", label: "Z Fold (Cover)", width: 344 },
      { id: "galaxy-s24", label: "Galaxy S23 / S24", width: 360 },
      { id: "galaxy-s24-plus", label: "Galaxy S24+", width: 384 },
      { id: "galaxy-s24-ultra", label: "Galaxy S24 Ultra", width: 412 },
      { id: "galaxy-tab", label: "Z Fold (Unfolded)", width: 768 },
    ],
  },
  {
    id: "pixel",
    label: "Google Pixel",
    items: [
      { id: "pixel-8", label: "Pixel 7 / 8", width: 412 },
      { id: "pixel-9-pro", label: "Pixel 9 Pro", width: 427 },
      { id: "pixel-8-pro", label: "Pixel 8 Pro", width: 448 },
    ],
  },
  {
    id: "tablet",
    label: "iPad & Tablet",
    items: [
      { id: "small-tablet", label: "Small Tablet", width: 640 },
      { id: "ipad-mini", label: "iPad Mini", width: 744 },
      { id: "ipad-10", label: "iPad (Classic)", width: 768 },
      { id: "ipad-air", label: "iPad Air", width: 820 },
      { id: "ipad-pro-11", label: "iPad Pro 11\"", width: 834 },
    ],
  },
];

export const PHONE_PRESETS = PHONE_PRESET_GROUPS.flatMap((g) => g.items);

export const BP_OVERRIDE_KEYS = new Set([
  "style",
  "layout",
  "text",
  "size",
  "visible",
  "hidden",
  "rawStyle",
  "padding",
  "margin",
  "minWidth",
  "maxWidth",
  "minHeight",
  "maxHeight",
  "zIndex",
  "rotation",
  "clipContent",
  "position",
  "flexGrow",
  "flexShrink",
]);

function normalizeBpSizeEntry(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { kind: "fixed", px: Math.max(0, raw) };
  }
  if (typeof raw === "string") {
    const s = raw.trim().toLowerCase();
    if (s === "fill" || s === "full" || s === "100%") {
      return s === "100%" ? { kind: "relative", pct: 100 } : { kind: "fill" };
    }
    if (s === "fit" || s === "auto" || s === "hug" || s === "fit-content") {
      return { kind: "fit" };
    }
    const pct = s.match(/^([\d.]+)%$/);
    if (pct) return { kind: "relative", pct: Number(pct[1]) };
    const px = s.match(/^([\d.]+)(?:px)?$/);
    if (px) return { kind: "fixed", px: Math.max(0, Number(px[1])) };
    return fallback;
  }
  if (typeof raw === "object") {
    if (raw.kind === "fixed") {
      const px = Number(raw.px);
      return Number.isFinite(px) ? { ...raw, kind: "fixed", px: Math.max(0, px) } : fallback;
    }
    if (raw.kind === "relative") {
      const pct = Number(raw.pct);
      return Number.isFinite(pct) ? { ...raw, kind: "relative", pct } : fallback;
    }
    if (raw.kind === "fill" || raw.kind === "fit" || raw.kind === "auto" || raw.kind === "token") {
      return raw;
    }
    if (raw.px != null && Number.isFinite(Number(raw.px))) {
      return { kind: "fixed", px: Math.max(0, Number(raw.px)) };
    }
    if (raw.pct != null && Number.isFinite(Number(raw.pct))) {
      return { kind: "relative", pct: Number(raw.pct) };
    }
  }
  return fallback;
}

function normalizeBpLayoutPatch(raw) {
  if (!raw || typeof raw !== "object") return raw;
  const out = { ...raw };
  if (out.padding !== undefined && typeof out.padding === "number") {
    const p = Math.max(0, out.padding);
    out.padding = { t: p, r: p, b: p, l: p };
  }
  if (out.justify !== undefined && out.alignMain === undefined) {
    const s = String(out.justify || "").toLowerCase().trim();
    out.alignMain = s === "between" || s === "spacebetween" ? "space-between" : s === "flex-start" ? "start" : s === "flex-end" ? "end" : s;
    delete out.justify;
  }
  if (out.align !== undefined && out.alignCross === undefined) {
    const s = String(out.align || "").toLowerCase().trim();
    out.alignCross = s === "flex-start" ? "start" : s === "flex-end" ? "end" : s;
    delete out.align;
  }
  return out;
}

/**
 * Return a derived node with `bpOverrides[bp]` merged on top of base Desktop.
 * On `"desktop"` (or when no override exists), returns `node` directly.
 * Also normalizes shorthand/numeric `size` & `layout` overrides so images and
 * cards NEVER collapse when AI emits `{ w: 320, h: 240 }` or `{ justify: ... }`.
 */
export function applyBreakpointOverrides(node, bp = "desktop") {
  if (!node || !bp || bp === "desktop") return node;
  const ov = node.bpOverrides?.[bp];
  if (!ov || typeof ov !== "object") return node;
  const mergedSize = ov.size && typeof ov.size === "object"
    ? {
        ...(node.size || {}),
        ...(ov.size.w !== undefined ? { w: normalizeBpSizeEntry(ov.size.w, node.size?.w) } : {}),
        ...(ov.size.h !== undefined ? { h: normalizeBpSizeEntry(ov.size.h, node.size?.h) } : {}),
      }
    : undefined;
  const mergedLayout = ov.layout && typeof ov.layout === "object"
    ? { ...(node.layout || {}), ...normalizeBpLayoutPatch(ov.layout) }
    : undefined;
  return {
    ...node,
    ...(ov.style ? { style: { ...(node.style || {}), ...ov.style } } : {}),
    ...(mergedLayout ? { layout: mergedLayout } : {}),
    ...(ov.text ? { text: { ...(node.text || {}), ...ov.text } } : {}),
    ...(mergedSize ? { size: mergedSize } : {}),
    ...(ov.rawStyle ? { rawStyle: { ...(node.rawStyle || {}), ...ov.rawStyle } } : {}),
    ...(ov.padding !== undefined ? { padding: ov.padding } : {}),
    ...(ov.margin !== undefined ? { margin: ov.margin } : {}),
    ...(ov.minWidth !== undefined ? { minWidth: ov.minWidth } : {}),
    ...(ov.maxWidth !== undefined ? { maxWidth: ov.maxWidth } : {}),
    ...(ov.minHeight !== undefined ? { minHeight: ov.minHeight } : {}),
    ...(ov.maxHeight !== undefined ? { maxHeight: ov.maxHeight } : {}),
    ...(ov.zIndex !== undefined ? { zIndex: ov.zIndex } : {}),
    ...(ov.rotation !== undefined ? { rotation: ov.rotation } : {}),
    ...(typeof ov.clipContent === "boolean" ? { clipContent: ov.clipContent } : {}),
    ...(typeof ov.visible === "boolean" ? { visible: ov.visible } : {}),
    ...(typeof ov.hidden === "boolean" ? { hidden: ov.hidden } : {}),
  };
}

/**
 * Split a generic node patch into `{ basePatch, bpPatch }` for the active breakpoint.
 */
export function splitPatchForBreakpoint(patch, bp = "desktop") {
  if (!patch || typeof patch !== "object" || bp === "desktop") {
    return { basePatch: patch, bpPatch: null };
  }
  const basePatch = {};
  const bpPatch = {};
  let hasBase = false;
  let hasBp = false;
  for (const [k, v] of Object.entries(patch)) {
    if (BP_OVERRIDE_KEYS.has(k)) {
      bpPatch[k] = v;
      hasBp = true;
    } else {
      basePatch[k] = v;
      hasBase = true;
    }
  }
  return {
    basePatch: hasBase ? basePatch : null,
    bpPatch: hasBp ? bpPatch : null,
  };
}

/**
 * Deep-merge a `bpPatch` into an existing `node.bpOverrides[bp]` object.
 */
export function mergeBreakpointOverride(existingOv, bpPatch) {
  const next = { ...(existingOv || {}) };
  for (const [k, v] of Object.entries(bpPatch || {})) {
    if ((k === "style" || k === "layout" || k === "text" || k === "size" || k === "rawStyle" || k === "padding" || k === "margin") && v && typeof v === "object") {
      next[k] = { ...(next[k] || {}), ...v };
    } else {
      next[k] = v;
    }
  }
  return next;
}
