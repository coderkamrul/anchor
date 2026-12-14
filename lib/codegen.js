import { cleanAndNormalizeHtml } from "./richtext.js";
import { extractFontFamiliesFromHtml } from "./google-fonts.js";
import { anchorsToD, pathBounds } from "./path.js";
import {
  SEMANTIC_TAGS,
  buildSharedWebsiteCss,
  buildSharedWebsiteScript,
  normalizeAnimation,
} from "./website-runtime.js";
import { applyBreakpointOverrides } from "./breakpoints.js";
import { buildPatternFillCss, buildImageOverlayStyle, buildImageMaskCss, parseVideoSource } from "./model.js";

function hasStickyDescendant(node, doc, seen = new Set()) {
  if (!node || !doc?.nodes || seen.has(node.id)) return false;
  seen.add(node.id);
  for (const cid of node.childIds || []) {
    const ch = doc.nodes[cid];
    if (!ch) continue;
    if (ch.position?.type === "sticky") return true;
    if (hasStickyDescendant(ch, doc, seen)) return true;
  }
  return false;
}

function collectCustomJs(root, doc) {
  const out = [];
  const seen = new Set();
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    if (!n || seen.has(n.id)) continue;
    seen.add(n.id);
    if (typeof n.customJs === "string" && n.customJs.trim()) {
      out.push(n.customJs.trim());
    }
    for (const cid of n.childIds || []) {
      if (doc?.nodes?.[cid]) stack.push(doc.nodes[cid]);
    }
  }
  return out;
}

function docNeedsWebsiteRuntime(root, doc) {
  const seen = new Set();
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    if (!n || seen.has(n.id)) continue;
    seen.add(n.id);
    if (n.animation?.enabled) return true;
    if (Array.isArray(n.interactions) && n.interactions.length > 0) return true;
    if (n.tag === "form" || n.formConfig?.actionUrl || n.formConfig?.successMessage) return true;
    if (n.responsive?.stackOnMobile || n.responsive?.hideOnMobile || n.responsive?.hideOnDesktop) return true;
    if (typeof n.anchorId === "string" && n.anchorId.trim()) return true;
    if (typeof n.link?.url === "string" && n.link.url.startsWith("#") && !n.link.url.startsWith("#page:")) return true;
    if (n.type === "input" && n.input?.kind === "select") return true;
    if (n.type === "video" && (n.video?.scrollPlay || (n.video?.playbackRate && n.video.playbackRate !== 1))) return true;
    for (const cid of n.childIds || []) {
      if (doc?.nodes?.[cid]) stack.push(doc.nodes[cid]);
    }
  }
  return false;
}

function getSemanticFrameTag(node) {
  if (node?.link?.url) return "a";
  if (typeof node?.tag === "string" && SEMANTIC_TAGS.includes(node.tag)) return node.tag;
  return "div";
}

function collectReferencedNodeIds(root, doc) {
  const refs = new Set();
  const seen = new Set();
  const stack = [root];
  while (stack.length) {
    const n = stack.pop();
    if (!n || seen.has(n.id)) continue;
    seen.add(n.id);
    if (typeof n.link?.url === "string" && n.link.url.startsWith("#section:")) {
      const targetId = n.link.url.slice(9).trim();
      if (targetId) refs.add(targetId);
    }
    if (Array.isArray(n.interactions)) {
      for (const it of n.interactions) {
        if (it?.targetId) refs.add(String(it.targetId));
      }
    }
    for (const cid of n.childIds || []) {
      if (doc?.nodes?.[cid]) stack.push(doc.nodes[cid]);
    }
  }
  return refs;
}

function defaultInputTextColor(node, doc = null) {
  const t = node?.text || {};
  if (t.color) return t.color;
  if (node?.input?.textColor) return node.input.textColor;
  if (node?.style?.color) return node.style.color;
  if (node?.input?.kind === "submit") return "#FFFFFF";
  const isDarkNodePaint = (n) => {
    const fills = Array.isArray(n?.style?.fills) && n.style.fills.length
      ? n.style.fills
      : n?.style?.fill ? [n.style.fill] : [];
    for (const f of fills) {
      if (!f || f.visible === false || f.hidden) continue;
      if (f.alpha != null && f.alpha < 0.2) continue;
      const raw = f.kind === "gradient" ? (f.stops?.[0]?.color || "") : (f.color || "");
      const s = String(raw).trim();
      const m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      if (m) {
        const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.58;
      }
      const rgba = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/i);
      if (rgba) {
        if (rgba[4] != null && parseFloat(rgba[4]) < 0.2) continue;
        return (0.299 * +rgba[1] + 0.587 * +rgba[2] + 0.114 * +rgba[3]) / 255 < 0.58;
      }
    }
    return null;
  };
  let cur = node;
  let guard = 0;
  while (cur && guard < 12) {
    guard++;
    const dark = isDarkNodePaint(cur);
    if (dark === true) return "#F4F4F5";
    if (dark === false) return "#18181B";
    cur = doc?.nodes && cur.parentId ? doc.nodes[cur.parentId] : null;
  }
  return "#18181B";
}

function buildWebsiteDataAttrs(node, referencedIds = null, startHidden = false) {
  const parts = [];
  const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const anim = node?.animation && node.animation.enabled !== false ? normalizeAnimation(node.animation) : null;
  if (typeof node?.anchorId === "string" && node.anchorId.trim()) {
    parts.push(`id="${esc(node.anchorId.trim())}"`);
  }
  if (
    node?.id &&
    (anim ||
      (Array.isArray(node.interactions) && node.interactions.length > 0) ||
      node.tag === "form" ||
      (referencedIds && referencedIds.has(node.id)))
  ) {
    parts.push(`data-node-id="${esc(node.id)}"`);
  }
  if (startHidden) {
    parts.push('data-anchor-hidden="true"');
  }
  if (anim) {
    parts.push(`data-anchor-anim="${esc(anim.preset)}"`);
    parts.push(`data-anchor-trigger="${esc(anim.trigger)}"`);
    parts.push(`data-anchor-once="${String(anim.once)}"`);
    if (anim.trigger === "parallax") {
      parts.push(`data-anchor-speed="${String(anim.speed)}"`);
    }
    if (anim.preset === "marquee") {
      parts.push(`data-anchor-direction="${esc(anim.direction || "rtl")}"`);
    }
    if (anim.useGsap || anim.preset === "scroll-scrub" || anim.preset === "gsap-reveal") {
      parts.push(
        `data-anchor-gsap="${esc(
          JSON.stringify({
            fromX: anim.fromX,
            toX: anim.toX,
            fromY: anim.fromY,
            toY: anim.toY,
            fromScale: anim.fromScale,
            toScale: anim.toScale,
            fromRotate: anim.fromRotate,
            toRotate: anim.toRotate,
            fromOpacity: anim.fromOpacity,
            toOpacity: anim.toOpacity,
            fromBlur: anim.fromBlur,
            toBlur: anim.toBlur,
            scrub: anim.scrub,
            pin: anim.pin,
            start: anim.start,
            end: anim.end,
            gsapEase: anim.gsapEase,
            stagger: anim.stagger,
            duration: anim.duration,
            delay: anim.delay,
            once: anim.once,
            markers: anim.markers,
          }),
        )}"`,
      );
    }
  }
  if (Array.isArray(node?.interactions) && node.interactions.length > 0) {
    parts.push(`data-anchor-interactions="${esc(JSON.stringify(node.interactions))}"`);
  }
  if (node?.responsive?.stackOnMobile) parts.push('data-anchor-stack-mobile="true"');
  if (node?.responsive?.hideOnMobile) parts.push('data-anchor-hide-mobile="true"');
  if (node?.responsive?.hideOnDesktop) parts.push('data-anchor-hide-desktop="true"');
  if (node?.tag === "form") {
    parts.push('data-anchor-form="true"');
    if (node.formConfig?.actionUrl) {
      parts.push(`action="${esc(node.formConfig.actionUrl)}" method="POST"`);
    }
    if (node.formConfig?.successMessage) {
      parts.push(`data-anchor-success="${esc(node.formConfig.successMessage)}"`);
    }
    if (node.formConfig?.redirectUrl) {
      parts.push(`data-anchor-redirect="${esc(node.formConfig.redirectUrl)}"`);
    }
  }
  return parts.length ? ` ${parts.join(" ")}` : "";
}

function buildWebsiteAnimStyleVars(node) {
  const anim = node?.animation && node.animation.enabled !== false ? normalizeAnimation(node.animation) : null;
  if (!anim) return "";
  return `--anchor-anim-name: anchor-${anim.preset}; --anchor-anim-dur: ${anim.duration}ms; --anchor-anim-ease: ${anim.easing}; --anchor-anim-delay: ${anim.delay}ms;`;
}

/** Extract effective font metrics from text node, prioritizing rich-text html spans if present. */
export function getEffectiveTextMetrics(node) {
  const t = node.text ?? {};
  let fontSize = t.fontSize ?? 16;
  let align = t.align ?? "left";
  let fontFamily = t.fontFamily || null;

  if (t.html) {
    const fsMatch = t.html.match(/font-size:\s*(\d+(?:\.\d+)?)\s*px/i);
    if (fsMatch && fsMatch[1]) {
      const parsed = parseFloat(fsMatch[1]);
      if (parsed > 0) fontSize = parsed;
    }
    const alignMatch = t.html.match(/text-align:\s*(left|center|right|justify)/i);
    if (alignMatch && alignMatch[1]) {
      align = alignMatch[1].toLowerCase();
    }
    if (!fontFamily) {
      const fams = extractFontFamiliesFromHtml(t.html);
      if (fams.length > 0) fontFamily = fams[0];
    }
  }

  return { fontSize, align, fontFamily, lineHeight: t.lineHeight ?? 1.4 };
}

/**
 * Returns a semantic HTML tag (h1-h6 or p) based on effective font size & weight.
 */
export function getTextTag(node) {
  const metrics = getEffectiveTextMetrics(node);
  const size = metrics.fontSize || node?.text?.fontSize || 16;
  if (size >= 36) return "h1";
  if (size >= 28) return "h2";
  if (size >= 22) return "h3";
  if (size >= 18) return "h4";
  if (size >= 16) {
    return (node?.text?.fontWeight >= 600) ? "h5" : "p";
  }
  return "p";
}

/**
 * Copy-as code generators (M3) — pure functions from a document subtree to
 * CSS, Tailwind JSX, or a React component.
 *
 * Because the document model is CSS-shaped (Phase 5 §1: "the design
 * already is CSS"), these are translators, not re-interpreters:
 * - freeform children export as absolutely-positioned boxes;
 * - flex frames export as real CSS flexbox, including the spec's Fill rule
 *   (first Fill child takes the remainder, later Fill children get 0);
 * - token-bound values export as var(--token-name), and the file's tokens
 *   are emitted once as a `:root` block (CSS) or referenced by name.
 *
 * Import-free like lib/model.js / lib/flex.js (small helpers are mirrored
 * locally) so scripts/codegen-test.mjs can load it standalone.
 */

// ---------------------------------------------------------------------------
// Small helpers (mirrored from lib/model.js / lib/flex.js)
// ---------------------------------------------------------------------------

/** "Brand / Primary" -> "brand-primary" (CSS class / var safe). */
export function slugify(name) {
  const s = String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || "node";
}

/** "Hero frame" -> "HeroFrame" (React component name). */
export function pascalCase(name) {
  const parts = String(name ?? "").split(/[^a-zA-Z0-9]+/).filter(Boolean);
  const out = parts
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
  return /^[A-Za-z]/.test(out) ? out : `Node${out || ""}`;
}

/** Alias-chain token resolution (mirrors model.resolveToken). */
export function resolveTokenValue(tokens, id) {
  let token = (tokens ?? []).find((t) => t.id === id);
  const seen = new Set();
  while (token && token.aliasOf && !seen.has(token.id)) {
    seen.add(token.id);
    token = tokens.find((t) => t.id === token.aliasOf);
  }
  return token ? token.value : undefined;
}

export function getTokenById(tokens, id) {
  return (tokens ?? []).find((t) => t.id === id);
}

/** CSS variable name for a token: --brand-primary. */
export function tokenVarName(token) {
  return `--${slugify(token.name)}`;
}

/** `var(--brand-primary)` reference for a token id. */
export function tokenVarRef(tokens, id) {
  const t = getTokenById(tokens, id);
  return t ? `var(${tokenVarName(t)})` : undefined;
}

const PX_TOKEN_TYPES = new Set([
  "spacing",
  "radius",
  "container",
  "breakpoint",
  "fontSize",
]);

/** Literal value of a token as a CSS value (numbers get px where apt). */
export function tokenCssValue(token, tokens) {
  const v = resolveTokenValue(tokens, token.id);
  if (v == null) return "";
  if (typeof v === "number") {
    return PX_TOKEN_TYPES.has(token.type) ? `${v}px` : String(v);
  }
  return String(v);
}

/** Hex + alpha colour -> CSS colour string (mirrors model.cssColor). */
export function cssColor(color, alpha) {
  if (color == null) return color;
  if (alpha == null || alpha >= 1) return color;
  const a = Math.max(0, alpha);
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const short = /^#([0-9a-f]{3})$/i.exec(color);
  if (short) {
    const [r, g, b] = short[1].split("").map((c) => parseInt(c + c, 16));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
}

function gradientCss(paint) {
  const stops = (paint.stops ?? [])
    .map((s) => `${cssColor(s.color, s.alpha)} ${s.at}%`)
    .join(", ");
  const angle = paint.angle ?? 90;
  if (paint.gradientType === "radial") return `radial-gradient(circle, ${stops})`;
  if (paint.gradientType === "conic") return `conic-gradient(from ${angle}deg, ${stops})`;
  return `linear-gradient(${angle}deg, ${stops})`;
}

/** Helper to extract all visible fills from a node. */
export function getVisibleFills(node) {
  const fills = node?.style?.fills?.length
    ? node.style.fills
    : node?.style?.fill
      ? [node.style.fill]
      : [];
  return fills.filter((f) => f && f.visible !== false && !f.hidden);
}

/** Helper to extract the primary visible fill from a node. */
export function getPrimaryVisibleFill(node) {
  const visible = getVisibleFills(node);
  return visible.length ? visible[0] : null;
}

export function fitCss(fit) {
  switch (fit) {
    case "contain":
      return "contain";
    case "fill":
      return "100% 100%";
    case "tile":
      return "auto";
    case "cover":
    default:
      return "cover";
  }
}

/** Resolve image source URL from an assetId, url, src, or fileName fallback. */
export function resolveImageSrc(paintOrImage, doc) {
  if (!paintOrImage) return undefined;
  const assetId = paintOrImage.assetId;
  if (assetId && doc?.assets?.[assetId]) return doc.assets[assetId];
  if (paintOrImage.url) return paintOrImage.url;
  if (paintOrImage.src) return paintOrImage.src;
  if (paintOrImage.fileName) return `./${paintOrImage.fileName}`;
  return undefined;
}

/** Extract full structured fill info (solid, gradient, image, multiple fills). */
export function getFillInfo(node, doc) {
  const visible = getVisibleFills(node);
  const solidFill = visible.find((f) => f && (f.kind === "solid" || (!f.kind && f.color) || f.kind === "token"));
  const gradientFill = visible.find((f) => f && f.kind === "gradient");
  const imageFill = visible.find((f) => f && f.kind === "image");

  let imageSrc = undefined;
  let imageFit = "cover";
  let imageRepeat = "no-repeat";

  if (imageFill) {
    imageSrc = resolveImageSrc(imageFill, doc);
    imageFit = fitCss(imageFill.fit);
    imageRepeat = imageFill.fit === "tile" ? "repeat" : "no-repeat";
  } else if (node?.type === "image" && (node.image?.assetId || node.image?.url || node.image?.fileName || node.image?.src)) {
    imageSrc = resolveImageSrc(node.image, doc);
    imageFit = fitCss(node.image?.fit);
    imageRepeat = node.image?.fit === "tile" ? "repeat" : "no-repeat";
  }

  const solidColor = solidFill ? (paintColorCss(solidFill, doc?.tokens) || cssColor(solidFill.color, solidFill.alpha)) : undefined;
  const gradientStyle = gradientFill ? gradientCss(gradientFill) : undefined;

  let layered = null;
  if (visible.length === 1 && visible[0]?.kind === "pattern") {
    const p = buildPatternFillCss(visible[0]);
    if (p?.backgroundImage) {
      layered = {
        backgroundImage: p.backgroundImage,
        backgroundSize: p.backgroundSize,
        backgroundPosition: p.backgroundPosition,
        backgroundRepeat: p.backgroundRepeat,
        backgroundBlendMode: visible[0].blendMode && visible[0].blendMode !== "normal" ? visible[0].blendMode : undefined,
      };
    }
  } else if (visible.length > 1) {
    const bgImages = [];
    const bgSizes = [];
    const bgPositions = [];
    const bgRepeats = [];
    const blendModes = [];
    for (const fill of visible) {
      const blend = fill.blendMode || "normal";
      blendModes.push(blend);
      if (fill.kind === "gradient") {
        bgImages.push(gradientCss(fill) || "none");
        bgSizes.push("100% 100%");
        bgPositions.push("center");
        bgRepeats.push("no-repeat");
      } else if (fill.kind === "pattern") {
        const p = buildPatternFillCss(fill);
        if (p?.backgroundImage) {
          const count = fill.patternType === "grid" ? 2 : 1;
          bgImages.push(p.backgroundImage);
          for (let i = 0; i < count; i++) {
            bgSizes.push(p.backgroundSize);
            bgPositions.push(p.backgroundPosition);
            bgRepeats.push(p.backgroundRepeat);
            if (i > 0) blendModes.push(blend);
          }
        }
      } else if (fill.kind === "image" || (fill.assetId || fill.url || fill.fileName)) {
        const src = resolveImageSrc(fill, doc);
        if (src) {
          bgImages.push(`url('${src}')`);
          bgSizes.push(fitCss(fill.fit));
          bgPositions.push("center");
          bgRepeats.push(fill.fit === "tile" ? "repeat" : "no-repeat");
        }
      } else {
        const color = paintColorCss(fill, doc?.tokens) || cssColor(fill.color, fill.alpha) || "#FFFFFF";
        bgImages.push(`linear-gradient(${color}, ${color})`);
        bgSizes.push("100% 100%");
        bgPositions.push("center");
        bgRepeats.push("no-repeat");
      }
    }
    if (bgImages.length > 0) {
      layered = {
        backgroundImage: bgImages.join(", "),
        backgroundSize: bgSizes.join(", "),
        backgroundPosition: bgPositions.join(", "),
        backgroundRepeat: bgRepeats.join(", "),
        backgroundBlendMode: blendModes.some((b) => b !== "normal") ? blendModes.join(", ") : undefined,
      };
    }
  }

  return {
    visibleFills: visible,
    solidFill,
    solidColor,
    gradientFill,
    gradientStyle,
    imageFill,
    imageSrc,
    imageFit,
    imageRepeat,
    hasMultipleFills: visible.length > 1,
    layered,
  };
}

/** Paint -> CSS background value (or colour value for text/strokes). */
export function paintCss(paint, tokens, assets) {
  if (!paint || paint.visible === false || paint.hidden === true) return undefined;
  switch (paint.kind) {
    case "solid":
      return cssColor(paint.color, paint.alpha);
    case "token": {
      const ref = tokenVarRef(tokens, paint.tokenId);
      if (ref) return ref;
      const v = resolveTokenValue(tokens, paint.tokenId);
      if (typeof v === "string") return v;
      if (paint.color) return cssColor(paint.color, paint.alpha);
      return undefined;
    }
    case "gradient":
      return gradientCss(paint);
    case "image": {
      const url = assets?.[paint.assetId] || paint.url || (paint.fileName ? `./${paint.fileName}` : undefined);
      return url ? `url('${url}')` : undefined;
    }
    default:
      if (paint.color) return cssColor(paint.color, paint.alpha);
      return undefined;
  }
}

/** Paint -> a single colour (gradients degrade to their first stop). */
export function paintColorCss(paint, tokens) {
  if (!paint || paint.visible === false || paint.hidden === true) return undefined;
  if (paint.kind === "gradient") {
    const first = paint.stops?.[0];
    return first ? (cssColor(first.color, first.alpha) || first.color) : undefined;
  }
  return paintCss(paint, tokens) || (paint.color ? cssColor(paint.color, paint.alpha) : undefined);
}

const FILTER_DEFS = [
  ["blur", "blur", "px", 0],
  ["brightness", "brightness", "%", 100],
  ["contrast", "contrast", "%", 100],
  ["grayscale", "grayscale", "%", 0],
  ["hueRotate", "hue-rotate", "deg", 0],
  ["invert", "invert", "%", 0],
  ["saturate", "saturate", "%", 100],
  ["sepia", "sepia", "%", 0],
];

function filterCss(filters) {
  if (!filters) return undefined;
  const parts = [];
  for (const [key, fn, unit, def] of FILTER_DEFS) {
    const v = filters[key];
    if (v != null && v !== def) parts.push(`${fn}(${v}${unit})`);
  }
  return parts.length ? parts.join(" ") : undefined;
}

function shadowCss(shadows, innerShadows) {
  const one = (s, inset) =>
    `${inset ? "inset " : ""}${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${cssColor(s.color, s.alpha)}`;
  const parts = [
    ...(shadows ?? []).filter((s) => s && !s.hidden && s.visible !== false).map((s) => one(s, false)),
    ...(innerShadows ?? []).filter((s) => s && !s.hidden && s.visible !== false).map((s) => one(s, true)),
  ];
  return parts.length ? parts.join(", ") : undefined;
}

function radiusCss(radius, tokens) {
  if (radius == null) return undefined;
  if (typeof radius === "number") return `${radius}px`;
  if (typeof radius === "object" && typeof radius.tokenId === "string") {
    const ref = tokenVarRef(tokens, radius.tokenId);
    if (ref) return ref;
    const v = resolveTokenValue(tokens, radius.tokenId);
    if (v != null) return typeof v === "number" ? `${v}px` : v;
    if (radius.value != null) return `${radius.value}px`;
  }
  if (typeof radius === "object" && (radius.tl != null || radius.tr != null || radius.br != null || radius.bl != null)) {
    return `${radius.tl ?? 0}px ${radius.tr ?? 0}px ${radius.br ?? 0}px ${radius.bl ?? 0}px`;
  }
  return undefined;
}

function isTokenRef(v) {
  return v != null && typeof v === "object" && typeof v.tokenId === "string";
}

/** `number | {tokenId}` -> CSS length ("24px" or "var(--…)"). */
function numericCss(v, tokens) {
  if (typeof v === "number") return `${v}px`;
  if (isTokenRef(v)) return tokenVarRef(tokens, v.tokenId);
  return undefined;
}

/** Sizing -> CSS length for the freeform/absolute context. */
function sizingCss(sizing, tokens) {
  if (!sizing) return undefined;
  switch (sizing.kind) {
    case "fixed":
      return `${sizing.px}px`;
    case "relative":
      return `${sizing.pct}%`;
    case "token":
      return tokenVarRef(tokens, sizing.tokenId);
    case "fill":
      return "100%";
    case "fit":
      return "auto";
    default:
      return undefined;
  }
}

/**
 * Shader layer (M5) -> a static CSS approximation: the node's four
 * colours as radial-gradient washes at the shader anchors' corner
 * positions, over a base of the first colour. The live node is a WebGL
 * mesh gradient (warped, grained); generated code can't reproduce that,
 * so nodeToCss flags the substitution with a comment and this is the
 * closest static read of the same four colours. Positions are the
 * fragment anchors flipped to CSS's top-left origin. (Mirrored locally
 * like the other helpers — this module stays import-free.)
 */
export function shaderBackgroundCss(shader) {
  const raw = Array.isArray(shader?.colors) ? shader.colors : [];
  const c = [0, 1, 2, 3].map((i) =>
    typeof raw[i] === "string" && raw[i] !== "" ? raw[i] : "#000000",
  );
  return {
    base: c[0],
    image: [
      `radial-gradient(circle at 10% 88%, ${c[0]} 0%, transparent 70%)`,
      `radial-gradient(circle at 90% 82%, ${c[1]} 0%, transparent 70%)`,
      `radial-gradient(circle at 84% 12%, ${c[2]} 0%, transparent 70%)`,
      `radial-gradient(circle at 16% 18%, ${c[3]} 0%, transparent 70%)`,
    ].join(", "),
  };
}

const JUSTIFY = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  "space-between": "space-between",
};
const ALIGN = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
};

// ---------------------------------------------------------------------------
// Declaration builder — the shared core for CSS + React output
// ---------------------------------------------------------------------------

const FLUID_CONTAINER_THRESHOLD_PX = 260;

/**
 * Wide root frames (>= 1200px) should stretch cleanly across the viewport in
 * exported code instead of locking to a fixed 1440px/1920px horizontal scrollbar.
 */
function isFluidRootFrame(node, ctx) {
  return Boolean(
    ctx?.isRoot &&
    node?.type === "frame" &&
    node?.size?.w?.kind === "fixed" &&
    Number(node.size.w.px) >= 1200,
  );
}

/**
 * Wide fixed containers/cards/inputs (> 260px, excluding SVG/path graphics)
 * export as fluid `width: 100%; max-width: <px>` so they shrink on smaller
 * viewports while preserving exact design width on desktop.
 */
function isFluidFixedWidth(node, px) {
  return (
    px != null &&
    Number(px) > FLUID_CONTAINER_THRESHOLD_PX &&
    node?.type !== "svg" &&
    node?.type !== "path"
  );
}

function hasExplicitMaxWidth(node) {
  if (node?.maxWidth != null) return true;
  const cc = node?.style?.customCss;
  if (cc && typeof cc === "object") {
    for (const [k, raw] of Object.entries(cc)) {
      if (k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`) === "max-width") {
        const enabled = typeof raw === "object" && raw !== null ? raw.enabled !== false : Boolean(raw);
        if (enabled) return true;
      }
    }
  }
  const rc = node?.style?.rawCss;
  if (rc && typeof rc === "object") {
    for (const k of Object.keys(rc)) {
      if (k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`) === "max-width") return true;
    }
  }
  return false;
}

/**
 * Ordered [property, value] CSS declarations for one node.
 * ctx: { isRoot, parentLayout (null | layout), isFirstFill }
 */
function letterSpacingCss(val) {
  if (val == null || val === "" || val === 0 || val === "0" || val === "0px") return undefined;
  if (typeof val === "number") return `${val}px`;
  const s = String(val).trim();
  if (/^-?\d+(?:\.\d+)?(?:px|em|rem|%)$/i.test(s)) return s;
  return `${s}px`;
}

export function nodeDecls(node, doc, ctx = {}) {
  const tokens = doc.tokens ?? [];
  const style = node.style ?? {};
  const d = [];
  const push = (prop, value) => {
    if (value != null && value !== "") d.push([prop, value]);
  };

  const parentMode = ctx.parentLayout?.mode;
  const parentFlex = parentMode === "flex" ? ctx.parentLayout : null;
  const parentGrid = parentMode === "grid" ? ctx.parentLayout : null;
  const posType = node.position?.type || (node.position?.absolute ? "absolute" : null);
  const isFixedPos = posType === "fixed";
  const isStickyPos = posType === "sticky";
  const isOutOfFlow = posType === "absolute" || isFixedPos;
  const fmtOffset = (v) => {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v === "number" && Number.isFinite(v)) return `${v}px`;
    const s = String(v).trim();
    if (!s || s === "auto") return s === "auto" ? "auto" : null;
    return /^-?\d+(\.\d+)?$/.test(s) ? `${s}px` : s;
  };
  const applyExplicitOffsets = () => {
    for (const side of ["top", "right", "bottom", "left"]) {
      const fv = fmtOffset(node.position?.[side]);
      if (fv !== null) push(side, fv);
    }
  };
  const inFlow = Boolean((parentFlex || parentGrid) && !isOutOfFlow);

  // -- positioning / sizing -------------------------------------------------
  if (ctx.isRoot) {
    push("position", isFixedPos ? "fixed" : isStickyPos ? "sticky" : "relative");
    if (isFixedPos || isStickyPos) applyExplicitOffsets();
  } else if (parentGrid && !isOutOfFlow) {
    push("position", isStickyPos ? "sticky" : "relative");
    if (isStickyPos) applyExplicitOffsets();
    const wSz = node.size?.w;
    const hSz = node.size?.h;
    if (wSz?.kind === "fill") push("width", "100%");
    else if (wSz?.kind === "fit" || wSz?.kind === "auto") push("width", "fit-content");
    else if (wSz?.kind === "fixed" && isFluidFixedWidth(node, wSz.px)) {
      push("width", "100%");
      if (!hasExplicitMaxWidth(node)) push("max-width", `${wSz.px}px`);
    } else if (wSz) push("width", sizingCss(wSz, tokens));
    if (hSz?.kind === "fill") push("height", "100%");
    else if (hSz?.kind === "fit" || hSz?.kind === "auto") push("height", "fit-content");
    else if (hSz) push("height", sizingCss(hSz, tokens));
  } else if (inFlow) {
    if (isStickyPos) {
      push("position", "sticky");
      applyExplicitOffsets();
    } else if (node.type === "frame" || (node.childIds && node.childIds.length > 0)) {
      push("position", "relative");
    }
    // Main/cross sizing is expressed through flex (see below); fixed cross
    // sizes still land as width/height.
    const row = parentFlex.direction === "row";
    const mainAxis = row ? "w" : "h";
    const crossAxis = row ? "h" : "w";
    const main = node.size?.[mainAxis];
    const cross = node.size?.[crossAxis];
    switch (main?.kind) {
      case "fixed":
        if (mainAxis === "w" && isFluidFixedWidth(node, main.px)) {
          push("flex", `0 1 ${main.px}px`);
          push("width", "100%");
          if (!hasExplicitMaxWidth(node)) push("max-width", `${main.px}px`);
        } else {
          push("flex", `0 0 ${main.px}px`);
          push(mainAxis === "w" ? "width" : "height", `${main.px}px`);
        }
        break;
      case "token":
        push("flex", `0 0 ${tokenVarRef(tokens, main.tokenId) ?? "0px"}`);
        break;
      case "relative":
        push("flex", `0 0 ${main.pct}%`);
        break;
      case "fill":
        // Match canvas renderer (lib/flex.js flexChildStyle): all Fill children share remaining space equally.
        push("flex", "1 1 0px");
        if (row) push("min-width", "0");
        else push("min-height", "0");
        break;
      case "fit":
      case "auto":
        push("flex", "0 1 auto");
        break;
    }
    if (node.flexGrow != null && Number.isFinite(Number(node.flexGrow))) {
      push("flex-grow", String(Number(node.flexGrow)));
    }
    if (node.flexShrink != null && Number.isFinite(Number(node.flexShrink))) {
      push("flex-shrink", String(Number(node.flexShrink)));
    }
    switch (cross?.kind) {
      case "fixed":
        if (crossAxis === "w" && isFluidFixedWidth(node, cross.px)) {
          push("width", "100%");
          if (!hasExplicitMaxWidth(node)) push("max-width", `${cross.px}px`);
        } else {
          push(crossAxis === "w" ? "width" : "height", `${cross.px}px`);
        }
        break;
      case "token":
        push(
          crossAxis === "w" ? "width" : "height",
          tokenVarRef(tokens, cross.tokenId),
        );
        break;
      case "relative":
        push(crossAxis === "w" ? "width" : "height", `${cross.pct}%`);
        break;
      case "fill":
        if (!(crossAxis === "w" && hasExplicitMaxWidth(node))) {
          push("align-self", "stretch");
        }
        push(crossAxis === "w" ? "width" : "height", "100%");
        break;
      case "fit":
      case "auto":
        if (node.type === "text" || node.type === "frame" || node.type === "rect") {
          push(crossAxis === "w" ? "width" : "height", "fit-content");
        }
        break;
    }
  } else {
    push("position", isFixedPos ? "fixed" : isStickyPos ? "sticky" : "absolute");
    const hasAnyExplicitOffset = ["top", "right", "bottom", "left"].some(
      (s) => fmtOffset(node.position?.[s]) !== null,
    );
    if (hasAnyExplicitOffset) {
      applyExplicitOffsets();
    } else {
      push("left", `${node.position?.x ?? 0}px`);
      push("top", `${node.position?.y ?? 0}px`);
    }
    if (node.size?.w?.kind === "fixed" && isFluidFixedWidth(node, node.size.w.px)) {
      push("width", "100%");
      if (!hasExplicitMaxWidth(node)) push("max-width", `${node.size.w.px}px`);
    } else {
      push("width", sizingCss(node.size?.w, tokens));
    }
    push("height", sizingCss(node.size?.h, tokens));
  }

  if (ctx.isRoot) {
    if (isFluidRootFrame(node, ctx)) {
      push("width", "100%");
    } else if (node.size?.w?.kind === "fixed" && isFluidFixedWidth(node, node.size.w.px)) {
      push("width", "100%");
      if (!hasExplicitMaxWidth(node)) push("max-width", `${node.size.w.px}px`);
    } else {
      push("width", sizingCss(node.size?.w, tokens));
    }
    push("height", sizingCss(node.size?.h, tokens));
  }

  if (node.zIndex != null && Number.isFinite(Number(node.zIndex))) {
    push("z-index", String(Math.round(Number(node.zIndex))));
  }
  if (node.minWidth != null) push("min-width", typeof node.minWidth === "number" ? `${node.minWidth}px` : String(node.minWidth));
  if (node.maxWidth != null) push("max-width", typeof node.maxWidth === "number" ? `${node.maxWidth}px` : String(node.maxWidth));
  if (node.minHeight != null) push("min-height", typeof node.minHeight === "number" ? `${node.minHeight}px` : String(node.minHeight));
  if (node.maxHeight != null) push("max-height", typeof node.maxHeight === "number" ? `${node.maxHeight}px` : String(node.maxHeight));

  // -- flex container ---------------------------------------------------------
  if (node.type === "frame" && node.layout?.mode === "flex") {
    const l = node.layout;
    const base = l.direction === "row" ? "row" : "column";
    push("display", "flex");
    push("flex-direction", l.reverse ? `${base}-reverse` : base);
    if (l.wrap) push("flex-wrap", "wrap");
    push("gap", numericCss(l.gap, tokens));
    push("justify-content", JUSTIFY[l.alignMain] ?? "flex-start");
    push("align-items", ALIGN[l.alignCross] ?? "flex-start");
    push("box-sizing", "border-box");
  }

  // -- grid container ---------------------------------------------------------
  if (node.type === "frame" && node.layout?.mode === "grid") {
    const l = node.layout;
    push("display", l.display === "inline-grid" ? "inline-grid" : "grid");
    const gridCfg = l.grid && typeof l.grid === "object" ? l.grid : null;
    const colsStr = typeof l.columns === "string"
      ? l.columns
      : Array.isArray(gridCfg?.columns)
        ? gridCfg.columns.map((c) => (typeof c === "string" ? c : c?.raw || c?.size || "1fr")).join(" ")
        : undefined;
    const rowsStr = typeof l.rows === "string"
      ? l.rows
      : Array.isArray(gridCfg?.rows)
        ? gridCfg.rows.map((r) => (typeof r === "string" ? r : r?.raw || r?.size || "auto")).join(" ")
        : undefined;
    if (colsStr) push("grid-template-columns", colsStr);
    if (rowsStr && rowsStr !== "auto") push("grid-template-rows", rowsStr);
    const af = l.autoFlow || gridCfg?.autoFlow;
    if (af && af !== "row") push("grid-auto-flow", af);
    if (l.autoColumns && l.autoColumns !== "auto") push("grid-auto-columns", l.autoColumns);
    if (l.autoRows && l.autoRows !== "auto") push("grid-auto-rows", l.autoRows);
    const colGapVal = l.columnGap ?? gridCfg?.colGap ?? l.gap;
    const rowGapVal = l.rowGap ?? gridCfg?.rowGap ?? l.gap;
    if (colGapVal != null && rowGapVal != null && colGapVal === rowGapVal) {
      push("gap", numericCss(colGapVal, tokens));
    } else {
      if (colGapVal != null) push("column-gap", numericCss(colGapVal, tokens));
      if (rowGapVal != null) push("row-gap", numericCss(rowGapVal, tokens));
    }
    if (l.justifyItems && l.justifyItems !== "stretch") push("justify-items", l.justifyItems);
    if (l.alignItems && l.alignItems !== "stretch") push("align-items", l.alignItems);
    if (l.justifyContent && l.justifyContent !== "start") push("justify-content", l.justifyContent);
    if (l.alignContent && l.alignContent !== "start") push("align-content", l.alignContent);
    if (l.areas) push("grid-template-areas", l.areas);
    push("box-sizing", "border-box");
  }

  // -- grid item placement -----------------------------------------------------
  if (node.gridLayout) {
    const gl = node.gridLayout;
    if (gl.gridColumn) push("grid-column", gl.gridColumn);
    else if (gl.gridColumnStart || gl.gridColumnEnd) {
      push("grid-column", `${gl.gridColumnStart || "auto"} / ${gl.gridColumnEnd || "auto"}`);
    }
    if (gl.gridRow) push("grid-row", gl.gridRow);
    else if (gl.gridRowStart || gl.gridRowEnd) {
      push("grid-row", `${gl.gridRowStart || "auto"} / ${gl.gridRowEnd || "auto"}`);
    }
    if (gl.gridArea) push("grid-area", gl.gridArea);
    if (gl.justifySelf) push("justify-self", gl.justifySelf);
    if (gl.alignSelf) push("align-self", gl.alignSelf);
    if (typeof gl.order === "number") push("order", String(gl.order));
  }

  // -- padding ----------------------------------------------------------------
  const paddingLayout = node.layout?.padding ?? node.padding;
  if (paddingLayout) {
    const padTop = numericCss(paddingLayout?.t ?? paddingLayout?.top ?? paddingLayout?.v ?? paddingLayout?.y, tokens) ?? "0px";
    const padBottom = numericCss(paddingLayout?.b ?? paddingLayout?.bottom ?? paddingLayout?.v ?? paddingLayout?.y, tokens) ?? "0px";
    const padLeft = numericCss(paddingLayout?.l ?? paddingLayout?.left ?? paddingLayout?.h ?? paddingLayout?.x, tokens) ?? "0px";
    const padRight = numericCss(paddingLayout?.r ?? paddingLayout?.right ?? paddingLayout?.h ?? paddingLayout?.x, tokens) ?? "0px";

    if (padTop === padBottom && padLeft === padRight) {
      if (padTop !== "0px" || padLeft !== "0px") push("padding", `${padTop} ${padLeft}`);
    } else {
      push("padding", `${padTop} ${padRight} ${padBottom} ${padLeft}`);
    }
    push("box-sizing", "border-box");
  }

  // -- margin -----------------------------------------------------------------
  const marginLayout = node.layout?.margin ?? node.margin;
  if (marginLayout) {
    const marTop = numericCss(marginLayout?.t ?? marginLayout?.top ?? marginLayout?.v ?? marginLayout?.y, tokens) ?? "0px";
    const marBottom = numericCss(marginLayout?.b ?? marginLayout?.bottom ?? marginLayout?.v ?? marginLayout?.y, tokens) ?? "0px";
    const marLeft = numericCss(marginLayout?.l ?? marginLayout?.left ?? marginLayout?.h ?? marginLayout?.x, tokens) ?? "0px";
    const marRight = numericCss(marginLayout?.r ?? marginLayout?.right ?? marginLayout?.h ?? marginLayout?.x, tokens) ?? "0px";
    if (marTop === marBottom && marLeft === marRight) {
      if (marTop === marLeft) {
        if (marTop !== "0px") push("margin", marTop);
      } else {
        if (marTop !== "0px" || marLeft !== "0px") push("margin", `${marTop} ${marLeft}`);
      }
    } else {
      push("margin", `${marTop} ${marRight} ${marBottom} ${marLeft}`);
    }
  }

  // -- paint ------------------------------------------------------------------
  const fillInfo = getFillInfo(node, doc);
  if (node.type === "shader") {
    // M5: the WebGL gradient approximated as CSS gradients (see
    // shaderBackgroundCss). The node's own style.fill stays unused.
    const bg = shaderBackgroundCss(node.shader);
    push("background-color", bg.base);
    push("background-image", bg.image);
  } else if (node.type === "svg" || node.type === "path") {
    push("flex-shrink", "0");
    const svgColor =
      paintColorCss(node.style?.stroke?.paint || node.style?.stroke, tokens) ||
      paintColorCss(getPrimaryVisibleFill(node), tokens);
    if (svgColor) push("color", svgColor);
  } else if (node.type === "text") {
    const fill = getPrimaryVisibleFill(node);
    if (fill) push("color", paintColorCss(fill, tokens));
  } else {
    // Multi-fill and layered fill support (solid + image / gradient / tokens)
    if (fillInfo.layered) {
      if (fillInfo.solidColor) {
        push("background-color", fillInfo.solidColor);
      }
      push("background-image", fillInfo.layered.backgroundImage);
      push("background-size", fillInfo.layered.backgroundSize);
      push("background-position", fillInfo.layered.backgroundPosition);
      push("background-repeat", fillInfo.layered.backgroundRepeat);
      if (fillInfo.layered.backgroundBlendMode) {
        push("background-blend-mode", fillInfo.layered.backgroundBlendMode);
      }
    } else {
      if (fillInfo.solidColor) {
        if (fillInfo.imageSrc || fillInfo.gradientStyle) {
          push("background-color", fillInfo.solidColor);
        } else {
          push("background", fillInfo.solidColor);
        }
      }
      if (fillInfo.gradientStyle) {
        push("background-image", fillInfo.gradientStyle);
      }
      if (fillInfo.imageSrc) {
        push("background-image", `url('${fillInfo.imageSrc}')`);
        push("background-size", fillInfo.imageFit);
        push("background-position", "center");
        push("background-repeat", fillInfo.imageRepeat);
      }
      const blendFill = fillInfo.visibleFills.find((f) => f.blendMode && f.blendMode !== "normal");
      if (blendFill) {
        push("background-blend-mode", blendFill.blendMode);
      }
    }
    if (node.type === "input" && !fillInfo.layered && !fillInfo.solidColor && !fillInfo.gradientStyle && !fillInfo.imageSrc) {
      push("background", "transparent");
    }
    if (node.type === "image") {
      const ovStyle = buildImageOverlayStyle(node.image?.overlay, tokens, doc?.assets || {});
      const ovCss = ovStyle?.backgroundImage || null;
      if (ovStyle && ovCss) {
        const bgIdx = d.findIndex(([p]) => p === "background-image");
        if (bgIdx >= 0) {
          d[bgIdx][1] = `${ovCss}, ${d[bgIdx][1]}`;
          const bsIdx = d.findIndex(([p]) => p === "background-size");
          if (bsIdx >= 0) d[bsIdx][1] = `${ovStyle.backgroundSize || "100% 100%"}, ${d[bsIdx][1]}`;
          const bpIdx = d.findIndex(([p]) => p === "background-position");
          if (bpIdx >= 0) d[bpIdx][1] = `${ovStyle.backgroundPosition || "center"}, ${d[bpIdx][1]}`;
          const brIdx = d.findIndex(([p]) => p === "background-repeat");
          if (brIdx >= 0) d[brIdx][1] = `${ovStyle.backgroundRepeat || "no-repeat"}, ${d[brIdx][1]}`;
        }
      }
      const maskCss = buildImageMaskCss(node.image?.mask);
      if (maskCss) {
        push("mask-image", maskCss.maskImage);
        push("-webkit-mask-image", maskCss.WebkitMaskImage);
        push("mask-size", maskCss.maskSize);
        push("-webkit-mask-size", maskCss.WebkitMaskSize);
        push("mask-position", maskCss.maskPosition);
        push("-webkit-mask-position", maskCss.WebkitMaskPosition);
        push("mask-repeat", maskCss.maskRepeat);
        push("-webkit-mask-repeat", maskCss.WebkitMaskRepeat);
        const mx = node.image.mask.posX ?? 50;
        const my = node.image.mask.posY ?? 50;
        const mScale = Number(node.image.mask.scale ?? 100);
        const posVal = `${mx}% ${my}%`;
        const bpIdx = d.findIndex(([p]) => p === "background-position");
        if (bpIdx >= 0) {
          d[bpIdx][1] = ovCss ? `center, ${posVal}` : posVal;
        } else {
          push("background-position", posVal);
        }
        if (Number.isFinite(mScale) && mScale > 100) {
          const scaleVal = `${mScale}% auto`;
          const bsIdx = d.findIndex(([p]) => p === "background-size");
          if (bsIdx >= 0) {
            d[bsIdx][1] = ovCss ? `100% 100%, ${scaleVal}` : scaleVal;
          } else {
            push("background-size", scaleVal);
          }
        }
      }
    }
  }

  if (node.clipContent || style.overflow === "hidden") {
    const hasSticky = hasStickyDescendant(node, doc);
    push("overflow", hasSticky ? "clip" : "hidden");
  } else if (style.overflow && style.overflow !== "visible") {
    push("overflow", style.overflow);
  }

  if (style.outline && !style.outline.hidden && style.outline.visible !== false) {
    const c = paintColorCss(style.outline.paint, tokens) || (style.outline.paint?.color ? cssColor(style.outline.paint.color, style.outline.paint.alpha) : undefined);
    const ost = style.outline.style || "solid";
    if (c) {
      push("outline", `${style.outline.width ?? 1}px ${ost} ${c}`);
      if (style.outline.offset) push("outline-offset", `${style.outline.offset}px`);
    }
  }
  const bordersList = style.borders ?? (style.border ? [style.border] : []);
  let hasInputBorder = false;
  for (const b of bordersList) {
    if (b.hidden || b.visible === false) continue;
    const c =
      paintColorCss(b.paint, tokens) ||
      (b.paint?.color ? cssColor(b.paint.color, b.paint.alpha) : b.color ? cssColor(b.color, b.alpha) : undefined);
    const bStyle = b.style || style.borderStyle || "solid";
    const width = b.width != null ? b.width : 1;
    if (c && width > 0) {
      hasInputBorder = true;
      const v = `${width}px ${bStyle} ${c}`;
      push(b.side === "all" || !b.side ? "border" : `border-${b.side}`, v);
    }
  }
  if (node.type === "input" && !hasInputBorder) {
    push("border", "none");
  }
  if (node.type === "ellipse") {
    push("border-radius", "50%");
  } else {
    push("border-radius", radiusCss(style.radius, tokens));
  }
  const isDrop = style.shadowType === "drop" || node.type === "text";
  if (isDrop && style.shadow?.length) {
    const dropParts = (style.shadow ?? [])
      .filter((sh) => !sh.hidden && sh.visible !== false)
      .map((sh) => {
        const c = paintColorCss({ kind: "solid", color: sh.color, alpha: sh.alpha ?? 1 }, tokens) || sh.color || "rgba(0,0,0,0.2)";
        return `drop-shadow(${sh.x ?? 0}px ${sh.y ?? 2}px ${sh.blur ?? 3}px ${c})`;
      });
    const filter = filterCss(style.filters);
    const combinedFilter = [filter, ...dropParts].filter(Boolean).join(" ");
    if (combinedFilter) push("filter", combinedFilter);
    if (style.innerShadow?.length) {
      push("box-shadow", shadowCss([], style.innerShadow));
    }
  } else {
    push("box-shadow", shadowCss(style.shadow, style.innerShadow));
    push("filter", filterCss(style.filters));
  }
  push("backdrop-filter", filterCss(style.backdropFilters));
  if (style.opacity != null && style.opacity !== 1 && !((node.hidden || node.visible === false) && style.opacity === 0)) {
    push("opacity", String(style.opacity));
  }
  if (style.blendMode && style.blendMode !== "normal") {
    push("mix-blend-mode", style.blendMode);
  }
  if (node.rotation) push("transform", `rotate(${node.rotation}deg)`);

  // -- text -------------------------------------------------------------------
  if (node.type === "text" && node.text) {
    const t = node.text;
    const metrics = getEffectiveTextMetrics(node);
    if (metrics.fontFamily) {
      push("font-family", metrics.fontFamily.includes(" ") ? `"${metrics.fontFamily}", sans-serif` : `${metrics.fontFamily}, sans-serif`);
    }
    push("font-size", `${metrics.fontSize}px`);
    push("font-weight", String(t.fontWeight ?? 400));
    if (t.italic) push("font-style", "italic");
    const txtTransform = t.case && t.case !== "none" ? t.case : t.textTransform;
    if (txtTransform && txtTransform !== "none") push("text-transform", txtTransform);
    push("line-height", String(metrics.lineHeight));
    const lsCss = letterSpacingCss(t.letterSpacing);
    if (lsCss) push("letter-spacing", lsCss);
    push("text-align", metrics.align);
    if (t.verticalAlign && t.verticalAlign !== "top") {
      push("display", "flex");
      push("flex-direction", "column");
      push("justify-content", t.verticalAlign === "middle" ? "center" : "flex-end");
    }
    if (t.truncation || t.truncate) {
      push("white-space", "nowrap");
      push("overflow", "hidden");
      push("text-overflow", "ellipsis");
    } else if (t.wrap === "none" || t.whiteSpace === "nowrap") {
      push("white-space", "nowrap");
    } else if (t.wrap === "break-word") {
      push("white-space", "pre-wrap");
      push("word-break", "break-word");
    } else {
      push("white-space", "pre-wrap");
    }

    const ul = t.underline;
    if (ul && !ul.hidden && ul.visible !== false) {
      const ulColor = paintColorCss(ul.paint, tokens) || (ul.paint?.color ? cssColor(ul.paint.color, ul.paint.alpha) : "currentColor");
      push("text-decoration-line", "underline");
      push("text-decoration-style", ul.style || "solid");
      push("text-decoration-color", ulColor);
      push("text-decoration-thickness", `${ul.width ?? 1}px`);
      if (ul.offset && ul.offset !== "Auto" && ul.offset !== "auto") {
        push("text-underline-offset", typeof ul.offset === "number" ? `${ul.offset}px` : ul.offset);
      }
    } else if (t.textDecoration) {
      push("text-decoration", t.textDecoration);
    }
    if (t.stroke && !t.stroke.hidden && t.stroke.visible !== false) {
      const strokeColor = paintColorCss(t.stroke.paint, tokens) || (t.stroke.paint?.color ? cssColor(t.stroke.paint.color, t.stroke.paint.alpha) : "#000000");
      push("-webkit-text-stroke", `${t.stroke.width ?? 1}px ${strokeColor}`);
    }
  } else if (node.type === "input") {
    const kind = node.input?.kind || "text";
    const t = node.text || {};
    const fontFamily = t.fontFamily || "Inter";
    const fontSize = t.fontSize ?? 14;
    const fontWeight = t.fontWeight ?? (kind === "submit" ? 600 : 400);
    const textColor = defaultInputTextColor(node, doc);
    push("box-sizing", "border-box");
    push("outline", "none");
    push("font-family", fontFamily.includes(" ") ? `"${fontFamily}", sans-serif` : `${fontFamily}, sans-serif`);
    push("font-size", `${fontSize}px`);
    push("font-weight", String(fontWeight));
    if (t.italic) push("font-style", "italic");
    if (t.lineHeight) push("line-height", String(t.lineHeight));
    const lsCss = letterSpacingCss(t.letterSpacing);
    if (lsCss) push("letter-spacing", lsCss);
    push("color", textColor);
    if (kind === "select") {
      push("position", "relative");
    }
    if (node.input?.caretColor) push("caret-color", node.input.caretColor);
    if (t.align && t.align !== "left") push("text-align", t.align);
    const hasCustomPadding = Boolean(node.layout?.padding ?? node.padding);
    if (kind === "textarea") {
      if (!hasCustomPadding) push("padding", "10px 12px");
      push("resize", "none");
    } else if (kind === "checkbox") {
      push("display", "flex");
      push("align-items", "center");
      push("gap", "8px");
      if (!hasCustomPadding) push("padding", "0 6px");
      push("user-select", "none");
      push("cursor", "pointer");
    } else if (kind === "radio") {
      push("display", "flex");
      push("flex-direction", "column");
      push("justify-content", "center");
      push("gap", "6px");
      if (!hasCustomPadding) push("padding", "6px 8px");
    } else if (kind === "switch") {
      push("display", "flex");
      push("align-items", "center");
      push("justify-content", "space-between");
      push("gap", "10px");
      if (!hasCustomPadding) push("padding", "0 8px");
      push("user-select", "none");
      push("cursor", "pointer");
    } else if (kind === "range") {
      push("display", "flex");
      push("align-items", "center");
      if (!hasCustomPadding) push("padding", "0 10px");
      push("accent-color", node.input?.accentColor || "#146EE6");
    } else if (kind === "color") {
      push("display", "flex");
      push("align-items", "center");
      push("gap", "10px");
      if (!hasCustomPadding) push("padding", "0 10px");
      push("cursor", "pointer");
    } else if (kind === "file") {
      push("display", "flex");
      push("align-items", "center");
      push("justify-content", "center");
      push("gap", "8px");
      if (!hasCustomPadding) push("padding", "0 12px");
      push("cursor", "pointer");
    } else if (kind === "submit") {
      push("display", "flex");
      push("align-items", "center");
      push("justify-content", "center");
      push("cursor", "pointer");
    } else {
      if (!hasCustomPadding) push("padding", "0 12px");
    }
  }

  // -- rawStyle + custom CSS (Other styles section) -------------------------
  const mergedExtraCss = {};
  if (node.rawStyle && typeof node.rawStyle === "object") {
    for (const [prop, val] of Object.entries(node.rawStyle)) {
      if (val != null && val !== "") {
        const kebab = prop.startsWith("--") || prop.startsWith("-")
          ? prop
          : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        mergedExtraCss[kebab] = String(val);
      }
    }
  }
  if (style.customCss && typeof style.customCss === "object") {
    for (const [prop, raw] of Object.entries(style.customCss)) {
      const kebab = prop.startsWith("--") || prop.startsWith("-")
        ? prop
        : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      const isEnabled = typeof raw === "object" && raw !== null ? raw.enabled !== false : Boolean(raw);
      const val = typeof raw === "object" && raw !== null ? raw.value : raw;
      if (!isEnabled) {
        delete mergedExtraCss[kebab];
      } else if (val != null && val !== "") {
        mergedExtraCss[kebab] = String(val);
      }
    }
  }
  const existingProps = new Set(d.map(([p]) => p));
  for (const [prop, val] of Object.entries(mergedExtraCss)) {
    if (!existingProps.has(prop)) {
      push(prop, val);
    }
  }

  return d;
}

/** Child contexts for a node's children (flex first-Fill & grid bookkeeping). */
function childContexts(node, doc) {
  const map = new Map();
  const kids = (node.childIds ?? [])
    .map((id) => doc.nodes[id])
    .filter((c) => c && !c.hidden && c.visible !== false);
  if (node.layout?.mode === "flex") {
    const mainAxis = node.layout.direction === "row" ? "w" : "h";
    const firstFill = kids.find(
      (c) => !c.position?.absolute && c.size?.[mainAxis]?.kind === "fill",
    );
    for (const c of kids) {
      map.set(c.id, {
        isRoot: false,
        parentLayout: node.layout,
        isFirstFill: c.id === firstFill?.id,
      });
    }
  } else if (node.layout?.mode === "grid") {
    for (const c of kids) {
      map.set(c.id, {
        isRoot: false,
        parentLayout: node.layout,
        isFirstFill: false,
      });
    }
  } else {
    for (const c of kids) map.set(c.id, { isRoot: false, parentLayout: null });
  }
  return map;
}

/** Unique class names per subtree walk (slug collisions get -2, -3…). */
function classNamer() {
  const used = new Map();
  return (node) => {
    const base = slugify(node.name);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };
}

// ---------------------------------------------------------------------------
// CSS
// ---------------------------------------------------------------------------

/**
 * The file's tokens as a `:root` block of CSS variables ("" when empty).
 */
export function tokensCssBlock(doc) {
  const tokens = (doc?.tokens ?? []).filter((t) => t && t.name);
  const lines = tokens.map(
    (t) => `  ${tokenVarName(t)}: ${tokenCssValue(t, tokens)};`,
  );
  // Ensure standard container tokens exist as fallback if referenced
  const standardContainers = [
    ["--container-320", "320px"],
    ["--container-480", "480px"],
    ["--container-640", "640px"],
    ["--container-768", "768px"],
    ["--container-1024", "1024px"],
    ["--container-1280", "1280px"],
    ["--container-1536", "1536px"],
  ];
  for (const [varName, defaultVal] of standardContainers) {
    if (!lines.some((l) => l.trim().startsWith(varName + ":"))) {
      lines.push(`  ${varName}: ${defaultVal};`);
    }
  }
  if (lines.length === 0) return "";
  return `:root {\n${lines.join("\n")}\n}`;
}

/**
 * nodeToCss(rootNode, doc) -> stylesheet text: the `:root` token block
 * plus one rule per node in the subtree (pre-order).
 */
function collectSubtreeIds(nodes, rootId) {
  const out = [];
  const seen = new Set();
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop();
    if (!id || seen.has(id) || !nodes?.[id]) continue;
    seen.add(id);
    out.push(id);
    const kids = nodes[id].childIds;
    if (Array.isArray(kids)) {
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  return out;
}

function resolveEffectiveCodegenDoc(root, doc) {
  if (!root || !doc?.nodes || !Array.isArray(doc?.components) || doc.components.length === 0) {
    return { root, doc };
  }
  const subIds = collectSubtreeIds(doc.nodes, root.id);
  const hasCompInstances = subIds.some((id) => doc.nodes[id]?.componentRef?.componentId);
  if (!hasCompInstances) return { root, doc };

  const nextNodes = { ...doc.nodes };
  for (const id of subIds) {
    const inst = nextNodes[id];
    if (!inst?.componentRef?.componentId) continue;
    const comp = doc.components.find((c) => c.id === inst.componentRef.componentId);
    if (!comp) continue;
    const vars = Array.isArray(comp.variations) ? comp.variations : [];
    const vr = vars.find((v) => v.id === inst.componentRef.variationId) || vars[0];
    const initRootId = vr?.states?.initial?.rootNodeId || comp.rootNodeId;
    if (!initRootId || !doc.nodes[initRootId]) continue;

    const masterToInstanceId = {};
    for (const sid of collectSubtreeIds(nextNodes, inst.id)) {
      const sn = nextNodes[sid];
      if (sn) masterToInstanceId[sn.masterNodeId || sn.id] = sn.id;
    }

    const resolveNodeFromVariation = (varNodeId, parentInstId) => {
      const sn = doc.nodes[varNodeId];
      if (!sn) return null;
      const mKey = sn.masterNodeId || sn.id;
      const localId = masterToInstanceId[mKey];
      const localNode = localId ? nextNodes[localId] : null;
      const isRoot = varNodeId === initRootId;
      const targetId = localId || varNodeId;
      const instOv = localNode?.instanceOverrides;

      const resolvedChildren = instOv?.childIds && Array.isArray(localNode?.childIds)
        ? localNode.childIds.map((lcid) => {
            const lc = nextNodes[lcid];
            if (!lc) return lcid;
            const lcMaster = lc.masterNodeId || lc.id;
            const matchingVarCid = (sn.childIds || []).find(
              (vcid) => (doc.nodes[vcid]?.masterNodeId || vcid) === lcMaster,
            );
            return matchingVarCid ? resolveNodeFromVariation(matchingVarCid, targetId) : lcid;
          }).filter(Boolean)
        : (sn.childIds || [])
            .map((cid) => resolveNodeFromVariation(cid, targetId))
            .filter(Boolean);

      const merged = {
        ...(localNode || sn),
        id: targetId,
        parentId: isRoot ? inst.parentId : parentInstId,
        masterNodeId: mKey,
        ...(isRoot ? { componentRef: inst.componentRef } : {}),
        style: sn.style,
        ...(sn.text ? { text: sn.text } : {}),
        ...(sn.layout ? { layout: sn.layout } : {}),
        ...(sn.size ? { size: sn.size } : {}),
        ...(sn.w != null ? { w: sn.w } : {}),
        ...(sn.h != null ? { h: sn.h } : {}),
        ...(sn.rawStyle ? { rawStyle: sn.rawStyle } : {}),
        ...(sn.rotation != null ? { rotation: sn.rotation } : {}),
        ...(sn.clipContent != null ? { clipContent: sn.clipContent } : {}),
        ...(sn.path ? { path: sn.path } : {}),
        ...(sn.svgMarkup ? { svgMarkup: sn.svgMarkup } : {}),
        ...(sn.svgOuterHtml ? { svgOuterHtml: sn.svgOuterHtml } : {}),
        ...(sn.viewBox ? { viewBox: sn.viewBox } : {}),
        ...(sn.image ? { image: sn.image } : {}),
        ...(sn.input ? { input: sn.input } : {}),
        ...(sn.link?.url ? { link: sn.link } : localNode?.link?.url ? { link: localNode.link } : {}),
        ...(!isRoot
          ? {
              ...(sn.position ? { position: sn.position } : {}),
              ...(sn.x != null ? { x: sn.x } : {}),
              ...(sn.y != null ? { y: sn.y } : {}),
            }
          : {
              ...(inst.position ? { position: inst.position } : {}),
              ...(inst.x != null ? { x: inst.x } : {}),
              ...(inst.y != null ? { y: inst.y } : {}),
            }),
        ...(instOv
          ? {
              ...(instOv.style ? { style: { ...(sn.style || {}), ...instOv.style } } : {}),
              ...(instOv.text ? { text: { ...(sn.text || {}), ...instOv.text } } : {}),
              ...(instOv.layout ? { layout: { ...(sn.layout || {}), ...instOv.layout } } : {}),
              ...(instOv.type ? { type: instOv.type } : {}),
              ...(instOv.svgMarkup !== undefined ? { svgMarkup: instOv.svgMarkup } : {}),
              ...(instOv.rawSvg !== undefined ? { rawSvg: instOv.rawSvg } : {}),
              ...(instOv.svgOuterHtml !== undefined ? { svgOuterHtml: instOv.svgOuterHtml } : {}),
              ...(instOv.color !== undefined ? { color: instOv.color } : {}),
              ...(instOv.fill !== undefined ? { fill: instOv.fill } : {}),
              ...(instOv.stroke !== undefined ? { stroke: instOv.stroke } : {}),
              ...(instOv.image ? { image: instOv.image } : {}),
              ...(Array.isArray(instOv.childIds) ? { childIds: instOv.childIds } : {}),
              ...(instOv.size ? { size: { ...(sn.size || {}), ...instOv.size } } : {}),
              ...(instOv.rawStyle ? { rawStyle: { ...(sn.rawStyle || {}), ...instOv.rawStyle } } : {}),
              ...(instOv.input ? { input: { ...(sn.input || {}), ...instOv.input } } : {}),
              ...(instOv.link !== undefined ? { link: instOv.link } : {}),
              ...(instOv.rotation != null ? { rotation: instOv.rotation } : {}),
              ...(instOv.clipContent != null ? { clipContent: instOv.clipContent } : {}),
            }
          : {}),
        childIds: resolvedChildren,
      };
      nextNodes[targetId] = merged;
      return targetId;
    };

    resolveNodeFromVariation(initRootId, inst.parentId);
  }

  const nextDoc = { ...doc, nodes: nextNodes };
  return { root: nextNodes[root.id] || root, doc: nextDoc };
}

function buildComponentStateContext(node, doc, rootCls) {
  if (!node?.componentRef?.componentId || !Array.isArray(doc?.components)) return null;
  const comp = doc.components.find((c) => c.id === node.componentRef.componentId);
  if (!comp) return null;
  const vars = Array.isArray(comp.variations) ? comp.variations : [];
  const vr = vars.find((v) => v.id === node.componentRef.variationId) || vars[0];
  if (!vr?.states) return null;

  const hoverSt = vr.states.hover?.enabled ? vr.states.hover : null;
  const pressedSt = vr.states.pressed?.enabled ? vr.states.pressed : null;
  if (!hoverSt && !pressedSt) return null;

  const hoverByMaster = {};
  if (hoverSt?.rootNodeId && doc.nodes?.[hoverSt.rootNodeId]) {
    for (const sid of collectSubtreeIds(doc.nodes, hoverSt.rootNodeId)) {
      const sn = doc.nodes[sid];
      if (sn) hoverByMaster[sn.masterNodeId || sn.id] = sn;
    }
  }
  const pressedByMaster = {};
  if (pressedSt?.rootNodeId && doc.nodes?.[pressedSt.rootNodeId]) {
    for (const sid of collectSubtreeIds(doc.nodes, pressedSt.rootNodeId)) {
      const sn = doc.nodes[sid];
      if (sn) pressedByMaster[sn.masterNodeId || sn.id] = sn;
    }
  }

  return {
    rootCls,
    rootNodeId: node.id,
    hoverSt,
    pressedSt,
    hoverByMaster,
    pressedByMaster,
    transition: hoverSt?.transition || pressedSt?.transition || null,
  };
}

function mergeNodeWithState(baseNode, st) {
  const nextStyle = st.style
    ? {
        ...(baseNode.style || {}),
        ...st.style,
        ...(st.style.fill && !st.style.fills ? { fills: undefined } : {}),
      }
    : baseNode.style;
  return {
    ...baseNode,
    ...(nextStyle ? { style: nextStyle } : {}),
    ...(st.text ? { text: { ...(baseNode.text || {}), ...st.text } } : {}),
    ...(st.rawStyle !== undefined ? { rawStyle: st.rawStyle } : {}),
    ...(st.rotation != null ? { rotation: st.rotation } : {}),
    ...(st.clipContent != null ? { clipContent: st.clipContent } : {}),
  };
}

function collectStateCssRules(node, doc, ctx, cls, parentCompState = null, parentCls = null, clsById = null) {
  const rules = [];
  const ownCompState = buildComponentStateContext(node, doc, cls);
  const activeCompState = ownCompState || parentCompState;
  const isCompRoot = Boolean(ownCompState);
  const masterKey = node.masterNodeId || node.id;

  const hoverSt = node.states?.hover?.enabled
    ? node.states.hover
    : isCompRoot
      ? ownCompState.hoverSt
      : null;
  const pressedSt = node.states?.pressed?.enabled
    ? node.states.pressed
    : isCompRoot
      ? ownCompState.pressedSt
      : null;

  const hoverNodeSrc = !node.states?.hover?.enabled && activeCompState
    ? (isCompRoot
        ? (activeCompState.hoverSt?.rootNodeId ? doc.nodes?.[activeCompState.hoverSt.rootNodeId] : null)
        : activeCompState.hoverByMaster?.[masterKey])
    : null;
  const pressedNodeSrc = !node.states?.pressed?.enabled && activeCompState
    ? (isCompRoot
        ? (activeCompState.pressedSt?.rootNodeId ? doc.nodes?.[activeCompState.pressedSt.rootNodeId] : null)
        : activeCompState.pressedByMaster?.[masterKey])
    : null;

  const hasHover = Boolean(hoverSt || hoverNodeSrc);
  const hasPressed = Boolean(pressedSt || pressedNodeSrc);

  if (hasHover) {
    const hoverNode = hoverNodeSrc
      ? (isCompRoot ? { ...hoverNodeSrc, size: node.size || hoverNodeSrc.size } : hoverNodeSrc)
      : mergeNodeWithState(node, hoverSt);
    const hDecls = nodeDecls(hoverNode, doc, ctx);
    if (
      node.style?.opacity != null &&
      node.style.opacity !== 1 &&
      (hoverNode.style?.opacity === 1 || hoverSt?.style?.opacity === 1) &&
      !hDecls.some(([p]) => p === "opacity")
    ) {
      hDecls.push(["opacity", "1"]);
    }
    if (hDecls.length) {
      const explicitGroupCls = hoverSt?.groupId && clsById?.get ? clsById.get(hoverSt.groupId) : null;
      const groupRootCls = explicitGroupCls || (!isCompRoot && activeCompState ? activeCompState.rootCls : parentCls);
      const isGroup = hoverSt?.trigger === "parent" && Boolean(groupRootCls);
      const sel =
        isGroup
          ? `.${groupRootCls}:hover .${cls}`
          : !node.states?.hover?.enabled && !isCompRoot && activeCompState
            ? `.${activeCompState.rootCls}:hover .${cls}`
            : `.${cls}:hover`;
      rules.push(`${sel} {\n${hDecls.map(([p, v]) => `  ${p}: ${v}${isGroup ? " !important" : ""};`).join("\n")}\n}`);
      if ((node.type === "svg" || node.type === "path") && hoverSt?.style?.color) {
        const sc = hoverSt.style.color;
        const markup = String(node.svgMarkup || node.rawSvg || node.svgOuterHtml || "");
        const hasStroke = /stroke=["'](?!none\b)[^"']+["']/i.test(markup) || (node.stroke && node.stroke !== "none");
        const hasFill = /fill=["'](?!none\b)[^"']+["']/i.test(markup) || (node.fill && node.fill !== "none") || !hasStroke;
        const svgDecls = [`  color: ${sc} !important;`];
        if (hasStroke) svgDecls.push(`  stroke: ${sc} !important;`);
        if (hasFill) svgDecls.push(`  fill: ${sc} !important;`);
        rules.push(`${sel}, ${sel} path, ${sel} circle, ${sel} rect, ${sel} line, ${sel} polyline, ${sel} polygon {\n${svgDecls.join("\n")}\n}`);
      }
    }
  }
  if (hasPressed) {
    const pressedNode = pressedNodeSrc
      ? (isCompRoot ? { ...pressedNodeSrc, size: node.size || pressedNodeSrc.size } : pressedNodeSrc)
      : mergeNodeWithState(node, pressedSt);
    const pDecls = nodeDecls(pressedNode, doc, ctx);
    if (
      node.style?.opacity != null &&
      node.style.opacity !== 1 &&
      (pressedNode.style?.opacity === 1 || pressedSt?.style?.opacity === 1) &&
      !pDecls.some(([p]) => p === "opacity")
    ) {
      pDecls.push(["opacity", "1"]);
    }
    if (pDecls.length) {
      const explicitGroupCls = pressedSt?.groupId && clsById?.get ? clsById.get(pressedSt.groupId) : null;
      const groupRootCls = explicitGroupCls || (!isCompRoot && activeCompState ? activeCompState.rootCls : parentCls);
      const isGroup = pressedSt?.trigger === "parent" && Boolean(groupRootCls);
      const sel =
        isGroup
          ? `.${groupRootCls}:active .${cls}`
          : !node.states?.pressed?.enabled && !isCompRoot && activeCompState
            ? `.${activeCompState.rootCls}:active .${cls}`
            : `.${cls}:active`;
      rules.push(`${sel} {\n${pDecls.map(([p, v]) => `  ${p}: ${v}${isGroup ? " !important" : ""};`).join("\n")}\n}`);
      if ((node.type === "svg" || node.type === "path") && pressedSt?.style?.color) {
        const sc = pressedSt.style.color;
        const markup = String(node.svgMarkup || node.rawSvg || node.svgOuterHtml || "");
        const hasStroke = /stroke=["'](?!none\b)[^"']+["']/i.test(markup) || (node.stroke && node.stroke !== "none");
        const hasFill = /fill=["'](?!none\b)[^"']+["']/i.test(markup) || (node.fill && node.fill !== "none") || !hasStroke;
        const svgDecls = [`  color: ${sc} !important;`];
        if (hasStroke) svgDecls.push(`  stroke: ${sc} !important;`);
        if (hasFill) svgDecls.push(`  fill: ${sc} !important;`);
        rules.push(`${sel}, ${sel} path, ${sel} circle, ${sel} rect, ${sel} line, ${sel} polyline, ${sel} polygon {\n${svgDecls.join("\n")}\n}`);
      }
    }
  }

  const transition =
    hoverSt?.transition ||
    pressedSt?.transition ||
    activeCompState?.transition ||
    null;

  if (node.type === "input" && node.input) {
    const inp = node.input;
    if (inp.placeholderColor) {
      rules.push(`.${cls}::placeholder {\n  color: ${inp.placeholderColor};\n  opacity: 1;\n}`);
    }
    if (inp.focusBorderColor || inp.focusRingColor) {
      const fDecls = [
        inp.focusBorderColor ? `  border-color: ${inp.focusBorderColor};` : "",
        inp.focusRingColor ? `  box-shadow: 0 0 0 3px ${inp.focusRingColor};` : "",
        "  outline: none;",
      ]
        .filter(Boolean)
        .join("\n");
      rules.push(`.${cls}:focus {\n${fDecls}\n}`);
    }
  }

  return {
    rules,
    hasInteractive: Boolean(hasHover || hasPressed),
    transition,
    compState: activeCompState,
  };
}

export function nodeToCss(root, doc) {
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const parts = [];
  const rootBlock = tokensCssBlock(doc);
  if (rootBlock) parts.push(rootBlock);
  const nameClass = classNamer();
  const walk = (node, ctx, parentCompState = null, parentCls = null) => {
    if (node.hidden || node.visible === false) return;
    const cls = nameClass(node);
    const decls = nodeDecls(node, doc, ctx);
    const { rules: stRules, hasInteractive, transition, compState } = collectStateCssRules(
      node,
      doc,
      ctx,
      cls,
      parentCompState,
      parentCls,
    );
    if (hasInteractive) {
      const tr = transition || { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 };
      decls.push(["transition", `all ${tr.duration ?? 220}ms ${tr.easing || "cubic-bezier(0.22, 1, 0.36, 1)"} ${tr.delay ?? 0}ms`]);
    }
    if (node.link?.url) {
      decls.push(["cursor", "pointer"]);
    }
    const body = decls.map(([p, v]) => `  ${p}: ${v};`).join("\n");
    // M5: say out loud that a shader layer became plain gradients.
    const note =
      node.type === "shader"
        ? "  /* shader layer approximated as gradients */\n"
        : "";
    parts.push(`.${cls} {\n${note}${body}\n}`);
    if (stRules.length) {
      parts.push(...stRules);
    }
    const ctxs = childContexts(node, doc);
    for (const id of node.childIds ?? []) {
      const child = doc.nodes[id];
      if (child && !child.hidden && child.visible !== false) {
        walk(child, ctxs.get(id), compState, cls);
      }
    }
  };
  walk(root, { isRoot: true, parentLayout: null }, null, null);
  return parts.join("\n\n");
}

// ---------------------------------------------------------------------------
// React
// ---------------------------------------------------------------------------

const CAMEL = {
  "flex-direction": "flexDirection",
  "flex-wrap": "flexWrap",
  "justify-content": "justifyContent",
  "align-items": "alignItems",
  "align-self": "alignSelf",
  "background-color": "backgroundColor",
  "background-image": "backgroundImage",
  "background-size": "backgroundSize",
  "background-position": "backgroundPosition",
  "background-repeat": "backgroundRepeat",
  "border-radius": "borderRadius",
  "border-top": "borderTop",
  "border-right": "borderRight",
  "border-bottom": "borderBottom",
  "border-left": "borderLeft",
  "box-shadow": "boxShadow",
  "box-sizing": "boxSizing",
  "backdrop-filter": "backdropFilter",
  "mix-blend-mode": "mixBlendMode",
  "font-size": "fontSize",
  "font-weight": "fontWeight",
  "line-height": "lineHeight",
  "letter-spacing": "letterSpacing",
  "text-align": "textAlign",
  "white-space": "whiteSpace",
  "border": "border",
  "outline": "outline",
  "outline-offset": "outlineOffset",
  "-webkit-text-stroke": "WebkitTextStroke",
  "text-decoration-line": "textDecorationLine",
  "text-decoration-style": "textDecorationStyle",
  "text-decoration-color": "textDecorationColor",
  "text-decoration-thickness": "textDecorationThickness",
  "text-underline-offset": "textUnderlineOffset",
};

function styleObjectLiteral(decls, indent) {
  if (decls.length === 0) return "{}";
  const numeric = new Set(["opacity", "font-weight", "line-height"]);
  const lines = decls.map(([p, v]) => {
    let key;
    if (p.startsWith("--")) {
      key = JSON.stringify(p);
    } else if (CAMEL[p]) {
      key = CAMEL[p];
    } else if (p.startsWith("-ms-")) {
      key = "ms" + p.slice(4).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    } else if (p.startsWith("-webkit-")) {
      const rest = p.slice(8).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      key = "Webkit" + (rest.charAt(0).toUpperCase() + rest.slice(1));
    } else if (p.startsWith("-moz-")) {
      const rest = p.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      key = "Moz" + (rest.charAt(0).toUpperCase() + rest.slice(1));
    } else {
      key = p.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    }
    const val =
      numeric.has(p) && /^-?[\d.]+$/.test(v) ? v : JSON.stringify(v);
    return `${indent}  ${key}: ${val},`;
  });
  return `{\n${lines.join("\n")}\n${indent}}`;
}

/**
 * Recursively renders SVG paths, polygons, and groups preserving fillRule,
 * clipRule, stroke, fill, opacity, and transforms.
 */
function extractSvgMarkupInner(svgMarkup = "", indent = "  ", isJsx = false) {
  const raw = String(svgMarkup || "").trim();
  if (!raw) return "";
  const openEnd = raw.indexOf(">");
  const closeStart = raw.lastIndexOf("</svg>");
  let inner =
    openEnd >= 0 && closeStart > openEnd
      ? raw.slice(openEnd + 1, closeStart).trim()
      : raw;
  if (isJsx) {
    inner = inner
      .replace(/\bclass=/g, "className=")
      .replace(/\bstroke-width=/g, "strokeWidth=")
      .replace(/\bstroke-linecap=/g, "strokeLinecap=")
      .replace(/\bstroke-linejoin=/g, "strokeLinejoin=")
      .replace(/\bstroke-dasharray=/g, "strokeDasharray=")
      .replace(/\bstroke-dashoffset=/g, "strokeDashoffset=")
      .replace(/\bfill-rule=/g, "fillRule=")
      .replace(/\bclip-rule=/g, "clipRule=")
      .replace(/\bclip-path=/g, "clipPath=")
      .replace(/\bstop-color=/g, "stopColor=")
      .replace(/\bstop-opacity=/g, "stopOpacity=");
  }
  return inner
    .split("\n")
    .map((l) => `${indent}${l}`)
    .join("\n");
}

function extractSvgRootAttrs(markup) {
  const m = String(markup || "").match(/<svg\b([^>]*)>/i);
  if (!m) return {};
  const attrStr = m[1];
  const getAttr = (name) => {
    const am = attrStr.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"));
    return am ? am[1] : null;
  };
  return {
    viewBox: getAttr("viewBox"),
    fill: getAttr("fill"),
    stroke: getAttr("stroke"),
    strokeWidth: getAttr("stroke-width"),
    strokeLinecap: getAttr("stroke-linecap"),
    strokeLinejoin: getAttr("stroke-linejoin"),
  };
}

function renderSvgElements(containerNode, doc, indent, isJsx = true) {
  const childNodes = (containerNode.childIds ?? [])
    .map((id) => doc.nodes?.[id])
    .filter((c) => c && !c.hidden && c.visible !== false);

  const rawMarkup = containerNode.svgMarkup || containerNode.svgOuterHtml || containerNode.rawSvg;
  if (childNodes.length === 0 && rawMarkup) {
    return extractSvgMarkupInner(rawMarkup, indent, isJsx);
  }

  const lines = [];

  for (const child of childNodes) {
    if (child.type === "group") {
      const groupInner = renderSvgElements(child, doc, `${indent}  `, isJsx);
      const transformAttr = child.transform ? ` transform="${child.transform}"` : "";
      const opacityAttr = child.style?.opacity !== undefined && child.style.opacity < 1 ? ` opacity="${child.style.opacity}"` : "";
      const fillRuleAttr = child.fillRule && child.fillRule !== "nonzero"
        ? (isJsx ? ` fillRule="${child.fillRule}"` : ` fill-rule="${child.fillRule}"`)
        : "";
      const clipRuleAttr = child.clipRule
        ? (isJsx ? ` clipRule="${child.clipRule}"` : ` clip-rule="${child.clipRule}"`)
        : "";
      if (groupInner) {
        lines.push(`${indent}<g${transformAttr}${opacityAttr}${fillRuleAttr}${clipRuleAttr}>\n${groupInner}\n${indent}</g>`);
      }
    } else {
      const fill = getPrimaryVisibleFill(child);
      const fillColor = fill ? (paintColorCss(fill, doc.tokens) || child.fill || "#18181B") : (child.fill || "none");
      const strokePaint = child.style?.stroke;
      const hasStroke = strokePaint && !strokePaint.hidden && strokePaint.visible !== false;
      const strokeColor = hasStroke
        ? (paintColorCss(strokePaint.paint || strokePaint, doc.tokens) || child.stroke || "currentColor")
        : (child.stroke || "none");
      const strokeW = hasStroke ? (strokePaint.width ?? child.strokeWidth ?? 1.3) : (child.strokeWidth ?? 0);
      const strokeWAttr = isJsx ? `strokeWidth="${strokeW}"` : `stroke-width="${strokeW}"`;
      const capAttr = isJsx ? `strokeLinecap="${child.strokeLinecap || "round"}"` : `stroke-linecap="${child.strokeLinecap || "round"}"`;
      const joinAttr = isJsx ? `strokeLinejoin="${child.strokeLinejoin || "round"}"` : `stroke-linejoin="${child.strokeLinejoin || "round"}"`;
      const fillRuleAttr = child.fillRule && child.fillRule !== "nonzero"
        ? (isJsx ? ` fillRule="${child.fillRule}"` : ` fill-rule="${child.fillRule}"`)
        : "";
      const clipRuleAttr = child.clipRule
        ? (isJsx ? ` clipRule="${child.clipRule}"` : ` clip-rule="${child.clipRule}"`)
        : "";
      const transformAttr = child.transform ? ` transform="${child.transform}"` : "";
      const opacityAttr = child.style?.opacity !== undefined && child.style.opacity < 1 ? ` opacity="${child.style.opacity}"` : "";
      const commonAttrs = `fill="${fillColor}" stroke="${strokeColor}" ${strokeWAttr} ${capAttr} ${joinAttr}${fillRuleAttr}${clipRuleAttr}${transformAttr}${opacityAttr}`;

      if (child.type === "circle") {
        lines.push(`${indent}<circle cx="${child.cx ?? 0}" cy="${child.cy ?? 0}" r="${child.r ?? 4}" ${commonAttrs} />`);
      } else if (child.type === "ellipse") {
        const rx = child.rx ?? (child.size?.w?.px ? child.size.w.px / 2 : 4);
        const ry = child.ry ?? (child.size?.h?.px ? child.size.h.px / 2 : 4);
        lines.push(`${indent}<ellipse cx="${child.cx ?? rx}" cy="${child.cy ?? ry}" rx="${rx}" ry="${ry}" ${commonAttrs} />`);
      } else if (child.type === "rect") {
        const w = child.w ?? child.size?.w?.px ?? 16;
        const h = child.h ?? child.size?.h?.px ?? 16;
        const rxAttr = child.rx != null ? ` rx="${child.rx}"` : "";
        lines.push(`${indent}<rect x="${child.x ?? 0}" y="${child.y ?? 0}" width="${w}" height="${h}"${rxAttr} ${commonAttrs} />`);
      } else if (child.type === "line") {
        lines.push(`${indent}<line x1="${child.x1 ?? 0}" y1="${child.y1 ?? 0}" x2="${child.x2 ?? 0}" y2="${child.y2 ?? 0}" ${commonAttrs} />`);
      } else if (child.type === "polyline") {
        lines.push(`${indent}<polyline points="${child.points || ""}" ${commonAttrs} />`);
      } else if (child.type === "path" || child.type === "polygon") {
        lines.push(`${indent}<path d="${child.d || ""}" ${commonAttrs} />`);
      }
    }
  }

  return lines.join("\n");
}

function renderSvgNode(node, doc, extraAttrs, indent, isJsx = false) {
  const pathElements = renderSvgElements(node, doc, `${indent}  `, isJsx);
  const w = node.size?.w?.px || node.w || 16;
  const h = node.size?.h?.px || node.h || 16;
  const rawMarkup = node.svgMarkup || node.svgOuterHtml || node.rawSvg;
  const rootAttrs = rawMarkup ? extractSvgRootAttrs(rawMarkup) : {};
  const vb = node.viewBox || rootAttrs.viewBox || `0 0 ${w} ${h}`;

  const nodeFill = getPrimaryVisibleFill(node);
  const fillColor = nodeFill
    ? (paintColorCss(nodeFill, doc?.tokens) || "currentColor")
    : (rootAttrs.fill ?? "none");
  const sp = node.style?.stroke;
  const hasStroke = Boolean(sp && !sp.hidden && sp.visible !== false);
  const strokeVal = hasStroke
    ? (paintColorCss(sp.paint || sp, doc?.tokens) || "currentColor")
    : rootAttrs.stroke;
  const swVal = hasStroke ? (sp.width ?? rootAttrs.strokeWidth ?? 1.5) : rootAttrs.strokeWidth;
  const capVal = rootAttrs.strokeLinecap || (strokeVal ? "round" : null);
  const joinVal = rootAttrs.strokeLinejoin || (strokeVal ? "round" : null);

  const svgAttrParts = [
    extraAttrs ? extraAttrs.trim() : "",
    `width="${w}"`,
    `height="${h}"`,
    `viewBox="${vb}"`,
    `fill="${fillColor}"`,
    strokeVal ? `stroke="${strokeVal}"` : "",
    swVal != null ? (isJsx ? `strokeWidth="${swVal}"` : `stroke-width="${swVal}"`) : "",
    capVal ? (isJsx ? `strokeLinecap="${capVal}"` : `stroke-linecap="${capVal}"`) : "",
    joinVal ? (isJsx ? `strokeLinejoin="${joinVal}"` : `stroke-linejoin="${joinVal}"`) : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `${indent}<svg ${svgAttrParts}>\n${pathElements}\n${indent}</svg>`;
}

function renderPathNode(node, doc, extraAttrs, indent, isJsx = false) {
  const anchors = node.path?.anchors ?? [];
  const b = anchors.length ? pathBounds(anchors) : { x: 0, y: 0, w: node.size?.w?.px || 16, h: node.size?.h?.px || 16 };
  const w = node.size?.w?.px || node.w || b.w || 16;
  const h = node.size?.h?.px || node.h || b.h || 16;
  const vb = node.viewBox || `${b.x || 0} ${b.y || 0} ${Math.max(1, b.w || w)} ${Math.max(1, b.h || h)}`;
  const d = node.d || (anchors.length ? anchorsToD(anchors, node.path?.closed !== false) : "");

  const fillPaint = node.style?.fills?.[0] || node.style?.fill || getPrimaryVisibleFill(node);
  const isClosed = node.path?.closed !== false;
  const fillColor =
    isClosed && fillPaint && !fillPaint.hidden && fillPaint.visible !== false && fillPaint.kind !== "none"
      ? (paintColorCss(fillPaint, doc?.tokens) || "#18181B")
      : "none";
  const sp = node.style?.stroke;
  const hasStroke = Boolean(sp && !sp.hidden && sp.visible !== false && (sp.width ?? 1) > 0);
  const strokeColor = hasStroke
    ? (paintColorCss(sp.paint || sp, doc?.tokens) || "#000000")
    : "none";
  const sw = hasStroke ? (sp.width ?? 1) : 0;
  const swAttr = isJsx ? `strokeWidth="${sw}"` : `stroke-width="${sw}"`;
  const capAttr = isJsx ? `strokeLinecap="${node.strokeLinecap || "round"}"` : `stroke-linecap="${node.strokeLinecap || "round"}"`;
  const joinAttr = isJsx ? `strokeLinejoin="${node.strokeLinejoin || "round"}"` : `stroke-linejoin="${node.strokeLinejoin || "round"}"`;
  const svgAttrParts = [
    extraAttrs ? extraAttrs.trim() : "",
    `width="${w}"`,
    `height="${h}"`,
    `viewBox="${vb}"`,
    `fill="none"`,
  ]
    .filter(Boolean)
    .join(" ");
  return `${indent}<svg ${svgAttrParts}>\n${indent}  <path d="${d}" fill="${fillColor}" stroke="${strokeColor}" ${swAttr} ${capAttr} ${joinAttr} />\n${indent}</svg>`;
}

/**
 * nodeToReact(rootNode, doc) -> a React component (JSX string) using
 * inline style objects.
 */
export function nodeToReact(root, doc) {
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const render = (node, ctx, depth) => {
    if (node.hidden || node.visible === false) return "";
    const indent = "  ".repeat(depth);
    const decls = nodeDecls(node, doc, ctx);
    const style = styleObjectLiteral(decls, `${indent}  `);
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && !c.hidden && c.visible !== false);
    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        return `${indent}<${tag} style={${style}} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanAndNormalizeHtml(node.text.html))} }} />`;
      }
      const content = String(node.text?.content ?? "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `${indent}<${tag} style={${style}}>${content}</${tag}>`;
    }
    if (node.type === "svg") {
      return renderSvgNode(node, doc, `style={${style}}`, indent, true);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `style={${style}}`, indent, true);
    }
    if (node.type === "video") {
      return `${indent}<div style={${style}}>${renderVideoElement(node, doc, true)}</div>`;
    }
    if (kids.length === 0) {
      return `${indent}<div style={${style}} />`;
    }
    const inner = kids
      .map((c) => render(c, ctxs.get(c.id), depth + 1))
      .filter(Boolean)
      .join("\n");
    return `${indent}<div style={${style}}>\n${inner}\n${indent}</div>`;
  };
  const body = render(root, { isRoot: true, parentLayout: null }, 2);
  return `export default function ${pascalCase(root.name)}() {\n  return (\n${body}\n  );\n}`;
}

// ---------------------------------------------------------------------------
// Tailwind
// ---------------------------------------------------------------------------

/** Arbitrary-value-safe: Tailwind arbitrary values use _ for spaces. */
function arb(v) {
  return `[${String(v).replace(/\s+/g, "_")}]`;
}

const WEIGHT_CLASS = {
  400: "font-normal",
  500: "font-medium",
  600: "font-semibold",
  700: "font-bold",
};

function tailwindClasses(node, doc, ctx) {
  const tokens = doc.tokens ?? [];
  const style = node.style ?? {};
  const cls = [];
  const parentMode = ctx?.parentLayout?.mode;
  const parentFlex = parentMode === "flex" ? ctx.parentLayout : null;
  const parentGrid = parentMode === "grid" ? ctx.parentLayout : null;
  const posType = node.position?.type || (node.position?.absolute ? "absolute" : null);
  const isFixedPos = posType === "fixed";
  const isStickyPos = posType === "sticky";
  const isOutOfFlow = posType === "absolute" || isFixedPos;
  const fmtTwOffset = (v) => {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v === "number" && Number.isFinite(v)) return `${v}px`;
    const s = String(v).trim();
    if (!s) return null;
    return /^-?\d+(\.\d+)?$/.test(s) ? `${s}px` : s;
  };
  const pushTwOffsets = () => {
    for (const side of ["top", "right", "bottom", "left"]) {
      const fv = fmtTwOffset(node.position?.[side]);
      if (fv !== null) cls.push(`${side}-${arb(fv)}`);
    }
  };
  const inFlow = Boolean((parentFlex || parentGrid) && !isOutOfFlow);

  if (ctx?.isRoot) {
    cls.push(isFixedPos ? "fixed" : isStickyPos ? "sticky" : "relative");
    if (isFixedPos || isStickyPos) pushTwOffsets();
  } else if (!inFlow) {
    const hasAnyOffset = ["top", "right", "bottom", "left"].some(
      (s) => fmtTwOffset(node.position?.[s]) !== null,
    );
    cls.push(isFixedPos ? "fixed" : isStickyPos ? "sticky" : "absolute");
    if (hasAnyOffset) {
      pushTwOffsets();
    } else {
      cls.push(`left-${arb(`${node.position?.x ?? 0}px`)}`, `top-${arb(`${node.position?.y ?? 0}px`)}`);
    }
  } else if (isStickyPos) {
    cls.push("sticky");
    pushTwOffsets();
  } else if (node.type === "frame" || (node.childIds && node.childIds.length > 0)) {
    cls.push("relative");
  }

  const sizeClass = (axis, sizing) => {
    if (!sizing) return null;
    const p = axis === "w" ? "w" : "h";
    switch (sizing.kind) {
      case "fixed":
        return `${p}-${arb(`${sizing.px}px`)}`;
      case "relative":
        return `${p}-${arb(`${sizing.pct}%`)}`;
      case "token": {
        const ref = tokenVarRef(tokens, sizing.tokenId);
        return ref ? `${p}-${arb(ref)}` : null;
      }
      case "fill":
        return `${p}-full`;
      case "fit":
      case "auto":
        return `${p}-fit`;
      default:
        return null;
    }
  };

  if (parentGrid && !node.position?.absolute) {
    if (node.size?.w?.kind === "fixed" && isFluidFixedWidth(node, node.size.w.px)) {
      cls.push("w-full");
      if (!hasExplicitMaxWidth(node)) cls.push(`max-w-${arb(`${node.size.w.px}px`)}`);
    } else {
      const w = sizeClass("w", node.size?.w);
      if (w) cls.push(w);
    }
    const h = sizeClass("h", node.size?.h);
    if (h) cls.push(h);
    if (node.gridLayout) {
      const gl = node.gridLayout;
      if (gl.gridColumn) cls.push(`[grid-column:${gl.gridColumn.replace(/\s+/g, "_")}]`);
      if (gl.gridRow) cls.push(`[grid-row:${gl.gridRow.replace(/\s+/g, "_")}]`);
      if (gl.justifySelf) cls.push(`justify-self-${gl.justifySelf}`);
      if (gl.alignSelf) cls.push(`self-${gl.alignSelf}`);
      if (typeof gl.order === "number" && gl.order !== 0) cls.push(`order-[${gl.order}]`);
    }
  } else if (inFlow) {
    const row = parentFlex.direction === "row";
    const main = node.size?.[row ? "w" : "h"];
    const cross = node.size?.[row ? "h" : "w"];
    switch (main?.kind) {
      case "fixed":
        if (node.type === "text" && !row && node.text?.fontSize && main.px < node.text.fontSize) {
          cls.push("basis-auto", "shrink-0");
        } else if (row && isFluidFixedWidth(node, main.px)) {
          cls.push(`basis-${arb(`${main.px}px`)}`, "shrink", "w-full");
          if (!hasExplicitMaxWidth(node)) cls.push(`max-w-${arb(`${main.px}px`)}`);
        } else {
          cls.push(`basis-${arb(`${main.px}px`)}`, "shrink-0");
          cls.push(row ? `w-${arb(`${main.px}px`)}` : `h-${arb(`${main.px}px`)}`);
        }
        break;
      case "relative":
        cls.push(`basis-${arb(`${main.pct}%`)}`, "shrink-0");
        break;
      case "token": {
        const ref = tokenVarRef(tokens, main.tokenId);
        if (ref) cls.push(`basis-${arb(ref)}`, "shrink-0");
        break;
      }
      case "fill":
        cls.push("flex-1", "basis-0");
        if (row) cls.push("min-w-0");
        else cls.push("min-h-0");
        break;
    }
    if (node.flexGrow != null && Number.isFinite(Number(node.flexGrow))) {
      const g = Number(node.flexGrow);
      cls.push(g === 1 ? "grow" : g === 0 ? "grow-0" : `grow-[${g}]`);
    }
    if (node.flexShrink != null && Number.isFinite(Number(node.flexShrink))) {
      const s = Number(node.flexShrink);
      cls.push(s === 1 ? "shrink" : s === 0 ? "shrink-0" : `shrink-[${s}]`);
    }
    if (cross?.kind === "fill") {
      if (row || !hasExplicitMaxWidth(node)) cls.push("self-stretch");
      cls.push(row ? "h-full" : "w-full");
    }
    else if (!row && cross?.kind === "fixed" && isFluidFixedWidth(node, cross.px)) {
      cls.push("w-full");
      if (!hasExplicitMaxWidth(node)) cls.push(`max-w-${arb(`${cross.px}px`)}`);
    } else {
      const c = sizeClass(row ? "h" : "w", cross);
      if (c) cls.push(c);
    }
  } else {
    if (isFluidRootFrame(node, ctx)) {
      cls.push("w-full");
    } else if (node.size?.w?.kind === "fixed" && isFluidFixedWidth(node, node.size.w.px)) {
      cls.push("w-full");
      if (!hasExplicitMaxWidth(node)) cls.push(`max-w-${arb(`${node.size.w.px}px`)}`);
    } else {
      const w = sizeClass("w", node.size?.w);
      if (w) cls.push(w);
    }
    const h = sizeClass("h", node.size?.h);
    if (h) cls.push(h);
  }

  if (node.zIndex != null && Number.isFinite(Number(node.zIndex))) {
    cls.push(`z-[${Math.round(Number(node.zIndex))}]`);
  }
  if (node.minWidth != null) cls.push(`min-w-${arb(typeof node.minWidth === "number" ? `${node.minWidth}px` : node.minWidth)}`);
  if (node.maxWidth != null) cls.push(`max-w-${arb(typeof node.maxWidth === "number" ? `${node.maxWidth}px` : node.maxWidth)}`);
  if (node.minHeight != null) cls.push(`min-h-${arb(typeof node.minHeight === "number" ? `${node.minHeight}px` : node.minHeight)}`);
  if (node.maxHeight != null) cls.push(`max-h-${arb(typeof node.maxHeight === "number" ? `${node.maxHeight}px` : node.maxHeight)}`);

  if (node.type === "frame" && node.layout?.mode === "flex") {
    const l = node.layout;
    cls.push("flex", l.direction === "row" ? (l.reverse ? "flex-row-reverse" : "flex-row") : l.reverse ? "flex-col-reverse" : "flex-col");
    if (l.wrap) cls.push("flex-wrap");
    const gap = numericCss(l.gap, tokens);
    if (gap) cls.push(`gap-${arb(gap)}`);
    cls.push(
      {
        start: "justify-start",
        center: "justify-center",
        end: "justify-end",
        "space-between": "justify-between",
        "space-around": "justify-around",
        "space-evenly": "justify-evenly",
      }[l.alignMain] ?? "justify-start",
      { start: "items-start", center: "items-center", end: "items-end", stretch: "items-stretch" }[l.alignCross] ?? "items-start",
    );
    cls.push("box-border");
  }

  if (node.type === "frame" && node.layout?.mode === "grid") {
    const l = node.layout;
    const gridCfg = l.grid && typeof l.grid === "object" ? l.grid : null;
    cls.push(l.display === "inline-grid" ? "inline-grid" : "grid");
    const colsStr = typeof l.columns === "string"
      ? l.columns
      : Array.isArray(gridCfg?.columns)
        ? gridCfg.columns.map((c) => (typeof c === "string" ? c : c?.raw || c?.size || "1fr")).join(" ")
        : undefined;
    if (colsStr) cls.push(`[grid-template-columns:${colsStr.replace(/\s+/g, "_")}]`);
    const rowsStr = typeof l.rows === "string"
      ? l.rows
      : Array.isArray(gridCfg?.rows)
        ? gridCfg.rows.map((r) => (typeof r === "string" ? r : r?.raw || r?.size || "auto")).join(" ")
        : undefined;
    if (rowsStr && rowsStr !== "auto") cls.push(`[grid-template-rows:${rowsStr.replace(/\s+/g, "_")}]`);
    const colGapVal = l.columnGap ?? gridCfg?.colGap ?? l.gap;
    const rowGapVal = l.rowGap ?? gridCfg?.rowGap ?? l.gap;
    if (colGapVal != null && rowGapVal != null && colGapVal === rowGapVal) {
      const g = numericCss(colGapVal, tokens);
      if (g) cls.push(`gap-${arb(g)}`);
    } else {
      if (colGapVal != null) {
        const cg = numericCss(colGapVal, tokens);
        if (cg) cls.push(`gap-x-${arb(cg)}`);
      }
      if (rowGapVal != null) {
        const rg = numericCss(rowGapVal, tokens);
        if (rg) cls.push(`gap-y-${arb(rg)}`);
      }
    }
    cls.push("box-border");
  }

  if (node.clipContent || style.overflow === "hidden") {
    cls.push("overflow-hidden");
  }

  // Padding classes
  const paddingLayout = node.layout?.padding ?? node.padding;
  if (paddingLayout) {
    const padTop = numericCss(paddingLayout?.t ?? paddingLayout?.top ?? paddingLayout?.v ?? paddingLayout?.y, tokens);
    const padBottom = numericCss(paddingLayout?.b ?? paddingLayout?.bottom ?? paddingLayout?.v ?? paddingLayout?.y, tokens);
    const padLeft = numericCss(paddingLayout?.l ?? paddingLayout?.left ?? paddingLayout?.h ?? paddingLayout?.x, tokens);
    const padRight = numericCss(paddingLayout?.r ?? paddingLayout?.right ?? paddingLayout?.h ?? paddingLayout?.x, tokens);

    if (padLeft && padLeft === padRight && padLeft !== "0px") {
      cls.push(`px-${arb(padLeft)}`);
    } else {
      if (padLeft && padLeft !== "0px") cls.push(`pl-${arb(padLeft)}`);
      if (padRight && padRight !== "0px") cls.push(`pr-${arb(padRight)}`);
    }

    if (padTop && padTop === padBottom && padTop !== "0px") {
      cls.push(`py-${arb(padTop)}`);
    } else {
      if (padTop && padTop !== "0px") cls.push(`pt-${arb(padTop)}`);
      if (padBottom && padBottom !== "0px") cls.push(`pb-${arb(padBottom)}`);
    }
  }

  // Margin classes
  const marginLayout = node.layout?.margin ?? node.margin;
  if (marginLayout) {
    const marTop = numericCss(marginLayout?.t ?? marginLayout?.top ?? marginLayout?.v ?? marginLayout?.y, tokens);
    const marBottom = numericCss(marginLayout?.b ?? marginLayout?.bottom ?? marginLayout?.v ?? marginLayout?.y, tokens);
    const marLeft = numericCss(marginLayout?.l ?? marginLayout?.left ?? marginLayout?.h ?? marginLayout?.x, tokens);
    const marRight = numericCss(marginLayout?.r ?? marginLayout?.right ?? marginLayout?.h ?? marginLayout?.x, tokens);

    if (marTop && marTop === marBottom && marLeft && marLeft === marRight && marTop === marLeft && marTop !== "0px") {
      cls.push(`m-${arb(marTop)}`);
    } else {
      if (marLeft && marLeft === marRight && marLeft && marLeft !== "0px") {
        cls.push(`mx-${arb(marLeft)}`);
      } else {
        if (marLeft && marLeft !== "0px") cls.push(`ml-${arb(marLeft)}`);
        if (marRight && marRight !== "0px") cls.push(`mr-${arb(marRight)}`);
      }
      if (marTop && marTop === marBottom && marTop && marTop !== "0px") {
        cls.push(`my-${arb(marTop)}`);
      } else {
        if (marTop && marTop !== "0px") cls.push(`mt-${arb(marTop)}`);
        if (marBottom && marBottom !== "0px") cls.push(`mb-${arb(marBottom)}`);
      }
    }
  }

  const fillInfo = getFillInfo(node, doc);
  if (node.type === "text") {
    const fill = getPrimaryVisibleFill(node);
    if (fill) {
      const c = paintColorCss(fill, tokens);
      if (c) cls.push(`text-${arb(c)}`);
    }
  } else if (node.type === "svg" || node.type === "path") {
    cls.push("shrink-0");
    const svgColor =
      paintColorCss(node.style?.stroke?.paint || node.style?.stroke, tokens) ||
      paintColorCss(getPrimaryVisibleFill(node), tokens);
    if (svgColor) cls.push(`text-${arb(svgColor)}`);
  } else if (node.type === "shader") {
    // M5: same gradient approximation as the CSS output.
    const bg = shaderBackgroundCss(node.shader);
    cls.push(`bg-${arb(bg.base)}`);
    cls.push(`[background-image:${bg.image.replace(/\s+/g, "_")}]`);
  } else {
    if (fillInfo.solidColor) {
      cls.push(`bg-${arb(fillInfo.solidColor)}`);
    }
    if (fillInfo.gradientStyle) {
      cls.push(`[background-image:${fillInfo.gradientStyle.replace(/\s+/g, "_")}]`);
    }
    if (fillInfo.imageSrc || node.type === "image") {
      cls.push(fillInfo.imageFit === "contain" ? "bg-contain" : fillInfo.imageFit === "100% 100%" ? "bg-[length:100%_100%]" : "bg-cover");
      cls.push("bg-center");
      cls.push(fillInfo.imageRepeat === "repeat" ? "bg-repeat" : "bg-no-repeat");
    }
    if (node.type === "input" && !fillInfo.solidColor && !fillInfo.gradientStyle && !fillInfo.imageSrc) {
      cls.push("bg-transparent");
    }
  }

  if (node.type === "ellipse") {
    cls.push("rounded-full");
  } else {
    const radius = radiusCss(style.radius, tokens);
    if (radius) cls.push(`rounded-${arb(radius)}`);
  }

  // Borders
  const bordersList = style.borders ?? (style.border ? [style.border] : []);
  let hasInputBorder = false;
  for (const b of bordersList) {
    if (b.hidden || b.visible === false) continue;
    const c =
      paintColorCss(b.paint, tokens) ||
      (b.paint?.color ? cssColor(b.paint.color, b.paint.alpha) : b.color ? cssColor(b.color, b.alpha) : undefined);
    const bStyle = b.style || style.borderStyle || "solid";
    const width = b.width != null ? b.width : 1;
    if (c && width > 0) {
      hasInputBorder = true;
      if (b.side === "all" || !b.side) {
        cls.push(`border-[${width}px]`);
        cls.push(`border-${bStyle}`);
        cls.push(`border-${arb(c)}`);
      } else {
        const sideMap = { top: "t", bottom: "b", left: "l", right: "r" };
        const s = sideMap[b.side] || "t";
        cls.push(`border-${s}-[${width}px]`);
        cls.push(`border-${bStyle}`);
        cls.push(`border-${s}-${arb(c)}`);
      }
    }
  }
  if (node.type === "input" && !hasInputBorder) {
    cls.push("border-0");
  }

  // Outline
  if (style.outline && !style.outline.hidden && style.outline.visible !== false) {
    const c = paintColorCss(style.outline.paint, tokens) || (style.outline.paint?.color ? cssColor(style.outline.paint.color, style.outline.paint.alpha) : undefined);
    const ost = style.outline.style || "solid";
    const width = style.outline.width != null ? style.outline.width : 1;
    if (c) {
      cls.push(`outline-[${width}px]`);
      cls.push(`outline-${ost}`);
      cls.push(`outline-${arb(c)}`);
      if (style.outline.offset) {
        cls.push(`outline-offset-[${style.outline.offset}px]`);
      }
    }
  }

  const isDrop = style.shadowType === "drop" || node.type === "text";
  if (isDrop && style.shadow?.length) {
    const drops = (style.shadow ?? []).filter((s) => !s.hidden && s.visible !== false);
    for (const sh of drops) {
      const c = paintColorCss({ kind: "solid", color: sh.color, alpha: sh.alpha ?? 1 }, tokens) || sh.color || "rgba(0,0,0,0.2)";
      const cClean = c.replace(/\s+/g, "_");
      cls.push(`drop-shadow-[${sh.x ?? 0}px_${sh.y ?? 2}px_${sh.blur ?? 3}px_${cClean}]`);
    }
    if (style.innerShadow?.length) {
      const inner = shadowCss([], style.innerShadow);
      if (inner) cls.push(`shadow-${arb(inner)}`);
    }
  } else {
    const shadow = shadowCss(style.shadow, style.innerShadow);
    if (shadow) cls.push(`shadow-${arb(shadow)}`);
  }
  if (style.opacity != null && style.opacity !== 1 && !((node.hidden || node.visible === false) && style.opacity === 0)) {
    cls.push(`opacity-${arb(style.opacity)}`);
  }
  if (style.blendMode && style.blendMode !== "normal") {
    cls.push(`mix-blend-${style.blendMode}`);
  }
  if (node.rotation) cls.push(`rotate-${arb(`${node.rotation}deg`)}`);
  const filters = filterCss(style.filters);
  if (filters) cls.push(`[filter:${filters.replace(/\s+/g, "_")}]`);
  const backdrop = filterCss(style.backdropFilters);
  if (backdrop) cls.push(`[backdrop-filter:${backdrop.replace(/\s+/g, "_")}]`);

  if (node.type === "text" && node.text) {
    const t = node.text;
    const metrics = getEffectiveTextMetrics(node);
    if (metrics.fontFamily) {
      cls.push(`font-['${metrics.fontFamily.replace(/\s+/g, "_")}',_sans-serif]`);
    }
    cls.push(`text-${arb(`${metrics.fontSize}px`)}`);
    cls.push(WEIGHT_CLASS[t.fontWeight ?? 400] ?? `font-${arb(t.fontWeight ?? 400)}`);
    if (t.italic) cls.push("italic");
    const txtTransform = t.case && t.case !== "none" ? t.case : t.textTransform;
    if (txtTransform === "uppercase") cls.push("uppercase");
    else if (txtTransform === "lowercase") cls.push("lowercase");
    else if (txtTransform === "capitalize") cls.push("capitalize");
    cls.push(`leading-${arb(metrics.lineHeight)}`);
    const lsCss = letterSpacingCss(t.letterSpacing);
    if (lsCss) cls.push(`tracking-${arb(lsCss)}`);
    cls.push(`text-${metrics.align}`);
    if (t.truncation || t.truncate) {
      cls.push("truncate");
    } else if (t.wrap === "none" || t.whiteSpace === "nowrap") {
      cls.push("whitespace-nowrap");
    } else if (t.wrap === "break-word") {
      cls.push("whitespace-pre-wrap break-words");
    } else {
      cls.push("whitespace-pre-wrap");
    }

    const ul = t.underline;
    if (ul && !ul.hidden && ul.visible !== false) {
      cls.push("underline");
      if (ul.style && ul.style !== "solid") cls.push(`decoration-${ul.style}`);
      const ulColor = paintColorCss(ul.paint, tokens) || (ul.paint?.color ? cssColor(ul.paint.color, ul.paint.alpha) : undefined);
      if (ulColor) cls.push(`decoration-${arb(ulColor)}`);
      if (ul.width) cls.push(`decoration-[${ul.width}px]`);
      if (ul.offset && ul.offset !== "Auto" && ul.offset !== "auto") {
        cls.push(`underline-offset-[${typeof ul.offset === "number" ? `${ul.offset}px` : ul.offset}]`);
      }
    } else if (t.textDecoration === "underline") {
      cls.push("underline");
    } else if (t.textDecoration === "line-through") {
      cls.push("line-through");
    }
  } else if (node.type === "input") {
    const kind = node.input?.kind || "text";
    const t = node.text || {};
    const fontFamily = t.fontFamily || "Inter";
    const fontSize = t.fontSize ?? 14;
    const fontWeight = t.fontWeight ?? (kind === "submit" ? 600 : 400);
    const textColor = defaultInputTextColor(node, doc);
    cls.push("box-border", "outline-none");
    if (kind === "select") cls.push("relative");
    cls.push(`font-['${fontFamily.replace(/\s+/g, "_")}',_sans-serif]`);
    cls.push(`text-${arb(`${fontSize}px`)}`);
    cls.push(WEIGHT_CLASS[fontWeight] ?? `font-${arb(fontWeight)}`);
    if (t.italic) cls.push("italic");
    if (t.lineHeight) cls.push(`leading-${arb(t.lineHeight)}`);
    const lsCss = letterSpacingCss(t.letterSpacing);
    if (lsCss) cls.push(`tracking-${arb(lsCss)}`);
    cls.push(`text-${arb(textColor)}`);
    if (node.input?.caretColor) cls.push(`[caret-color:${node.input.caretColor}]`);
    if (node.input?.placeholderColor) cls.push(`placeholder:text-${arb(node.input.placeholderColor)}`);
    if (node.input?.focusBorderColor) cls.push(`focus:border-${arb(node.input.focusBorderColor)}`);
    if (node.input?.focusRingColor) cls.push(`focus:shadow-[0_0_0_3px_${node.input.focusRingColor.replace(/\s+/g, "_")}]`);
    if (t.align && t.align !== "left") cls.push(`text-${t.align}`);
    const hasCustomPadding = Boolean(node.layout?.padding ?? node.padding);
    if (kind === "textarea") {
      if (!hasCustomPadding) cls.push("py-[10px]", "px-[12px]");
      cls.push("resize-none");
    } else if (kind === "checkbox") {
      cls.push("flex", "items-center", "gap-[8px]", "select-none", "cursor-pointer");
      if (!hasCustomPadding) cls.push("px-[6px]");
    } else if (kind === "radio") {
      cls.push("flex", "flex-col", "justify-center", "gap-[6px]");
      if (!hasCustomPadding) cls.push("py-[6px]", "px-[8px]");
    } else if (kind === "switch") {
      cls.push("flex", "items-center", "justify-between", "gap-[10px]", "select-none", "cursor-pointer");
      if (!hasCustomPadding) cls.push("px-[8px]");
    } else if (kind === "range") {
      cls.push("flex", "items-center", `[accent-color:${node.input?.accentColor || "#146EE6"}]`);
      if (!hasCustomPadding) cls.push("px-[10px]");
    } else if (kind === "color") {
      cls.push("flex", "items-center", "gap-[10px]", "cursor-pointer");
      if (!hasCustomPadding) cls.push("px-[10px]");
    } else if (kind === "file") {
      cls.push("flex", "items-center", "justify-center", "gap-[8px]", "cursor-pointer");
      if (!hasCustomPadding) cls.push("px-[12px]");
    } else if (kind === "submit") {
      cls.push("flex", "items-center", "justify-center", "cursor-pointer");
    } else {
      if (!hasCustomPadding) cls.push("px-[12px]");
    }
  }

  // Custom CSS + rawStyle
  if (node.rawStyle && typeof node.rawStyle === "object") {
    for (const [prop, val] of Object.entries(node.rawStyle)) {
      if (val != null && val !== "") {
        const kebab = prop.startsWith("--") || prop.startsWith("-")
          ? prop
          : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        cls.push(`[${kebab}:${String(val).replace(/\s+/g, "_")}]`);
      }
    }
  }
  if (style.customCss && typeof style.customCss === "object") {
    for (const [prop, raw] of Object.entries(style.customCss)) {
      const isEnabled = typeof raw === "object" && raw !== null ? raw.enabled !== false : Boolean(raw);
      const val = typeof raw === "object" && raw !== null ? raw.value : raw;
      if (isEnabled && val != null && val !== "") {
        cls.push(`[${prop}:${String(val).replace(/\s+/g, "_")}]`);
      }
    }
  }

  return Array.from(new Set(cls.filter(Boolean))).join(" ");
}

function renderInputElement(node, classProp, styleAttr, indent, isJsx = false) {
  const inp = node?.input && typeof node.input === "object" ? node.input : {};
  const kind = inp.kind || "text";
  const escAttr = (v) => String(v ?? "").replace(/"/g, "&quot;");
  const escHtml = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const nameAttr = inp.name ? ` name="${escAttr(inp.name)}"` : "";
  const reqAttr = inp.required ? " required" : "";
  const disAttr = inp.disabled ? " disabled" : "";
  const phAttr = inp.placeholder ? ` placeholder="${escAttr(inp.placeholder)}"` : "";
  const valAttr =
    inp.value != null && inp.value !== ""
      ? isJsx
        ? ` defaultValue="${escAttr(inp.value)}"`
        : ` value="${escAttr(inp.value)}"`
      : "";
  const checkedAttr = inp.checked
    ? isJsx
      ? " defaultChecked"
      : " checked"
    : "";

  if (kind === "textarea") {
    const rows = inp.rows ? ` rows="${Number(inp.rows)}"` : ' rows="4"';
    if (isJsx) {
      return `${indent}<textarea ${classProp}${styleAttr}${nameAttr}${phAttr}${valAttr}${rows}${reqAttr}${disAttr} />`;
    }
    return `${indent}<textarea ${classProp}${styleAttr}${nameAttr}${phAttr}${rows}${reqAttr}${disAttr}>${escHtml(inp.value ?? "")}</textarea>`;
  }

  if (kind === "select") {
    const opts = Array.isArray(inp.options) && inp.options.length > 0 ? inp.options : ["Option 1", "Option 2", "Option 3"];
    const iconMap = inp.optionIcons && typeof inp.optionIcons === "object" ? inp.optionIcons : {};
    const phOpt = inp.placeholder ? `\n${indent}    <option value="" disabled>${escHtml(inp.placeholder)}</option>` : "";
    const optsHtml = opts
      .map((o, idx) => {
        const ic = iconMap[o] || iconMap[String(idx)] || "";
        const icAttr = ic && !isJsx ? ` data-icon-svg="${escAttr(ic)}"` : "";
        return `\n${indent}    <option value="${escAttr(o)}"${icAttr}>${escHtml(o)}</option>`;
      })
      .join("");
    const defVal = isJsx && inp.value ? ` defaultValue="${escAttr(inp.value)}"` : "";
    const chevronColor = escAttr(inp.chevronColor || node.text?.color || "#71717A");
    const menuAttrs = isJsx
      ? ""
      : [
          inp.menuBg ? ` data-anchor-select-bg="${escAttr(inp.menuBg)}"` : "",
          inp.menuTextColor ? ` data-anchor-select-color="${escAttr(inp.menuTextColor)}"` : "",
          inp.menuBorderColor ? ` data-anchor-select-border="${escAttr(inp.menuBorderColor)}"` : "",
          inp.menuHoverBg ? ` data-anchor-select-hover="${escAttr(inp.menuHoverBg)}"` : "",
          inp.menuRadius != null && inp.menuRadius !== "" ? ` data-anchor-select-radius="${escAttr(String(inp.menuRadius))}"` : "",
          inp.optionIconPosition ? ` data-anchor-icon-pos="${escAttr(inp.optionIconPosition)}"` : "",
          inp.optionIconColor ? ` data-anchor-icon-color="${escAttr(inp.optionIconColor)}"` : "",
        ].join("");
    const selectStyle = isJsx
      ? ` style={{ appearance: "none", WebkitAppearance: "none", MozAppearance: "none", width: "100%", height: "100%", background: "transparent", border: "none", outline: "none", padding: "0 36px 0 12px", color: "inherit", font: "inherit", cursor: "pointer" }}`
      : ` style="appearance: none; -webkit-appearance: none; -moz-appearance: none; width: 100%; height: 100%; background: transparent; border: none; outline: none; padding: 0 36px 0 12px; color: inherit; font: inherit; cursor: pointer;"`;
    const chevronStyle = isJsx
      ? ` style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "${chevronColor}", opacity: 0.72, display: "inline-flex" }}`
      : ` style="position: absolute; right: 12px; top: 50%; transform: translateY(-50%); pointer-events: none; color: ${chevronColor}; opacity: 0.72; display: inline-flex;"`;
    const svgChevron = isJsx
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6" /></svg>`;
    return `${indent}<div ${classProp}${menuAttrs}${styleAttr}>\n${indent}  <select${nameAttr}${defVal}${reqAttr}${disAttr}${selectStyle}>${phOpt}${optsHtml}\n${indent}  </select>\n${indent}  <span aria-hidden="true"${chevronStyle}>${svgChevron}</span>\n${indent}</div>`;
  }

  if (kind === "checkbox") {
    const acc = inp.accentColor || "#146EE6";
    const chkStyle = isJsx
      ? ` style={{ width: 16, height: 16, accentColor: "${escAttr(acc)}", margin: 0 }}`
      : ` style="width: 16px; height: 16px; accent-color: ${escAttr(acc)}; margin: 0;"`;
    return `${indent}<label ${classProp}${styleAttr}>\n${indent}  <input type="checkbox"${nameAttr}${checkedAttr}${reqAttr}${disAttr}${chkStyle} />\n${indent}  <span>${escHtml(inp.label || inp.placeholder || "Accept terms")}</span>\n${indent}</label>`;
  }

  if (kind === "switch") {
    return `${indent}<label ${classProp}${styleAttr}>\n${indent}  <span>${escHtml(inp.label || "Toggle")}</span>\n${indent}  <input type="checkbox" role="switch"${nameAttr}${checkedAttr}${disAttr} />\n${indent}</label>`;
  }

  if (kind === "radio") {
    const opts = Array.isArray(inp.options) && inp.options.length > 0 ? inp.options : ["Choice A", "Choice B"];
    const groupName = escAttr(inp.name || node.id || "radio-group");
    const acc = inp.accentColor || "#146EE6";
    const radStyle = isJsx
      ? ` style={{ width: 15, height: 15, accentColor: "${escAttr(acc)}", margin: 0 }}`
      : ` style="width: 15px; height: 15px; accent-color: ${escAttr(acc)}; margin: 0;"`;
    const items = opts
      .map((o, idx) => {
        const isChk = inp.value ? inp.value === o : idx === 0;
        const chk = isChk ? (isJsx ? " defaultChecked" : " checked") : "";
        return `${indent}  <label style=${isJsx ? '{{ display: "flex", alignItems: "center", gap: "8px" }}' : '"display: flex; align-items: center; gap: 8px;"'}>\n${indent}    <input type="radio" name="${groupName}" value="${escAttr(o)}"${chk}${disAttr}${radStyle} />\n${indent}    <span>${escHtml(o)}</span>\n${indent}  </label>`;
      })
      .join("\n");
    return `${indent}<div ${classProp}${styleAttr}>\n${items}\n${indent}</div>`;
  }

  if (kind === "range") {
    const minA = inp.min != null ? ` min="${Number(inp.min)}"` : ' min="0"';
    const maxA = inp.max != null ? ` max="${Number(inp.max)}"` : ' max="100"';
    const stepA = inp.step != null ? ` step="${Number(inp.step)}"` : ' step="1"';
    return `${indent}<input type="range" ${classProp}${styleAttr}${nameAttr}${minA}${maxA}${stepA}${valAttr}${disAttr} />`;
  }

  if (kind === "submit") {
    return `${indent}<button type="submit" ${classProp}${styleAttr}${disAttr}>${escHtml(inp.label || inp.placeholder || "Submit")}</button>`;
  }

  if (kind === "file") {
    const accAttr = inp.accept ? ` accept="${escAttr(inp.accept)}"` : "";
    return `${indent}<input type="file" ${classProp}${styleAttr}${nameAttr}${accAttr}${reqAttr}${disAttr} />`;
  }

  const numBounds =
    kind === "number"
      ? `${inp.min != null ? ` min="${Number(inp.min)}"` : ""}${inp.max != null ? ` max="${Number(inp.max)}"` : ""}${inp.step != null ? ` step="${Number(inp.step)}"` : ""}`
      : "";
  return `${indent}<input type="${escAttr(kind)}" ${classProp}${styleAttr}${nameAttr}${phAttr}${valAttr}${numBounds}${reqAttr}${disAttr} />`;
}

function renderVideoElement(node, doc, isJsx) {
  const fillInfo = getFillInfo(node, doc);
  const v = node.video || {};
  const assets = doc?.assets || {};
  const rawUrl = String(
    (v.assetId ? assets[v.assetId] : null) || v.url || node.videoSrc || fillInfo.imageSrc || node.src || "",
  );
  const parsed = parseVideoSource(rawUrl, v);
  const poster = (v.posterAssetId ? assets[v.posterAssetId] : null) || v.poster || node.poster;
  const posterAttr = poster ? ` poster="${String(poster).replace(/"/g, "&quot;")}"` : "";
  const objFit = v.fit || (fillInfo.imageFit === "100% 100%" ? "fill" : fillInfo.imageFit) || "cover";
  const esc = (s) => String(s ?? "").replace(/"/g, "&quot;");
  const overlayStyle = buildImageOverlayStyle(v.overlay || node.image?.overlay, doc?.tokens || [], assets);
  const overlayHtml = overlayStyle
    ? isJsx
      ? `<div style={${JSON.stringify({ position: "absolute", inset: 0, pointerEvents: "none", ...overlayStyle })}} />`
      : `<div style="position:absolute;inset:0;pointer-events:none;${Object.entries(overlayStyle).map(([k, val]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${val}`).join(";")};"></div>`
    : "";

  if (parsed.kind === "youtube" || parsed.kind === "vimeo") {
    if (isJsx) {
      return `<iframe src="${esc(parsed.embedUrl)}" title="${esc(node.name || "Video")}" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen style={{ width: "100%", height: "100%", border: "none", display: "block" }} />${overlayHtml}`;
    }
    return `<iframe src="${esc(parsed.embedUrl)}" title="${esc(node.name || "Video")}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="width:100%;height:100%;border:none;display:block;"></iframe>${overlayHtml}`;
  }

  const vidSrc = esc(parsed.url);
  const autoPlay = v.autoplay !== false && !v.scrollPlay;
  const muted = v.muted !== false;
  const loop = v.loop !== false;
  const controls = Boolean(v.controls);
  const playsInline = v.playsInline !== false;
  const rateAttr = v.playbackRate && v.playbackRate !== 1 ? ` data-anchor-playback-rate="${Number(v.playbackRate)}"` : "";
  const scrollAttr = v.scrollPlay
    ? ` data-anchor-video-scroll="${esc(
        JSON.stringify({
          start: v.scrollStart || "top bottom",
          end: v.scrollEnd || "bottom top",
          scrub: v.scrollScrub != null ? Number(v.scrollScrub) : 1.0,
          pin: Boolean(v.scrollPin),
          smooth: v.scrollSmooth !== false,
          reverse: Boolean(v.scrollReverse),
          startPct: v.scrollStartPct != null ? Number(v.scrollStartPct) : 0,
          endPct: v.scrollEndPct != null ? Number(v.scrollEndPct) : 100,
        }),
      )}"`
    : "";
  const preloadAttr = v.scrollPlay ? ' preload="auto"' : "";

  if (isJsx) {
    return `<video src="${vidSrc}"${posterAttr}${preloadAttr}${autoPlay ? " autoPlay" : ""}${muted ? " muted" : ""}${loop ? " loop" : ""}${controls ? " controls" : ""}${playsInline ? " playsInline" : ""}${rateAttr}${scrollAttr} style={{ width: "100%", height: "100%", objectFit: "${objFit}", display: "block" }} />${overlayHtml}`;
  }
  return `<video src="${vidSrc}"${posterAttr}${preloadAttr}${autoPlay ? " autoplay" : ""}${muted ? " muted" : ""}${loop ? " loop" : ""}${controls ? " controls" : ""}${playsInline ? " playsinline" : ""}${rateAttr}${scrollAttr} style="width:100%;height:100%;object-fit:${objFit};display:block;"></video>${overlayHtml}`;
}

/**
 * nodeToTailwind(rootNode, doc) -> a JSX snippet with utility +
 * arbitrary-value classes approximating the same subtree.
 */
export function nodeToTailwind(root, doc) {
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const render = (node, ctx, depth) => {
    if (node.hidden || node.visible === false) return "";
    const indent = "  ".repeat(depth);
    const classes = tailwindClasses(node, doc, ctx);
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && !c.hidden && c.visible !== false);
    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        return `${indent}<${tag} className="${classes}" dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanAndNormalizeHtml(node.text.html))} }} />`;
      }
      const content = String(node.text?.content ?? "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `${indent}<${tag} className="${classes}">${content}</${tag}>`;
    }
    if (node.type === "svg") {
      return renderSvgNode(node, doc, `className="${classes}"`, indent, true);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `className="${classes}"`, indent, true);
    }
    if (node.type === "video") {
      return `${indent}<div className="${classes}">${renderVideoElement(node, doc, true)}</div>`;
    }

    const fillInfo = getFillInfo(node, doc);
    let styleProp = "";
    if (fillInfo.imageSrc) {
      styleProp = ` style={{ backgroundImage: "url('${fillInfo.imageSrc}')" }}`;
    }

    if (kids.length === 0) {
      return `${indent}<div className="${classes}"${styleProp} />`;
    }
    const inner = kids
      .map((c) => render(c, ctxs.get(c.id), depth + 1))
      .filter(Boolean)
      .join("\n");
    return `${indent}<div className="${classes}"${styleProp}>\n${inner}\n${indent}</div>`;
  };
  return render(root, { isRoot: true, parentLayout: null }, 0);
}

const WEB_SAFE_FONTS = new Set([
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "arial",
  "helvetica",
  "helvetica neue",
  "times new roman",
  "times",
  "georgia",
  "courier new",
  "courier",
  "verdana",
  "tahoma",
  "trebuchet ms",
  "impact",
  "comic sans ms",
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "fantasy",
  "inherit",
  "initial",
]);

const KNOWN_VARIABLE_100_900 = new Set([
  "inter",
  "outfit",
  "dm sans",
  "raleway",
  "figtree",
  "manrope",
  "syne",
  "space grotesk",
  "lexend",
  "urbanist",
  "fraunces",
  "bitter",
  "inconsolata",
]);

export function googleFontQuery(family, weightsSet) {
  if (!family || typeof family !== "string") return null;
  const clean = family.trim().replace(/^['"]+|['"]+$/g, "");
  const lower = clean.toLowerCase();
  if (WEB_SAFE_FONTS.has(lower)) return null;

  const encoded = encodeURIComponent(clean).replace(/%20/g, "+");
  if (KNOWN_VARIABLE_100_900.has(lower)) {
    return `${encoded}:wght@100..900`;
  }

  const weights = Array.from(weightsSet || [])
    .map((w) => Number(w))
    .filter((w) => !isNaN(w) && w >= 100 && w <= 900);

  if (weights.length > 0) {
    const sorted = Array.from(new Set(weights)).sort((a, b) => a - b);
    return `${encoded}:wght@${sorted.join(";")}`;
  }

  return `${encoded}:wght@400;700`;
}

/**
 * nodeToReactJsx(rootNode, doc, options) -> A full Next.js / React component (.jsx)
 * styled with Tailwind CSS, accepting className and standard DOM props.
 */
export function nodeToReactJsx(root, doc, options = {}) {
  if (!root) return "";
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const name = pascalCase(root.name || "Component");
  const useClient = options.useClient !== false;

  const fonts = new Map();
  const walkFonts = (n) => {
    if (!n) return;
    if (n.type === "text") {
      if (n.text?.fontFamily) {
        if (!fonts.has(n.text.fontFamily)) fonts.set(n.text.fontFamily, new Set());
        if (n.text.fontWeight) fonts.get(n.text.fontFamily).add(n.text.fontWeight);
      }
      if (n.text?.html) {
        const fams = extractFontFamiliesFromHtml(n.text.html);
        for (const fam of fams) {
          if (!fonts.has(fam)) fonts.set(fam, new Set());
          fonts.get(fam).add(400);
          fonts.get(fam).add(700);
        }
      }
    }
    for (const cid of n.childIds || []) walkFonts(doc?.nodes?.[cid]);
  };
  walkFonts(root);

  const fontLinks = Array.from(fonts.entries())
    .map(([f, ws]) => {
      const q = googleFontQuery(f, ws);
      return q ? `      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${q}&display=swap" />` : null;
    })
    .filter(Boolean)
    .join("\n");

  const render = (node, ctx, depth) => {
    if (node.hidden || node.visible === false) return "";
    const indent = "  ".repeat(depth);
    const classes = tailwindClasses(node, doc, ctx);
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && !c.hidden && c.visible !== false);

    const isRoot = ctx.isRoot;
    const classProp = isRoot
      ? `className={\`${classes} \${className}\`.trim()}`
      : `className="${classes}"`;
    const propsSpread = isRoot ? " {...props}" : "";

    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        const cleanHtml = cleanAndNormalizeHtml(node.text.html);
        if (isRoot && fontLinks) {
          return `${indent}<${tag} ${classProp}${propsSpread}>\n${fontLinks}\n${indent}  <div dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanHtml)} }} />\n${indent}</${tag}>`;
        }
        return `${indent}<${tag} ${classProp}${propsSpread} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanHtml)} }} />`;
      }
      const content = String(node.text?.content ?? "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      if (isRoot && fontLinks) {
        return `${indent}<${tag} ${classProp}${propsSpread}>\n${fontLinks}\n${indent}  ${content}\n${indent}</${tag}>`;
      }
      return `${indent}<${tag} ${classProp}${propsSpread}>${content}</${tag}>`;
    }

    if (node.type === "svg") {
      return renderSvgNode(node, doc, `${classProp}${propsSpread}`, indent, true);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `${classProp}${propsSpread}`, indent, true);
    }
    if (node.type === "video") {
      return `${indent}<div ${classProp}${propsSpread}>${renderVideoElement(node, doc, true)}</div>`;
    }
    if (node.type === "input") {
      return renderInputElement(node, `${classProp}${propsSpread}`, "", indent, true);
    }

    const fillInfo = getFillInfo(node, doc);
    let styleProp = "";
    if (fillInfo.layered) {
      const blendProp = fillInfo.layered.backgroundBlendMode ? `, backgroundBlendMode: "${fillInfo.layered.backgroundBlendMode}"` : "";
      styleProp = isRoot
        ? ` style={{ backgroundImage: "${fillInfo.layered.backgroundImage}", backgroundSize: "${fillInfo.layered.backgroundSize}", backgroundPosition: "${fillInfo.layered.backgroundPosition}", backgroundRepeat: "${fillInfo.layered.backgroundRepeat}"${blendProp}, ...props.style }}`
        : ` style={{ backgroundImage: "${fillInfo.layered.backgroundImage}", backgroundSize: "${fillInfo.layered.backgroundSize}", backgroundPosition: "${fillInfo.layered.backgroundPosition}", backgroundRepeat: "${fillInfo.layered.backgroundRepeat}"${blendProp} }}`;
    } else if (fillInfo.imageSrc) {
      styleProp = isRoot
        ? ` style={{ backgroundImage: "url('${fillInfo.imageSrc}')", backgroundSize: "${fillInfo.imageFit}", backgroundPosition: "center", ...props.style }}`
        : ` style={{ backgroundImage: "url('${fillInfo.imageSrc}')", backgroundSize: "${fillInfo.imageFit}", backgroundPosition: "center" }}`;
    }

    if (kids.length === 0) {
      if (isRoot && fontLinks) {
        return `${indent}<div ${classProp}${styleProp}${propsSpread}>\n${fontLinks}\n${indent}</div>`;
      }
      return `${indent}<div ${classProp}${styleProp}${propsSpread} />`;
    }

    const innerKids = kids
      .map((c) => render(c, ctxs.get(c.id), depth + 1))
      .filter(Boolean);

    const inner = [isRoot && fontLinks ? fontLinks : null, ...innerKids]
      .filter(Boolean)
      .join("\n");
    return `${indent}<div ${classProp}${styleProp}${propsSpread}>\n${inner}\n${indent}</div>`;
  };

  const body = render(root, { isRoot: true, parentLayout: null }, 2);
  const header = useClient ? `"use client";\n\n` : "";
  return `${header}import React from "react";

export default function ${name}({ className = "", ...props }) {
  return (
${body}
  );
}
`;
}

/**
 * nodeToReactTsx(rootNode, doc, options) -> A full Next.js / React component (.tsx)
 * with TypeScript interface types, styled with Tailwind CSS.
 */
export function nodeToReactTsx(root, doc, options = {}) {
  if (!root) return "";
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const name = pascalCase(root.name || "Component");
  const useClient = options.useClient !== false;

  const fonts = new Map();
  const walkFonts = (n) => {
    if (!n) return;
    if (n.type === "text") {
      if (n.text?.fontFamily) {
        if (!fonts.has(n.text.fontFamily)) fonts.set(n.text.fontFamily, new Set());
        if (n.text.fontWeight) fonts.get(n.text.fontFamily).add(n.text.fontWeight);
      }
      if (n.text?.html) {
        const fams = extractFontFamiliesFromHtml(n.text.html);
        for (const fam of fams) {
          if (!fonts.has(fam)) fonts.set(fam, new Set());
          fonts.get(fam).add(400);
          fonts.get(fam).add(700);
        }
      }
    }
    for (const cid of n.childIds || []) walkFonts(doc?.nodes?.[cid]);
  };
  walkFonts(root);

  const fontLinks = Array.from(fonts.entries())
    .map(([f, ws]) => {
      const q = googleFontQuery(f, ws);
      return q ? `      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${q}&display=swap" />` : null;
    })
    .filter(Boolean)
    .join("\n");

  const render = (node, ctx, depth) => {
    if (node.hidden || node.visible === false) return "";
    const indent = "  ".repeat(depth);
    const classes = tailwindClasses(node, doc, ctx);
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && !c.hidden && c.visible !== false);

    const isRoot = ctx.isRoot;
    const classProp = isRoot
      ? `className={\`${classes} \${className}\`.trim()}`
      : `className="${classes}"`;
    const propsSpread = isRoot ? " {...props}" : "";

    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        const cleanHtml = cleanAndNormalizeHtml(node.text.html);
        if (isRoot && fontLinks) {
          return `${indent}<${tag} ${classProp}${propsSpread}>\n${fontLinks}\n${indent}  <div dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanHtml)} }} />\n${indent}</${tag}>`;
        }
        return `${indent}<${tag} ${classProp}${propsSpread} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(cleanHtml)} }} />`;
      }
      const content = String(node.text?.content ?? "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      if (isRoot && fontLinks) {
        return `${indent}<${tag} ${classProp}${propsSpread}>\n${fontLinks}\n${indent}  ${content}\n${indent}</${tag}>`;
      }
      return `${indent}<${tag} ${classProp}${propsSpread}>${content}</${tag}>`;
    }

    if (node.type === "svg") {
      return renderSvgNode(node, doc, `${classProp}${propsSpread}`, indent, true);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `${classProp}${propsSpread}`, indent, true);
    }
    if (node.type === "video") {
      return `${indent}<div ${classProp}${propsSpread}>${renderVideoElement(node, doc, true)}</div>`;
    }
    if (node.type === "input") {
      return renderInputElement(node, `${classProp}${propsSpread}`, "", indent, true);
    }

    const fillInfo = getFillInfo(node, doc);
    let styleProp = "";
    if (fillInfo.layered) {
      const blendProp = fillInfo.layered.backgroundBlendMode ? `, backgroundBlendMode: "${fillInfo.layered.backgroundBlendMode}"` : "";
      styleProp = isRoot
        ? ` style={{ backgroundImage: "${fillInfo.layered.backgroundImage}", backgroundSize: "${fillInfo.layered.backgroundSize}", backgroundPosition: "${fillInfo.layered.backgroundPosition}", backgroundRepeat: "${fillInfo.layered.backgroundRepeat}"${blendProp}, ...props.style }}`
        : ` style={{ backgroundImage: "${fillInfo.layered.backgroundImage}", backgroundSize: "${fillInfo.layered.backgroundSize}", backgroundPosition: "${fillInfo.layered.backgroundPosition}", backgroundRepeat: "${fillInfo.layered.backgroundRepeat}"${blendProp} }}`;
    } else if (fillInfo.imageSrc) {
      styleProp = isRoot
        ? ` style={{ backgroundImage: "url('${fillInfo.imageSrc}')", backgroundSize: "${fillInfo.imageFit}", backgroundPosition: "center", ...props.style }}`
        : ` style={{ backgroundImage: "url('${fillInfo.imageSrc}')", backgroundSize: "${fillInfo.imageFit}", backgroundPosition: "center" }}`;
    }

    if (kids.length === 0) {
      if (isRoot && fontLinks) {
        return `${indent}<div ${classProp}${styleProp}${propsSpread}>\n${fontLinks}\n${indent}</div>`;
      }
      return `${indent}<div ${classProp}${styleProp}${propsSpread} />`;
    }

    const innerKids = kids
      .map((c) => render(c, ctxs.get(c.id), depth + 1))
      .filter(Boolean);

    const inner = [isRoot && fontLinks ? fontLinks : null, ...innerKids]
      .filter(Boolean)
      .join("\n");
    return `${indent}<div ${classProp}${styleProp}${propsSpread}>\n${inner}\n${indent}</div>`;
  };

  const body = render(root, { isRoot: true, parentLayout: null }, 2);
  const header = useClient ? `"use client";\n\n` : "";
  return `${header}import React from "react";

export interface ${name}Props extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  children?: React.ReactNode;
}

export default function ${name}({ className = "", children, ...props }: ${name}Props) {
  return (
${body}
  );
}
`;
}

/**
 * nodeToAstro(rootNode, doc, options) -> A modern Astro component (.astro)
 * using frontmatter Props and standard HTML/SVG attributes.
 */
export function nodeToAstro(root, doc, options = {}) {
  if (!root) return "";
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));
  const name = pascalCase(root.name || "Component");

  const render = (node, ctx, depth) => {
    if (node.hidden || node.visible === false) return "";
    const indent = "  ".repeat(depth);
    const classes = tailwindClasses(node, doc, ctx);
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && !c.hidden && c.visible !== false);

    const isRoot = ctx.isRoot;
    const classAttr = isRoot
      ? `class={\`${classes} \${className}\`.trim()}`
      : `class="${classes}"`;
    const propsSpread = isRoot ? " {...props}" : "";

    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        return `${indent}<${tag} ${classAttr}${propsSpread} set:html={${JSON.stringify(cleanAndNormalizeHtml(node.text.html))}} />`;
      }
      const content = String(node.text?.content ?? "")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `${indent}<${tag} ${classAttr}${propsSpread}>${content}</${tag}>`;
    }

    if (node.type === "svg") {
      return renderSvgNode(node, doc, `${classAttr}${propsSpread}`, indent, false);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `${classAttr}${propsSpread}`, indent, false);
    }
    if (node.type === "video") {
      return `${indent}<div ${classAttr}${propsSpread}>${renderVideoElement(node, doc, false)}</div>`;
    }

    const fillInfo = getFillInfo(node, doc);
    let styleAttr = "";
    if (fillInfo.layered) {
      const blend = fillInfo.layered.backgroundBlendMode ? ` background-blend-mode: ${fillInfo.layered.backgroundBlendMode};` : "";
      styleAttr = ` style="background-image: ${fillInfo.layered.backgroundImage}; background-size: ${fillInfo.layered.backgroundSize}; background-position: ${fillInfo.layered.backgroundPosition}; background-repeat: ${fillInfo.layered.backgroundRepeat};${blend}"`;
    } else if (fillInfo.imageSrc) {
      styleAttr = ` style="background-image: url('${fillInfo.imageSrc}'); background-size: ${fillInfo.imageFit}; background-position: center;"`;
    }

    if (kids.length === 0) {
      return `${indent}<div ${classAttr}${styleAttr}${propsSpread}></div>`;
    }

    const inner = kids
      .map((c) => render(c, ctxs.get(c.id), depth + 1))
      .filter(Boolean)
      .join("\n");
    return `${indent}<div ${classAttr}${styleAttr}${propsSpread}>\n${inner}\n${indent}</div>`;
  };

  const template = render(root, { isRoot: true, parentLayout: null }, 0);

  return `---
export interface Props {
  class?: string;
  [key: string]: any;
}

const { class: className = "", ...props } = Astro.props;
---

${template}
`;
}

/**
 * nodeToHtmlDocument(rootNode, doc) -> A complete, standalone HTML5 document
 * containing the full markup styled with Tailwind CSS utility classes and Google Fonts.
 */
export function nodeToHtmlDocument(root, doc) {
  if (!root) return "";
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));

  // Collect Google Fonts used in the subtree and document tokens
  const fonts = new Map();
  fonts.set("Inter", new Set([400, 500, 600, 700]));
  for (const t of doc?.tokens || []) {
    const tName = (t?.name || "").toLowerCase();
    const isFontFamType = t?.type === "fontFamily" || t?.type === "font-family";
    const isNonFamilyType =
      t?.type && !isFontFamType;
    const isMetricName =
      tName.includes("fontsize") ||
      tName.includes("font-size") ||
      tName.includes("fontweight") ||
      tName.includes("font-weight") ||
      tName.includes("lineheight") ||
      tName.includes("letterspacing");
    if (isFontFamType || (!isNonFamilyType && !isMetricName && tName.includes("font"))) {
      const val = t.value || "";
      if (val && typeof val === "string") {
        const primary = val.split(",")[0].trim().replace(/^['"]+|['"]+$/g, "");
        if (primary && !/^\d+(?:\.\d+)?(?:px|rem|em|%)?$/.test(primary) && !fonts.has(primary)) {
          fonts.set(primary, new Set([400, 500, 600, 700]));
        }
      }
    }
  }
  const walkFonts = (n) => {
    if (!n) return;
    if (n.type === "text") {
      if (n.text?.fontFamily) {
        if (!fonts.has(n.text.fontFamily)) fonts.set(n.text.fontFamily, new Set());
        if (n.text.fontWeight) fonts.get(n.text.fontFamily).add(n.text.fontWeight);
      }
      if (n.text?.html) {
        const fams = extractFontFamiliesFromHtml(n.text.html);
        for (const fam of fams) {
          if (!fonts.has(fam)) fonts.set(fam, new Set());
          fonts.get(fam).add(400);
          fonts.get(fam).add(700);
        }
      }
    }
    for (const cid of n.childIds || []) {
      walkFonts(doc?.nodes?.[cid]);
    }
  };
  walkFonts(root);

  const fontLinks = Array.from(fonts.entries())
    .map(([f, ws]) => {
      const q = googleFontQuery(f, ws);
      return q ? `  <link href="https://fonts.googleapis.com/css2?family=${q}&display=swap" rel="stylesheet">` : null;
    })
    .filter(Boolean)
    .join("\n");

  const cssRules = [];
  const laptopMediaRules = [];
  const phoneMediaRules = [];
  const referencedIds = collectReferencedNodeIds(root, doc);
  const clsById = new Map();
  let nodeCounter = 0;

  const render = (node, ctx, depth, parentCompState = null, parentCls = null) => {
    const isHidden = Boolean(node.hidden || node.visible === false);
    const isTargetedHidden = isHidden && referencedIds.has(node.id);
    if (isHidden && !isTargetedHidden) return "";
    nodeCounter += 1;
    const scopeCls = `anchor-n-${nodeCounter}`;
    clsById.set(node.id, scopeCls);
    const indent = "  ".repeat(depth);
    const classes = tailwindClasses(node, doc, ctx);
    const decls = nodeDecls(node, doc, ctx);
    const ruleDecls = [...decls];

    const { rules: stRules, hasInteractive, transition, compState } = collectStateCssRules(
      node,
      doc,
      ctx,
      scopeCls,
      parentCompState,
      parentCls,
      clsById,
    );
    if (hasInteractive) {
      const tr = transition || { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 };
      ruleDecls.push([
        "transition",
        `all ${tr.duration ?? 220}ms ${tr.easing || "cubic-bezier(0.22, 1, 0.36, 1)"} ${tr.delay ?? 0}ms`,
      ]);
    }
    if (node.link?.url) {
      ruleDecls.push(["cursor", "pointer"]);
    }

    // On unclipped fixed-height root frames, allow tall content to expand cleanly rather than clipping
    if (ctx.isRoot && node.type === "frame" && node.size?.h?.kind === "fixed" && node.size.h.px != null && !node.clipContent) {
      const hIdx = ruleDecls.findIndex(([p]) => p === "height");
      if (hIdx >= 0) {
        ruleDecls[hIdx] = ["min-height", ruleDecls[hIdx][1]];
      }
    }
    if (ctx.isRoot && node.type === "frame") {
      ruleDecls.push(["margin", "0 auto"]);
    }
    if (ruleDecls.length > 0) {
      // Deduplicate repeated declarations while keeping the last value (except background etc. handled upstream)
      const deduped = [];
      const seenProp = new Map();
      for (const [p, v] of ruleDecls) {
        if (seenProp.has(p)) {
          deduped[seenProp.get(p)] = [p, v];
        } else {
          seenProp.set(p, deduped.length);
          deduped.push([p, v]);
        }
      }
      cssRules.push(`    .${scopeCls} {\n${deduped.map(([p, v]) => `      ${p}: ${v};`).join("\n")}\n    }`);
    }
    if (stRules.length) {
      for (const rule of stRules) {
        cssRules.push(
          rule
            .split("\n")
            .map((line) => `    ${line}`)
            .join("\n"),
        );
      }
    }

    if (node.bpOverrides && typeof node.bpOverrides === "object") {
      const baseMap = new Map(ruleDecls);
      const laptopDiffMap = new Map();
      for (const [bpKey, targetList] of [
        ["laptop", laptopMediaRules],
        ["phone", phoneMediaRules],
      ]) {
        const ov = node.bpOverrides[bpKey];
        if (!ov || typeof ov !== "object") continue;
        const bpParent = node.parentId ? doc?.nodes?.[node.parentId] : null;
        const bpParentLayout = bpParent ? applyBreakpointOverrides(bpParent, bpKey)?.layout : null;
        const bpCtx = bpParentLayout ? { ...ctx, parentLayout: bpParentLayout } : ctx;
        const bpNode = applyBreakpointOverrides(node, bpKey);
        const bpDecls = nodeDecls(bpNode, doc, bpCtx);
        const cascadeMap = bpKey === "phone" && laptopDiffMap.size > 0
          ? new Map([...baseMap, ...laptopDiffMap])
          : baseMap;
        const bpDeclMap = new Map(bpDecls);
        const diff = [];
        for (const [p, v] of bpDecls) {
          if (cascadeMap.get(p) !== v) diff.push([p, v]);
        }
        // When phone is active, @media (max-width: 1280px) also matches in CSS.
        // Any property emitted by laptop that is absent from phone's bpDecls must
        // be explicitly reset so laptop overrides never leak into phone.
        if (bpKey === "phone" && laptopDiffMap.size > 0) {
          const resetFallback = {
            "max-width": "100%",
            "max-height": "none",
            "min-width": "0px",
            "min-height": "0px",
            width: "auto",
            height: "auto",
            flex: "0 1 auto",
            "flex-shrink": "1",
            padding: "0px",
            margin: "0px",
            gap: "0px",
            transform: "none",
            "align-self": "auto",
          };
          for (const [p] of laptopDiffMap) {
            if (!bpDeclMap.has(p) && !diff.some(([dp]) => dp === p)) {
              const baseVal = baseMap.get(p);
              if (baseVal !== undefined) diff.push([p, baseVal]);
              else if (p in resetFallback) diff.push([p, resetFallback[p]]);
            }
          }
        }
        if (ov.size?.w?.kind === "fixed" && Number.isFinite(Number(ov.size.w.px))) {
          const wPx = Number(ov.size.w.px);
          const wIdx = diff.findIndex(([p]) => p === "width");
          if (wIdx >= 0) diff[wIdx] = ["width", `${wPx}px`];
          else diff.push(["width", `${wPx}px`]);
          if (bpKey === "phone" && (node.type === "image" || node.type === "svg" || node.type === "rect")) {
            const mwIdx = diff.findIndex(([p]) => p === "max-width");
            if (mwIdx >= 0) diff[mwIdx] = ["max-width", "none"];
            else diff.push(["max-width", "none"]);
            if (!diff.some(([p]) => p === "flex-shrink")) diff.push(["flex-shrink", "0"]);
          }
        }
        if (ov.size?.h?.kind === "fixed" && Number.isFinite(Number(ov.size.h.px))) {
          const hPx = Number(ov.size.h.px);
          if (!diff.some(([p]) => p === "height")) diff.push(["height", `${hPx}px`]);
          const activeMinH = cascadeMap.get("min-height");
          const activeMinHPx = typeof activeMinH === "string" && activeMinH.endsWith("px") ? parseFloat(activeMinH) : NaN;
          if (Number.isFinite(activeMinHPx) && activeMinHPx > hPx && !diff.some(([p]) => p === "min-height")) {
            diff.push(["min-height", "0px"]);
          }
        }
        if (ov.hidden === true || ov.visible === false) {
          diff.push(["display", "none"]);
        } else if (ov.hidden === false || ov.visible === true) {
          diff.push(["display", bpNode.layout?.mode === "flex" ? "flex" : bpNode.layout?.mode === "grid" ? "grid" : "block"]);
        }
        if (bpKey === "laptop") {
          for (const [p, v] of diff) laptopDiffMap.set(p, v);
        }
        if (diff.length > 0) {
          targetList.push(`      .${scopeCls} {\n${diff.map(([p, v]) => `        ${p}: ${v} !important;`).join("\n")}\n      }`);
        }
        if (
          bpKey === "phone" &&
          node.layout?.mode === "flex" &&
          node.layout?.direction === "row" &&
          bpNode.layout?.mode === "flex" &&
          bpNode.layout?.direction === "column"
        ) {
          targetList.push(`      :where(.${scopeCls} > *) {\n        flex: 0 0 auto !important;\n        max-width: 100% !important;\n        min-height: auto !important;\n      }\n      :where(.${scopeCls} > .flex-1, .${scopeCls} > .w-full) {\n        width: 100% !important;\n      }`);
        }
      }
    }

    const fullClassAttr = classes ? `${scopeCls} ${classes}` : scopeCls;
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && ((!c.hidden && c.visible !== false) || referencedIds.has(c.id)));

    // Inline fallback for background images (tests & SVG foreignObject portability) and root dimensions
    const styles = [];
    if (ctx.isRoot) {
      if (node.size?.w?.kind === "token") {
        const tokenVal = resolveTokenValue(doc?.tokens, node.size.w.tokenId);
        if (tokenVal != null) {
          styles.push(`width: ${typeof tokenVal === "number" ? `${tokenVal}px` : tokenVal}`);
          if (node.type !== "frame") styles.push("max-width: 100%");
        }
      } else if (node.size?.w?.kind === "fixed" && node.size.w.px != null) {
        if (isFluidRootFrame(node, ctx)) {
          styles.push("width: 100%");
        } else if (isFluidFixedWidth(node, node.size.w.px)) {
          styles.push("width: 100%");
          if (!hasExplicitMaxWidth(node)) styles.push(`max-width: ${node.size.w.px}px`);
        } else {
          styles.push(`width: ${node.size.w.px}px`);
          if (node.type !== "frame") styles.push("max-width: 100%");
        }
      }
      if (node.size?.h?.kind === "fixed" && node.size.h.px != null) {
        styles.push(node.clipContent ? `height: ${node.size.h.px}px` : `min-height: ${node.size.h.px}px`);
      }
    }
    if (node.type !== "text") {
      const fillInfo = getFillInfo(node, doc);
      const ovStyle = node.type === "image" ? buildImageOverlayStyle(node.image?.overlay, doc?.tokens ?? [], doc?.assets || {}) : null;
      const maskCss = node.type === "image" ? buildImageMaskCss(node.image?.mask) : null;
      const hasOv = Boolean(ovStyle?.backgroundImage);
      const basePos = maskCss ? `${node.image.mask.posX ?? 50}% ${node.image.mask.posY ?? 50}%` : null;
      const baseScale = maskCss && Number(node.image.mask.scale ?? 100) > 100 ? `${Number(node.image.mask.scale)}% auto` : null;
      if (fillInfo.layered) {
        styles.push(
          `background-image: ${hasOv ? `${ovStyle.backgroundImage}, ` : ""}${fillInfo.layered.backgroundImage}`,
          `background-size: ${hasOv ? `${ovStyle.backgroundSize || "100% 100%"}, ` : ""}${baseScale || fillInfo.layered.backgroundSize}`,
          `background-position: ${hasOv ? `${ovStyle.backgroundPosition || "center"}, ` : ""}${basePos || fillInfo.layered.backgroundPosition}`,
          `background-repeat: ${hasOv ? `${ovStyle.backgroundRepeat || "no-repeat"}, ` : ""}${fillInfo.layered.backgroundRepeat}`,
        );
        if (fillInfo.layered.backgroundBlendMode) {
          styles.push(`background-blend-mode: ${fillInfo.layered.backgroundBlendMode}`);
        }
      } else if (fillInfo.imageSrc) {
        styles.push(
          `background-image: ${hasOv ? `${ovStyle.backgroundImage}, ` : ""}url('${fillInfo.imageSrc}')`,
          `background-size: ${hasOv ? `${ovStyle.backgroundSize || "100% 100%"}, ` : ""}${baseScale || fillInfo.imageFit}`,
          `background-position: ${hasOv ? `${ovStyle.backgroundPosition || "center"}, ` : ""}${basePos || "center"}`,
          `background-repeat: ${hasOv ? `${ovStyle.backgroundRepeat || "no-repeat"}, ` : ""}${fillInfo.imageRepeat === "repeat" ? "repeat" : "no-repeat"}`,
        );
      }
    }
    const styleAttr = styles.length > 0 ? ` style="${styles.join("; ").replace(/"/g, "&quot;")}"` : "";
    const webAttrs = buildWebsiteDataAttrs(node, referencedIds, isTargetedHidden);
    const animVars = buildWebsiteAnimStyleVars(node);
    const mergedStyleAttr = animVars
      ? styleAttr
        ? styleAttr.replace(/"$/, `; ${animVars}"`)
        : ` style="${animVars}"`
      : styleAttr;

    if (node.type === "video") {
      return `${indent}<div${webAttrs} class="${fullClassAttr}"${mergedStyleAttr}>${renderVideoElement(node, doc, false)}</div>`;
    }

    if (node.type === "input") {
      return renderInputElement(node, `${webAttrs ? webAttrs.trimStart() + " " : ""}class="${fullClassAttr}"`, mergedStyleAttr, indent, false);
    }

    if (node.type === "text") {
      const tag = getTextTag(node);
      let content;
      if (node.text?.html) {
        content = cleanAndNormalizeHtml(node.text.html);
      } else {
        content = String(node.text?.content ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
      }
      return `${indent}<${tag}${webAttrs} class="${fullClassAttr}"${mergedStyleAttr}>${content}</${tag}>`;
    }

    if (node.type === "svg") {
      return renderSvgNode(node, doc, `${webAttrs ? webAttrs.trimStart() + " " : ""}class="${fullClassAttr}"${mergedStyleAttr}`, indent, false);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `${webAttrs ? webAttrs.trimStart() + " " : ""}class="${fullClassAttr}"${mergedStyleAttr}`, indent, false);
    }

    if (kids.length === 0) {
      const tag = getSemanticFrameTag(node);
      const linkAttrs = node.link?.url
        ? ` href="${String(node.link.url).replace(/"/g, "&quot;")}"${node.link.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : ""}`
        : "";
      return `${indent}<${tag}${linkAttrs}${webAttrs} class="${fullClassAttr}"${mergedStyleAttr}></${tag}>`;
    }

    const inner = kids
      .map((c) => render(c, ctxs.get(c.id) || { isRoot: false, parentLayout: node.layout || null }, depth + 1, compState, scopeCls))
      .filter(Boolean)
      .join("\n");
    const tag = getSemanticFrameTag(node);
    const linkAttrs = node.link?.url
      ? ` href="${String(node.link.url).replace(/"/g, "&quot;")}"${node.link.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : ""}`
      : "";
    return `${indent}<${tag}${linkAttrs}${webAttrs} class="${fullClassAttr}"${mergedStyleAttr}>\n${inner}\n${indent}</${tag}>`;
  };

  const bodyContent = render(root, { isRoot: true, parentLayout: null }, 2, null, null);
  const needsWebRuntime = docNeedsWebsiteRuntime(root, doc);
  const title = (root.name || "Frame")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const tokensBlock = tokensCssBlock(doc);
  const pageBg = doc?.pages?.[0]?.background || (root.type === "frame" ? "#ffffff" : "#f8fafc");
  const isFullPageFrame = root.type === "frame";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  <!-- Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fontLinks}
  <style>
    *, ::before, ::after {
      box-sizing: border-box;
    }
    h1, h2, h3, h4, h5, h6, p {
      margin: 0;
      font-weight: inherit;
      font-size: inherit;
    }
${tokensBlock ? `    ${tokensBlock.split("\n").join("\n    ")}\n` : ""}
    body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      overflow-x: clip;
      background-color: ${pageBg};
      font-family: var(--font-sans, 'Inter', system-ui, -apple-system, sans-serif);
      -webkit-font-smoothing: antialiased;
    }
${cssRules.join("\n")}
${laptopMediaRules.length ? `    @media (max-width: 1280px) {\n${laptopMediaRules.join("\n")}\n    }\n` : ""}${phoneMediaRules.length ? `    @media (max-width: 768px) {\n${phoneMediaRules.join("\n")}\n    }\n` : ""}${needsWebRuntime ? `    ${buildSharedWebsiteCss()}\n` : ""}  </style>
</head>
<body class="${isFullPageFrame ? "min-h-screen m-0 p-0 overflow-x-auto" : "min-h-screen bg-slate-100 flex flex-col items-center justify-start p-8"}">
${bodyContent}
${(bodyContent.includes("data-anchor-gsap") || bodyContent.includes("data-anchor-video-scroll")) ? `<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>\n` : ""}${needsWebRuntime ? `<script>\n${buildSharedWebsiteScript()}\n</script>\n` : ""}${(() => { const js = collectCustomJs(root, doc); return js.length ? `<script>\n(function(){\n${js.join("\n\n")}\n})();\n</script>\n` : ""; })()}</body>
</html>
`;
}

/**
 * nodeToTailwindHtml(root, doc) -> Standalone HTML5 document powered by Tailwind CSS v4 CDN,
 * including Google Fonts links, CSS token variables, and valid HTML attributes (class="", style="").
 */
export function nodeToTailwindHtml(root, doc) {
  if (!root) return "";
  ({ root, doc } = resolveEffectiveCodegenDoc(root, doc));

  const fonts = new Map();
  fonts.set("Inter", new Set([400, 500, 600, 700]));
  const walkFonts = (n) => {
    if (!n) return;
    if (n.type === "text" || n.type === "input") {
      if (n.text?.fontFamily) {
        if (!fonts.has(n.text.fontFamily)) fonts.set(n.text.fontFamily, new Set());
        if (n.text.fontWeight) fonts.get(n.text.fontFamily).add(n.text.fontWeight);
      }
      if (n.text?.html) {
        for (const fam of extractFontFamiliesFromHtml(n.text.html)) {
          if (!fonts.has(fam)) fonts.set(fam, new Set());
          fonts.get(fam).add(400);
          fonts.get(fam).add(700);
        }
      }
    }
    for (const cid of n.childIds || []) walkFonts(doc?.nodes?.[cid]);
  };
  walkFonts(root);

  const fontLinks = Array.from(fonts.entries())
    .map(([f, ws]) => {
      const q = googleFontQuery(f, ws);
      return q ? `  <link href="https://fonts.googleapis.com/css2?family=${q}&display=swap" rel="stylesheet">` : null;
    })
    .filter(Boolean)
    .join("\n");

  const tokensBlock = tokensCssBlock(doc);

  const stateStyleRules = [];
  const referencedIdsTw = collectReferencedNodeIds(root, doc);
  const clsByIdTw = new Map();
  const renderHtml = (node, ctx, depth, parentCompState = null, parentCls = null) => {
    const isHidden = Boolean(node.hidden || node.visible === false);
    const isTargetedHidden = isHidden && referencedIdsTw.has(node.id);
    if (isHidden && !isTargetedHidden) return "";
    const indent = "  ".repeat(depth);
    const baseClasses = tailwindClasses(node, doc, ctx);
    const nodeCls = `anchor-${slugify(node.id || "node")}`;
    clsByIdTw.set(node.id, nodeCls);
    const { rules: stRules, hasInteractive, transition, compState } = collectStateCssRules(
      node,
      doc,
      ctx,
      nodeCls,
      parentCompState,
      parentCls,
      clsByIdTw,
    );
    const hasCustomRaw = node.rawStyle && typeof node.rawStyle === "object" && Object.keys(node.rawStyle).length > 0;
    const hasGroupHoverChild = (node.childIds ?? []).some((cid) => {
      const ch = doc.nodes?.[cid];
      return (
        (ch?.states?.hover?.enabled && ch.states.hover.trigger === "parent") ||
        (ch?.states?.pressed?.enabled && ch.states.pressed.trigger === "parent")
      );
    });
    const needsScopeClass = Boolean(stRules.length || hasInteractive || compState || hasGroupHoverChild);
    const stateCls = needsScopeClass ? nodeCls : "";
    if (hasInteractive || stRules.length) {
      const tr = transition || { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 };
      const baseScopeDecls = [
        `transition: all ${tr.duration ?? 220}ms ${tr.easing || "cubic-bezier(0.22, 1, 0.36, 1)"} ${tr.delay ?? 0}ms;`,
      ];
      if (hasCustomRaw) {
        for (const [rp, rv] of Object.entries(node.rawStyle)) {
          const val = typeof rv === "object" && rv !== null ? rv.value : rv;
          const enabled = typeof rv === "object" && rv !== null ? rv.enabled !== false : true;
          if (enabled && val != null && val !== "") {
            const kebab = rp.startsWith("--") || rp.startsWith("-") ? rp : rp.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
            baseScopeDecls.push(`${kebab}: ${val};`);
          }
        }
      }
      stateStyleRules.push(`.${nodeCls} {\n  ${baseScopeDecls.join("\n  ")}\n}`);
    }
    if (stRules.length) stateStyleRules.push(...stRules);
    const classes = stateCls ? `${baseClasses} ${stateCls}`.trim() : baseClasses;
    const ctxs = childContexts(node, doc);
    const kids = (node.childIds ?? [])
      .map((id) => doc.nodes[id])
      .filter((c) => c && ((!c.hidden && c.visible !== false) || referencedIdsTw.has(c.id)));

    const extraCss = [];
    if (node.link?.url) extraCss.push("cursor: pointer");
    if (!hasInteractive && !stRules.length && hasCustomRaw) {
      for (const [rp, rv] of Object.entries(node.rawStyle)) {
        const val = typeof rv === "object" && rv !== null ? rv.value : rv;
        const enabled = typeof rv === "object" && rv !== null ? rv.enabled !== false : true;
        if (enabled && val != null && val !== "") {
          const kebab = rp.startsWith("--") || rp.startsWith("-") ? rp : rp.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
          extraCss.push(`${kebab}: ${val}`);
        }
      }
    }

    const fillInfo = getFillInfo(node, doc);
    if (fillInfo.layered) {
      extraCss.push(`background-image: ${fillInfo.layered.backgroundImage}`);
      extraCss.push(`background-size: ${fillInfo.layered.backgroundSize}`);
      extraCss.push(`background-position: ${fillInfo.layered.backgroundPosition}`);
      extraCss.push(`background-repeat: ${fillInfo.layered.backgroundRepeat}`);
    } else if (fillInfo.imageSrc) {
      extraCss.push(`background-image: url('${fillInfo.imageSrc}')`);
      extraCss.push(`background-size: ${fillInfo.imageFit}`);
      extraCss.push("background-position: center");
    }

    const styleAttr = extraCss.length ? ` style="${extraCss.join("; ").replace(/"/g, "&quot;")}"` : "";

    if (node.type === "text") {
      const tag = getTextTag(node);
      if (node.text?.html) {
        return `${indent}<${tag} class="${classes}"${styleAttr}>${cleanAndNormalizeHtml(node.text.html)}</${tag}>`;
      }
      const content = String(node.text?.content ?? "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      return `${indent}<${tag} class="${classes}"${styleAttr}>${content}</${tag}>`;
    }

    if (node.type === "input") {
      return renderInputElement(node, `class="${classes}"`, styleAttr, indent, false);
    }

    if (node.type === "svg") {
      return renderSvgNode(node, doc, `class="${classes}"${styleAttr}`, indent, false);
    }
    if (node.type === "path") {
      return renderPathNode(node, doc, `class="${classes}"${styleAttr}`, indent, false);
    }

    if (node.type === "video") {
      return `${indent}<div class="${classes}"${styleAttr}>${renderVideoElement(node, doc, false)}</div>`;
    }

    const inner = kids.map((c) => renderHtml(c, ctxs.get(c.id) || { isRoot: false, parentLayout: node.layout || null }, depth + 1, compState, nodeCls)).filter(Boolean).join("\n");
    const tag = getSemanticFrameTag(node);
    const linkAttrs = node.link?.url
      ? ` href="${String(node.link.url).replace(/"/g, "&quot;")}"${node.link.target === "_blank" ? ' target="_blank" rel="noopener noreferrer"' : ""}`
      : "";
    const webAttrs = buildWebsiteDataAttrs(node, referencedIdsTw, isTargetedHidden);
    const animVars = buildWebsiteAnimStyleVars(node);
    const mergedStyleAttr = animVars
      ? styleAttr
        ? styleAttr.replace(/"$/, `; ${animVars}"`)
        : ` style="${animVars}"`
      : styleAttr;

    if (!inner) {
      return `${indent}<${tag}${linkAttrs}${webAttrs} class="${classes}"${mergedStyleAttr}></${tag}>`;
    }
    return `${indent}<${tag}${linkAttrs}${webAttrs} class="${classes}"${mergedStyleAttr}>\n${inner}\n${indent}</${tag}>`;
  };

  const title = (root.name || "Anchor Component").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const bodyHtml = renderHtml(root, { isRoot: true, parentLayout: null }, 1, null, null);
  const needsWebRuntime = docNeedsWebsiteRuntime(root, doc);
  const rootW = root.size?.w?.px || root.w || 0;
  const isFullPage = rootW >= 1000;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <!-- Tailwind CSS v4 Browser CDN -->
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
  <!-- Google Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
${fontLinks}
${tokensBlock || stateStyleRules.length || needsWebRuntime ? `  <style type="text/tailwindcss">\n${tokensBlock ? `    ${tokensBlock.split("\n").join("\n    ")}\n` : ""}${stateStyleRules.length ? `    ${stateStyleRules.join("\n").split("\n").join("\n    ")}\n` : ""}${needsWebRuntime ? `    ${buildSharedWebsiteCss()}\n` : ""}  </style>` : ""}
</head>
<body class="${isFullPage ? "min-h-screen m-0 p-0 overflow-x-auto" : "min-h-screen bg-neutral-100 flex items-center justify-center p-8"}">
${bodyHtml}
${(bodyHtml.includes("data-anchor-gsap") || bodyHtml.includes("data-anchor-video-scroll")) ? `<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/ScrollTrigger.min.js"></script>\n` : ""}${needsWebRuntime ? `<script>\n${buildSharedWebsiteScript()}\n</script>\n` : ""}${(() => { const js = collectCustomJs(root, doc); return js.length ? `<script>\n(function(){\n${js.join("\n\n")}\n})();\n</script>\n` : ""; })()}</body>
</html>
`;
}

