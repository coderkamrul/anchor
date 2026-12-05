// lib/snapshot-import.js — Snapshot / HTML paste importer (pure core).
//
// Converts clipboard HTML — most importantly the `<x-paper-html>` payload
// produced by website-snapshot tools (full computed styles inlined on
// every element, no classes/ids/scripts) — into canvas-tool nodes.
//
// Behaviour follows the verified pipeline description in
// ~/workspace/paper-design-spec/SNAPSHOT-PASTE-FULL-SOURCE-CHECK-2026-11-08.md
// and the mapping plan in IMPORTER-PLAN-2026-11-07.md, re-implemented
// from scratch against THIS app's node model (lib/model.js):
//
//   classifier → string pre-pass → DOM parse → document fix-ups →
//   tree walk (Frame / Text / Rectangle / image / svg / placeholders) →
//   style conversion → positioning pass → post-passes (flex gap
//   recovery, z-index → sibling order).
//
// The module is DOM-free by design: HTML is first reduced to a plain
// element tree ({ tag, attrs, children } / { text }), so every
// conversion decision is unit-testable in Node (scripts/
// snapshot-import-test.mjs). In the browser the plain tree comes from
// DOMParser; in Node a small built-in fallback parser produces the
// identical shape. Image fetching is NOT done here — conversion
// returns image jobs and `resolveImportedImages` applies an injected
// resolver, which keeps the failure-grouping logic testable too.
//
// Known model adaptations (see README "Snapshot / HTML paste import"):
//   - This app's nodes carry absolute x/y, so in-flow block/grid
//     children get positions from a small layout pass (the reference
//     renderer's CSS model doesn't need one). Flex children are laid
//     out by the real flex engine (lib/flex.js) as usual.
//   - Text nodes carry ONE style in this model, so an all-text subtree
//     collapses to a single text node in the subtree root's style;
//     per-run styling is lost (the text itself is not).
import { createNode, createPaint, defaultFlex } from "./model.js";
import { parseOklch, oklchToHex, hslToRgb, rgbToHex } from "./color.js";
import { estimateMeasureText } from "./flex.js";
import { extractFontFamiliesFromHtml, ensureFonts, DEFAULT_POPULAR_FONTS } from "./google-fonts.js";

// ---------------------------------------------------------------------------
// Clipboard classification (shared by paste + drop; order matters)
// ---------------------------------------------------------------------------

export function looksLikeSvg(text) {
  if (typeof text !== "string") return false;
  const t = text.trim();
  if (/^<svg[\s>]/.test(t)) return true;
  // An XML prolog followed by an <svg root.
  return /^<\?xml[\s\S]*?<svg[\s>]/.test(t);
}

export function looksLikeHtml(text) {
  if (typeof text !== "string") return false;
  return /^\s*<(?:!doctype\s+html|html|body|x-paper-html|x-snap|style|div|span|p|a|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|section|article|header|footer|main|nav|aside|h[1-6]|img|picture|svg|video|canvas|iframe|button|form|input|label|select|textarea|fieldset|legend|figure|figcaption|blockquote|pre|code|details|summary|dialog|hr)[\s/>]/i.test(text);
}

/** Inner markup of the first <x-paper-html>…</x-paper-html>, or null. */
export function extractPaperHtml(html) {
  if (typeof html !== "string") return null;
  const match = /<x-paper-html\b[^>]*>([\s\S]*?)(?:<\/x-paper-html>|$)/i.exec(html);
  if (match) return match[1].trim();
  const fragMatch = /<!--StartFragment-->([\s\S]*?)(?:<!--EndFragment-->|$)/i.exec(html);
  if (fragMatch) {
    const inner = fragMatch[1].trim();
    const paperMatch = /<x-paper-html\b[^>]*>([\s\S]*?)(?:<\/x-paper-html>|$)/i.exec(inner);
    if (paperMatch) return paperMatch[1].trim();
    return inner;
  }
  return null;
}

/**
 * Classify clipboard content { html, text, files } into a route.
 * files: array of { type } (File/Blob-like). Order (per the verified
 * source check): SVG-looking plain text → image files → x-paper-html →
 * HTML-looking plain text → any other HTML (body content) → plain text.
 */
export function classifyClipboard({ html = "", text = "", files = [] } = {}) {
  if (looksLikeSvg(text)) return { kind: "svg", text };
  const imageFiles = (files || []).filter(
    (f) => f && typeof f.type === "string" && f.type.startsWith("image/"),
  );
  if (imageFiles.length) return { kind: "files", files: imageFiles };
  const paper = extractPaperHtml(html);
  if (paper !== null) return { kind: "html", html: paper, source: "snapshot" };
  if (looksLikeHtml(text)) return { kind: "html", html: text, source: "text" };
  if (typeof html === "string" && html.trim()) return { kind: "html", html, source: "html" };
  if (typeof text === "string" && text.trim()) return { kind: "text", text };
  return { kind: "none" };
}

// "Pasting" spinner thresholds (verified behaviour): ≥100k HTML chars
// or ≥500 converted nodes.
export const BIG_PASTE_HTML_CHARS = 100000;
export const BIG_PASTE_NODES = 500;
export function isBigPaste({ htmlLength = 0, nodeCount = 0 } = {}) {
  return htmlLength >= BIG_PASTE_HTML_CHARS || nodeCount >= BIG_PASTE_NODES;
}

// ---------------------------------------------------------------------------
// Inline style parsing — a declaration tokenizer that respects quotes
// and parentheses (values contain rgb(...), url("..."), font stacks).
// ---------------------------------------------------------------------------

export function splitTopLevel(str, sep = ",") {
  const out = [];
  let depth = 0;
  let quote = null;
  let cur = "";
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      cur += ch;
      if (ch === quote && str[i - 1] !== "\\") quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "(") {
      depth += 1;
      cur += ch;
    } else if (ch === ")") {
      depth = Math.max(0, depth - 1);
      cur += ch;
    } else if (ch === sep && depth === 0) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseStyleAttribute(styleStr) {
  const out = {};
  if (!styleStr || typeof styleStr !== "string") return out;
  for (const decl of splitTopLevel(styleStr, ";")) {
    // Split on the first ':' at paren depth 0 outside quotes.
    let depth = 0;
    let quote = null;
    let idx = -1;
    for (let i = 0; i < decl.length; i += 1) {
      const ch = decl[i];
      if (quote) {
        if (ch === quote && decl[i - 1] !== "\\") quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(") depth += 1;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === ":" && depth === 0) {
        idx = i;
        break;
      }
    }
    if (idx <= 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim().replace(/\s*!important\s*$/i, "");
    if (prop) out[prop] = value;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------

/**
 * Parse any CSS unit into px: px, rem, em, pt, vw, vh, and var(--name, fallback).
 * Returns number or null.
 */
export function parseUnitPx(value, base = 16) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let v = value.trim();
  if (!v) return null;

  // Resolve CSS var(--name, fallback)
  if (v.startsWith("var(") && v.endsWith(")")) {
    const inner = v.slice(4, -1).trim();
    const commaIdx = inner.indexOf(",");
    if (commaIdx >= 0) {
      v = inner.slice(commaIdx + 1).trim();
    }
  }

  const m = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(px|rem|em|pt|vw|vh|%)?$/i.exec(v);
  if (!m) return null;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num)) return null;
  const unit = (m[2] || "").toLowerCase();

  switch (unit) {
    case "rem":
    case "em":
      return Math.round(num * base * 100) / 100;
    case "pt":
      return Math.round(num * 1.333333 * 100) / 100;
    case "vw":
      return Math.round(num * 14.4 * 100) / 100; // 1440px desktop base
    case "vh":
      return Math.round(num * 9.0 * 100) / 100;  // 900px desktop base
    case "%":
      return null; // Percentages handled by percent()
    case "px":
    case "":
    default:
      return num;
  }
}

/** '123px' / '2rem' / '14pt' / '50vw' / '-4.5px' / '12' → number; anything else → null. */
export function px(value) {
  return parseUnitPx(value);
}

/** '50%' → 50; anything else → null. */
export function percent(value) {
  if (typeof value !== "string") return null;
  const m = /^(-?\d+(?:\.\d+)?)%$/.exec(value.trim());
  return m ? parseFloat(m[1]) : null;
}

const NAMED_COLORS = {
  black: "#000000", white: "#FFFFFF", red: "#FF0000", green: "#008000",
  blue: "#0000FF", yellow: "#FFFF00", gray: "#808080", grey: "#808080",
  silver: "#C0C0C0", maroon: "#800000", purple: "#800080", fuchsia: "#FF00FF",
  lime: "#00FF00", olive: "#808000", navy: "#000080", teal: "#008080",
  aqua: "#00FFFF", orange: "#FFA500",
};

/**
 * Parse a CSS colour into { hex: '#RRGGBB', opacity: 0..100 } or null.
 * Handles #hex, rgb()/rgba() (comma and space forms), oklch()/oklab(),
 * a small named set, and 'transparent'.
 */
export function parseColor(value) {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (!v) return null;
  if (v === "transparent") return { hex: "#000000", opacity: 0 };
  if (NAMED_COLORS[v]) return { hex: NAMED_COLORS[v], opacity: 100 };
  let m = /^#([0-9a-f]{3,8})$/.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    if (h.length === 6) return { hex: `#${h.toUpperCase()}`, opacity: 100 };
    if (h.length === 8) {
      const a = parseInt(h.slice(6, 8), 16) / 255;
      return { hex: `#${h.slice(0, 6).toUpperCase()}`, opacity: Math.round(a * 100) };
    }
    return null;
  }
  m = /^rgba?\(([^)]*)\)$/.exec(v);
  if (m) {
    const parts = m[1].replace(/\//g, " ").split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const chan = (s) => {
      if (s.endsWith("%")) return Math.round((parseFloat(s) / 100) * 255);
      return Math.round(parseFloat(s));
    };
    const [r, g, b] = parts.slice(0, 3).map(chan);
    if ([r, g, b].some((n) => !Number.isFinite(n))) return null;
    let opacity = 100;
    if (parts.length > 3) {
      const a = parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
      if (Number.isFinite(a)) opacity = Math.round(Math.min(1, Math.max(0, a)) * 100);
    }
    const hex = `#${[r, g, b].map((n) => Math.min(255, Math.max(0, n)).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
    return { hex, opacity };
  }
  m = /^hsla?\(([^)]*)\)$/.exec(v);
  if (m) {
    const parts = m[1].replace(/\//g, " ").split(/[\s,]+/).filter(Boolean);
    if (parts.length < 3) return null;
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]) / 100;
    const l = parseFloat(parts[2]) / 100;
    if (![h, s, l].every(Number.isFinite)) return null;
    let opacity = 100;
    if (parts.length > 3) {
      const a = parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
      if (Number.isFinite(a)) opacity = Math.round(Math.min(1, Math.max(0, a)) * 100);
    }
    return { hex: rgbToHex(hslToRgb({ h, s: Math.min(1, Math.max(0, s)), l: Math.min(1, Math.max(0, l)) })), opacity };
  }
  if (v.startsWith("oklch(")) {
    const parsed = parseOklch(v);
    if (!parsed) return null;
    let opacity = 100;
    const slashIdx = v.lastIndexOf("/");
    if (slashIdx >= 0) {
      const aRaw = v.slice(slashIdx + 1, -1).trim();
      const a = aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw);
      if (Number.isFinite(a)) opacity = Math.round(Math.min(1, Math.max(0, a)) * 100);
    }
    return { hex: oklchToHex(parsed), opacity };
  }
  if (v.startsWith("oklab(")) {
    // oklab(L a b[/ alpha]) → oklch via polar conversion.
    const inner = v.slice(6, -1).replace(/\//g, " ").split(/\s+/).filter(Boolean);
    if (inner.length < 3) return null;
    const L = parseFloat(inner[0]);
    const a = parseFloat(inner[1]);
    const b = parseFloat(inner[2]);
    if (![L, a, b].every(Number.isFinite)) return null;
    const c = Math.hypot(a, b);
    let h = (Math.atan2(b, a) * 180) / Math.PI;
    if (h < 0) h += 360;
    let opacity = 100;
    if (inner.length > 3) {
      const al = inner[3].endsWith("%") ? parseFloat(inner[3]) / 100 : parseFloat(inner[3]);
      if (Number.isFinite(al)) opacity = Math.round(Math.min(1, Math.max(0, al)) * 100);
    }
    return { hex: oklchToHex({ l: L, c, h }), opacity };
  }
  if (v.startsWith("color(")) {
    // CSS Color 4: color(srgb r g b [/ alpha]) / color(srgb-linear ...) / color(display-p3 ...)
    const inner = v.slice(6, -1).replace(/\//g, " ").trim().split(/\s+/).filter(Boolean);
    if (inner.length >= 4) {
      const r = Math.round(Math.min(1, Math.max(0, parseFloat(inner[1]))) * 255);
      const g = Math.round(Math.min(1, Math.max(0, parseFloat(inner[2]))) * 255);
      const b = Math.round(Math.min(1, Math.max(0, parseFloat(inner[3]))) * 255);
      if ([r, g, b].every(Number.isFinite)) {
        let opacity = 100;
        if (inner.length > 4) {
          const al = inner[4].endsWith("%") ? parseFloat(inner[4]) / 100 : parseFloat(inner[4]);
          if (Number.isFinite(al)) opacity = Math.round(Math.min(1, Math.max(0, al)) * 100);
        }
        const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
        return { hex, opacity };
      }
    }
  }
  return null;
}

/** margin/padding shorthand + longhands (including block/inline logical props) → { top, right, bottom, left, auto: {..} } in px (null = unset). */
export function parseBoxEdges(style, base) {
  const edges = { top: null, right: null, bottom: null, left: null, auto: { top: false, right: false, bottom: false, left: false } };
  const read = (side) => {
    const v = style[`${base}-${side}`];
    if (typeof v !== "string") return;
    if (v.trim() === "auto") {
      edges.auto[side] = true;
      edges[side] = null;
    } else {
      edges[side] = px(v);
    }
  };
  if (typeof style[base] === "string") {
    const parts = style[base].trim().split(/\s+/);
    const vals = parts.map((p) => (p === "auto" ? "auto" : px(p)));
    const [a, b, c, d] = vals;
    const t = a, r = b ?? a, bo = c ?? a, l = d ?? b ?? a;
    const raw = [t, r, bo, l];
    const autoRaw = [parts[0], parts[1] ?? parts[0], parts[2] ?? parts[0], parts[3] ?? parts[1] ?? parts[0]];
    ["top", "right", "bottom", "left"].forEach((side, i) => {
      edges[side] = typeof raw[i] === "number" ? raw[i] : null;
      edges.auto[side] = autoRaw[i] === "auto";
    });
  }
  // Logical block/inline shorthands
  if (typeof style[`${base}-block`] === "string") {
    if (style[`${base}-block`].trim() === "auto") {
      edges.auto.top = true;
      edges.auto.bottom = true;
    } else {
      const p = px(style[`${base}-block`]);
      if (p !== null) { edges.top = p; edges.bottom = p; }
    }
  }
  if (typeof style[`${base}-inline`] === "string") {
    if (style[`${base}-inline`].trim() === "auto") {
      edges.auto.left = true;
      edges.auto.right = true;
    } else {
      const p = px(style[`${base}-inline`]);
      if (p !== null) { edges.left = p; edges.right = p; }
    }
  }
  // Logical longhands
  if (typeof style[`${base}-block-start`] === "string") {
    if (style[`${base}-block-start`].trim() === "auto") edges.auto.top = true;
    else edges.top = px(style[`${base}-block-start`]);
  }
  if (typeof style[`${base}-block-end`] === "string") {
    if (style[`${base}-block-end`].trim() === "auto") edges.auto.bottom = true;
    else edges.bottom = px(style[`${base}-block-end`]);
  }
  if (typeof style[`${base}-inline-start`] === "string") {
    if (style[`${base}-inline-start`].trim() === "auto") edges.auto.left = true;
    else edges.left = px(style[`${base}-inline-start`]);
  }
  if (typeof style[`${base}-inline-end`] === "string") {
    if (style[`${base}-inline-end`].trim() === "auto") edges.auto.right = true;
    else edges.right = px(style[`${base}-inline-end`]);
  }

  for (const side of ["top", "right", "bottom", "left"]) read(side);
  return edges;
}

// ---------------------------------------------------------------------------
// HTML → plain element tree
// Plain element: { tag, attrs: {name: value}, children: [el | { text }] }
// ---------------------------------------------------------------------------

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link",
  "meta", "param", "source", "track", "wbr",
]);
const RAW_TEXT_TAGS = new Set(["script", "style"]);

export function decodeEntities(s) {
  if (!s || !s.includes("&")) return s;
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, "\u00A0")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Minimal fallback HTML fragment parser (Node tests; DOM-free path). */
export function parseFragmentFallback(html) {
  const roots = [];
  const stack = [{ tag: "#root", children: roots }];
  const top = () => stack[stack.length - 1];
  let i = 0;
  const n = html.length;
  const pushText = (raw) => {
    if (!raw) return;
    const text = decodeEntities(raw);
    const kids = top().children;
    const last = kids[kids.length - 1];
    if (last && typeof last.text === "string") last.text += text;
    else kids.push({ text });
  };
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      pushText(html.slice(i));
      break;
    }
    if (lt > i) pushText(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (html.startsWith("<!", lt) || html.startsWith("<?", lt)) {
      const end = html.indexOf(">", lt + 2);
      i = end < 0 ? n : end + 1;
      continue;
    }
    const gt = findTagEnd(html, lt);
    if (gt < 0) {
      pushText(html.slice(lt));
      break;
    }
    const rawTag = html.slice(lt + 1, gt);
    i = gt + 1;
    if (rawTag.startsWith("/")) {
      const name = rawTag.slice(1).trim().toLowerCase();
      // Pop to the matching open tag (mismatched closes are ignored).
      for (let s = stack.length - 1; s > 0; s -= 1) {
        if (stack[s].tag === name) {
          stack.length = s;
          break;
        }
      }
      continue;
    }
    const selfClosing = /\/\s*$/.test(rawTag);
    const body = selfClosing ? rawTag.replace(/\/\s*$/, "") : rawTag;
    const m = /^([a-zA-Z][^\s/>]*)/.exec(body);
    if (!m) continue;
    const tag = m[1].toLowerCase();
    const el = { tag, attrs: parseAttributes(body.slice(m[0].length)), children: [] };
    top().children.push(el);
    if (selfClosing || VOID_TAGS.has(tag)) continue;
    if (RAW_TEXT_TAGS.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, i);
      const raw = close < 0 ? html.slice(i) : html.slice(i, close);
      if (raw) el.children.push({ text: raw });
      if (close < 0) {
        i = n;
      } else {
        const cgt = html.indexOf(">", close);
        i = cgt < 0 ? n : cgt + 1;
      }
      continue;
    }
    stack.push(el);
  }
  return unwrapRoots(roots);
}

function findTagEnd(html, lt) {
  let quote = null;
  for (let i = lt + 1; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ">") return i;
  }
  return -1;
}

function parseAttributes(str) {
  const attrs = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/g;
  let m;
  while ((m = re.exec(str)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    attrs[name] = decodeEntities(value);
  }
  return attrs;
}

/** DOM (browser) → plain tree conversion. */
function domToPlain(node) {
  if (node.nodeType === 3) return { text: node.textContent || "" };
  if (node.nodeType !== 1) return null;
  const el = { tag: node.tagName.toLowerCase(), attrs: {}, children: [] };
  for (const attr of node.attributes || []) el.attrs[attr.name.toLowerCase()] = attr.value;
  for (const child of node.childNodes || []) {
    const p = domToPlain(child);
    if (p) el.children.push(p);
  }
  return el;
}

function unwrapRoots(roots) {
  // Full documents: descend through <html> / <body> / <x-paper-html> / <x-snap> wrappers.
  let list = roots;
  for (let depth = 0; depth < 5; depth += 1) {
    const el = list.find((r) => r && (r.tag === "html" || r.tag === "body" || r.tag === "x-paper-html" || r.tag === "x-snap"));
    if (!el) break;
    list = (el.children || []).filter((c) => c && (typeof c.text !== "string" || c.text.trim().length > 0));
  }
  return list;
}

/**
 * Parse an HTML string (fragment or full document) into plain-tree
 * roots. Uses DOMParser when available (browser), else the fallback.
 */
export function parseHtmlFragment(html) {
  const str = typeof html === "string" ? html : "";
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(str, "text/html");
    const roots = [];
    for (const child of doc.body ? doc.body.childNodes : []) {
      const p = domToPlain(child);
      if (p) roots.push(p);
    }
    return unwrapRoots(roots);
  }
  return unwrapRoots(parseFragmentFallback(str));
}

/** Serialize a plain tree back to markup (for inline <svg> nodes). */
export function serializePlain(node) {
  if (typeof node.text === "string") {
    return node.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  const attrs = Object.entries(node.attrs || {})
    .map(([k, v]) => ` ${k}="${String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`)
    .join("");
  const kids = (node.children || []).map(serializePlain).join("");
  if (!kids && VOID_TAGS.has(node.tag)) return `<${node.tag}${attrs}/>`;
  return `<${node.tag}${attrs}>${kids}</${node.tag}>`;
}

/** Count every element in a plain tree (text leaves excluded). */
export function countElements(roots) {
  let n = 0;
  const walk = (node) => {
    if (!node || typeof node.text === "string") return;
    n += 1;
    for (const c of node.children || []) walk(c);
  };
  for (const r of roots || []) walk(r);
  return n;
}

/** Every element of a plain tree in preorder (document order). */
export function flattenElements(roots) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node.text === "string") return;
    out.push(node);
    for (const c of node.children || []) walk(c);
  };
  for (const r of roots || []) walk(r);
  return out;
}

// Dimensions declared by an <svg> string (viewBox / width / height).
export function svgDimensions(svgMarkup) {
  const out = { w: null, h: null, viewBox: null };
  if (typeof svgMarkup !== "string") return out;
  const gtIdx = svgMarkup.indexOf(">");
  const head = gtIdx !== -1 ? svgMarkup.slice(0, gtIdx + 1) : svgMarkup.slice(0, 1024);
  const vb = /viewbox\s*=\s*["']?([^"'>]+)["']?/i.exec(head);
  if (vb) {
    out.viewBox = vb[1].trim();
    const parts = out.viewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      out.w = parts[2];
      out.h = parts[3];
    }
  }
  const w = /\bwidth\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i.exec(head);
  const h = /\bheight\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/i.exec(head);
  if (w) out.w = parseFloat(w[1]);
  if (h) out.h = parseFloat(h[1]);
  return out;
}

// ---------------------------------------------------------------------------
// Document fix-ups (plain tree, before the walk) — verified Stage B
// ---------------------------------------------------------------------------

const TEXT_INPUT_TYPES = new Set([
  "", "text", "search", "tel", "url", "email", "password", "number",
  "date", "datetime-local", "month", "week", "time", "submit", "reset", "button",
]);

function elementText(el) {
  let out = "";
  const walk = (n) => {
    if (typeof n.text === "string") {
      out += n.text;
      return;
    }
    for (const c of n.children || []) walk(c);
  };
  walk(el);
  return out;
}

function eachElement(roots, fn) {
  const walk = (n) => {
    if (!n || typeof n.text === "string") return;
    fn(n);
    for (const c of n.children || []) walk(c);
  };
  for (const r of roots || []) walk(r);
}

/** Form controls → a single text child (value, else placeholder). */
function fixFormControl(el) {
  if (el.tag === "input") {
    const type = (el.attrs.type || "").toLowerCase();
    if (type === "checkbox" || type === "radio" || !TEXT_INPUT_TYPES.has(type)) return;
    const value = el.attrs.value || "";
    const placeholder = el.attrs.placeholder || "";
    const text = value || placeholder;
    el.children = text ? [{ text }] : [];
    if (!value && placeholder) el.__placeholder = true;
    return;
  }
  if (el.tag === "textarea") {
    const value = elementText(el);
    const placeholder = el.attrs.placeholder || "";
    const text = value || placeholder;
    el.children = text ? [{ text }] : [];
    if (!value && placeholder) el.__placeholder = true;
    return;
  }
  if (el.tag === "select") {
    const options = (el.children || []).filter((c) => c.tag === "option");
    const chosen = options.find((o) => "selected" in (o.attrs || {})) || options[0];
    const text = chosen ? elementText(chosen).trim() : "";
    el.children = text ? [{ text }] : [];
  }
}

const LOGICAL_BORDER_WIDTH = {
  top: "border-block-start-width",
  bottom: "border-block-end-width",
  left: "border-inline-start-width",
  right: "border-inline-end-width",
};
const LOGICAL_BORDER_STYLE = {
  top: "border-block-start-style",
  bottom: "border-block-end-style",
  left: "border-inline-start-style",
  right: "border-inline-end-style",
};
const LOGICAL_BORDER_COLOR = {
  top: "border-block-start-color",
  bottom: "border-block-end-color",
  left: "border-inline-start-color",
  right: "border-inline-end-color",
};
const LOGICAL_BORDER_SHORTHAND = {
  top: "border-block-start",
  bottom: "border-block-end",
  left: "border-inline-start",
  right: "border-inline-end",
};

function borderWidthPx(style, side) {
  const logicalKey = side ? LOGICAL_BORDER_WIDTH[side] : null;
  const direct = px(style[`border-${side}-width`] ?? (logicalKey ? style[logicalKey] : null));
  if (direct !== null) return direct;
  const all = px(style["border-width"] ?? style["border-block-width"] ?? style["border-inline-width"]);
  if (all !== null) return all;
  const logicalShort = side ? LOGICAL_BORDER_SHORTHAND[side] : null;
  const shorthand = style.border || (side ? (style[`border-${side}`] || (logicalShort ? style[logicalShort] : null)) : null);
  if (typeof shorthand === "string") {
    const m = /(\d+(?:\.\d+)?)px/.exec(shorthand);
    if (m) return parseFloat(m[1]);
    if (/\b(?:thin)\b/.test(shorthand)) return 1;
    if (/\b(?:medium)\b/.test(shorthand)) return 3;
    if (/\b(?:thick)\b/.test(shorthand)) return 5;
  }
  return 0;
}

/** box-sizing: content-box → widen px sizes by padding + border. */
function fixContentBox(el, style) {
  if ((style["box-sizing"] || "") !== "content-box") return;
  const pad = parseBoxEdges(style, "padding");
  const addX = (pad.left || 0) + (pad.right || 0) + borderWidthPx(style, "left") + borderWidthPx(style, "right");
  const addY = (pad.top || 0) + (pad.bottom || 0) + borderWidthPx(style, "top") + borderWidthPx(style, "bottom");
  for (const prop of ["width", "min-width", "max-width"]) {
    const v = px(style[prop]);
    if (v !== null && addX) style[prop] = `${v + addX}px`;
  }
  for (const prop of ["height", "min-height", "max-height"]) {
    const v = px(style[prop]);
    if (v !== null && addY) style[prop] = `${v + addY}px`;
  }
}

/** Absolute/fixed normalisation: logical insets → physical; auto-margin centring → flags. */
function fixAbsolute(el, style) {
  const pos = style.position;
  if (pos !== "absolute" && pos !== "fixed") return;
  if (style.top === undefined && style["inset-block-start"] !== undefined) style.top = style["inset-block-start"];
  if (style.bottom === undefined && style["inset-block-end"] !== undefined) style.bottom = style["inset-block-end"];
  if (style.left === undefined && style["inset-inline-start"] !== undefined) style.left = style["inset-inline-start"];
  if (style.right === undefined && style["inset-inline-end"] !== undefined) style.right = style["inset-inline-end"];
  if (typeof style.inset === "string") {
    const parts = style.inset.trim().split(/\s+/);
    const [t, r, b, l] = [parts[0], parts[1] ?? parts[0], parts[2] ?? parts[0], parts[3] ?? parts[1] ?? parts[0]];
    if (style.top === undefined) style.top = t;
    if (style.right === undefined) style.right = r;
    if (style.bottom === undefined) style.bottom = b;
    if (style.left === undefined) style.left = l;
  }
  const margins = parseBoxEdges(style, "margin");
  const has = (k) => typeof style[k] === "string" && style[k] !== "auto" && style[k] !== "";
  if (has("left") && has("right") && px(style.width) !== null && margins.auto.left && margins.auto.right) {
    el.__centerX = true;
  }
  if (has("top") && has("bottom") && px(style.height) !== null && margins.auto.top && margins.auto.bottom) {
    el.__centerY = true;
  }
}

// ---------------------------------------------------------------------------
// Utility class resolver (Tailwind / utility CSS fallback)
// ---------------------------------------------------------------------------

const TAILWIND_COLORS = {
  white: "#ffffff",
  black: "#000000",
  transparent: "transparent",
  current: "currentColor",
  inherit: "inherit",
  // Theme semantic variables
  card: "#ffffff",
  "card-foreground": "#09090b",
  background: "#ffffff",
  foreground: "#09090b",
  muted: "#f4f4f5",
  "muted-foreground": "#71717a",
  border: "#e4e4e7",
  input: "#e4e4e7",
  ring: "#09090b",
  primary: "#09090b",
  "primary-foreground": "#fafafa",
  secondary: "#f4f4f5",
  "secondary-foreground": "#18181b",
  accent: "#f4f4f5",
  "accent-foreground": "#18181b",
  destructive: "#ef4444",
  "destructive-foreground": "#fafafa",
  popover: "#ffffff",
  "popover-foreground": "#09090b",
  // Emerald
  "emerald-50": "#ecfdf5", "emerald-100": "#d1fae5", "emerald-200": "#a7f3d0", "emerald-300": "#6ee7b7",
  "emerald-400": "#34d399", "emerald-500": "#10b981", "emerald-600": "#059669", "emerald-700": "#047857",
  "emerald-800": "#065f46", "emerald-900": "#064e3b", "emerald-950": "#022c22",
  // Zinc
  "zinc-50": "#fafafa", "zinc-100": "#f4f4f5", "zinc-200": "#e4e4e7", "zinc-300": "#d4d4d8",
  "zinc-400": "#a1a1aa", "zinc-500": "#71717a", "zinc-600": "#52525b", "zinc-700": "#3f3f46",
  "zinc-800": "#27272a", "zinc-900": "#18181b", "zinc-950": "#09090b",
  // Gray
  "gray-50": "#f9fafb", "gray-100": "#f3f4f6", "gray-200": "#e5e7eb", "gray-300": "#d1d5db",
  "gray-400": "#9ca3af", "gray-500": "#6b7280", "gray-600": "#4b5563", "gray-700": "#374151",
  "gray-800": "#1f2937", "gray-900": "#111827", "gray-950": "#030712",
  // Slate
  "slate-50": "#f8fafc", "slate-100": "#f1f5f9", "slate-200": "#e2e8f0", "slate-300": "#cbd5e1",
  "slate-400": "#94a3b8", "slate-500": "#64748b", "slate-600": "#475569", "slate-700": "#334155",
  "slate-800": "#1e293b", "slate-900": "#0f172a", "slate-950": "#020617",
  // Neutral
  "neutral-50": "#fafafa", "neutral-100": "#f5f5f5", "neutral-200": "#e5e5e5", "neutral-300": "#d4d4d4",
  "neutral-400": "#a3a3a3", "neutral-500": "#737373", "neutral-600": "#525252", "neutral-700": "#404040",
  "neutral-800": "#262626", "neutral-900": "#171717", "neutral-950": "#0a0a0a",
  // Blue
  "blue-50": "#eff6ff", "blue-100": "#dbeafe", "blue-200": "#bfdbfe", "blue-300": "#93c5fd",
  "blue-400": "#60a5fa", "blue-500": "#3b82f6", "blue-600": "#2563eb", "blue-700": "#1d4ed8",
  "blue-800": "#1e40af", "blue-900": "#1e3a8a", "blue-950": "#172554",
  // Red
  "red-50": "#fef2f2", "red-100": "#fee2e2", "red-200": "#fecaca", "red-300": "#fca5a5",
  "red-400": "#f87171", "red-500": "#ef4444", "red-600": "#dc2626", "red-700": "#b91c1c",
  "red-800": "#991b1b", "red-900": "#7f1d1d", "red-950": "#450a0a",
  // Amber / Orange / Green / Violet / Purple / Cyan
  "amber-500": "#f59e0b", "orange-500": "#f97316", "green-500": "#22c55e",
  "violet-500": "#8b5cf6", "purple-500": "#a855f7", "cyan-500": "#06b6d4",
};

const SPACING_MAP = {
  "0": "0px", "0.5": "2px", "1": "4px", "1.5": "6px", "2": "8px", "2.5": "10px",
  "3": "12px", "3.5": "14px", "4": "16px", "5": "20px", "6": "24px", "7": "28px",
  "8": "32px", "9": "36px", "10": "40px", "11": "44px", "12": "48px", "14": "56px",
  "16": "64px", "20": "80px", "24": "96px", "28": "112px", "32": "128px",
};

const RADIUS_MAP = {
  none: "0px", sm: "2px", DEFAULT: "4px", md: "6px", lg: "8px",
  xl: "12px", "2xl": "16px", "3xl": "24px", full: "9999px",
};

const MAX_WIDTH_MAP = {
  xs: "320px", sm: "384px", md: "448px", lg: "512px", xl: "576px",
  "2xl": "672px", "3xl": "768px", "4xl": "896px", "5xl": "1024px",
  "6xl": "1152px", "7xl": "1280px", full: "100%", min: "min-content",
  max: "max-content", fit: "fit-content",
};

export function resolveUtilityClasses(classStr) {
  if (!classStr || typeof classStr !== "string") return {};
  const classes = classStr.trim().split(/\s+/);
  const s = {};

  for (const cls of classes) {
    if (!cls || cls.includes(":")) continue;

    // Display
    if (cls === "flex") s.display = "flex";
    else if (cls === "inline-flex") s.display = "inline-flex";
    else if (cls === "block") s.display = "block";
    else if (cls === "inline-block") s.display = "inline-block";
    else if (cls === "grid") s.display = "grid";
    else if (cls === "inline-grid") s.display = "inline-grid";
    else if (cls === "hidden") s.display = "none";

    // Flex layout
    else if (cls === "flex-col") s["flex-direction"] = "column";
    else if (cls === "flex-row") s["flex-direction"] = "row";
    else if (cls === "flex-wrap") s["flex-wrap"] = "wrap";
    else if (cls === "flex-nowrap") s["flex-wrap"] = "nowrap";
    else if (cls === "items-center") s["align-items"] = "center";
    else if (cls === "items-start") s["align-items"] = "flex-start";
    else if (cls === "items-end") s["align-items"] = "flex-end";
    else if (cls === "items-stretch") s["align-items"] = "stretch";
    else if (cls === "items-baseline") s["align-items"] = "baseline";
    else if (cls === "justify-center") s["justify-content"] = "center";
    else if (cls === "justify-between") s["justify-content"] = "space-between";
    else if (cls === "justify-start") s["justify-content"] = "flex-start";
    else if (cls === "justify-end") s["justify-content"] = "flex-end";
    else if (cls === "justify-around") s["justify-content"] = "space-around";
    else if (cls === "flex-1") s.flex = "1 1 0%";
    else if (cls === "flex-auto") s.flex = "1 1 auto";
    else if (cls === "flex-initial") s.flex = "0 1 auto";
    else if (cls === "flex-none") s.flex = "none";
    else if (cls === "shrink-0" || cls === "flex-shrink-0") s["flex-shrink"] = "0";
    else if (cls === "grow" || cls === "flex-grow") s["flex-grow"] = "1";

    // Width & Height
    else if (cls === "w-full") s.width = "100%";
    else if (cls === "w-screen") s.width = "100vw";
    else if (cls === "w-fit") s.width = "fit-content";
    else if (cls === "w-auto") s.width = "auto";
    else if (cls === "h-full") s.height = "100%";
    else if (cls === "h-screen") s.height = "100vh";
    else if (cls === "h-fit") s.height = "fit-content";
    else if (cls === "h-auto") s.height = "auto";
    else if (cls.startsWith("max-w-[")) {
      const m = cls.match(/^max-w-\[([^\]]+)\]$/);
      if (m) s["max-width"] = m[1];
    } else if (cls.startsWith("max-w-")) {
      const k = cls.slice(6);
      if (MAX_WIDTH_MAP[k]) s["max-width"] = MAX_WIDTH_MAP[k];
    } else if (cls.startsWith("w-[")) {
      const m = cls.match(/^w-\[([^\]]+)\]$/);
      if (m) s.width = m[1];
    } else if (cls.startsWith("h-[")) {
      const m = cls.match(/^h-\[([^\]]+)\]$/);
      if (m) s.height = m[1];
    } else if (cls === "min-w-0") s["min-width"] = "0px";

    // Margins (auto centering)
    else if (cls === "mx-auto") {
      s["margin-left"] = "auto";
      s["margin-right"] = "auto";
    }

    // Borders
    else if (cls === "border") {
      s["border-width"] = "1px";
      s["border-style"] = "solid";
    } else if (cls === "border-0") {
      s["border-width"] = "0px";
    } else if (cls.startsWith("border-") && /^\d+$/.test(cls.slice(7))) {
      s["border-width"] = `${cls.slice(7)}px`;
      s["border-style"] = "solid";
    } else if (cls.startsWith("border-[")) {
      const m = cls.match(/^border-\[([^\]]+)\]$/);
      if (m) {
        if (m[1].endsWith("px") || /^\d+$/.test(m[1])) {
          s["border-width"] = m[1].endsWith("px") ? m[1] : `${m[1]}px`;
          s["border-style"] = "solid";
        } else {
          s["border-color"] = m[1];
          if (!s["border-width"]) s["border-width"] = "1px";
          s["border-style"] = "solid";
        }
      }
    } else if (cls.startsWith("border-")) {
      const colorKey = cls.slice(7);
      if (TAILWIND_COLORS[colorKey]) {
        s["border-color"] = TAILWIND_COLORS[colorKey];
        if (!s["border-width"]) s["border-width"] = "1px";
        if (!s["border-style"]) s["border-style"] = "solid";
      }
    }

    // Border Radius
    else if (cls === "rounded") s["border-radius"] = RADIUS_MAP.DEFAULT;
    else if (cls.startsWith("rounded-[")) {
      const m = cls.match(/^rounded-\[([^\]]+)\]$/);
      if (m) s["border-radius"] = m[1];
    } else if (cls.startsWith("rounded-")) {
      const rKey = cls.slice(8);
      if (RADIUS_MAP[rKey]) s["border-radius"] = RADIUS_MAP[rKey];
    }

    // Backgrounds
    else if (cls.startsWith("bg-[")) {
      const m = cls.match(/^bg-\[([^\]]+)\]$/);
      if (m) s["background-color"] = m[1];
    } else if (cls.startsWith("bg-")) {
      const colorKey = cls.slice(3);
      if (TAILWIND_COLORS[colorKey]) {
        s["background-color"] = TAILWIND_COLORS[colorKey];
      }
    }

    // Text Colors & Typography
    else if (cls.startsWith("text-[")) {
      const m = cls.match(/^text-\[([^\]]+)\]$/);
      if (m) {
        if (m[1].endsWith("px") || m[1].endsWith("rem")) s["font-size"] = m[1];
        else s.color = m[1];
      }
    } else if (cls.startsWith("text-")) {
      const key = cls.slice(5);
      if (TAILWIND_COLORS[key]) {
        s.color = TAILWIND_COLORS[key];
      } else if (key === "xs") s["font-size"] = "12px";
      else if (key === "sm") s["font-size"] = "14px";
      else if (key === "base") s["font-size"] = "16px";
      else if (key === "lg") s["font-size"] = "18px";
      else if (key === "xl") s["font-size"] = "20px";
      else if (key === "2xl") s["font-size"] = "24px";
      else if (key === "3xl") s["font-size"] = "30px";
      else if (key === "4xl") s["font-size"] = "36px";
    }

    // Font Weight
    else if (cls === "font-normal") s["font-weight"] = "400";
    else if (cls === "font-medium") s["font-weight"] = "500";
    else if (cls === "font-semibold") s["font-weight"] = "600";
    else if (cls === "font-bold") s["font-weight"] = "700";

    // Padding
    else if (cls.startsWith("p-[")) {
      const m = cls.match(/^p-\[([^\]]+)\]$/);
      if (m) s.padding = m[1];
    } else if (cls.startsWith("p-")) {
      const val = cls.slice(2);
      if (SPACING_MAP[val]) s.padding = SPACING_MAP[val];
    } else if (cls.startsWith("px-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) {
        s["padding-left"] = SPACING_MAP[val];
        s["padding-right"] = SPACING_MAP[val];
      }
    } else if (cls.startsWith("py-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) {
        s["padding-top"] = SPACING_MAP[val];
        s["padding-bottom"] = SPACING_MAP[val];
      }
    } else if (cls.startsWith("pt-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) s["padding-top"] = SPACING_MAP[val];
    } else if (cls.startsWith("pb-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) s["padding-bottom"] = SPACING_MAP[val];
    } else if (cls.startsWith("pl-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) s["padding-left"] = SPACING_MAP[val];
    } else if (cls.startsWith("pr-")) {
      const val = cls.slice(3);
      if (SPACING_MAP[val]) s["padding-right"] = SPACING_MAP[val];
    }

    // Spacing & Gaps
    else if (cls.startsWith("gap-")) {
      const val = cls.slice(4);
      if (SPACING_MAP[val]) s.gap = SPACING_MAP[val];
    } else if (cls.startsWith("space-y-")) {
      const val = cls.slice(8);
      if (SPACING_MAP[val]) s["row-gap"] = SPACING_MAP[val];
    } else if (cls.startsWith("space-x-")) {
      const val = cls.slice(8);
      if (SPACING_MAP[val]) s["column-gap"] = SPACING_MAP[val];
    }

    // Shadows
    else if (cls === "shadow-md") {
      s["box-shadow"] = "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)";
    } else if (cls === "shadow-sm") {
      s["box-shadow"] = "0 1px 2px 0 rgb(0 0 0 / 0.05)";
    } else if (cls === "shadow") {
      s["box-shadow"] = "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)";
    } else if (cls === "shadow-lg") {
      s["box-shadow"] = "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)";
    }
  }

  return s;
}

function collectStylesheetRules(roots) {
  const rules = [];
  eachElement(roots, (el) => {
    if (el.tag !== "style") return;
    const cssText = elementText(el).replace(/\/\*[\s\S]*?\*\//g, "");
    const ruleRe = /([^{}@]+)\{([^{}]+)\}/g;
    let match;
    while ((match = ruleRe.exec(cssText))) {
      const selGroup = match[1].trim();
      const decls = parseStyleAttribute(match[2]);
      if (!Object.keys(decls).length) continue;
      for (const rawSel of selGroup.split(",")) {
        const sel = rawSel.trim();
        if (!sel) continue;
        rules.push({ sel, decls });
      }
    }
  });
  return rules;
}

function matchSimpleRuleStyle(el, rules) {
  if (!rules.length) return {};
  const tag = (el.tag || "").toLowerCase();
  const id = (el.attrs?.id || "").trim();
  const clsSet = new Set(
    String(el.attrs?.class || el.attrs?.className || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean),
  );
  const out = {};
  for (const { sel, decls } of rules) {
    // Support simple tag, .class, #id, tag.class, and exact [attr] selectors
    const parts = sel.split(/\s+/);
    const tail = parts[parts.length - 1];
    if (parts.length > 1) continue;
    let matched = false;
    if (tail.startsWith(".")) {
      const classes = tail.slice(1).split(".").filter(Boolean);
      matched = classes.length > 0 && classes.every((c) => clsSet.has(c));
    } else if (tail.startsWith("#")) {
      matched = Boolean(id && tail.slice(1) === id);
    } else if (/^[a-z0-9-]+$/i.test(tail)) {
      matched = tail.toLowerCase() === tag;
    } else {
      const m = /^([a-z0-9-]+)\.([a-z0-9_-]+)$/i.exec(tail);
      if (m) {
        matched = m[1].toLowerCase() === tag && clsSet.has(m[2]);
      }
    }
    if (matched) Object.assign(out, decls);
  }
  return out;
}

export function applyDocumentFixups(roots) {
  const sheetRules = collectStylesheetRules(roots);
  eachElement(roots, (el) => {
    if (el.tag === "fieldset" || el.tag === "legend") el.tag = "div";
    fixFormControl(el);
    const sheetStyle = matchSimpleRuleStyle(el, sheetRules);
    const inlineStyle = parseStyleAttribute(el.attrs.style || "");
    const classStr = el.attrs.class || el.attrs.className || "";
    const utilityStyle = resolveUtilityClasses(classStr);
    const style = { ...sheetStyle, ...utilityStyle, ...inlineStyle };
    fixContentBox(el, style);
    fixAbsolute(el, style);
    const margins = parseBoxEdges(style, "margin");
    if (margins.auto?.left && margins.auto?.right) {
      el.__centerX = true;
    }
    if (margins.auto?.top && margins.auto?.bottom) {
      el.__centerY = true;
    }
    // Write corrected declarations back so the walk reads one source.
    el.__style = style;
  });
  return roots;
}

// ---------------------------------------------------------------------------
// Style conversion helpers (CSS → this app's model shapes)
// ---------------------------------------------------------------------------

const BLEND_BY_CSS = {
  normal: "Normal", darken: "Darken", multiply: "Multiply",
  "color-burn": "Color Burn", lighten: "Lighten", screen: "Screen",
  "color-dodge": "Color Dodge", overlay: "Overlay",
  "soft-light": "Soft Light", "hard-light": "Hard Light",
  difference: "Difference", exclusion: "Exclusion", hue: "Hue",
  saturation: "Saturation", color: "Color", luminosity: "Luminosity",
  "plus-lighter": "Plus lighter",
};

export function parseGradient(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  const m = /^(linear|radial|conic)-gradient\(([\s\S]*)\)$/.exec(v);
  if (!m) return null;
  const parts = splitTopLevel(m[2]).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  let angle = 180;
  let stopParts = parts;
  if (m[1] === "linear") {
    const first = parts[0].toLowerCase();
    const deg = /^(-?\d+(?:\.\d+)?)deg$/.exec(first);
    const dirs = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270, "to top right": 45, "to bottom right": 135, "to bottom left": 225, "to top left": 315 };
    if (deg) {
      angle = parseFloat(deg[1]);
      stopParts = parts.slice(1);
    } else if (dirs[first] !== undefined) {
      angle = dirs[first];
      stopParts = parts.slice(1);
    }
  } else if (/^(?:from|at|circle|ellipse)\b/.test(parts[0]) || /\bat\b/.test(parts[0])) {
    stopParts = parts.slice(1); // radial/conic prelude — geometry simplified
  }
  const stops = [];
  for (const part of stopParts) {
    // A stop is "<color> [<pos>% or px]" — colour may itself contain parens.
    const pm = /^([\s\S]*?)(?:\s+(-?\d+(?:\.\d+)?)(?:%|px)?)?$/.exec(part);
    if (!pm) continue;
    const color = parseColor(pm[1].trim());
    if (!color) continue;
    stops.push({ color: color.hex, at: pm[2] !== undefined ? parseFloat(pm[2]) : null, tokenId: null, opacity: color.opacity });
  }
  if (stops.length < 2) return null;
  // Fill in missing stop positions evenly (CSS rules).
  stops.forEach((s, i) => {
    if (s.at === null) s.at = stops.length === 1 ? 0 : (i / (stops.length - 1)) * 100;
  });
  return {
    kind: m[1] === "radial" ? "radial" : (m[1] === "conic" ? "conic" : "linear"),
    angle,
    stops: stops.map(({ color, at, tokenId, opacity }) => ({
      color,
      at,
      tokenId,
      opacity: opacity ?? 100,
      alpha: (opacity ?? 100) > 1 ? (opacity ?? 100) / 100 : (opacity ?? 1),
    })),
    css: v,
  };
}

/** background-image value → list of { type:'image', src } | { type:'gradient', gradient }. */
export function parseBackgroundImage(value) {
  if (typeof value !== "string" || !value.trim() || value.trim() === "none") return [];
  const layers = [];
  for (const part of splitTopLevel(value)) {
    const p = part.trim();
    if (!p || p === "none") continue;
    const url = /^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\)$/i.exec(p);
    if (url) {
      layers.push({ type: "image", src: (url[1] ?? url[2] ?? url[3] ?? "").trim() });
      continue;
    }
    const gradient = parseGradient(p);
    if (gradient) layers.push({ type: "gradient", gradient });
  }
  return layers;
}

export function parseBoxShadow(value) {
  const out = { outer: [], inner: [] };
  if (typeof value !== "string" || !value.trim() || value.trim() === "none") return out;
  for (const part of splitTopLevel(value)) {
    let s = part.trim();
    if (!s) continue;
    const inset = /\binset\b/.test(s);
    s = s.replace(/\binset\b/, "").trim();
    // Colour may appear anywhere; extract a trailing/leading colour token.
    let color = null;
    const colorMatch = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\))\s*$/.exec(s)
      || /^\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\))/.exec(s);
    if (colorMatch) {
      color = parseColor(colorMatch[1]);
      s = s.replace(colorMatch[1], "").trim();
    }
    const lens = s.split(/\s+/).map((t) => px(t)).filter((n) => n !== null);
    if (lens.length < 2) continue;
    const op = color?.opacity ?? 100;
    const alpha = op > 1 ? op / 100 : op;
    const shadow = {
      x: lens[0], y: lens[1], blur: lens[2] ?? 0, spread: lens[3] ?? 0,
      color: color?.hex || "#000000", opacity: op, alpha,
      visible: true, tokenId: null,
    };
    (inset ? out.inner : out.outer).push(shadow);
  }
  return out;
}

const BORDER_SIDES = ["top", "right", "bottom", "left"];
const SIDE_LABEL = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

// Known UA-default border colors that come from Chrome computed styles when no real border exists.
// These appear because Chrome dumps border-style/color even when border-width is 0.
const UA_DEFAULT_BORDER_COLORS = new Set([
  "rgb(0, 0, 0)",
  "rgb(17, 24, 39)",     // Tailwind gray-900 — also used as text color; Chrome copies to border-color
]);

// When Chrome/Paper dumps computed styles, it emits border-style and border-color on EVERY element
// even if the actual border-width is 0. We detect this pattern:
//   - border-width is explicitly "0px" or "0" (or not specified at all and resolves to 0)
//   - border-style is "solid" (browser default after CSS normalization)
//   - border-color matches UA default (the currentColor inheritance from text color)
// In these cases, the border must be suppressed because there is no actual visible border.
function isBorderWidthExplicitlyZero(style, side) {
  const logicalKey = side ? LOGICAL_BORDER_WIDTH[side] : null;
  const direct = style[`border-${side}-width`] ?? (logicalKey ? style[logicalKey] : undefined);
  if (direct !== undefined) {
    const v = px(direct);
    return v !== null && v <= 0;
  }
  const all = style["border-width"] ?? style["border-block-width"] ?? style["border-inline-width"];
  if (all !== undefined) {
    const v = px(all);
    return v !== null && v <= 0;
  }
  // border shorthand explicitly set to 0
  const short = style[`border-${side}`] ?? style.border;
  if (typeof short === "string") {
    const t = short.trim().toLowerCase();
    if (t === "0" || t === "0px" || t === "none" || t === "hidden") return true;
    // If shorthand exists but has no px width, it defaults to medium (3px) — not zero
  }
  return false;
}

export function parseBorders(style) {
  const borders = [];
  for (const side of BORDER_SIDES) {
    let width = borderWidthPx(style, side);
    const logicalStyle = LOGICAL_BORDER_STYLE[side];
    const logicalColor = LOGICAL_BORDER_COLOR[side];
    const logicalShort = LOGICAL_BORDER_SHORTHAND[side];
    let bStyle = style[`border-${side}-style`] || (logicalStyle ? style[logicalStyle] : null) || style["border-style"] || style["border-block-style"] || style["border-inline-style"] || null;
    let colorStr = style[`border-${side}-color`] || (logicalColor ? style[logicalColor] : null) || style["border-color"] || style["border-block-color"] || style["border-inline-color"] || null;
    const shorthand = style[`border-${side}`] || (logicalShort ? style[logicalShort] : null) || style.border;
    if (typeof shorthand === "string") {
      const sTrim = shorthand.trim().toLowerCase();
      if (sTrim === "none" || sTrim === "0" || sTrim === "0px" || sTrim === "hidden") {
        continue;
      }
      if (width === 0) width = borderWidthPx({ border: shorthand }, side);
      if (!bStyle) {
        const sm = /\b(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)\b/.exec(shorthand);
        if (sm) bStyle = sm[1];
      }
      if (!colorStr) {
        if (/\btransparent\b/i.test(shorthand)) {
          colorStr = "transparent";
        } else if (/\bcurrentColor\b/i.test(shorthand)) {
          colorStr = style.color || "currentColor";
        } else {
          const cm = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|\b(?:black|white|gray|grey|red|blue|green|yellow|purple|pink|orange|cyan)\b)/i.exec(shorthand);
          if (cm) colorStr = cm[1];
        }
      }
    }
    // `border-width` and `border-color` alone do not draw a CSS border: the
    // initial border-style is `none`. Some animated/custom elements retain
    // those dimensions internally (for masks or number transitions), which
    // used to become a phantom solid outline in the canvas.
    if (!width || width <= 0 || !bStyle || bStyle === "none" || bStyle === "hidden") continue;

    // ── PHASE 3 FIX: Chrome Computed-Style Noise Filter ──────────────────────
    // Chrome's getComputedStyle() dumps border-style + border-color on every
    // element even when border-width is effectively 0 (or was never set).
    // This creates phantom 1px borders on every div/section/header.
    // Rule: if width is 0 or border-width is explicitly declared as 0px,
    // suppress the border even if border-style/color exist.
    if (isBorderWidthExplicitlyZero(style, side)) continue;

    // Filter out default browser button/input user-agent borders if not explicitly styled
    if ((bStyle === "outset" || bStyle === "inset") && (!colorStr || colorStr === "buttonborder" || colorStr === "buttonface" || colorStr === "rgb(118, 118, 118)")) {
      continue;
    }

    // Transparent borders have 0 opacity and must never be rendered as solid black
    if (colorStr === "transparent" || colorStr === "rgba(0, 0, 0, 0)" || colorStr === "rgba(0,0,0,0)") {
      continue;
    }

    // Chrome Paper snapshots: when no width is declared (computed = "0px" but not in inline
    // style), and the border-color exactly matches the element's text color (currentColor
    // inheritance), it is a UA artifact — not a genuine border.
    if (colorStr && style.color === colorStr && UA_DEFAULT_BORDER_COLORS.has(colorStr) &&
        !style[`border-${side}-width`] && !style["border-width"] && !style["border"] && !style[`border-${side}`]) {
      continue;
    }

    const parsedColor = parseColor(colorStr || "");
    if (!parsedColor && !colorStr) {
      // If neither explicit color nor shorthand color was provided, do not synthesize an opaque black border
      continue;
    }

    const color = parsedColor || { hex: colorStr === "white" ? "#FFFFFF" : (colorStr || "#000000"), opacity: 100 };
    const op = color.opacity ?? 100;
    const alpha = op > 1 ? op / 100 : op;
    if (alpha <= 0) continue;

    borders.push({
      side: SIDE_LABEL[side], width, style: bStyle,
      color: color.hex, opacity: op, alpha,
      paint: { kind: "solid", color: color.hex, alpha },
      visible: true, tokenId: null,
    });
  }
  return borders;
}

export function parseRadius(style, dims = null) {
  const clampR = (v) => (v != null ? Math.min(9999, Math.max(0, v)) : 0);
  const parseRadiusToken = (rawVal) => {
    if (rawVal == null) return null;
    const str = String(rawVal).trim();
    if (!str) return null;
    const p = px(str);
    if (p !== null) return clampR(p);
    const pct = percent(str);
    if (pct !== null) {
      if (pct <= 0) return 0;
      const hasDims = dims && Number.isFinite(dims.w) && dims.w > 0 && Number.isFinite(dims.h) && dims.h > 0;
      if (hasDims) {
        const effPct = Math.min(50, pct);
        return clampR(Math.round(Math.min(dims.w, dims.h) * (effPct / 100) * 100) / 100);
      }
      return pct >= 50 ? 9999 : 0;
    }
    return null;
  };
  const longhands = [
    parseRadiusToken(style["border-top-left-radius"] ?? style["border-start-start-radius"]),
    parseRadiusToken(style["border-top-right-radius"] ?? style["border-start-end-radius"]),
    parseRadiusToken(style["border-bottom-right-radius"] ?? style["border-end-end-radius"]),
    parseRadiusToken(style["border-bottom-left-radius"] ?? style["border-end-start-radius"]),
  ];
  if (longhands.some((v) => v !== null)) {
    const corners = longhands.map((v) => clampR(v));
    const uniform = corners.every((c) => c === corners[0]);
    return { value: uniform ? corners[0] : 0, tokenId: null, corners: uniform ? null : corners };
  }
  const shorthand = style["border-radius"];
  if (typeof shorthand !== "string") return { value: 0, tokenId: null, corners: null };
  const main = shorthand.split("/")[0].trim();
  const rawTokens = main ? main.split(/\s+/).filter(Boolean) : [];
  if (!rawTokens.length) return { value: 0, tokenId: null, corners: null };
  const vals = rawTokens.map((t) => {
    const parsed = parseRadiusToken(t);
    return parsed !== null ? parsed : 0;
  });
  const [a, b, c, d] = vals;
  const corners = [a, b ?? a, c ?? a, d ?? b ?? a]; // [tl, tr, br, bl]
  const uniform = corners.every((v) => v === corners[0]);
  return { value: uniform ? a : 0, tokenId: null, corners: uniform ? null : corners };
}

// CSS properties the node model cannot represent; when present in a
// snapshot they are preserved verbatim in node.rawStyle (kebab-case).
const RAW_KEEP = new Set([
  "min-width", "max-width", "min-height", "max-height",
  "margin", "margin-top", "margin-bottom", "margin-left", "margin-right",
  "margin-inline-start", "margin-inline-end", "margin-block-start", "margin-block-end",
  "background-position", "background-repeat", "background-size",
  "background-attachment", "background-origin", "background-clip",
  "text-transform", "white-space", "word-break", "overflow-wrap",
  "text-overflow", "text-indent", "vertical-align", "cursor",
  "pointer-events", "user-select", "-webkit-user-select", "object-fit", "object-position",
  "aspect-ratio", "list-style-type", "float", "clear", "visibility",
  "flex-grow", "flex-shrink", "flex-basis", "align-self", "order",
  "grid-template-columns", "grid-template-rows", "grid-column", "grid-row",
  "transform", "line-clamp", "-webkit-line-clamp",
  // CSS Masking — gradient text, overlay effects
  "mask-image", "-webkit-mask-image",
  "mask-position", "-webkit-mask-position",
  "mask-position-x", "-webkit-mask-position-x",
  "mask-position-y", "-webkit-mask-position-y",
  "mask-size", "-webkit-mask-size",
  "mask-repeat", "-webkit-mask-repeat",
  "mask-origin", "-webkit-mask-origin",
  "mask-clip", "-webkit-mask-clip",
  "mask-mode", "-webkit-mask-mode",
  "mask-composite", "-webkit-mask-composite",
  // Clip path
  "clip-path", "-webkit-clip-path",
  // Text effects
  "text-shadow",
  "-webkit-text-stroke", "-webkit-text-stroke-width", "-webkit-text-stroke-color",
  "letter-spacing",
  "word-spacing",
  // Overflow extras
  "overflow-x", "overflow-y",
  "scroll-behavior", "overscroll-behavior",
  // Writing / direction
  "writing-mode", "direction",
  // Transform extras
  "perspective", "backface-visibility",
  // Filter effects
  "filter", "-webkit-filter", "backdrop-filter", "-webkit-backdrop-filter",
  // Font extras
  "font-variant", "font-stretch", "font-kerning",
  // Text wrap
  "text-wrap", "text-wrap-mode",
  // Text decoration extras
  "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-underline-offset",
  // Stacking / compositing
  "isolation", "contain",
  // Multi-column
  "column-count", "column-gap", "column-rule",
  // Grid extras
  "grid-template-areas", "grid-auto-rows", "grid-auto-columns", "grid-auto-flow",
  // Performance hint
  "will-change",
]);

// Properties completely represented in core canvas model fields or browser layout defaults (omitted from Other styles)
export function toReactStyleKey(prop) {
  if (!prop || typeof prop !== "string") return "";
  const trimmed = prop.trim();
  if (trimmed.startsWith("--")) return trimmed;
  // If it starts with -tw-, it is a Tailwind reset variable with a single hyphen -> ignore
  if (trimmed.startsWith("-tw-")) return "";
  if (trimmed.startsWith("-ms-")) {
    const rest = trimmed.slice(4).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    return "ms" + rest;
  }
  if (trimmed.startsWith("-webkit-")) {
    const rest = trimmed.slice(8).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    return "Webkit" + (rest.charAt(0).toUpperCase() + rest.slice(1));
  }
  if (trimmed.startsWith("-moz-")) {
    const rest = trimmed.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    return "Moz" + (rest.charAt(0).toUpperCase() + rest.slice(1));
  }
  // Any other single leading dash (like -epub-, -o-, -tw-) is unsupported in React inline styles
  if (trimmed.startsWith("-")) return "";
  return trimmed.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

export const CONSUMED_CORE_PROPS = new Set([
  // Positioning and sizing
  "display", "position", "top", "right", "bottom", "left", "inset",
  "inset-block", "inset-block-start", "inset-block-end",
  "inset-inline", "inset-inline-start", "inset-inline-end",
  "width", "height", "inline-size", "block-size", "box-sizing",
  // Backgrounds & fills
  "background-color", "background-image", "background",
  // Physical and logical borders
  "border", "border-top", "border-right", "border-bottom", "border-left",
  "border-block", "border-block-start", "border-block-end",
  "border-inline", "border-inline-start", "border-inline-end",
  "border-width", "border-style", "border-color",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
  "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
  "border-block-width", "border-block-start-width", "border-block-end-width",
  "border-block-style", "border-block-start-style", "border-block-end-style",
  "border-block-color", "border-block-start-color", "border-block-end-color",
  "border-inline-width", "border-inline-start-width", "border-inline-end-width",
  "border-inline-style", "border-inline-start-style", "border-inline-end-style",
  "border-inline-color", "border-inline-start-color", "border-inline-end-color",
  // Radii
  "border-radius",
  "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
  "border-start-start-radius", "border-start-end-radius", "border-end-start-radius", "border-end-end-radius",
  // Shadows & effects
  "box-shadow", "opacity", "mix-blend-mode", "overflow", "overflow-x", "overflow-y", "overflow-block", "overflow-inline", "overflow-clip-margin",
  // Padding
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "padding-block", "padding-block-start", "padding-block-end",
  "padding-inline", "padding-inline-start", "padding-inline-end",
  // Margin (populated into native layout and inspector sidebar controls)
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "margin-block", "margin-block-start", "margin-block-end",
  "margin-inline", "margin-inline-start", "margin-inline-end",
  // Flex layout
  "flex", "flex-grow", "flex-shrink", "flex-basis",
  "flex-direction", "flex-wrap", "flex-flow",
  "gap", "row-gap", "column-gap", "justify-content", "align-items", "align-content",
  "justify-items", "place-content", "place-items",
  // Grid layout
  "grid", "grid-area", "grid-auto-columns", "grid-auto-flow", "grid-auto-rows",
  "grid-column", "grid-column-end", "grid-column-gap", "grid-column-start",
  "grid-gap", "grid-row", "grid-row-end", "grid-row-gap", "grid-row-start",
  "grid-template", "grid-template-areas", "grid-template-columns", "grid-template-rows",
  "justify-self", "align-self", "place-self",
  // Typography & standard color
  "font-family", "font-size", "font-weight", "font-style", "line-height",
  "color", "text-align", "z-index",
  // Browser internal reset noise (filtered out from Other styles)
  "unicode-bidi",
  "appearance", "-webkit-appearance", "-moz-appearance",
  "scrollbar-width", "scrollbar-color",
  "outline", "outline-color", "outline-style", "outline-width", "outline-offset",
  "caret-color",
  "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-underline-offset",
  "text-emphasis-color", "text-emphasis-style",
  "column-rule", "column-rule-color", "column-rule-style", "column-rule-width",
  "row-rule", "row-rule-color", "row-rule-style", "row-rule-width",
  "-webkit-text-fill-color", "-webkit-text-stroke-color",
]);

/**
 * Predicate to determine whether a CSS property should be excluded from "Other styles".
 * Matches against core model fields, browser engine resets, logical duplicates, and dummy CSS variables.
 */
export function isIgnoredOtherStyle(key, value) {
  if (!key || typeof key !== "string") return true;
  const rawKey = key.trim();
  if (!rawKey) return true;

  // Convert camelCase to kebab-case (e.g. flexDirection -> flex-direction, borderBlockEndColor -> border-block-end-color)
  const kebab = rawKey
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/^([A-Z])/, "-$1")
    .toLowerCase();

  const valStr = value != null && typeof value === "object" ? String(value.value || "").trim() : String(value ?? "").trim();
  const lowerVal = valStr.toLowerCase();

  // 1. Direct match in CONSUMED_CORE_PROPS
  if (CONSUMED_CORE_PROPS.has(kebab) || CONSUMED_CORE_PROPS.has(rawKey.toLowerCase())) {
    return true;
  }

  // 2. Logical borders & paddings
  if (kebab.startsWith("border-block") || kebab.startsWith("border-inline")) return true;
  if (kebab.startsWith("padding-block") || kebab.startsWith("padding-inline")) return true;

  // 3. Margin filtering (0 or auto margins)
  if (kebab.startsWith("margin")) {
    if (!valStr || lowerVal === "0px" || lowerVal === "0" || lowerVal === "auto" || lowerVal === "0 0" || lowerVal === "0px 0px") {
      return true;
    }
  }

  // 4. Dummy reset CSS variables (--tw-*, -tw-*)
  if (kebab.startsWith("--tw-") || kebab.startsWith("-tw-")) {
    if (
      !valStr ||
      lowerVal === "0 0 #0000" ||
      lowerVal === "0 0 rgba(0, 0, 0, 0)" ||
      lowerVal === "0 0 rgba(0,0,0,0)" ||
      lowerVal === "0 0 transparent" ||
      lowerVal === "none" ||
      lowerVal === "initial" ||
      lowerVal === "inherit"
    ) {
      return true;
    }
  }

  // 5. Default/reset values for common noise
  if (lowerVal === "none" && (kebab === "appearance" || kebab === "scrollbar-width" || kebab === "outline" || kebab === "transform")) {
    return true;
  }
  if (lowerVal === "isolate" && kebab === "unicode-bidi") return true;
  if (lowerVal === "auto" && (kebab === "scrollbar-width" || kebab === "z-index" || kebab === "pointer-events")) return true;
  if ((lowerVal === "normal" || lowerVal === "initial" || lowerVal === "inherit") && (kebab === "mix-blend-mode" || kebab === "line-height" || kebab === "letter-spacing")) {
    return true;
  }

  // 6. Zero-width outlines/strokes
  if (kebab.startsWith("outline-") && (lowerVal === "0px" || lowerVal === "0" || lowerVal === "none")) return true;
  if (kebab.startsWith("-webkit-text-stroke") && (lowerVal === "0px" || lowerVal === "0" || lowerVal === "none")) return true;

  return false;
}

function parseTransformRotationDeg(strVal) {
  const rot = /rotate\((-?\d+(?:\.\d+)?)deg\)/i.exec(strVal);
  if (rot) return parseFloat(rot[1]);
  const mat = /^matrix\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)/i.exec(strVal);
  if (mat) {
    const a = parseFloat(mat[1]);
    const b = parseFloat(mat[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && Math.abs(b) > 1e-4) {
      return Math.round((Math.atan2(b, a) * 180) / Math.PI * 100) / 100;
    }
  }
  return null;
}

function isAlreadyBakedTransform(strVal) {
  const s = String(strVal || "").trim();
  if (!s || s === "none") return true;
  if (/^\s*rotate\([^)]*\)\s*$/i.test(s)) return true;
  if (/^(?:translate[XY3d]*\([^)]*\)|scale[XY3d]*\([^)]*\)|matrix\([^)]*\)|\s)+$/i.test(s)) {
    return true;
  }
  return false;
}

export function collectRawStyle(style, handled, tag, hasMeas = false) {
  const raw = {};
  const s = style || {};
  const lowerTag = tag ? String(tag).toLowerCase() : null;
  for (const [prop, value] of Object.entries(s)) {
    if (value == null || String(value).trim() === "") continue;
    const strVal = String(value).trim();

    // Supported filters are represented by the native Filters section. Keep
    // unsupported CSS filters as raw CSS so their appearance is not lost.
    if ((prop === "filter" || prop === "-webkit-filter") && parseSupportedFilters(strVal)) {
      continue;
    }

    // 1. Fully consumed core properties and browser internal noise
    if (CONSUMED_CORE_PROPS.has(prop)) {
      continue;
    }

    // 2. Transforms: when browser getBoundingClientRect() measurements exist,
    // 2D translate/scale/matrix offsets are already baked into x/y/w/h/rotation.
    // Keeping them in rawStyle would double-shift centered/scaled layers.
    if (prop === "transform") {
      if (strVal !== "none" && !/^\s*rotate\([^)]*\)\s*$/.test(strVal)) {
        if (!(hasMeas && isAlreadyBakedTransform(strVal))) {
          raw[prop] = strVal;
        }
      }
      continue;
    }

    // 3. Margin filtering:
    // Drop 0px / auto margins. Also deduplicate logical margins against physical ones.
    if (prop.startsWith("margin")) {
      if (strVal === "0px" || strVal === "0" || strVal === "auto") continue;
      if (prop === "margin-inline-start" && (s["margin-left"] === strVal || (!s["margin-left"] && strVal === "0px"))) continue;
      if (prop === "margin-inline-end" && (s["margin-right"] === strVal || (!s["margin-right"] && strVal === "0px"))) continue;
      if (prop === "margin-block-start" && (s["margin-top"] === strVal || (!s["margin-top"] && strVal === "0px"))) continue;
      if (prop === "margin-block-end" && (s["margin-bottom"] === strVal || (!s["margin-bottom"] && strVal === "0px"))) continue;
      raw[prop] = strVal;
      continue;
    }

    // 4. Filter Tailwind dummy reset variables:
    // E.g. --tw-shadow: 0 0 #0000; --tw-ring-shadow: 0 0 #0000; --tw-pan-x: ;
    if (prop.startsWith("--")) {
      const isDummyReset =
        strVal === "0 0 #0000" ||
        strVal === "0 0 rgba(0, 0, 0, 0)" ||
        strVal === "0 0 rgba(0,0,0,0)" ||
        strVal === "0 0 transparent" ||
        strVal === "none" ||
        strVal === "initial" ||
        strVal === "inherit";
      if (isDummyReset) continue;
      raw[prop] = strVal;
      continue;
    }

    // 5. Outline noise: skip outline sub-properties when outline-style is missing, none, or browser-default auto
    if (prop.startsWith("outline")) {
      const oStyle = s["outline-style"] || (s.outline && !s.outline.includes("solid") && !s.outline.includes("dashed") && !s.outline.includes("dotted") ? "none" : null);
      const oWidth = s["outline-width"];
      if (oStyle === "none" || oStyle === "auto" || oWidth === "0px" || oWidth === "0" || (!s["outline-style"] && !s.outline)) {
        continue;
      }
    }

    // 6. Overflow logical sub-properties (overflow-block, overflow-inline)
    if (prop === "overflow-block" || prop === "overflow-inline" || prop === "overflow-clip-margin") {
      continue;
    }

    // 7. Stroke / fill noise:
    if (prop === "-webkit-text-stroke-color" || prop === "text-stroke-color") {
      const strokeW = s["-webkit-text-stroke-width"] || s["text-stroke-width"];
      if (!strokeW || strokeW === "0px" || strokeW === "0" || strokeW === "none") continue;
    }
    if (prop === "-webkit-text-fill-color") {
      if (s.color && strVal.toLowerCase() === s.color.trim().toLowerCase()) continue;
    }
    if (prop === "caret-color") {
      if (s.color && strVal.toLowerCase() === s.color.trim().toLowerCase()) continue;
    }

    // 8. Text decoration / emphasis color noise:
    if (prop === "text-decoration-color") {
      const deco = s["text-decoration-line"] || s["text-decoration"];
      if (!deco || deco === "none") continue;
    }
    if (prop === "text-emphasis-color") {
      const emph = s["text-emphasis-style"] || s["text-emphasis"];
      if (!emph || emph === "none") continue;
    }

    // 9. ANY other style (animation, transition, filter, appearance on forms,
    // custom properties, vendor prefixes, and any unrecognized CSS property)
    // is preserved verbatim in rawStyle!
    raw[prop] = strVal;
  }
  return Object.keys(raw).length ? raw : null;
}

export function mapObjectFit(fit) {
  if (!fit || typeof fit !== "string") return null;
  const f = fit.trim().toLowerCase();
  if (f === "contain" || f === "scale-down") return "contain";
  if (f === "fill" || f === "none") return "fill";
  if (f === "cover") return "cover";
  return null;
}

export function buildGoogleFontLinks(fonts) {
  const links = [];
  for (const family of fonts) {
    if (!family || typeof family !== "string") continue;
    const clean = family.trim().replace(/^['"]+|['"]+$/g, "");
    if (!clean) continue;
    const pop = DEFAULT_POPULAR_FONTS?.find((f) => f.family.toLowerCase() === clean.toLowerCase());
    let weightParam = "";
    if (pop?.variants) {
      const numeric = Array.from(
        new Set(
          pop.variants
            .map((v) => (v === "regular" ? "400" : String(v).replace("italic", "")))
            .filter((v) => /^\d+$/.test(v))
        )
      ).sort((a, b) => Number(a) - Number(b));
      if (numeric.length > 0) weightParam = `:wght@${numeric.join(";")}`;
    }
    const href = `https://fonts.googleapis.com/css2?family=${clean.replace(/ /g, "+")}${weightParam}&display=swap`;
    links.push(`<link rel="stylesheet" href="${href}">`);
  }
  return links.join("\n");
}

// ---------------------------------------------------------------------------
// Tree walk — plain elements → model nodes (verified Stages C–E)
// ---------------------------------------------------------------------------

const DROP_TAGS = new Set(["script", "style", "link", "meta", "title", "noscript", "head", "template", "base", "source", "track", "param"]);
const REPLACED_TAGS = new Set(["button", "canvas", "iframe", "img", "input", "object", "select", "svg", "textarea", "video"]);
const FORM_TAGS = new Set(["input", "select", "textarea", "button"]);
const INLINE_TEXT_TAGS = new Set([
  "span", "a", "strong", "em", "b", "i", "u", "s", "strike", "small",
  "sub", "sup", "code", "abbr", "mark", "label", "time", "wbr", "br",
  "font", "cite", "q", "dfn", "var", "samp", "kbd", "data",
]);

export const BLOCK_TAGS = new Set([
  "div", "p", "section", "article", "header", "footer", "nav", "main", "aside",
  "form", "fieldset", "blockquote", "address", "h1", "h2", "h3", "h4", "h5", "h6",
  "ul", "ol", "li", "figure", "figcaption", "table", "details", "summary", "dialog"
]);

export const INLINE_TAGS = new Set([
  "span", "a", "b", "i", "strong", "em", "small", "label", "code", "button",
  "input", "select", "textarea", "img", "svg", "kbd", "sub", "sup", "mark", "time"
]);

/** CSS whitespace collapsing (Stage D) for one raw text string. */
export function collapseWhitespace(raw, mode) {
  if (typeof raw !== "string") return "";
  if (mode === "pre" || mode === "pre-wrap") return raw;
  if (mode === "pre-line") return raw.replace(/[ \t\f\r]+/g, " ").replace(/ ?\n ?/g, "\n");
  return raw.replace(/[\s]+/g, " ");
}

/** Full text content of a plain subtree with whitespace rules applied. */
export function collectText(el, mode) {
  let out = "";
  const walk = (n) => {
    if (typeof n.text === "string") {
      out += n.text;
      return;
    }
    if (n.tag === "br") {
      out += "\n";
      return;
    }
    for (const c of n.children || []) walk(c);
  };
  walk(el);
  const collapsed = collapseWhitespace(out, mode);
  return mode === "pre" || mode === "pre-wrap" ? collapsed : collapsed.trim();
}

// --- Rich-text run collection --------------------------------------------------
// Compares a child element's computed style against baseFont and returns a CSS
// style string containing only the properties that differ. Used by collectRichText.
function spanStyleForDiff(childStyle, baseFont) {
  const parts = [];
  const fw = parseFontWeight(childStyle['font-weight'], false);
  if (fw && fw !== baseFont.weight) parts.push(`font-weight:${fw}`);
  if (/italic|oblique/.test(childStyle['font-style'] || '') !== Boolean(baseFont.italic)) {
    parts.push(`font-style:${/italic|oblique/.test(childStyle['font-style'] || '') ? 'italic' : 'normal'}`);
  }
  const fsPx = px(childStyle['font-size']);
  if (fsPx !== null && Math.round(fsPx) !== Math.round(baseFont.size || 16)) parts.push(`font-size:${fsPx}px`);
  const col = parseColor(childStyle.color || '');
  if (col && baseFont.color && col.hex !== baseFont.color.hex) parts.push(`color:${col.hex}`);
  else if (col && !baseFont.color) parts.push(`color:${col.hex}`);
  const deco = (childStyle['text-decoration-line'] || childStyle['text-decoration'] || '').trim();
  if (deco && deco !== 'none') parts.push(`text-decoration:${deco}`);
  const ff = firstFontFamily(childStyle['font-family']);
  if (ff && ff !== baseFont.family) parts.push(`font-family:${ff}`);
  return parts.join(';');
}

/**
 * Walk the inline subtree of `el`, returning both a plain-text string and an
 * HTML string with `<span style="…">` runs for inline children whose style
 * differs from `baseFont`. If NO child differs, `html` is null.
 *
 * @param {object} el - parsed element node
 * @param {object} baseFont - font descriptor for the parent (from fontFromStyle)
 * @param {string} mode - white-space mode ("normal" | "pre" | "pre-wrap" …)
 * @returns {{ text: string, html: string | null }}
 */
export function collectRichText(el, baseFont, mode) {
  let textAcc = '';
  let htmlAcc = '';
  let anyDiff = false;

  // Escape HTML entities for safe embedding inside span text content
  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Accumulate runs; each run is { style: string|null, text: string }
  // Adjacent runs with same style are merged before serialising.
  const runs = [];
  const pushRun = (styleStr, text) => {
    if (!text) return;
    if (runs.length > 0 && runs[runs.length - 1].style === styleStr) {
      runs[runs.length - 1].text += text;
    } else {
      runs.push({ style: styleStr, text });
    }
  };

  const walk = (n, inheritedStyle) => {
    if (typeof n.text === 'string') {
      // Raw text node
      textAcc += n.text;
      pushRun(null, escHtml(n.text));
      return;
    }
    if (n.tag === 'br') {
      textAcc += '\n';
      pushRun(null, '<br>');
      return;
    }
    const childStyle = n.__style || parseStyleAttribute(n.attrs?.style || '');
    const spanStyle = spanStyleForDiff(childStyle, baseFont);
    if (spanStyle) anyDiff = true;

    // Walk children with the child's style context
    const beforeLen = textAcc.length;
    const beforeHtmlLen = htmlAcc.length;
    // Collect child runs into a temporary list
    const savedRuns = runs.splice(0);
    for (const c of n.children || []) walk(c, childStyle);
    const childRuns = runs.splice(0);
    runs.push(...savedRuns);

    // Build child HTML fragment
    let childHtml = '';
    for (const r of childRuns) {
      if (r.style) {
        childHtml += `<span style="${r.style}">${r.text}</span>`;
      } else {
        childHtml += r.text;
      }
    }

    if (spanStyle) {
      // Wrap the child fragment in a span
      pushRun(null, `<span style="${spanStyle}">${childHtml}</span>`);
    } else {
      // No diff — push child runs back as-is so they can still merge
      for (const r of childRuns) pushRun(r.style, r.text);
    }
  };

  for (const c of el.children || []) walk(c, baseFont);

  // Serialise top-level runs
  for (const r of runs) {
    if (r.style) {
      htmlAcc += `<span style="${r.style}">${r.text}</span>`;
    } else {
      htmlAcc += r.text;
    }
  }

  const collapsed = collapseWhitespace(textAcc, mode);
  const text = mode === 'pre' || mode === 'pre-wrap' ? collapsed : collapsed.trim();
  const html = anyDiff ? htmlAcc : null;
  return { text, html };
}

function firstFontFamily(value) {
  if (typeof value !== "string") return null;
  const first = splitTopLevel(value)[0].trim().replace(/^["']|["']$/g, "");
  return first || null;
}

function parseFontWeight(value, semanticBold) {
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "bold" || v === "bolder") return 700;
    if (v === "normal") return 400;
    if (v === "lighter") return 300;
    const n = parseInt(v, 10);
    if (Number.isFinite(n)) return n;
  }
  return semanticBold ? 700 : 400;
}

export function normalizeLineHeight(value, fontSize = 16) {
  if (value == null || value === "" || value === "normal") return 1.25;

  let mult = null;
  if (typeof value === "number") {
    mult = value;
  } else if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (v === "normal") return 1.25;
    if (v.endsWith("%")) {
      mult = parseFloat(v) / 100;
    } else if (v.endsWith("px")) {
      const pxVal = parseFloat(v);
      mult = fontSize > 0 ? pxVal / fontSize : 1.25;
    } else if (v.endsWith("em") || v.endsWith("rem")) {
      mult = parseFloat(v);
    } else {
      const n = parseFloat(v);
      if (!Number.isFinite(n)) return 1.25;
      mult = n;
    }
  }

  if (mult == null || !Number.isFinite(mult)) return 1.25;

  // If mult was passed as a percentage like 120, 140, 150
  if (mult > 5) {
    if (fontSize > 0 && mult / fontSize <= 2.5) {
      mult = mult / fontSize;
    } else {
      mult = mult / 100;
    }
  }

  // Only clamp truly nonsensical values; legitimate designs can use 1.5–3.0 line height
  if (mult > 10 || mult < 0.5) {
    return 1.25;
  }

  return Math.round(mult * 100) / 100;
}

function lineHeightPercent(value, fontSize) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  return normalizeLineHeight(value, fontSize || 16);
}

function letterSpacingPercent(value, fontSize) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const v = String(value).trim();
  if (v === "normal") return 0;
  if (v.endsWith("px")) {
    const p = px(v);
    return p !== null ? `${p}px` : null;
  }
  const pc = percent(v);
  if (pc !== null) return pc;
  const p = px(v);
  if (p !== null) return `${p}px`;
  return null;
}

/** Inherit + override the running font context from an element's style. */
function fontFromStyle(style, parent, semantic) {
  const f = { ...parent };
  const family = firstFontFamily(style["font-family"]);
  if (family) f.family = family;
  const sizePx = px(style["font-size"]);
  if (sizePx !== null) f.size = sizePx;
  else {
    const pc = percent(style["font-size"]);
    if (pc !== null && parent.size) f.size = (pc / 100) * parent.size;
  }
  if (style["font-weight"] !== undefined || semantic.bold) {
    f.weight = parseFontWeight(style["font-weight"], semantic.bold);
  }
  if (semantic.italic) f.italic = true;
  else if (typeof style["font-style"] === "string") {
    f.italic = /italic|oblique/.test(style["font-style"]);
  }
  const lh = lineHeightPercent(style["line-height"], f.size);
  if (lh !== null) f.lineHeight = lh;
  const ls = letterSpacingPercent(style["letter-spacing"], f.size);
  if (ls !== null) f.letterSpacing = ls;
  const color = parseColor(style.color || "");
  if (color) f.color = color;
  if (typeof style["text-align"] === "string") {
    const a = style["text-align"].trim();
    if (["left", "right", "center", "justify"].includes(a)) f.alignX = a;
  }
  return f;
}

const DEFAULT_FONT = {
  family: null, size: 16, weight: 400, italic: false,
  lineHeight: null, letterSpacing: 0, color: null, alignX: "left",
};

function hasVisibleBox(style) {
  const bg = parseColor(style["background-color"] || "");
  if (bg && bg.opacity > 0) return true;
  // background-image is a text-clip effect (gradient text), NOT a visible box
  const isTextClip = style["background-clip"] === "text" || style["-webkit-background-clip"] === "text";
  if (typeof style["background-image"] === "string" && style["background-image"] !== "none" && !isTextClip) return true;
  if (parseBorders(style).length) return true;
  if (typeof style["box-shadow"] === "string" && style["box-shadow"] !== "none") return true;
  return false;
}

/**
 * Stage D test: can this element's whole subtree collapse into ONE
 * text node? All descendants must be inline text-level elements, the
 * element must not be a layout container (flex/grid) or a replaced /
 * form element, and it must not carry a visible box of its own (a
 * chip's background belongs to a frame, not to its label).
 */
export function isTextCollapsible(el, style) {
  if (!el || typeof el.text === "string") return false;
  const origTag = (el.attrs?.["paper-snapshot-original-tag"] || el.tag || "").toLowerCase();
  if (REPLACED_TAGS.has(el.tag) || FORM_TAGS.has(el.tag) || REPLACED_TAGS.has(origTag) || FORM_TAGS.has(origTag)) return false;
  if ((style["align-content"] || "").trim().toLowerCase() === "center") return false;
  const padEdges = parseBoxEdges(style, "padding");
  if ((padEdges.top || 0) > 0 || (padEdges.right || 0) > 0 || (padEdges.bottom || 0) > 0 || (padEdges.left || 0) > 0) {
    return false;
  }
  const display = style.display || "";
  if (display === "flex" || display === "inline-flex" || display === "grid" || display === "inline-grid") return false;
  if (display === "inline-block" || display === "block") {
    const hVal = px(style.height);
    const lhVal = px(style["line-height"]);
    if (hVal !== null && hVal > 0 && lhVal !== null && Math.abs(lhVal - hVal) <= 4) {
      return false;
    }
  }
  if (!el.children || el.children.length === 0) return false;
  if (hasVisibleBox(style)) return false;
  const allInline = (n) => {
    for (const c of n.children || []) {
      if (typeof c.text === "string") continue;
      const original = (c.attrs && c.attrs["paper-snapshot-original-tag"]) || c.tag;
      if (!INLINE_TEXT_TAGS.has(original.toLowerCase()) && !INLINE_TEXT_TAGS.has(c.tag)) return false;
      if (REPLACED_TAGS.has(c.tag)) return false;
      // A span can be semantically inline while still creating a layout box.
      // Clipboard snapshots use block spans for intentional line breaks and
      // relative/inline-block spans for gradient text and glow overlays.
      // Collapsing those layers into one rich-text node loses that geometry.
      const childStyle = c.__style || parseStyleAttribute(c.attrs?.style || "");
      const childDisplay = (childStyle.display || "inline").trim().toLowerCase();
      if (!["inline", "contents", ""].includes(childDisplay)) return false;
      if ((childStyle.position || "static").trim().toLowerCase() !== "static") return false;
      if (!allInline(c)) return false;
    }
    return true;
  };
  return allInline(el);
}

/**
 * A styled container still needs to remain a frame for its border, fill and
 * padding. When that frame contains only inline formatting, however, its
 * content must remain one rich-text child rather than a vertical stack of
 * separate text layers (for example: `A <a>link</a> thing.` in a footer).
 */
function hasInlineTextOnlyContent(el) {
  const visit = (node) => {
    if (typeof node?.text === "string") return true;
    if (!node?.tag || REPLACED_TAGS.has(node.tag) || FORM_TAGS.has(node.tag)) return false;
    const original = (node.attrs?.["paper-snapshot-original-tag"] || node.tag).toLowerCase();
    if (!INLINE_TEXT_TAGS.has(original) && !INLINE_TEXT_TAGS.has(node.tag)) return false;
    const nodeStyle = node.__style || parseStyleAttribute(node.attrs?.style || "");
    const display = (nodeStyle.display || "inline").trim().toLowerCase();
    if (!["inline", "contents", ""].includes(display)) return false;
    if ((nodeStyle.position || "static").trim().toLowerCase() !== "static") return false;
    return (node.children || []).every(visit);
  };
  const children = el?.children || [];
  return children.length > 0 && children.every(visit) && children.some((c) =>
    typeof c.text === "string" ? c.text.trim().length > 0 : true,
  );
}

/** Browser inline flow that mixes a native control and copy needs a row. */
function hasMixedInlineFlow(el) {
  let hasControl = false;
  const children = el?.children || [];
  if (!children.length) return false;
  for (const child of children) {
    if (typeof child.text === "string") continue;
    if (FORM_TAGS.has(child.tag)) {
      hasControl = true;
      continue;
    }
    const original = (child.attrs?.["paper-snapshot-original-tag"] || child.tag).toLowerCase();
    if (!INLINE_TEXT_TAGS.has(original) && !INLINE_TEXT_TAGS.has(child.tag)) return false;
  }
  return hasControl;
}

function isContainingBlock(style) {
  if (["relative", "absolute", "fixed", "sticky"].includes(style.position)) return true;
  if (typeof style.transform === "string" && style.transform !== "none") return true;
  return false;
}

// Keep imported CSS effects editable. A raw `filter` is faithfully rendered,
// but it used to be invisible to the Filters section in the inspector. Map
// the standard filter functions that the canvas already supports into its
// native model instead. Unknown functions deliberately remain untouched so
// importing a newer CSS effect never changes its appearance.
function parseSupportedFilters(value) {
  if (typeof value !== "string" || !value.trim() || value.trim().toLowerCase() === "none") return null;
  const filters = {};
  const matcher = /([a-z-]+)\(([^)]*)\)/gi;
  let match;
  let found = false;
  while ((match = matcher.exec(value))) {
    found = true;
    const name = match[1].toLowerCase();
    const input = match[2].trim().toLowerCase();
    const numeric = parseFloat(input);
    if (!Number.isFinite(numeric)) return null;
    if (name === "blur" && /px$/.test(input)) filters.blur = numeric;
    else if (name === "hue-rotate" && /deg$/.test(input)) filters.hueRotate = numeric;
    else if (["brightness", "contrast", "grayscale", "invert", "saturate", "sepia"].includes(name)) {
      filters[name] = /%$/.test(input) ? numeric : numeric * 100;
    } else return null;
  }
  return found && Object.keys(filters).length ? filters : null;
}

function applySupportedFilters(node, style) {
  const filters = parseSupportedFilters(style.filter || style["-webkit-filter"] || "");
  if (filters) node.filters = filters;
}

const HANDLED_PROPS = new Set([
  "display", "position", "top", "right", "bottom", "left", "inset",
  "inset-block-start", "inset-block-end", "inset-inline-start", "inset-inline-end",
  "width", "height", "box-sizing", "background-color", "background-image", "background",
  "border", "border-width", "border-style", "border-color", "border-radius",
  "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
  "box-shadow", "opacity", "mix-blend-mode", "overflow", "overflow-x", "overflow-y",
  "transform", "z-index", "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "flex-direction", "flex-wrap", "gap", "row-gap", "column-gap",
  "justify-content", "align-items", "font-family", "font-size", "font-weight",
  "font-style", "line-height", "letter-spacing", "color", "text-align",
  "text-decoration-line", "text-decoration",
  "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-underline-offset",
  "-webkit-font-smoothing", "-moz-osx-font-smoothing", "font-smoothing",
  // Filter effects
  "filter", "backdrop-filter", "-webkit-backdrop-filter",
  // Flex alignment extras
  "align-content", "align-self", "place-items", "place-content", "place-self",
  "flex-flow", "flex",
  // Grid extras
  "grid-area", "grid-template-areas", "grid-auto-rows", "grid-auto-columns", "grid-auto-flow",
  // Font extras
  "font-variant", "font-stretch",
  // Stacking
  "isolation",
]);

/** Apply an element's box styles to a frame/rect node. Returns nothing; records layout info. */
function applyBoxStyles(node, style, info, ctx = null, tag = "") {
  const fills = [];
  // background-image layers paint above background-color.
  const isTextClip = style["background-clip"] === "text" || style["-webkit-background-clip"] === "text";
  let bgLayers = !isTextClip ? parseBackgroundImage(style["background-image"]) : [];
  if (!bgLayers.length && typeof style.background === "string" && !isTextClip) {
    bgLayers = parseBackgroundImage(style.background);
    if (!bgLayers.length) {
      const cm = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|oklch\([^)]*\))/.exec(style.background);
      if (cm) {
        const c = parseColor(cm[1]);
        if (c && c.opacity > 0) fills.push(createPaint({ type: "solid", color: c.hex, opacity: c.opacity }));
      }
    }
  }
  for (const layer of bgLayers) {
    if (layer.type === "gradient") {
      fills.push(createPaint({ type: "gradient", gradient: layer.gradient }));
    } else if (layer.type === "image" && layer.src) {
      const imgFit = mapObjectFit(style["object-fit"]) || "fill";
      const paint = createPaint({ type: "image", image: { src: layer.src, fit: imgFit } });
      fills.push(paint);
      info.imagePaintIds.push(paint.id);
    }
  }
  const bg = parseColor(style["background-color"] || "");
  if (bg && bg.opacity > 0) fills.push(createPaint({ type: "solid", color: bg.hex, opacity: bg.opacity }));
  node.fills = fills;

  node.borders = parseBorders(style);
  const borderEdges = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const b of node.borders || []) {
    if (!b || !(b.width > 0)) continue;
    const sideKey = String(b.side || "").toLowerCase();
    if (sideKey === "all") {
      borderEdges.top = borderEdges.right = borderEdges.bottom = borderEdges.left = b.width;
    } else if (borderEdges[sideKey] !== undefined) {
      borderEdges[sideKey] = b.width;
    }
  }
  info.border = borderEdges;
  node.radius = parseRadius(style);
  const shadows = parseBoxShadow(style["box-shadow"]);
  node.shadows = shadows.outer;
  node.innerShadows = shadows.inner;
  const op = parseFloat(style.opacity);
  if (Number.isFinite(op)) node.opacity = Math.round(Math.min(1, Math.max(0, op)) * 100);
  const blend = BLEND_BY_CSS[(style["mix-blend-mode"] || "").trim()];
  if (blend) node.blendMode = blend;
  applySupportedFilters(node, style);
  const ov = (style.overflow || "").trim().toLowerCase();
  const ovX = (style["overflow-x"] || "").trim().toLowerCase();
  const ovY = (style["overflow-y"] || "").trim().toLowerCase();
  if (
    ov === "hidden" || ov === "clip" ||
    ovY === "hidden" || ovY === "clip" ||
    ((ovX === "hidden" || ovX === "clip") && (ovY === "hidden" || ovY === "clip")) ||
    ov.includes("hidden") || ov.includes("clip")
  ) {
    node.clipContent = true;
  }
  if (typeof style.transform === "string" && style.transform !== "none") {
    const rotDeg = parseTransformRotationDeg(style.transform);
    if (rotDeg !== null && Number.isFinite(rotDeg)) node.rotation = rotDeg;
  }

  // Sizing — layout-aware inference & resolved px.
  const display = (style.display || "").trim().toLowerCase();
  const rawW = (style.width || style["inline-size"] || "").trim().toLowerCase();
  const wPx = px(rawW);
  const wPc = percent(rawW);
  const minW = px(style["min-width"] || style["min-inline-size"]);
  const maxW = px(style["max-width"] || style["max-inline-size"]);
  const isPos = style.position === "absolute" || style.position === "fixed";
  const parentFlexDir = ctx?.parentFlexDir;
  const parentAlignItems = (ctx?.parentAlignItems || "stretch").toLowerCase();
  const alignSelf = (style["align-self"] || "auto").toLowerCase();
  const effectiveAlign = alignSelf !== "auto" ? alignSelf : parentAlignItems;
  const flexGrow = parseFloat(style["flex-grow"]);
  const flexGrowActive = Number.isFinite(flexGrow) && flexGrow >= 1;

  if (alignSelf && alignSelf !== "auto" && alignSelf !== "normal") {
    node.alignSelf = alignSelf;
  }
  if (rawW === "fit-content" || rawW === "max-content" || rawW === "min-content" || rawW === "fit" || rawW === "hug") {
    node.wMode = "Fit";
  } else if (wPc !== null && wPc >= 98) {
    // 100% width means fill parent
    node.wMode = "Fill";
    if (ctx?.parentContentW != null && !info.meas) {
      node.w = ctx.parentContentW;
    }
  } else if (rawW === "100%" || rawW === "100vw" || rawW === "fill") {
    node.wMode = "Fill";
    if (ctx?.parentContentW != null && !info.meas) {
      node.w = ctx.parentContentW;
    }
  } else if (wPx !== null) {
    node.w = Math.round(wPx * 100) / 100;
    node.wMode = "Fixed";
  } else if (wPc !== null) {
    node.w = wPc;
    node.wMode = "Relative";
    if (ctx?.parentContentW != null && !info.meas) {
      node.w = Math.round((ctx.parentContentW * wPc) / 100 * 100) / 100;
    }
  } else if (rawW === "auto" || rawW === "") {
    // Sizing inference based on parent layout, display, and positioning
    if (isPos) {
      const leftVal = px(style.left);
      const rightVal = px(style.right);
      if (leftVal !== null && rightVal !== null && ctx?.parentContentW != null) {
        node.w = Math.max(0, ctx.parentContentW - leftVal - rightVal);
        node.wMode = "Fixed";
      } else {
        node.wMode = "Fit";
      }
    } else if (parentFlexDir === "column") {
      // In flex column, cross-axis alignment defaults to stretch (fills container width)
      if (effectiveAlign === "stretch") {
        node.wMode = "Fill";
        if (ctx?.parentContentW != null && !info.meas) {
          const marginH = (info.margin?.left || 0) + (info.margin?.right || 0);
          node.w = Math.max(0, ctx.parentContentW - marginH);
        }
      } else {
        node.wMode = "Fit";
      }
    } else if (parentFlexDir === "row") {
      // In flex row, main axis is horizontal; flex-grow fills remaining space
      if (flexGrowActive) {
        node.wMode = "Fill";
      } else {
        node.wMode = "Fit";
      }
    } else if (ctx?.parentGridCols) {
      // Grid children stretch across their assigned track by default
      const justifySelf = (style["justify-self"] || ctx?.parentJustifyItems || "stretch").toLowerCase();
      if (justifySelf === "stretch") {
        node.wMode = "Fill";
      } else {
        node.wMode = "Fit";
      }
    } else if (display === "inline" || display === "inline-block" || display === "inline-flex" || (INLINE_TAGS.has(tag) && display !== "block" && display !== "flex" && display !== "grid")) {
      node.wMode = "Fit";
    } else if (BLOCK_TAGS.has(tag) || display === "block" || display === "flex" || display === "grid" || node.type === "frame") {
      // Block-level elements in normal flow fill the available parent content width
      node.wMode = "Fill";
      if (ctx?.parentContentW != null && !info.meas) {
        const marginH = (info.margin?.left || 0) + (info.margin?.right || 0);
        node.w = Math.max(0, ctx.parentContentW - marginH);
      }
    } else {
      node.wMode = "Fit";
    }
  } else {
    node.wMode = "Fit";
  }

  const rawH = (style.height || style["block-size"] || "").trim().toLowerCase();
  const hPx = px(rawH);
  const hPc = percent(rawH);
  const minH = px(style["min-height"] || style["min-block-size"]);
  const maxH = px(style["max-height"] || style["max-block-size"]);

  if (rawH === "fit-content" || rawH === "max-content" || rawH === "min-content" || rawH === "fit" || rawH === "hug") {
    node.hMode = "Fit";
  } else if (hPc !== null && hPc >= 98) {
    node.hMode = "Fill";
    if (ctx?.parentContentH != null && !info.meas) node.h = ctx.parentContentH;
  } else if (rawH === "100%" || rawH === "100vh" || rawH === "fill") {
    node.hMode = "Fill";
    if (ctx?.parentContentH != null && !info.meas) node.h = ctx.parentContentH;
  } else if (hPx !== null) {
    node.h = Math.round(hPx * 100) / 100;
    node.hMode = "Fixed";
  } else if (hPc !== null) {
    node.h = hPc;
    node.hMode = "Relative";
    if (ctx?.parentContentH != null && !info.meas) node.h = Math.round((ctx.parentContentH * hPc) / 100 * 100) / 100;
  } else if (rawH === "auto" || rawH === "") {
    if (parentFlexDir === "column" && flexGrowActive && !isPos) {
      node.hMode = "Fill";
    } else {
      node.hMode = "Fit";
    }
  } else {
    node.hMode = "Fit";
  }

  // Render-pass measurements (browser imports - GROUND TRUTH):
  // When browser measurement is available, capture the exact rendered geometry!
  if (info.meas) {
    if (typeof info.meas.w === "number" && info.meas.w >= 0) {
      node.w = Math.round(info.meas.w * 100) / 100;
    }
    if (typeof info.meas.h === "number" && info.meas.h >= 0) {
      node.h = Math.round(info.meas.h * 100) / 100;
    }
    if (!node.wMode) node.wMode = "Fixed";
    if (!node.hMode) node.hMode = "Fixed";
  }

  // Min / max dimension clamping and constraints
  if (minW !== null) {
    node.minWidth = minW;
    if (typeof node.w === "number" && node.w < minW) node.w = minW;
  }
  if (maxW !== null) {
    node.maxWidth = maxW;
    if (typeof node.w === "number" && node.w > maxW) {
      node.w = maxW;
      if (ctx?.parentContentW != null && maxW < ctx.parentContentW - 2) {
        node.wMode = "Fixed";
      }
    }
  }
  if (minH !== null) {
    node.minHeight = minH;
    if (typeof node.h === "number" && node.h < minH) node.h = minH;
  }
  if (maxH !== null) {
    node.maxHeight = maxH;
    if (typeof node.h === "number" && node.h > maxH) node.h = maxH;
  }
  const hasResolvedW = Boolean(info.meas?.w > 0 || wPx !== null);
  const hasResolvedH = Boolean(info.meas?.h > 0 || hPx !== null);
  if (hasResolvedW && hasResolvedH) {
    node.radius = parseRadius(style, { w: node.w, h: node.h });
  }
  if (info?.centerX) node.centerX = true;
  if (info?.centerY) node.centerY = true;
  const effDisplay = display || info.meas?.computedDisplay || "";
  if (effDisplay === "flex" || effDisplay === "inline-flex" || effDisplay.includes("flex")) {
    const flex = defaultFlex();
    const dir = (style["flex-direction"] || info.meas?.computedFlexDirection || "row").trim();
    flex.direction = dir.startsWith("column") ? "column" : "row";
    flex.reverse = dir.endsWith("-reverse");
    flex.wrap = (style["flex-wrap"] || info.meas?.computedFlexWrap || "").startsWith("wrap");
    const gapParts = typeof style.gap === "string" ? style.gap.trim().split(/\s+/).map((t) => px(t)) : [];
    const rowGap = px(style["row-gap"]) ?? px(info.meas?.computedRowGap) ?? gapParts[0] ?? null;
    const colGap = px(style["column-gap"]) ?? px(info.meas?.computedColumnGap) ?? gapParts[1] ?? gapParts[0] ?? null;
    const mainGap = flex.direction === "column" ? rowGap : colGap;
    if (mainGap !== null) flex.gap = { value: mainGap, tokenId: null };
    const rawJustify = (style["justify-content"] || info.meas?.computedJustifyContent || "").trim();
    const justify = {
      "flex-start": "start",
      start: "start",
      center: "center",
      "flex-end": "end",
      end: "end",
      "space-between": "space-between",
      "space-around": "space-around",
      "space-evenly": "space-evenly",
    }[rawJustify];
    if (justify) flex.alignMain = justify;
    const rawAlign = (style["align-items"] || info.meas?.computedAlignItems || "").trim();
    const align = {
      "flex-start": "start",
      start: "start",
      center: "center",
      "flex-end": "end",
      end: "end",
      stretch: "stretch",
      normal: "stretch",
      baseline: "baseline",
    }[rawAlign];
    flex.alignCross = align || "stretch";
    const pad = parseBoxEdges(style, "padding");
    for (const side of BORDER_SIDES) {
      if (pad[side] !== null) flex.padding[side] = { value: pad[side], tokenId: null };
    }
    node.flex = flex;
    info.isFlex = true;
  } else if (effDisplay === "grid" || effDisplay === "inline-grid" || effDisplay.includes("grid")) {
    const pad = parseBoxEdges(style, "padding");
    node.grid = {
      mode: "grid",
      display: effDisplay.includes("inline") ? "inline-grid" : "grid",
      columns: style["grid-template-columns"] || info.meas?.computedGridTemplateColumns || "repeat(2, 1fr)",
      rows: style["grid-template-rows"] || info.meas?.computedGridTemplateRows || "auto",
      autoFlow: style["grid-auto-flow"] || info.meas?.computedGridAutoFlow || "row",
      autoColumns: style["grid-auto-columns"] || "auto",
      autoRows: style["grid-auto-rows"] || "auto",
      columnGap: px(style["column-gap"]) ?? px(info.meas?.computedColumnGap) ?? px(style.gap) ?? 0,
      rowGap: px(style["row-gap"]) ?? px(info.meas?.computedRowGap) ?? px(style.gap) ?? 0,
      gap: px(style.gap) ?? px(style["column-gap"]) ?? 0,
      justifyItems: style["justify-items"] || "stretch",
      alignItems: style["align-items"] || "stretch",
      justifyContent: style["justify-content"] || "start",
      alignContent: style["align-content"] || "start",
      areas: style["grid-template-areas"] || "",
      padding: {
        t: pad.top ?? 0,
        r: pad.right ?? 0,
        b: pad.bottom ?? 0,
        l: pad.left ?? 0,
        h: pad.left ?? 0,
        v: pad.top ?? 0,
      },
    };
    info.isGrid = true;
    info.grid = {
      templateColumns: node.grid.columns,
      rowGap: node.grid.rowGap,
      colGap: node.grid.columnGap,
    };
  }

  // Child grid item placement
  if (
    style["grid-column"] ||
    style["grid-column-start"] ||
    style["grid-column-end"] ||
    style["grid-row"] ||
    style["grid-row-start"] ||
    style["grid-row-end"] ||
    style["grid-area"] ||
    style["justify-self"] ||
    style["align-self"] ||
    style["order"]
  ) {
    node.gridLayout = {
      gridColumn: style["grid-column"] || undefined,
      gridColumnStart: style["grid-column-start"] || undefined,
      gridColumnEnd: style["grid-column-end"] || undefined,
      gridRow: style["grid-row"] || undefined,
      gridRowStart: style["grid-row-start"] || undefined,
      gridRowEnd: style["grid-row-end"] || undefined,
      gridArea: style["grid-area"] || undefined,
      justifySelf: style["justify-self"] || undefined,
      alignSelf: style["align-self"] || undefined,
      order: style["order"] ? parseInt(style["order"], 10) : undefined,
    };
  }

  if (info.padding.top || info.padding.right || info.padding.bottom || info.padding.left) {
    node.padding = {
      t: info.padding.top || 0,
      r: info.padding.right || 0,
      b: info.padding.bottom || 0,
      l: info.padding.left || 0,
      h: info.padding.left || 0,
      v: info.padding.top || 0,
    };
  }
  assignNodeMargin(node, info);

  node.rawStyle = collectRawStyle(style, HANDLED_PROPS, tag, Boolean(info.meas));
}

function assignNodeMargin(node, info) {
  if (!node || !info?.margin) return;
  const mAuto = info.margin.auto || {};
  const hasAutoMargin = Boolean(mAuto.top || mAuto.right || mAuto.bottom || mAuto.left);
  if (info.margin.top || info.margin.right || info.margin.bottom || info.margin.left || hasAutoMargin) {
    node.margin = {
      t: mAuto.top ? "auto" : (info.margin.top || 0),
      r: mAuto.right ? "auto" : (info.margin.right || 0),
      b: mAuto.bottom ? "auto" : (info.margin.bottom || 0),
      l: mAuto.left ? "auto" : (info.margin.left || 0),
      h: mAuto.left && mAuto.right ? "auto" : (info.margin.left || 0),
      v: mAuto.top && mAuto.bottom ? "auto" : (info.margin.top || 0),
      ...(hasAutoMargin
        ? {
            autoH: Boolean(mAuto.left && mAuto.right),
            autoV: Boolean(mAuto.top && mAuto.bottom),
            auto: { ...mAuto },
          }
        : {}),
    };
  }
}

const SINGLE_LINE_CONTROL_TAGS = new Set(["button", "kbd", "a", "summary", "option"]);

function isSingleLineControl(el) {
  if (!el || typeof el !== "object") return false;
  const orig = (el.attrs?.["paper-snapshot-original-tag"] || el.tag || "").toLowerCase();
  return SINGLE_LINE_CONTROL_TAGS.has(orig);
}

function makeTextNode(text, font, style, el, conv, opts = {}) {
  const inheritSize = opts.size !== false;
  const node = createNode("text", { fills: [] });
  applySupportedFilters(node, style);
  const deco = `${style["text-decoration-line"] || ""} ${style["text-decoration"] || ""}`;
  const transform = (font.textTransform || style["text-transform"] || "").trim().toLowerCase();
  let content = text;
  if (transform === "uppercase") content = content.toUpperCase();
  else if (transform === "lowercase") content = content.toLowerCase();

  const rawWs = (style["white-space"] || font.whiteSpace || "").trim().toLowerCase();
  const fs = font.size || 16;
  const lh = typeof font.lineHeight === "number" ? font.lineHeight : 1.25;
  const measSingleLine = !opts.meas || opts.meas.h <= fs * lh * 1.55;
  const isControlNoWrap = (isSingleLineControl(el) || Boolean(opts.parentControl)) && !content.includes("\n") && measSingleLine;
  const isExplicitNowrap = rawWs === "nowrap" || rawWs === "pre" || isControlNoWrap;

  node.text = {
    ...(node.text || {}),
    content,
    wrap: isExplicitNowrap ? "none" : "wrap",
    fontFamily: font.family || node.text?.fontFamily || "Inter",
    fontWeight: font.weight,
    fontSize: font.size,
    fontStyle: font.italic ? "Italic" : "Regular",
    lineHeight: font.lineHeight ?? node.text?.lineHeight ?? 1.25,
    letterSpacing: font.letterSpacing,
    alignX: font.alignX,
    underline: deco.includes("underline") || conv.semantic.underline,
    textTransform: transform || undefined,
    truncation: style["text-overflow"] === "ellipsis" || Boolean(conv.semantic?.truncate) || undefined,
  };

  // Apply rich-text HTML runs if provided
  if (opts.html) {
    node.text.html = opts.html;
  }

  // --- Gradient text detection: background-clip:text + background-image:gradient ---
  const isTextClip = style["background-clip"] === "text" || style["-webkit-background-clip"] === "text";
  const bgImage = style["background-image"] || "";
  const hasGradient = bgImage && bgImage !== "none" && (bgImage.includes("gradient(") || bgImage.includes("-gradient("));

  if (isTextClip && hasGradient) {
    // Parse the gradient and use it as the text node fill
    const bgLayers = parseBackgroundImage(bgImage);
    const gradFills = [];
    for (const layer of bgLayers) {
      if (layer.type === "gradient") {
        gradFills.push(createPaint({ type: "gradient", gradient: layer.gradient }));
      }
    }
    if (gradFills.length > 0) {
      node.fills = gradFills;
      // Store background-clip + text-fill-color in rawStyle so CanvasNode applies them
      node.rawStyle = {
        ...(node.rawStyle || {}),
        "background-clip": "text",
        "-webkit-background-clip": "text",
        "-webkit-text-fill-color": "transparent",
      };
      // Collect any mask-image / clip-path / other visual extras
      const extraRaw = collectRawStyle(style, HANDLED_PROPS, el?.tag);
      if (extraRaw) {
        node.rawStyle = { ...extraRaw, ...node.rawStyle };
      }
    } else {
      // Gradient parse failed — fall back to solid color
      if (font.color && font.color.opacity > 0) {
        node.fills = [createPaint({ type: "solid", color: font.color.hex, opacity: font.color.opacity })];
      }
    }
  } else if (font.color && font.color.opacity > 0) {
    node.fills = [createPaint({ type: "solid", color: font.color.hex, opacity: font.color.opacity })];
  } else if (font.color) {
    node.fills = [createPaint({ type: "solid", color: font.color.hex, opacity: font.color.opacity })];
  }

  if (inheritSize) {
    const wPx = px(style.width);
    const hPx = px(style.height);
    if (wPx !== null) {
      node.w = Math.round(wPx * 100) / 100;
      node.wMode = "Fixed";
    } else {
      if (opts.meas) node.w = Math.round(opts.meas.w * 100) / 100;
      node.wMode = "Fit";
    }
    if (hPx !== null) {
      node.h = Math.round(hPx * 100) / 100;
      node.hMode = "Fixed";
    } else {
      if (opts.meas) node.h = Math.round(opts.meas.h * 100) / 100;
      node.hMode = "Fit";
    }
    if (!isTextClip) {
      // Only collect rawStyle here if not already set by gradient text path above
      node.rawStyle = collectRawStyle(style, HANDLED_PROPS, el?.tag);
    }
  } else {
    if (opts.meas) {
      node.w = Math.round(opts.meas.w * 100) / 100;
      node.h = Math.round(opts.meas.h * 100) / 100;
    }
    node.wMode = "Fit";
    node.hMode = "Fit";
    if (!isTextClip) {
      node.rawStyle = collectRawStyle(style, HANDLED_PROPS, el?.tag);
    }
  }
  const rawExtra = collectRawStyle(style, HANDLED_PROPS, el?.tag);
  if (rawExtra) {
    node.rawStyle = { ...(rawExtra || {}), ...(node.rawStyle || {}) };
  }
  const op = parseFloat(style.opacity);
  node.opacity = Number.isFinite(op) ? Math.round(Math.min(1, Math.max(0, op)) * 100) : (node.opacity ?? 100);
  if (el && el.__placeholder) node.opacity = Math.round(node.opacity * 0.5);
  return node;
}

const FORM_LABELS = { input: "Input", select: "Select", textarea: "Text Area", button: "Button" };

function convertShapeToPathData(c) {
  const tag = (c.tag || "").toLowerCase();
  if (tag === "path") {
    return c.attrs?.d || "";
  }
  if (tag === "polygon") {
    const coords = (c.attrs?.points || "").trim().match(/-?[\d.]+(?:e-?\d+)?/gi);
    if (coords && coords.length >= 4) {
      let d = `M ${coords[0]} ${coords[1]}`;
      for (let i = 2; i < coords.length - 1; i += 2) {
        d += ` L ${coords[i]} ${coords[i + 1]}`;
      }
      return d + " Z";
    }
    return "";
  }
  if (tag === "polyline") {
    const coords = (c.attrs?.points || "").trim().match(/-?[\d.]+(?:e-?\d+)?/gi);
    if (coords && coords.length >= 4) {
      let d = `M ${coords[0]} ${coords[1]}`;
      for (let i = 2; i < coords.length - 1; i += 2) {
        d += ` L ${coords[i]} ${coords[i + 1]}`;
      }
      return d;
    }
    return "";
  }
  if (tag === "line") {
    const x1 = parseFloat(c.attrs?.x1) || 0;
    const y1 = parseFloat(c.attrs?.y1) || 0;
    const x2 = parseFloat(c.attrs?.x2) || 0;
    const y2 = parseFloat(c.attrs?.y2) || 0;
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  if (tag === "rect") {
    const x = parseFloat(c.attrs?.x) || 0;
    const y = parseFloat(c.attrs?.y) || 0;
    const rw = parseFloat(c.attrs?.width) || 0;
    const rh = parseFloat(c.attrs?.height) || 0;
    const rx = parseFloat(c.attrs?.rx) || 0;
    const ry = parseFloat(c.attrs?.ry) || rx || 0;
    if (rw > 0 && rh > 0) {
      if (rx > 0 || ry > 0) {
        const effRx = Math.min(rx || ry, rw / 2);
        const effRy = Math.min(ry || rx, rh / 2);
        return `M ${x + effRx} ${y} h ${rw - 2 * effRx} a ${effRx} ${effRy} 0 0 1 ${effRx} ${effRy} v ${rh - 2 * effRy} a ${effRx} ${effRy} 0 0 1 -${effRx} ${effRy} h -${rw - 2 * effRx} a ${effRx} ${effRy} 0 0 1 -${effRx} -${effRy} v -${rh - 2 * effRy} a ${effRx} ${effRy} 0 0 1 ${effRx} -${effRy} Z`;
      }
      return `M ${x} ${y} h ${rw} v ${rh} h -${rw} Z`;
    }
    return "";
  }
  if (tag === "circle") {
    const cx = parseFloat(c.attrs?.cx) || 0;
    const cy = parseFloat(c.attrs?.cy) || 0;
    const r = parseFloat(c.attrs?.r) || 0;
    if (r > 0) {
      return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 -${2 * r} 0 Z`;
    }
    return "";
  }
  if (tag === "ellipse") {
    const cx = parseFloat(c.attrs?.cx) || 0;
    const cy = parseFloat(c.attrs?.cy) || 0;
    const rx = parseFloat(c.attrs?.rx) || 0;
    const ry = parseFloat(c.attrs?.ry) || 0;
    if (rx > 0 && ry > 0) {
      return `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 -${2 * rx} 0 Z`;
    }
    return "";
  }
  return "";
}

function buildSvgChildren(parentEl, parentNode, conv, inherited = {}) {
  if (!parentEl || !parentEl.children) return;

  for (const childEl of parentEl.children) {
    if (!childEl || typeof childEl.text === "string") continue;
    const tag = (childEl.tag || "").toLowerCase();
    if (tag === "defs" || tag === "clippath" || tag === "mask" || tag === "style" || tag === "title" || tag === "desc" || tag === "metadata") {
      continue;
    }

    const cStyle = parseStyleAttribute(childEl.attrs?.style || "");
    const attrs = childEl.attrs || {};

    const rawFill = attrs.fill ?? cStyle.fill ?? inherited.fill;
    const rawStroke = attrs.stroke ?? cStyle.stroke ?? inherited.stroke;
    const rawStrokeWidth = attrs["stroke-width"] ?? cStyle["stroke-width"] ?? inherited.strokeWidth;
    const strokeLinecap = attrs["stroke-linecap"] ?? cStyle["stroke-linecap"] ?? inherited.strokeLinecap ?? "round";
    const strokeLinejoin = attrs["stroke-linejoin"] ?? cStyle["stroke-linejoin"] ?? inherited.strokeLinejoin ?? "round";
    const fillRule = attrs["fill-rule"] ?? cStyle["fill-rule"] ?? inherited.fillRule ?? "nonzero";
    const clipRule = attrs["clip-rule"] ?? cStyle["clip-rule"] ?? inherited.clipRule;
    const transform = attrs.transform ?? cStyle.transform ?? null;
    const rawOpacity = attrs.opacity ?? cStyle.opacity ?? inherited.opacity;
    const opacity = rawOpacity != null ? parseFloat(rawOpacity) : 1;

    let fill = rawFill;
    let stroke = rawStroke;
    if (fill === "none" || fill === "transparent") fill = null;
    if (stroke === "none" || stroke === "transparent") stroke = null;
    if (fill === "currentColor") fill = inherited.color || "#18181B";
    if (stroke === "currentColor") stroke = inherited.color || "#18181B";

    const parsedFill = fill ? (parseColor(fill)?.hex || fill) : null;
    const parsedStroke = stroke ? (parseColor(stroke)?.hex || stroke) : null;
    const strokeWidth = parseFloat(rawStrokeWidth) || (parsedStroke ? 1.3 : 0);

    const hasExplicitStroke = Boolean(
      (attrs.stroke && attrs.stroke !== "none" && attrs.stroke !== "transparent") ||
      (cStyle.stroke && cStyle.stroke !== "none" && cStyle.stroke !== "transparent")
    );
    const hasVisibleStroke = Boolean(parsedStroke && strokeWidth > 0 && stroke !== "none" && stroke !== "transparent");
    const isTransparentFill = !fill || fill === "none" || fill === "transparent" || attrs.fill === "none" || cStyle.fill === "none" || (parsedFill && parseColor(parsedFill)?.opacity === 0);

    if (tag === "rect" && isTransparentFill && !hasVisibleStroke && !hasExplicitStroke) {
      // Invisible SVG bounding-box / viewBox click target (e.g. <rect width="24" height="24" fill="none" />).
      // The parent <svg> already carries the width, height, and viewBox.
      // Skip generating an artificial "Rectangle" child layer!
      continue;
    }

    const childStyles = {
      ...inherited,
      fill: rawFill,
      stroke: rawStroke,
      strokeWidth: rawStrokeWidth,
      strokeLinecap,
      strokeLinejoin,
      fillRule,
      clipRule,
      opacity,
    };

    if (tag === "g") {
      const groupNode = createNode("group", {
        parentId: parentNode.id,
        childIds: [],
        position: { x: 0, y: 0 },
        size: {
          w: { kind: "fixed", px: parentNode.w || 24 },
          h: { kind: "fixed", px: parentNode.h || 24 },
        },
        transform: transform || undefined,
        fillRule,
        clipRule: clipRule || undefined,
        style: {
          opacity: Number.isFinite(opacity) ? opacity : 1,
          fill: parsedFill ? { kind: "solid", color: parsedFill } : null,
          stroke: parsedStroke ? { width: strokeWidth, paint: { kind: "solid", color: parsedStroke, alpha: 1 } } : null,
        },
      });
      if (attrs.id) {
        const clean = attrs.id.replace(/^#/, "");
        groupNode.name = clean.charAt(0).toUpperCase() + clean.slice(1);
      }
      conv.byId.set(groupNode.id, groupNode);
      conv.all.push(groupNode);
      parentNode.childIds.push(groupNode.id);

      buildSvgChildren(childEl, groupNode, conv, childStyles);
      continue;
    }

    const d = convertShapeToPathData(childEl);
    if (!d) continue;

    let nodeName = tag === "polygon" ? "Polygon" : (tag === "circle" ? "Circle" : (tag === "rect" ? "Rectangle" : "Path"));
    if (attrs.id) {
      const clean = attrs.id.replace(/^#/, "");
      nodeName = clean.charAt(0).toUpperCase() + clean.slice(1);
    }

    // Default fill if neither fill nor stroke is given, unless explicitly set to none
    const isExplicitNoneFill = rawFill === "none" || rawFill === "transparent" || cStyle.fill === "none";
    const effectiveFill = isExplicitNoneFill ? null : (parsedFill || (parsedStroke ? null : (inherited.color || "#18181B")));

    if (!effectiveFill && !hasVisibleStroke) {
      // Shape has neither visible fill nor visible stroke
      continue;
    }

    const childNode = createNode(tag === "polygon" ? "polygon" : "path", {
      name: nodeName,
      parentId: parentNode.id,
      childIds: [],
      position: { x: 0, y: 0 },
      size: {
        w: { kind: "fixed", px: parentNode.w || 24 },
        h: { kind: "fixed", px: parentNode.h || 24 },
      },
      viewBox: parentNode.viewBox || inherited.viewBox || undefined,
      d,
      fillRule,
      clipRule: clipRule || undefined,
      strokeLinecap,
      strokeLinejoin,
      transform: transform || undefined,
      fill: effectiveFill || "none",
      stroke: parsedStroke || undefined,
      strokeWidth: parsedStroke ? strokeWidth : 0,
      style: {
        fill: effectiveFill ? { kind: "solid", color: effectiveFill } : null,
        stroke: parsedStroke ? { width: strokeWidth, paint: { kind: "solid", color: parsedStroke, alpha: 1 } } : null,
        opacity: Number.isFinite(opacity) ? opacity : 1,
        fillRule,
        clipRule: clipRule || undefined,
      },
    });

    conv.byId.set(childNode.id, childNode);
    conv.all.push(childNode);
    parentNode.childIds.push(childNode.id);
  }
}

export function pickSrcsetUrl(srcset) {
  if (typeof srcset !== "string" || !srcset.trim()) return "";
  const candidates = [];
  for (const part of srcset.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const tokens = trimmed.split(/\s+/);
    const url = tokens[0];
    if (!url) continue;
    const desc = tokens[1] || "";
    const wMatch = /^(\d+(?:\.\d+)?)w$/i.exec(desc);
    const xMatch = /^(\d+(?:\.\d+)?)x$/i.exec(desc);
    const score = wMatch ? parseFloat(wMatch[1]) : (xMatch ? parseFloat(xMatch[1]) * 1000 : 1);
    candidates.push({ url, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.url || "";
}

function pickImageSource(el, ctx = null) {
  const direct = (el?.attrs?.src || "").trim();
  if (direct) return direct;
  const lazy = (el?.attrs?.["data-src"] || el?.attrs?.["data-lazy-src"] || el?.attrs?.["data-original"] || "").trim();
  if (lazy) return lazy;
  const fromSrcset = pickSrcsetUrl(el?.attrs?.srcset || el?.attrs?.["data-srcset"] || "");
  if (fromSrcset) return fromSrcset;
  if (Array.isArray(ctx?.pictureSources)) {
    for (const s of ctx.pictureSources) {
      if (s) return s;
    }
  }
  return "";
}

function buildElement(el, ctx, conv) {
  if (!el || !el.tag) return null;
  const tag = el.tag;
  if (DROP_TAGS.has(tag)) return null;
  const style = el.__style || parseStyleAttribute(el.attrs?.style || "");
  const meas = conv.measurements ? conv.measurements.get(el) || null : null;

  // Supplement missing styles from browser computed measurement metrics BEFORE
  // font, padding, visibility, and box styles are evaluated.
  if (meas) {
    const rawBg = String(style.background || "").trim().toLowerCase();
    const hasExplicitTransparentBg = rawBg === "none" || rawBg === "transparent" || style["background-color"] === "transparent";
    const compBg = String(meas.computedBackgroundColor || "").trim();
    const compBgLow = compBg.toLowerCase();
    const isUaButtonFace =
      (tag === "button" || el.attrs?.["paper-snapshot-original-tag"] === "button") &&
      (compBgLow === "rgb(239, 239, 239)" ||
        compBgLow === "rgb(240, 240, 240)" ||
        compBgLow === "#efefef" ||
        compBgLow === "#f0f0f0" ||
        compBgLow === "buttonface");
    if (
      !style["background-color"] &&
      !hasExplicitTransparentBg &&
      !isUaButtonFace &&
      compBg &&
      compBgLow !== "rgba(0, 0, 0, 0)" &&
      compBgLow !== "transparent"
    ) {
      style["background-color"] = compBg;
    }
    const isPaper = Boolean(el.attrs && (el.attrs["paper-snapshot-original-tag"] || el.attrs["data-paper-snapshot"]));
    if (!isPaper && !style["border-width"] && !style.border) {
      const sideSpecs = [
        ["top", "Top"],
        ["right", "Right"],
        ["bottom", "Bottom"],
        ["left", "Left"],
      ];
      for (const [low, cap] of sideSpecs) {
        if (style[`border-${low}-width`] || style[`border-${low}`]) continue;
        const bw = meas[`computedBorder${cap}Width`];
        const bs = meas[`computedBorder${cap}Style`] ?? (low === "top" ? undefined : meas.computedBorderTopStyle);
        const bc = meas[`computedBorder${cap}Color`];
        if (bw && bw !== "0px" && bs && bs !== "none" && bs !== "hidden") {
          style[`border-${low}-width`] = bw;
          style[`border-${low}-style`] = bs;
          if (bc) style[`border-${low}-color`] = bc;
        }
      }
    }
    const anyRadius = [
      meas.computedBorderTopLeftRadius,
      meas.computedBorderTopRightRadius,
      meas.computedBorderBottomRightRadius,
      meas.computedBorderBottomLeftRadius,
    ].some((r) => r && r !== "0px");
    if (!style["border-radius"] && anyRadius) {
      if (meas.computedBorderTopLeftRadius && !style["border-top-left-radius"]) {
        style["border-top-left-radius"] = meas.computedBorderTopLeftRadius;
      }
      if (meas.computedBorderTopRightRadius && !style["border-top-right-radius"]) {
        style["border-top-right-radius"] = meas.computedBorderTopRightRadius;
      }
      if (meas.computedBorderBottomRightRadius && !style["border-bottom-right-radius"]) {
        style["border-bottom-right-radius"] = meas.computedBorderBottomRightRadius;
      }
      if (meas.computedBorderBottomLeftRadius && !style["border-bottom-left-radius"]) {
        style["border-bottom-left-radius"] = meas.computedBorderBottomLeftRadius;
      }
    }
    if (!style["box-shadow"] && meas.computedBoxShadow && meas.computedBoxShadow !== "none") {
      style["box-shadow"] = meas.computedBoxShadow;
    }
    if (!style["max-width"] && meas.computedMaxWidth && meas.computedMaxWidth !== "none") {
      style["max-width"] = meas.computedMaxWidth;
    }
    if (!style["min-width"] && meas.computedMinWidth && meas.computedMinWidth !== "auto" && meas.computedMinWidth !== "0px") {
      style["min-width"] = meas.computedMinWidth;
    }
    const curPadEdges = parseBoxEdges(style, "padding");
    const pSides = [
      ["top", "computedPaddingTop"],
      ["right", "computedPaddingRight"],
      ["bottom", "computedPaddingBottom"],
      ["left", "computedPaddingLeft"],
    ];
    for (const [side, mKey] of pSides) {
      if (curPadEdges[side] === null && meas[mKey] != null && meas[mKey] !== "0px" && meas[mKey] !== 0) {
        style[`padding-${side}`] = typeof meas[mKey] === "number" ? `${meas[mKey]}px` : String(meas[mKey]);
      }
    }
    if (
      !style.padding &&
      !style["padding-top"] &&
      !style["padding-right"] &&
      !style["padding-bottom"] &&
      !style["padding-left"] &&
      meas.computedPadding &&
      meas.computedPadding !== "0px"
    ) {
      style.padding = meas.computedPadding;
    }
    const curMarginEdges = parseBoxEdges(style, "margin");
    const mSides = [
      ["top", "computedMarginTop"],
      ["right", "computedMarginRight"],
      ["bottom", "computedMarginBottom"],
      ["left", "computedMarginLeft"],
    ];
    for (const [side, mKey] of mSides) {
      if (!curMarginEdges.auto[side] && curMarginEdges[side] === null && meas[mKey] != null && meas[mKey] !== "0px" && meas[mKey] !== 0) {
        style[`margin-${side}`] = typeof meas[mKey] === "number" ? `${meas[mKey]}px` : String(meas[mKey]);
      }
    }
    if (!style["text-align"] && meas.computedTextAlign) {
      const ta = String(meas.computedTextAlign).trim().toLowerCase();
      style["text-align"] =
        ta === "start" ? "left" : ta === "end" ? "right" : ta === "-webkit-center" ? "center" : ta;
    }
    if (!style["align-content"] && meas.computedAlignContent && meas.computedAlignContent !== "normal") {
      style["align-content"] = meas.computedAlignContent;
    }
    if (!style["font-family"] && meas.computedFontFamily) {
      style["font-family"] = meas.computedFontFamily;
    }
    if (!style["font-size"] && meas.computedFontSize) {
      style["font-size"] = meas.computedFontSize;
    }
    if (!style["font-weight"] && meas.computedFontWeight) {
      style["font-weight"] = meas.computedFontWeight;
    }
    if (!style["line-height"] && meas.computedLineHeight && meas.computedLineHeight !== "normal") {
      style["line-height"] = meas.computedLineHeight;
    }
    if (!style.color && meas.computedColor) {
      style.color = meas.computedColor;
    }
    if (!style["letter-spacing"] && meas.computedLetterSpacing && meas.computedLetterSpacing !== "normal") {
      style["letter-spacing"] = meas.computedLetterSpacing;
    }
    if (!style["white-space"] && meas.computedWhiteSpace && meas.computedWhiteSpace !== "normal") {
      style["white-space"] = meas.computedWhiteSpace;
    }
    if (!style.gap && !style["row-gap"] && !style["column-gap"] && meas.computedGap && meas.computedGap !== "normal" && meas.computedGap !== "0px") {
      style.gap = meas.computedGap;
    }
    if (!style.overflow && !style["overflow-x"] && !style["overflow-y"]) {
      if (meas.computedOverflowX === "hidden" || meas.computedOverflowX === "clip") {
        style["overflow-x"] = meas.computedOverflowX;
      }
      if (meas.computedOverflowY === "hidden" || meas.computedOverflowY === "clip") {
        style["overflow-y"] = meas.computedOverflowY;
      }
    }
    if (!style.opacity && meas.computedOpacity && meas.computedOpacity !== "1") {
      style.opacity = meas.computedOpacity;
    }
    if (!style["background-image"] && !style.background && meas.computedBackgroundImage && meas.computedBackgroundImage !== "none") {
      style["background-image"] = meas.computedBackgroundImage;
    }
    if (!style["background-clip"] && !style["-webkit-background-clip"] && meas.computedBackgroundClip === "text") {
      style["background-clip"] = "text";
      style["-webkit-background-clip"] = "text";
    }
    if (!style["backdrop-filter"] && !style["-webkit-backdrop-filter"] && meas.computedBackdropFilter && meas.computedBackdropFilter !== "none") {
      style["backdrop-filter"] = meas.computedBackdropFilter;
    }
    if (!style.filter && meas.computedFilter && meas.computedFilter !== "none") {
      style.filter = meas.computedFilter;
    }
    if (!style["mix-blend-mode"] && meas.computedMixBlendMode && meas.computedMixBlendMode !== "normal") {
      style["mix-blend-mode"] = meas.computedMixBlendMode;
    }
    if (!style.transform && meas.computedTransform && meas.computedTransform !== "none") {
      style.transform = meas.computedTransform;
    }
    if (!style["object-fit"] && meas.computedObjectFit && meas.computedObjectFit !== "fill") {
      style["object-fit"] = meas.computedObjectFit;
    }
    if (!style["flex-grow"] && meas.computedFlexGrow && meas.computedFlexGrow !== "0") {
      style["flex-grow"] = meas.computedFlexGrow;
    }
    if (!style["flex-shrink"] && meas.computedFlexShrink && meas.computedFlexShrink !== "1") {
      style["flex-shrink"] = meas.computedFlexShrink;
    }
    if (!style["flex-basis"] && meas.computedFlexBasis && meas.computedFlexBasis !== "auto") {
      style["flex-basis"] = meas.computedFlexBasis;
    }
    if (!style["align-self"] && meas.computedAlignSelf && meas.computedAlignSelf !== "auto") {
      style["align-self"] = meas.computedAlignSelf;
    }
    if (!style["grid-column"] && meas.computedGridColumn && meas.computedGridColumn !== "auto") {
      style["grid-column"] = meas.computedGridColumn;
    }
    if (!style["grid-row"] && meas.computedGridRow && meas.computedGridRow !== "auto") {
      style["grid-row"] = meas.computedGridRow;
    }
    if (!style["justify-items"] && meas.computedJustifyItems && meas.computedJustifyItems !== "normal") {
      style["justify-items"] = meas.computedJustifyItems;
    }
    if (!style["min-height"] && meas.computedMinHeight && meas.computedMinHeight !== "auto" && meas.computedMinHeight !== "0px") {
      style["min-height"] = meas.computedMinHeight;
    }
    if (!style["max-height"] && meas.computedMaxHeight && meas.computedMaxHeight !== "none") {
      style["max-height"] = meas.computedMaxHeight;
    }
    if (!style["text-decoration-line"] && !style["text-decoration"] && meas.computedTextDecorationLine && meas.computedTextDecorationLine !== "none") {
      style["text-decoration-line"] = meas.computedTextDecorationLine;
    }
    if (!style["text-transform"] && meas.computedTextTransform && meas.computedTextTransform !== "none") {
      style["text-transform"] = meas.computedTextTransform;
    }
    if (!style["text-overflow"] && meas.computedTextOverflow && meas.computedTextOverflow !== "clip") {
      style["text-overflow"] = meas.computedTextOverflow;
    }
  }

  // Paper Stage 4: drop subtrees that are entirely invisible unless positioned
  const isPos = style.position === "absolute" || style.position === "fixed";
  const isZeroOp = style.opacity !== undefined && parseFloat(style.opacity) === 0;
  const isVisHidden = style.visibility === "hidden";
  if (!isPos && (isZeroOp || isVisHidden)) {
    return null;
  }
  const semantic = {
    bold: ctx.semantic.bold || tag === "strong" || tag === "b",
    italic: ctx.semantic.italic || tag === "em" || tag === "i",
    underline: ctx.semantic.underline || tag === "u",
    strike: ctx.semantic.strike || tag === "s" || tag === "strike",
  };
  const font = fontFromStyle(style, ctx.font, semantic);
  const whiteSpace = typeof style["white-space"] === "string"
    ? style["white-space"]
    : tag === "pre"
      ? "pre"
      : ctx.whiteSpace;
  const info = {
    style, absolute: style.position === "absolute" || style.position === "fixed",
    isFlex: false, grid: null, imagePaintIds: [],
    margin: parseBoxEdges(style, "margin"),
    padding: parseBoxEdges(style, "padding"),
    centerX: !!el.__centerX, centerY: !!el.__centerY,
    zIndex: typeof style["z-index"] === "string" && style["z-index"] !== "auto" ? parseInt(style["z-index"], 10) : null,
    meas,
  };
  const register = (node, nodeInfo = info, sourceEl = el) => {
    conv.byId.set(node.id, node);
    conv.all.push(node);
    conv.info.set(node.id, nodeInfo);
    if (node.hidden === undefined) node.hidden = false;
    const isHiddenInput = tag === "input" && String(sourceEl.attrs?.type || "").toLowerCase() === "hidden";
    const isClippedSrOnly =
      (nodeInfo.style?.overflow === "hidden" || nodeInfo.style?.["overflow-x"] === "hidden") &&
      (typeof nodeInfo.style?.clip === "string" && nodeInfo.style.clip.includes("0px") ||
       typeof nodeInfo.style?.["clip-path"] === "string" && nodeInfo.style["clip-path"].includes("50%")) &&
      (node.w ?? 100) <= 1 &&
      (node.h ?? 100) <= 1;
    if ("hidden" in sourceEl.attrs || nodeInfo.style.display === "none" || isHiddenInput || isClippedSrOnly) {
      node.hidden = true;
    }
    if ("data-paper-locked" in sourceEl.attrs) node.locked = true;
    if (nodeInfo.absolute) {
      node.absolutePosition = true;
      conv.stats.absolute += 1;
    }
    if (nodeInfo.isFlex) conv.stats.flex += 1;
    return node;
  };
  const label = typeof el.attrs["layer-name"] === "string" ? el.attrs["layer-name"].slice(0, 200) : null;
  const registerPaintJobs = (node) => {
    for (const pid of info.imagePaintIds) {
      const paint = (node.fills || []).find((f) => f.id === pid);
      const src = paint?.image?.src;
      if (src && !src.startsWith("data:")) conv.imageJobs.push({ nodeId: node.id, paintId: pid, src });
    }
  };

  // --- replaced / special elements -------------------------------------
  if (tag === "svg") {
    const markup = serializePlain(el);
    const dims = svgDimensions(markup);
    const color = style.color ? (parseColor(style.color)?.hex || style.color) : (ctx.font.color ? ctx.font.color.hex : null);
    const fill = style.fill || el.attrs?.fill;
    const stroke = style.stroke || el.attrs?.stroke;
    const rawVb = el.attrs?.viewbox || el.attrs?.viewBox || dims.viewBox;
    const node = createNode("svg", {
      fills: [],
      borders: [],   // SVG nodes must never inherit page border styles
      svgMarkup: markup,
      svgOuterHtml: markup,
      viewBox: rawVb || undefined,
      color: color || undefined,
      fill: fill || undefined,
      stroke: stroke || undefined,
    });
    const w = px(style.width) ?? px(el.attrs?.width) ?? dims.w ?? info.meas?.w;
    const h = px(style.height) ?? px(el.attrs?.height) ?? dims.h ?? info.meas?.h;
    if (w) node.w = Math.round(w * 100) / 100;
    if (h) node.h = Math.round(h * 100) / 100;
    applySupportedFilters(node, style);
    node.rawStyle = collectRawStyle(style, HANDLED_PROPS, tag);
    // Ensure style.borders is always empty for SVG nodes
    if (node.style) node.style.borders = [];
    conv.stats.svgs += 1;
    if (label) node.name = label;
    register(node);

    // Recursively parse individual SVG elements (paths, circles, rects, polylines, polygons, lines, groups)
    // unless the SVG uses <defs>, gradients, <clipPath>, <mask>, <filter>, <use>, or <text>,
    // in which case CanvasNode renders the full svgMarkup directly without losing definitions.
    const hasComplexSvgDefs = /<(?:defs|lineargradient|radialgradient|clippath|mask|filter|use|text)\b/i.test(markup);
    if (!hasComplexSvgDefs) {
      buildSvgChildren(el, node, conv, {
        color: color || "#18181B",
        fill: fill || undefined,
        stroke: stroke || undefined,
        viewBox: rawVb || undefined,
        strokeWidth: el.attrs?.["stroke-width"] || style["stroke-width"],
        strokeLinecap: el.attrs?.["stroke-linecap"] || style["stroke-linecap"] || "round",
        strokeLinejoin: el.attrs?.["stroke-linejoin"] || style["stroke-linejoin"] || "round",
        fillRule: el.attrs?.["fill-rule"] || style["fill-rule"] || "nonzero",
        clipRule: el.attrs?.["clip-rule"] || style["clip-rule"] || undefined,
      });
    }

    return node;
  }
  if (tag === "img") {
    const src = pickImageSource(el, ctx);
    if (!src) {
      const node = createNode("rect", { fills: [] });
      applyBoxStyles(node, style, info, ctx, tag);
      registerPaintJobs(node);
      if (label) node.name = label;
      return register(node);
    }
    const imgName = src ? src.split("/").pop().split("?")[0] || "image" : "image";
    const imgFit = mapObjectFit(style["object-fit"] || info.meas?.computedObjectFit) || "cover";
    const imgFill = src ? [createPaint({
      type: "image",
      kind: "image",
      image: { src, fit: imgFit },
      url: src,
      fit: imgFit,
      fileName: imgName,
      name: imgName,
    })] : [];
    const node = createNode("image", { fills: imgFill, src, image: { fit: imgFit } });
    const w = px(style.width) ?? info.meas?.w ?? px(el.attrs?.width) ?? null;
    const h = px(style.height) ?? info.meas?.h ?? px(el.attrs?.height) ?? null;
    if (w !== null) node.w = Math.round(w * 100) / 100;
    if (h !== null) node.h = Math.round(h * 100) / 100;
    node.borders = parseBorders(style);
    node.radius = parseRadius(style, { w: w !== null ? node.w : null, h: h !== null ? node.h : null });
    const imgShadows = parseBoxShadow(style["box-shadow"]);
    node.shadows = imgShadows.outer;
    node.innerShadows = imgShadows.inner;
    const imgOp = parseFloat(style.opacity);
    if (Number.isFinite(imgOp)) node.opacity = Math.round(Math.min(1, Math.max(0, imgOp)) * 100);
    const imgBlend = BLEND_BY_CSS[(style["mix-blend-mode"] || "").trim()];
    if (imgBlend) node.blendMode = imgBlend;
    if (typeof style.transform === "string" && style.transform !== "none") {
      const rotDeg = parseTransformRotationDeg(style.transform);
      if (rotDeg !== null && Number.isFinite(rotDeg)) node.rotation = rotDeg;
    }
    const ov = (style.overflow || "").trim().toLowerCase();
    const ovX = (style["overflow-x"] || "").trim().toLowerCase();
    const ovY = (style["overflow-y"] || "").trim().toLowerCase();
    const hasImgRadius = typeof node.radius === "number"
      ? node.radius > 0
      : ((node.radius?.value || 0) > 0 || (Array.isArray(node.radius?.corners) && node.radius.corners.some((c) => c > 0)));
    if (hasImgRadius || ov === "hidden" || ov === "clip" || ovX === "hidden" || ovX === "clip" || ovY === "hidden" || ovY === "clip") {
      node.clipContent = true;
    }
    applySupportedFilters(node, style);
    node.rawStyle = collectRawStyle(style, HANDLED_PROPS, tag, Boolean(info.meas));
    if (!src.startsWith("data:")) conv.imageJobs.push({ nodeId: node.id, paintId: null, src });
    conv.stats.images += 1;
    if (label) node.name = label;
    return register(node);
  }
  if (tag === "hr") {
    const node = createNode("rect", { fills: [] });
    applyBoxStyles(node, style, info, ctx, tag);
    if (!info.meas && node.hMode === "Fit") {
      const bw = borderWidthPx(style, "top") || 1;
      node.h = Math.max(1, bw);
      node.hMode = "Fixed";
    }
    if (node.fills.length === 0 && node.borders.length === 0) {
      node.fills = [createPaint({ type: "solid", color: "#E4E4E7" })];
    }
    node.name = label || "Divider";
    conv.stats.rects += 1;
    return register(node);
  }
  if (tag === "input" && ["checkbox", "radio"].includes((el.attrs?.type || "").toLowerCase())) {
    const isRadio = (el.attrs?.type || "").toLowerCase() === "radio";
    const isChecked = "checked" in (el.attrs || {});
    const node = createNode("rect", { fills: [] });
    applyBoxStyles(node, style, info, ctx, tag);
    if (!info.meas && px(style.width) === null) {
      node.w = 16;
      node.wMode = "Fixed";
    }
    if (!info.meas && px(style.height) === null) {
      node.h = 16;
      node.hMode = "Fixed";
    }
    if (isRadio && (!style["border-radius"] || style["border-radius"] === "0px")) {
      node.radius = 9999;
    } else if (!isRadio && (!style["border-radius"] || style["border-radius"] === "0px")) {
      node.radius = 4;
    }
    if (node.fills.length === 0) {
      node.fills = [createPaint({ type: "solid", color: isChecked ? "#0D99FF" : "#FFFFFF" })];
    }
    if (node.borders.length === 0) {
      node.borders = [{ side: "all", width: 1, style: "solid", color: isChecked ? "#0D99FF" : "#D4D4D8", opacity: 100 }];
    }
    node.name = label || (isRadio ? "Radio" : "Checkbox");
    conv.stats.rects += 1;
    return register(node);
  }
  if (tag === "iframe") {
    const node = createNode("frame", { fills: [] });
    applyBoxStyles(node, style, info, ctx, tag);
    if (node.fills.length === 0) node.fills = [createPaint({ type: "solid", color: "#F4F4F5" })];
    node.iframePlaceholder = true;
    node.name = label || "Embed";
    conv.stats.frames += 1;
    return register(node);
  }
  if (tag === "video") {
    const node = createNode("frame", {
      fills: [createPaint({ type: "solid", color: "#111111" })],
    });
    node.videoPlaceholder = true;
    applyBoxStyles(node, style, info, ctx, tag);
    if (node.fills.length === 0) node.fills = [createPaint({ type: "solid", color: "#111111" })];
    node.name = label || "Video";
    conv.stats.videos += 1;
    return register(node);
  }
  if (tag === "canvas") {
    const node = createNode("rect", { fills: [createPaint({ type: "solid", color: "#E5E5E5" })] });
    node.canvasPlaceholder = true;
    applyBoxStyles(node, style, info, ctx, tag);
    if (node.fills.length === 0) node.fills = [createPaint({ type: "solid", color: "#E5E5E5" })];
    registerPaintJobs(node);
    node.name = label || "Canvas";
    return register(node);
  }

  // --- text collapse (Stage D) ------------------------------------------
  const hasVisiblePseudo = Boolean(info.meas?.pseudoBefore || info.meas?.pseudoAfter);
  if (!hasVisiblePseudo && isTextCollapsible(el, style)) {
    const { text, html: richHtml } = collectRichText(el, font, whiteSpace);
    if (text) {
      const node = makeTextNode(text, font, style, el, { semantic }, {
        meas: info.meas,
        html: richHtml,
        parentControl: Boolean(ctx?.inSingleLineControl),
      });
      conv.stats.texts += 1;
      assignNodeMargin(node, info);
      if (label) node.name = label;
      return register(node);
    }
  }

  // --- container or leaf -------------------------------------------------
  const elementChildren = (el.children || []).filter((c) => typeof c.text !== "string" && !DROP_TAGS.has(c.tag));
  const hasText = (el.children || []).some((c) => typeof c.text === "string" && c.text.trim());
  const display = (style.display || info.meas?.computedDisplay || "").trim().toLowerCase();
  const isFlex = display === "flex" || display === "inline-flex";
  const isGrid = display === "grid" || display === "inline-grid";
  const type = (tag === "rect" || tag === "rectangle") ? "rect" : "frame";
  const node = createNode(type, { fills: [] });
  applyBoxStyles(node, style, info, ctx, tag);

  // Native <button> elements (including Paper snapshots with paper-snapshot-original-tag="button"),
  // block containers with align-content: center, and single-line line-height-centered pills
  // center their contents vertically (and respect text-align horizontally, defaulting to center
  // on buttons) even when CSS display is inline-block / block rather than flex.
  if (!node.flex && !node.grid) {
    const origTag = (el.attrs?.["paper-snapshot-original-tag"] || tag || "").toLowerCase();
    const isButtonTag = origTag === "button" || tag === "button";
    const isBlockCenter = (style["align-content"] || info.meas?.computedAlignContent || "").trim().toLowerCase() === "center";
    const lhPx = px(style["line-height"]);
    const padVBox = (info.padding?.top || 0) + (info.padding?.bottom || 0);
    const borderVBox = (node.borders || [])
      .filter((b) => b && (b.side === "all" || b.side === "top" || b.side === "bottom"))
      .reduce((sum, b) => sum + (b.width || 0), 0);
    const innerH = typeof node.h === "number" ? Math.max(0, node.h - padVBox - borderVBox) : null;
    const rawContentText = (el.children || [])
      .filter((c) => typeof c.text === "string")
      .map((c) => c.text)
      .join("");
    const singleLineInlineOnly =
      !rawContentText.includes("\n") &&
      (hasInlineTextOnlyContent(el) ||
        (elementChildren.length === 0 && hasText));
    const isLineHeightCentered =
      innerH !== null &&
      innerH > (font.size || 16) * 1.25 &&
      lhPx !== null &&
      Math.abs(lhPx - innerH) <= 4 &&
      singleLineInlineOnly;

    const hasBlockFlowChild = elementChildren.some((c) => {
      if (c.tag === "svg" || c.tag === "img") return false;
      const cs = c.__style || parseStyleAttribute(c.attrs?.style || "");
      const cd = (cs.display || "").trim().toLowerCase();
      if (cd === "block" || cd === "flex" || cd === "grid" || cd === "table") return true;
      return BLOCK_TAGS.has(c.tag) && !cd.startsWith("inline");
    });

    const isPaddedTextPill =
      singleLineInlineOnly &&
      elementChildren.length === 0 &&
      ((info.padding?.left || 0) > 0 ||
        (info.padding?.right || 0) > 0 ||
        (info.padding?.top || 0) > 0 ||
        (info.padding?.bottom || 0) > 0);

    if (hasMixedInlineFlow(el)) {
      node.flex = defaultFlex();
      node.flex.direction = "row";
      node.flex.alignCross = "center";
      info.isFlex = true;
    } else if (tag === "tr" || display === "table-row") {
      const flex = defaultFlex();
      flex.direction = "row";
      flex.alignCross = "stretch";
      for (const side of BORDER_SIDES) {
        if (info.padding?.[side] != null) flex.padding[side] = { value: info.padding[side], tokenId: null };
      }
      node.flex = flex;
      info.isFlex = true;
    } else if (
      tag === "table" ||
      tag === "thead" ||
      tag === "tbody" ||
      tag === "tfoot" ||
      display === "table" ||
      display === "table-row-group" ||
      display === "table-header-group" ||
      display === "table-footer-group"
    ) {
      const flex = defaultFlex();
      flex.direction = "column";
      flex.alignCross = "stretch";
      for (const side of BORDER_SIDES) {
        if (info.padding?.[side] != null) flex.padding[side] = { value: info.padding[side], tokenId: null };
      }
      node.flex = flex;
      info.isFlex = true;
    } else if (!hasBlockFlowChild && (isButtonTag || isBlockCenter || isLineHeightCentered || isPaddedTextPill)) {
      const flex = defaultFlex();
      flex.direction = "row";
      flex.alignCross = "center";
      const rawTA = (style["text-align"] || info.meas?.computedTextAlign || "").trim().toLowerCase();
      if (rawTA === "left" || rawTA === "start") {
        flex.alignMain = "start";
      } else if (rawTA === "right" || rawTA === "end") {
        flex.alignMain = "end";
      } else if (rawTA === "center" || rawTA === "-webkit-center" || isButtonTag) {
        flex.alignMain = "center";
      } else {
        flex.alignMain = "start";
      }
      for (const side of BORDER_SIDES) {
        if (info.padding?.[side] != null) {
          flex.padding[side] = { value: info.padding[side], tokenId: null };
        }
      }
      node.flex = flex;
      info.isFlex = true;
    }
  }
  registerPaintJobs(node);
  if (label) node.name = label;
  else if (FORM_LABELS[tag]) node.name = FORM_LABELS[tag];
  register(node);
  if (type === "frame") conv.stats.frames += 1;
  else conv.stats.rects += 1;
  if (info.grid) conv.stats.grids += 1;

  // Calculate inner content width and height for child context propagation
  const padH = (info.padding?.left || 0) + (info.padding?.right || 0);
  const borderH = (node.borders || [])
    .filter((b) => b && (b.side === "all" || b.side === "left" || b.side === "right"))
    .reduce((sum, b) => sum + (b.width || 0), 0);
  const contentW = typeof node.w === "number" ? Math.max(0, node.w - padH - borderH) : null;
  const padV = (info.padding?.top || 0) + (info.padding?.bottom || 0);
  const borderV = (node.borders || [])
    .filter((b) => b && (b.side === "all" || b.side === "top" || b.side === "bottom"))
    .reduce((sum, b) => sum + (b.width || 0), 0);
  const contentH = typeof node.h === "number" ? Math.max(0, node.h - padV - borderV) : null;

  const rawCtxAlign = (style["align-items"] || info.meas?.computedAlignItems || "").trim().toLowerCase();
  const pictureSources = tag === "picture"
    ? (el.children || [])
        .filter((c) => c && c.tag === "source")
        .map((c) => pickSrcsetUrl(c.attrs?.srcset || "") || (c.attrs?.src || "").trim() || (c.attrs?.["data-src"] || "").trim())
        .filter(Boolean)
    : null;
  const childCtx = {
    font, whiteSpace, semantic,
    parentTag: tag,
    parentDisplay: style.display || (BLOCK_TAGS.has(tag) ? "block" : "inline"),
    parentFlexDir: node.flex ? node.flex.direction : null,
    parentAlignItems: !rawCtxAlign || rawCtxAlign === "normal" ? "stretch" : rawCtxAlign,
    parentJustifyItems: style["justify-items"] || "stretch",
    parentContentW: contentW ?? ctx?.parentContentW ?? null,
    parentContentH: contentH ?? ctx?.parentContentH ?? null,
    parentGridCols: info.grid ? gridColumnWidths(info.grid.templateColumns, contentW || 100, info.grid.colGap) : null,
    inSingleLineControl: Boolean(ctx?.inSingleLineControl || isSingleLineControl(el)),
    ...(pictureSources?.length ? { pictureSources } : {}),
  };
  const appendChild = (childNode) => {
    childNode.parentId = node.id;
    node.childIds.push(childNode.id);
  };
  const appendPseudo = (pseudoMeas, name) => {
    if (!pseudoMeas) return;
    const pStyle = {};
    if (pseudoMeas.backgroundColor) pStyle["background-color"] = pseudoMeas.backgroundColor;
    if (pseudoMeas.backgroundImage && pseudoMeas.backgroundImage !== "none") pStyle["background-image"] = pseudoMeas.backgroundImage;
    if (pseudoMeas.borderTopWidth && pseudoMeas.borderTopWidth !== "0px" && pseudoMeas.borderTopStyle && pseudoMeas.borderTopStyle !== "none") {
      pStyle["border-top-width"] = pseudoMeas.borderTopWidth;
      pStyle["border-top-style"] = pseudoMeas.borderTopStyle;
      if (pseudoMeas.borderTopColor) pStyle["border-top-color"] = pseudoMeas.borderTopColor;
    }
    if (pseudoMeas.borderRightWidth && pseudoMeas.borderRightWidth !== "0px" && pseudoMeas.borderRightStyle && pseudoMeas.borderRightStyle !== "none") {
      pStyle["border-right-width"] = pseudoMeas.borderRightWidth;
      pStyle["border-right-style"] = pseudoMeas.borderRightStyle;
      if (pseudoMeas.borderRightColor) pStyle["border-right-color"] = pseudoMeas.borderRightColor;
    }
    if (pseudoMeas.borderBottomWidth && pseudoMeas.borderBottomWidth !== "0px" && pseudoMeas.borderBottomStyle && pseudoMeas.borderBottomStyle !== "none") {
      pStyle["border-bottom-width"] = pseudoMeas.borderBottomWidth;
      pStyle["border-bottom-style"] = pseudoMeas.borderBottomStyle;
      if (pseudoMeas.borderBottomColor) pStyle["border-bottom-color"] = pseudoMeas.borderBottomColor;
    }
    if (pseudoMeas.borderLeftWidth && pseudoMeas.borderLeftWidth !== "0px" && pseudoMeas.borderLeftStyle && pseudoMeas.borderLeftStyle !== "none") {
      pStyle["border-left-width"] = pseudoMeas.borderLeftWidth;
      pStyle["border-left-style"] = pseudoMeas.borderLeftStyle;
      if (pseudoMeas.borderLeftColor) pStyle["border-left-color"] = pseudoMeas.borderLeftColor;
    }
    if (pseudoMeas.borderTopLeftRadius) pStyle["border-top-left-radius"] = pseudoMeas.borderTopLeftRadius;
    if (pseudoMeas.borderTopRightRadius) pStyle["border-top-right-radius"] = pseudoMeas.borderTopRightRadius;
    if (pseudoMeas.borderBottomRightRadius) pStyle["border-bottom-right-radius"] = pseudoMeas.borderBottomRightRadius;
    if (pseudoMeas.borderBottomLeftRadius) pStyle["border-bottom-left-radius"] = pseudoMeas.borderBottomLeftRadius;
    if (pseudoMeas.boxShadow && pseudoMeas.boxShadow !== "none") pStyle["box-shadow"] = pseudoMeas.boxShadow;
    if (pseudoMeas.opacity && pseudoMeas.opacity !== "1") pStyle.opacity = pseudoMeas.opacity;
    if (pseudoMeas.color) pStyle.color = pseudoMeas.color;
    if (pseudoMeas.fontFamily) pStyle["font-family"] = pseudoMeas.fontFamily;
    if (pseudoMeas.fontSize) pStyle["font-size"] = pseudoMeas.fontSize;
    if (pseudoMeas.fontWeight) pStyle["font-weight"] = pseudoMeas.fontWeight;
    if (pseudoMeas.lineHeight && pseudoMeas.lineHeight !== "normal") pStyle["line-height"] = pseudoMeas.lineHeight;
    if (pseudoMeas.transform && pseudoMeas.transform !== "none") pStyle.transform = pseudoMeas.transform;
    if (pseudoMeas.mixBlendMode && pseudoMeas.mixBlendMode !== "normal") pStyle["mix-blend-mode"] = pseudoMeas.mixBlendMode;
    if (pseudoMeas.filter && pseudoMeas.filter !== "none") pStyle.filter = pseudoMeas.filter;
    if (pseudoMeas.backdropFilter && pseudoMeas.backdropFilter !== "none") pStyle["backdrop-filter"] = pseudoMeas.backdropFilter;

    const isAbsPseudo = pseudoMeas.position === "absolute" || pseudoMeas.position === "fixed";
    const pInfo = {
      style: pStyle,
      absolute: isAbsPseudo,
      isFlex: false,
      grid: null,
      imagePaintIds: [],
      margin: parseBoxEdges({}, "margin"),
      padding: parseBoxEdges({}, "padding"),
      centerX: false,
      centerY: false,
      zIndex: pseudoMeas.zIndex && pseudoMeas.zIndex !== "auto" ? parseInt(pseudoMeas.zIndex, 10) : null,
      meas: pseudoMeas,
    };

    if (pseudoMeas.text && !hasVisibleBox(pStyle)) {
      const pFont = fontFromStyle(pStyle, font, semantic);
      const tn = makeTextNode(pseudoMeas.text, pFont, pStyle, null, { semantic }, { meas: pseudoMeas });
      tn.name = name;
      if (isAbsPseudo) {
        tn.x = pseudoMeas.relX;
        tn.y = pseudoMeas.relY;
        tn.absolutePosition = true;
      }
      register(tn, pInfo, el);
      conv.stats.texts += 1;
      appendChild(tn);
      return;
    }

    const pNode = createNode("rect", { fills: [] });
    applyBoxStyles(pNode, pStyle, pInfo, childCtx, "div");
    pNode.w = Math.max(0, Math.round(pseudoMeas.w * 100) / 100);
    pNode.h = Math.max(0, Math.round(pseudoMeas.h * 100) / 100);
    pNode.wMode = "Fixed";
    pNode.hMode = "Fixed";
    pNode.radius = parseRadius(pStyle, { w: pNode.w, h: pNode.h });
    if (isAbsPseudo) {
      pNode.x = pseudoMeas.relX;
      pNode.y = pseudoMeas.relY;
      pNode.absolutePosition = true;
    }
    pNode.name = name;
    registerPaintJobs(pNode);
    register(pNode, pInfo, el);
    conv.stats.rects += 1;
    appendChild(pNode);
  };

  if (info.meas?.pseudoBefore) appendPseudo(info.meas.pseudoBefore, "::before");

  const isCssFlexOrGrid = ["flex", "inline-flex", "grid", "inline-grid"].includes(display);
  if (!isCssFlexOrGrid && hasInlineTextOnlyContent(el)) {
    const { text, html: richHtml } = collectRichText(el, font, whiteSpace);
    if (text) {
      const tn = makeTextNode(text, font, style, el, { semantic }, { size: false, html: richHtml });
      // Use estimated text width so short strings (e.g. "%" or "10%") are not
      // incorrectly fixed to the parent container's full content width.
      // wMode "Fit" lets the editor auto-size; we store an estimated px as a
      // hint for the layout engine's nodeHeight pass.
      const inlineMeas = info.meas?.inlineTextRect || null;
      const textContent = typeof tn.text === "string" ? tn.text : (tn.text?.content || text || "");
      const estW = estimateMeasureText(textContent, font.size || 14, font.lineHeight || 1.25).w;
      tn.w = inlineMeas?.w > 0 ? Math.ceil(inlineMeas.w) + 1 : Math.max(1, estW);
      if (inlineMeas?.h > 0) tn.h = Math.ceil(inlineMeas.h);
      tn.wMode = "Fit";
      tn.hMode = "Fit";
      register(tn, {
        style, absolute: false, isFlex: false, grid: null, imagePaintIds: [],
        margin: parseBoxEdges({}, "margin"), padding: parseBoxEdges({}, "padding"),
        centerX: false, centerY: false, zIndex: null, meas: inlineMeas,
      });
      conv.stats.texts += 1;
      appendChild(tn);
    }
    if (info.meas?.pseudoAfter) appendPseudo(info.meas.pseudoAfter, "::after");
    return node;
  }
  for (const child of el.children || []) {
    if (typeof child.text === "string") {
      const text = collapseWhitespace(child.text, whiteSpace).trim();
      if (!text) continue;
      const tMeas = conv.measurements ? conv.measurements.get(child) || null : null;
      const tn = makeTextNode(text, font, style, el, { semantic }, { size: false, meas: tMeas });
      const estW = estimateMeasureText(text, font.size || 14, font.lineHeight || 1.25).w;
      tn.w = tMeas?.w > 0 ? Math.ceil(tMeas.w) + 1 : Math.max(1, estW);
      if (tMeas?.h > 0) tn.h = Math.ceil(tMeas.h);
      tn.wMode = "Fit";
      tn.hMode = "Fit";
      // A raw text child carries its parent's font but NONE of its box
      // info — it is in-flow, marginless, and never a layout container.
      register(tn, {
        style, absolute: false, isFlex: false, grid: null, imagePaintIds: [],
        margin: parseBoxEdges({}, "margin"), padding: parseBoxEdges({}, "padding"),
        centerX: false, centerY: false, zIndex: null, meas: tMeas,
      });
      conv.stats.texts += 1;
      tn.parentId = node.id;
      node.childIds.push(tn.id);
      continue;
    }
    if (child.tag === "br" || child.tag === "wbr") continue; // breaks only matter inside collapsed text
    const childNode = buildElement(child, childCtx, conv);
    if (childNode) appendChild(childNode);
  }
  if (info.meas?.pseudoAfter) appendPseudo(info.meas.pseudoAfter, "::after");
  // Empty/collapsed unstyled DOM wrappers (e.g. a wrapper whose only child was opacity:0
  // or display:none, or an empty 0px container) must never default to a 100x100 frame.
  const hasVisibleKid = node.childIds.some((cid) => !conv.byId.get(cid)?.hidden);
  const hasVisualBox =
    node.fills.length > 0 ||
    node.borders.length > 0 ||
    node.shadows.length > 0 ||
    node.innerShadows.length > 0 ||
    Boolean(node.filters) ||
    Boolean(node.rawStyle?.["backdrop-filter"] || node.rawStyle?.["-webkit-backdrop-filter"]);
  if (type === "frame" && !hasVisibleKid && !hasVisualBox) {
    if (info.meas && (info.meas.w === 0 || info.meas.h === 0)) {
      node.hidden = true;
      node.w = Math.round(info.meas.w * 100) / 100;
      node.h = Math.round(info.meas.h * 100) / 100;
    } else if (!info.meas && px(style.width) === null && px(style.height) === null && !((parseFloat(style["flex-grow"]) || 0) > 0) && (el.children || []).length > 0 && node.childIds.length === 0) {
      node.hidden = true;
      node.w = 0;
      node.h = 0;
    }
  }
  return node;
}

// ---------------------------------------------------------------------------
// Positioning pass — this app's nodes carry absolute x/y, so in-flow
// block/grid children are placed by a small layout pass (flex children
// are the flex engine's job; their x/y stay 0). Absolute children were
// already re-parented to their containing block during the walk.
// ---------------------------------------------------------------------------

function nodeHeight(node, availW, conv) {
  if (node.type === "text" && node.hMode === "Fit") {
    const fs = node.text?.fontSize || 16;
    const lh = typeof node.text?.lineHeight === "number" ? node.text.lineHeight : 1.25;
    const content = typeof node.text === "string" ? node.text : (node.text?.content || node.name || "");
    return estimateMeasureText(content, fs, lh).h;
  }
  if (node._resolvedH != null) return node._resolvedH;

  // For containers with Fit / Auto height, calculate height from in-flow children
  if ((node.hMode === "Fit" || node.hMode === "Auto" || !node.h) && node.childIds && node.childIds.length > 0 && conv) {
    let maxChildBottom = 0;
    let hasInFlowKids = false;
    for (const cid of node.childIds) {
      const kid = conv.byId?.get(cid);
      if (!kid || kid.hidden) continue;
      const ki = conv.info?.get(cid);
      if (ki?.absolute || kid.absolutePosition) continue;
      hasInFlowKids = true;
      const ky = typeof kid.y === "number" ? kid.y : 0;
      const kh = kid._resolvedH != null ? kid._resolvedH : (typeof kid.h === "number" ? kid.h : 0);
      maxChildBottom = Math.max(maxChildBottom, ky + kh);
    }
    if (hasInFlowKids && maxChildBottom > 0) {
      const padB = conv.info?.get(node.id)?.padding?.bottom || 0;
      const childBasedH = Math.round((maxChildBottom + padB) * 100) / 100;
      if (childBasedH > (node.h || 0)) {
        return childBasedH;
      }
    }
  }

  return typeof node.h === "number" ? node.h : 100;
}

/**
 * Bottom-up height resolution for Fit-height freeform containers.
 *
 * Problem: Chrome computed-style dumps give section-level elements `height: auto`.
 * The importer maps this to `hMode: "Fit"` with a default `h: 100`. Because each
 * section only gets ONE pass through positionChildren, the cursor advances by 100px
 * per section instead of the actual rendered height, causing all sections to stack
 * in a 400–500px band at the top of a 7000px+ page.
 *
 * Fix: After positionTree() places all in-flow children inside each parent, walk
 * the tree bottom-up and for every freeform (non-flex, non-grid) Fit-height frame,
 * recompute its height from the bottommost child boundary + its own padding.
 * Store the result as `node._resolvedH` (a transient property consumed only during
 * positionTree and the cursor-advancement step; never serialised into the document).
 *
 * Absolutely positioned children do NOT contribute to normal-flow height (matching
 * CSS behaviour where `position: absolute` takes elements out of flow).
 */
function resolveContainerHeights(node, conv) {
  if (!node || !node.childIds || node.childIds.length === 0) return;

  // Recurse depth-first so inner containers resolve before their parents read them.
  for (const cid of node.childIds) {
    const child = conv.byId.get(cid);
    if (child) resolveContainerHeights(child, conv);
  }

  // Only apply to freeform (not flex, not grid) frames whose height is Fit or Auto.
  const info = conv.info.get(node.id);
  if (!info) return;
  if (node.flex || info.isFlex || info.isGrid) return; // flex/grid engine owns their height
  if (node.hMode !== "Fit" && node.hMode !== "Auto") return;

  const padB = info.padding?.bottom || 0;
  let maxBottom = 0;
  let hasInFlowChild = false;

  for (const cid of node.childIds) {
    const child = conv.byId.get(cid);
    if (!child || child.hidden) continue;
    const childInfo = conv.info.get(child.id);
    // Absolutely positioned children are out of flow — do not contribute to Fit height.
    if (childInfo?.absolute || child.absolutePosition) continue;
    hasInFlowChild = true;

    const cy = typeof child.y === "number" ? child.y : 0;
    // Use _resolvedH if available (from recursive resolution just above),
    // otherwise fall back to node.h.
    const ch = child._resolvedH != null ? child._resolvedH : (typeof child.h === "number" ? child.h : 0);
    maxBottom = Math.max(maxBottom, cy + ch);
  }

  if (hasInFlowChild && maxBottom > 0) {
    const resolved = Math.round((maxBottom + padB) * 100) / 100;
    // Only update if the resolved height is meaningfully larger than the current placeholder.
    if (resolved > (node.h || 0)) {
      node._resolvedH = resolved;
      // Also update node.h so subsequent positioning passes (cursor advancement)
      // use the corrected height immediately.
      node.h = resolved;
      if (node.size?.h) node.size.h = { kind: "fit", px: resolved };
    }
  }
}

function getParentPadding(parent, conv, side) {
  if (!parent) return 0;
  const pi = conv?.info?.get(parent.id);
  if (pi?.padding?.[side] != null) return pi.padding[side] || 0;
  if (parent.flex?.padding?.[side]?.value != null) return parent.flex.padding[side].value || 0;
  return 0;
}

function positionAbsolute(node, parent, info, conv) {
  node.absolutePosition = true;
  const style = info.style;
  const left = px(style.left);
  const right = px(style.right);
  const top = px(style.top);
  const bottom = px(style.bottom);

  // If both left and right are specified, stretch the element between them
  if (parent && left !== null && right !== null) {
    const parentPadL = getParentPadding(parent, conv, "left");
    const parentPadR = getParentPadding(parent, conv, "right");
    const availW = Math.max(0, parent.w - parentPadL - parentPadR);
    const stretchedW = Math.max(0, availW - left - right);
    if (stretchedW > 0) {
      node.w = Math.round(stretchedW * 100) / 100;
      node.wMode = "Fixed";
    }
  }

  // If both top and bottom are specified, stretch the element between them
  if (parent && top !== null && bottom !== null) {
    const parentPadT = getParentPadding(parent, conv, "top");
    const parentPadB = getParentPadding(parent, conv, "bottom");
    const availH = Math.max(0, parent.h - parentPadT - parentPadB);
    const stretchedH = Math.max(0, availH - top - bottom);
    if (stretchedH > 0) {
      node.h = Math.round(stretchedH * 100) / 100;
      node.hMode = "Fixed";
    }
  }

  const parentMeas = parent ? conv.info.get(parent.id)?.meas : null;
  if (info.meas && parentMeas) {
    const parentBorderL = conv.info.get(parent.id)?.border?.left || 0;
    const parentBorderT = conv.info.get(parent.id)?.border?.top || 0;
    node.x = Math.round(((info.meas.x - parentMeas.x) - parentBorderL) * 100) / 100;
    node.y = Math.round(((info.meas.y - parentMeas.y) - parentBorderT) * 100) / 100;
    return;
  }

  if (info.centerX && parent) node.x = Math.round(((parent.w - node.w) / 2 + (left ?? 0) - (right ?? 0)) * 100) / 100;
  else if (left !== null) node.x = left;
  else if (right !== null && parent) node.x = Math.round((parent.w - right - node.w) * 100) / 100;
  else if (typeof node.x !== "number") node.x = 0;

  if (info.centerY && parent) node.y = Math.round(((parent.h - node.h) / 2 + (top ?? 0) - (bottom ?? 0)) * 100) / 100;
  else if (top !== null) node.y = top;
  else if (bottom !== null && parent) node.y = Math.round((parent.h - bottom - node.h) * 100) / 100;
  else if (typeof node.y !== "number") node.y = 0;
}

function gridColumnWidths(template, contentW, colGap) {
  if (!template || typeof template !== "string") return null;
  const rep = /repeat\(\s*(\d+)\s*,/.exec(template);
  if (rep) {
    const n = parseInt(rep[1], 10);
    if (n > 0) return Array.from({ length: n }, () => (contentW - colGap * (n - 1)) / n);
  }
  const tracks = splitTopLevel(template, " ").map((t) => t.trim()).filter(Boolean);
  if (!tracks.length) return null;
  const widths = tracks.map((t) => px(t));
  const frs = tracks.map((t) => {
    const m = /^(\d+(?:\.\d+)?)fr$/.exec(t);
    return m ? parseFloat(m[1]) : 0;
  });
  const fixedTotal = widths.reduce((a, b) => a + (b || 0), 0);
  const frTotal = frs.reduce((a, b) => a + b, 0);
  const remaining = Math.max(0, contentW - fixedTotal - colGap * (tracks.length - 1));
  return tracks.map((t, i) => (widths[i] !== null ? widths[i] : frTotal ? (remaining * frs[i]) / frTotal : 0));
}

function positionChildren(node, conv) {
  const info = conv.info.get(node.id);
  if (!info) return;
  const kids = node.childIds.map((id) => conv.byId.get(id)).filter(Boolean);
  if (!kids.length) return;
  const padL = info.padding.left || 0;
  const padT = info.padding.top || 0;
  const padR = info.padding.right || 0;
  const contentW = Math.max(0, node.w - padL - padR);

  // 1. Flex layout: in-flow children belong strictly to the flex engine.
  // Their x and y must be 0, never holding stale fractional measurement offsets.
  if (node.flex) {
    for (const kid of kids) {
      const ki = conv.info.get(kid.id);
      if (ki && ki.absolute) {
        positionAbsolute(kid, node, ki, conv);
      } else {
        kid.x = 0;
        kid.y = 0;
        kid.absolutePosition = false;
      }
    }
    return;
  }

  // 2. CSS Grid layout: in-flow children belong strictly to the grid engine.
  if (info.grid) {
    const cols = gridColumnWidths(info.grid.templateColumns, contentW, info.grid.colGap) || [contentW];
    let col = 0;
    let rowY = padT;
    let rowH = 0;
    let colX = padL;
    for (const kid of kids) {
      const ki = conv.info.get(kid.id);
      if (ki && ki.absolute) {
        positionAbsolute(kid, node, ki, conv);
        continue;
      } else {
        kid.absolutePosition = false;
      }
      if (col >= cols.length) {
        col = 0;
        colX = padL;
        rowY += rowH + info.grid.rowGap;
        rowH = 0;
      }
      kid.x = Math.round(colX * 100) / 100;
      kid.y = Math.round(rowY * 100) / 100;
      if (cols[col] > 0 && (kid.wMode === "Fill" || !ki?.meas || kid.w === 100)) {
        kid.w = Math.round(cols[col] * 100) / 100;
        if (kid.size?.w) {
          kid.size.w = { kind: kid.wMode === "Fill" ? "fill" : "fixed", px: kid.w };
        }
      }
      rowH = Math.max(rowH, nodeHeight(kid, cols[col], conv));
      colX += cols[col] + info.grid.colGap;
      col += 1;
    }
    return;
  }

  // 3. Block flow / Normal document flow:
  // For absolutely positioned children, use positionAbsolute.
  // For in-flow children, place inside the parent's content box without double-counting
  // parent borders or subpixel zoom jitter (which produced arbitrary offsets like 2.72px).
  const placed = new Set();
  const parentBorderL = info.border?.left || 0;
  const parentBorderT = info.border?.top || 0;

  if (info.meas) {
    for (const kid of kids) {
      if (kid.hidden) { placed.add(kid.id); continue; }
      const ki = conv.info.get(kid.id);
      if (!ki || !ki.meas) continue;
      if (ki.absolute) {
        positionAbsolute(kid, node, ki, conv);
        placed.add(kid.id);
        continue;
      }
      // In-flow child: subtract parent border to get inner coordinate
      let relX = (ki.meas.x - info.meas.x) - parentBorderL;
      const kw = typeof kid.w === "number" ? kid.w : 100;
      if (ki.margin?.auto?.left && ki.margin?.auto?.right && contentW > kw) {
        // Auto margins: horizontally center the element within parent content width
        relX = Math.round((padL + (contentW - kw) / 2) * 100) / 100;
      } else if (Math.abs(relX - padL) < 1.5) {
        relX = padL;
      } else if (padL === 0 && Math.abs(relX) < 1.5) {
        relX = 0;
      }
      let relY = (ki.meas.y - info.meas.y) - parentBorderT;
      if (Math.abs(relY - padT) < 1.5) {
        relY = padT;
      } else if (padT === 0 && Math.abs(relY) < 1.5) {
        relY = 0;
      }
      kid.x = Math.round(relX * 100) / 100;
      kid.y = Math.round(relY * 100) / 100;
      kid.absolutePosition = false;
      placed.add(kid.id);
    }
  }

  // Block flow stack fallback for unmeasured children
  let cursor = padT;
  for (const kid of kids) {
    if (kid.hidden) continue;
    if (placed.has(kid.id)) {
      // Measured children still advance the stack for unmeasured ones.
      cursor = Math.max(cursor, kid.y + nodeHeight(kid, contentW, conv));
      continue;
    }
    const ki = conv.info.get(kid.id);
    if (!ki) continue;
    if (ki.absolute) {
      positionAbsolute(kid, node, ki, conv);
      continue;
    }
    const m = ki.margin;
    const kw = kid.wMode === "Relative" ? (kid.w / 100) * contentW : kid.w;
    if (m?.auto?.left && m?.auto?.right && contentW > kw) {
      kid.x = Math.round((padL + (contentW - kw) / 2) * 100) / 100;
    } else if (kid.wMode === "Fill" && Math.abs(kw - contentW) <= 4) {
      kid.x = 0;
    } else {
      kid.x = Math.round((padL + (m?.left || 0)) * 100) / 100;
    }
    kid.y = Math.round((cursor + (m?.top || 0)) * 100) / 100;
    cursor = kid.y + nodeHeight(kid, contentW, conv) + (m?.bottom || 0);
    kid.absolutePosition = false;
  }
}

function positionTree(node, conv) {
  positionChildren(node, conv);
  for (const cid of node.childIds) {
    const child = conv.byId.get(cid);
    if (child) positionTree(child, conv);
  }
}

/**
 * Preserve a browser-measured snapshot when its CSS cannot be represented by
 * the editor's compact Flex/Grid model.  We intentionally retain the full
 * editable node hierarchy, fills, text, and SVG paths; only the layout
 * relationship is frozen to the measured rectangles.  This prevents nested
 * block/inline CSS (common in copied website heroes) from being re-laid out
 * as overlapping canvas nodes.
 */
function preserveMeasuredLayout(conv) {
  if (!conv.exactLayout || !conv.measurements) return;

  const hasNegativeFlowMargins = (parent) =>
    (parent.childIds || []).some((childId) => {
      const childInfo = conv.info.get(childId);
      if (!childInfo || childInfo.absolute || !childInfo.margin) return false;
      const m = childInfo.margin;
      return (m.top || 0) < -1 || (m.right || 0) < -1 || (m.bottom || 0) < -1 || (m.left || 0) < -1;
    });

  const FREEZE_LARGE_LAYOUT_SECTIONS = false;

  const canKeepFlex = (parent) => {
    if (!parent.flex || !(parent.childIds || []).length) return false;
    if (hasNegativeFlowMargins(parent)) return false;
    const pInfo = conv.info.get(parent.id);
    if (FREEZE_LARGE_LAYOUT_SECTIONS && pInfo?.meas && pInfo.meas.w >= 480 && pInfo.meas.h >= 200) {
      return false;
    }
    const flowKids = (parent.childIds || []).filter((cid) => !conv.info.get(cid)?.absolute);
    if (parent.flex.wrap && flowKids.length > 1) {
      return false;
    }
    if (parent.flex.wrap && pInfo?.meas) {
      const rg = px(pInfo.style?.["row-gap"]) ?? px(pInfo.meas.computedRowGap) ?? 0;
      const cg = px(pInfo.style?.["column-gap"]) ?? px(pInfo.meas.computedColumnGap) ?? 0;
      if (Math.abs(rg - cg) > 2) return false;
    }
    let growCount = 0;
    let firstGrow = null;
    for (const cid of flowKids) {
      const cInfo = conv.info.get(cid);
      const cs = cInfo?.style || {};
      const ord = parseInt(cs.order || "0", 10);
      if (Number.isFinite(ord) && ord !== 0) return false;
      // Relative positioning offsets (top/left/right/bottom) are lost when x/y are reset to 0
      if ((cs.position || "").toLowerCase() === "relative") {
        for (const edge of ["top", "left", "right", "bottom"]) {
          const ev = px(cs[edge]);
          if (ev !== null && Math.abs(ev) > 0.5) return false;
        }
      }
      // 2D translate/scale transforms baked into measurements are lost when flex resets x/y to 0
      if (typeof cs.transform === "string" && cs.transform !== "none" && !/^\s*rotate\([^)]*\)\s*$/i.test(cs.transform)) {
        if (isAlreadyBakedTransform(cs.transform)) return false;
      }
      // Non-uniform flex-grow (> 1) or explicit non-auto flex-basis
      const fg = parseFloat(cs["flex-grow"]);
      if (Number.isFinite(fg) && fg > 0) {
        growCount += 1;
        if (firstGrow === null) firstGrow = fg;
        else if (Math.abs(fg - firstGrow) > 0.01) return false;
        if (fg > 1 && flowKids.length > 1) return false;
      }
      const fb = (cs["flex-basis"] || "").trim().toLowerCase();
      if (fb && fb !== "auto" && fb !== "0px" && fb !== "0%" && fb !== "content" && origWMode.get(cid) === "Fill") {
        return false;
      }
    }
    return true;
  };

  const canKeepGrid = (parent) => {
    if (!parent.grid || !(parent.childIds || []).length) return false;
    const pInfo = conv.info.get(parent.id);
    if (FREEZE_LARGE_LAYOUT_SECTIONS && pInfo?.meas && pInfo.meas.w >= 480 && pInfo.meas.h >= 200) {
      return false;
    }
    if (!parent.grid.columns || hasNegativeFlowMargins(parent)) return false;
    const colsStr = String(parent.grid.columns || "").toLowerCase();
    if (colsStr.includes("minmax(") || colsStr.includes("auto-fit") || colsStr.includes("auto-fill") || colsStr.includes("fit-content(")) {
      return false;
    }
    const hasExplicitPlacement = (parent.childIds || []).some((cid) => {
      const c = conv.byId.get(cid);
      const gl = c?.gridLayout;
      return Boolean(gl && (gl.gridColumn || gl.gridColumnStart || gl.gridColumnEnd || gl.gridRow || gl.gridRowStart || gl.gridRowEnd || gl.gridArea));
    });
    if (hasExplicitPlacement) return false;
    return true;
  };

  const origWMode = new Map();
  const origHMode = new Map();
  for (const node of conv.all) {
    origWMode.set(node.id, node.wMode || "Fit");
    origHMode.set(node.id, node.hMode || "Fit");
  }

  for (const node of conv.all) {
    const meas = conv.info.get(node.id)?.meas;
    if (!meas) continue;
    if (node.type === "text") {
      const fs = node.text?.fontSize || 16;
      const lh = typeof node.text?.lineHeight === "number" ? node.text.lineHeight : 1.25;
      const content = typeof node.text === "string" ? node.text : (node.text?.content || "");
      const isTruncatedText = Boolean(
        node.text?.truncation ||
        conv.info.get(node.id)?.style?.["text-overflow"] === "ellipsis"
      );
      const isSingleLine = !content.includes("\n") && meas.h <= fs * lh * 1.55;
      const origW = origWMode.get(node.id) || "Fit";
      const hadFitWidth = origW === "Fit" && !isTruncatedText;
      if (Number.isFinite(meas.w) && meas.w > 0) {
        // Round up +1px to absorb subpixel font kerning differences vs canvas DOM
        node.w = isTruncatedText ? Math.ceil(meas.w) : Math.ceil(meas.w) + 1;
        node.wMode = origW === "Fill" ? "Fill" : (isSingleLine && hadFitWidth ? "Fit" : "Fixed");
      }
      if (Number.isFinite(meas.h) && meas.h > 0) {
        node.h = isSingleLine ? Math.ceil(meas.h) : Math.round(meas.h * 100) / 100;
        node.hMode = isSingleLine ? "Fit" : "Fixed";
      }
      continue;
    }
    const isRotated = typeof node.rotation === "number" && Math.abs(node.rotation) > 0.1;
    const effW = isRotated && Number.isFinite(meas.offsetW) && meas.offsetW > 0 ? meas.offsetW : meas.w;
    const effH = isRotated && Number.isFinite(meas.offsetH) && meas.offsetH > 0 ? meas.offsetH : meas.h;
    if (Number.isFinite(effW) && effW >= 0) {
      node.w = Math.round(effW * 100) / 100;
      node.wMode = "Fixed";
    }
    if (Number.isFinite(effH) && effH >= 0) {
      node.h = Math.round(effH * 100) / 100;
      node.hMode = "Fixed";
    }
  }

  for (const parent of conv.all) {
    const parentMeas = conv.info.get(parent.id)?.meas;
    if (!parentMeas || !(parent.childIds || []).length) continue;
    const keepFlex = canKeepFlex(parent);
    const keepGrid = !keepFlex && canKeepGrid(parent);
    const parentBorderL = conv.info.get(parent.id)?.border?.left || 0;
    const parentBorderT = conv.info.get(parent.id)?.border?.top || 0;

    const hasAbsKids = (parent.childIds || []).some((cid) => Boolean(conv.info.get(cid)?.absolute));
    const keepMeasuredHeight =
      hasAbsKids ||
      Boolean(parent.minHeight) ||
      Boolean(parent.maxHeight) ||
      Boolean(parent.rawStyle?.["min-height"]) ||
      Boolean(parent.rawStyle?.height);

    if (keepFlex || keepGrid) {
      const hasMainFillChild =
        keepFlex &&
        (parent.childIds || []).some((cid) => {
          const ci = conv.info.get(cid);
          if (ci?.absolute) return false;
          return parent.flex?.direction === "row"
            ? origWMode.get(cid) === "Fill"
            : origHMode.get(cid) === "Fill";
        });
      if (origWMode.get(parent.id) === "Fit") {
        const hasFlowKids = (parent.childIds || []).some((cid) => !conv.info.get(cid)?.absolute);
        const parentTag = (conv.info.get(parent.id)?.style?.tag || parent.name || "").toLowerCase();
        const isButtonLike = parentTag === "button" || parent.flex?.alignMain === "center";
        if ((!hasFlowKids || hasMainFillChild || isButtonLike) && Number.isFinite(parentMeas.w) && parentMeas.w > 0) {
          parent.wMode = "Fixed";
          parent.w = Math.round(parentMeas.w * 100) / 100;
        } else {
          parent.wMode = "Fit";
          parent.w = Math.ceil(parentMeas.w);
        }
      }
      if (origHMode.get(parent.id) === "Fit" && !keepMeasuredHeight && !(hasMainFillChild && parent.flex?.direction !== "row")) {
        parent.hMode = "Fit";
        parent.h = Math.round(parentMeas.h * 100) / 100;
      } else if (Number.isFinite(parentMeas.h) && parentMeas.h > 0) {
        parent.hMode = "Fixed";
        parent.h = Math.round(parentMeas.h * 100) / 100;
      }
    }

    if (!keepFlex) delete parent.flex;
    if (!keepGrid) delete parent.grid;

    for (const childId of parent.childIds) {
      const child = conv.byId.get(childId);
      const childInfo = child && conv.info.get(childId);
      const childMeas = child && conv.info.get(childId)?.meas;
      if (!child) continue;

      if ((keepFlex || keepGrid) && !childInfo?.absolute) {
        child.x = 0;
        child.y = 0;
        child.absolutePosition = false;
        if (keepFlex) {
          const cwOrig = origWMode.get(child.id);
          const chOrig = origHMode.get(child.id);
          const cTruncated = Boolean(
            child.type === "text" &&
              (child.text?.truncation || childInfo?.style?.["text-overflow"] === "ellipsis")
          );
          if (parent.flex?.wrap && childMeas?.w > 0 && parent.flex?.direction === "row") {
            child.wMode = "Fixed";
            child.w = Math.round(childMeas.w * 100) / 100;
          } else if (cwOrig === "Fill") {
            child.wMode = "Fill";
          } else if (
            cwOrig === "Fit" &&
            !cTruncated &&
            (child.flex || child.grid || child.type === "text")
          ) {
            child.wMode = "Fit";
          }
          if (chOrig === "Fill") {
            child.hMode = "Fill";
          } else if (chOrig === "Fit" && (child.flex || child.grid || child.type === "text")) {
            child.hMode = "Fit";
          }
          if (child.type === "text" && parent.flex?.direction === "row") {
            const cfs = child.text?.fontSize || 16;
            const clh = typeof child.text?.lineHeight === "number" ? child.text.lineHeight : 1.25;
            const ctext = typeof child.text === "string" ? child.text : (child.text?.content || "");
            const cTruncated = Boolean(child.text?.truncation || childInfo?.style?.["text-overflow"] === "ellipsis");
            const singleInRow = !ctext.includes("\n") && (!childMeas || childMeas.h <= cfs * clh * 1.55);
            if (!cTruncated && singleInRow && (cwOrig || "Fit") === "Fit" && child.text) {
              child.wMode = "Fit";
              child.text.wrap = "none";
            }
          }
        }
        continue;
      }

      if (!childMeas) continue;
      child.x = Math.round(((childMeas.x - parentMeas.x) - parentBorderL) * 100) / 100;
      child.y = Math.round(((childMeas.y - parentMeas.y) - parentBorderT) * 100) / 100;
      child.absolutePosition = true;
      // Measured x/y already incorporates CSS margin; keep margin off so CanvasNode
      // does not add marginTop/marginLeft twice on position:absolute elements.
      if (childInfo) childInfo.margin = null;
      delete child.margin;
      // The editor uses absolute placement to freeze measured browser layout,
      // even when the source element itself was static/relative. Preserve that
      // distinction for the inspector so it never looks like a hidden margin
      // or an unexplained user-authored absolute position.
      child.snapshotLayout = {
        measured: true,
        sourcePosition: childInfo?.style?.position || "static",
      };
    }
  }
}

// ---------------------------------------------------------------------------
// Post-passes (verified Stage G order, adapted): z-index → sibling
// order; flex gap recovery from uniform child margins.
// ---------------------------------------------------------------------------

function applyZOrder(list, conv) {
  if (!list || list.length < 2) return list;
  const withZ = list.map((id) => conv.byId.get(id)).filter(Boolean);
  if (!withZ.some((n) => conv.info.get(n.id)?.zIndex !== null && conv.info.get(n.id)?.zIndex !== undefined)) {
    return list;
  }
  const decorated = withZ.map((node, i) => ({ node, i, z: conv.info.get(node.id)?.zIndex ?? 0 }));
  decorated.sort((a, b) => a.z - b.z || a.i - b.i);
  return decorated.map((d) => d.node.id);
}

function recoverFlexGap(node, conv) {
  if (!node.flex || node.flex.gap.value) return;
  const kids = node.childIds
    .map((id) => conv.byId.get(id))
    .filter((k) => k && !k.absolutePosition);
  if (kids.length < 2) return;
  const column = node.flex.direction === "column";
  const lead = column ? "top" : "left";
  const trail = column ? "bottom" : "right";
  const marginsOf = (list, side) => list.map((k) => conv.info.get(k.id)?.margin[side] || 0);
  const uniform = (vals) => (vals.length && vals.every((v) => v === vals[0]) && vals[0] > 0 ? vals[0] : null);
  const fromLead = uniform(marginsOf(kids.slice(1), lead));
  const gap = fromLead ?? uniform(marginsOf(kids.slice(0, -1), trail));
  if (!gap) return;
  if (node.flex.wrap) {
    // Wrap containers fold the recovered gap into main-start padding.
    const side = column ? "top" : "left";
    node.flex.padding[side] = { value: (node.flex.padding[side]?.value || 0) + gap, tokenId: null };
  } else {
    node.flex.gap = { value: gap, tokenId: null };
  }

  // Once the uniform margin is recovered as container gap,
  // delete it from the children so they don't get double spacing (gap + margin)!
  if (fromLead) {
    const rawProp = column ? "margin-top" : "margin-left";
    for (const k of kids.slice(1)) {
      const kInfo = conv.info.get(k.id);
      if (kInfo) kInfo.margin[lead] = 0;
      if (k.rawStyle) delete k.rawStyle[rawProp];
      if (k.style?.customCss) delete k.style.customCss[rawProp];
    }
  } else if (gap) {
    const rawProp = column ? "margin-bottom" : "margin-right";
    for (const k of kids.slice(0, -1)) {
      const kInfo = conv.info.get(k.id);
      if (kInfo) kInfo.margin[trail] = 0;
      if (k.rawStyle) delete k.rawStyle[rawProp];
      if (k.style?.customCss) delete k.style.customCss[rawProp];
    }
  }
}

// ---------------------------------------------------------------------------
// Top-level conversion
// ---------------------------------------------------------------------------

/**
 * Convert plain-tree roots into model nodes.
 * Returns { roots, all, byId, stats, imageJobs } — nodes are NOT yet in
 * a doc; the caller inserts the root subtrees in one store commit.
 */
export function convertPlainTree(plainRoots, opts = {}) {
  const rootsIn = (plainRoots || []).filter((r) => r && !DROP_TAGS.has(r.tag));
  const stats = {
    elements: countElements(plainRoots || []),
    frames: 0, rects: 0, texts: 0, images: 0, svgs: 0, videos: 0,
    flex: 0, grids: 0, absolute: 0,
  };
  applyDocumentFixups(plainRoots || []);
  const conv = {
    byId: new Map(), all: [], info: new Map(), imageJobs: [], stats,
    measurements: opts.measurements || null,
    exactLayout: Boolean(opts.exactLayout),
  };
  const rootBucket = [];
  const baseCtx = {
    font: { ...DEFAULT_FONT }, whiteSpace: "", semantic: { bold: false, italic: false, underline: false, strike: false },
    absBucket: rootBucket,
    parentTag: null,
    parentDisplay: null,
    parentFlexDir: null,
    parentAlignItems: null,
    parentJustifyItems: null,
    parentContentW: null,
    parentContentH: null,
    parentGridCols: null,
  };
  const roots = [];
  rootsIn.forEach((el, idx) => {
    const ctx = idx === 0 && rootsIn.length === 1 ? { ...baseCtx, forceCB: true } : baseCtx;
    const node = buildElement(el, ctx, conv);
    if (!node) return;
    const info = conv.info.get(node.id);
    if (info && info.absolute) rootBucket.push(node);
    else roots.push(node);
  });
  for (const absNode of rootBucket) roots.push(absNode);

  // Position roots: a lone root sits at the origin; multiple roots
  // stack like a block column (absolute roots keep their offsets).
  // Measured roots keep their measured spot (the glue normalises
  // measurements so the outermost root measures at 0,0).
  let cursor = 0;
  for (const root of roots) {
    const info = conv.info.get(root.id);
    if (info && info.absolute) positionAbsolute(root, null, info, conv);
    else if (info && info.meas) {
      root.x = Math.round(info.meas.x * 100) / 100;
      root.y = Math.round(info.meas.y * 100) / 100;
      cursor = Math.max(cursor, root.y + nodeHeight(root, root.w, conv));
    } else {
      root.x = 0;
      root.y = cursor;
      cursor += nodeHeight(root, root.w, conv);
    }
    root.parentId = null;
  }
  conv.roots = roots;
  for (const root of roots) positionTree(root, conv);

  // Phase 5: Bottom-up Fit-height resolution.
  // After positionTree places children, freeform Fit-height containers that had no
  // browser-measured height (default h: 100) now get their height from their
  // children's actual bottom boundary. This prevents the vertical compression
  // symptom where all sections collapse into a 400px band.
  for (const root of roots) resolveContainerHeights(root, conv);

  // Re-run positionTree after heights are resolved so that block-flow cursors
  // use the corrected heights when stacking subsequent siblings.
  for (const root of roots) positionTree(root, conv);

  // Expand root frames only when NOT explicitly fixed or overflow-clipped
  for (const root of roots) {
    if (!root.childIds || root.childIds.length === 0) continue;
    const rootInfo = conv.info.get(root.id);
    if (root.clipContent || rootInfo?.meas?.h > 0 || root.hMode === "Fixed") continue;
    let maxBottom = 0;
    let maxRight = 0;
    const rootPadB = rootInfo?.padding?.bottom || 0;
    const rootPadR = rootInfo?.padding?.right || 0;

    for (const cid of root.childIds) {
      const child = conv.byId.get(cid);
      if (!child || child.hidden || child.absolutePosition) continue;
      const ch = typeof child.h === "number" ? child.h : (child.size?.h?.px || 0);
      const cw = typeof child.w === "number" ? child.w : (child.size?.w?.px || 0);
      const cy = typeof child.y === "number" ? child.y : (child.position?.y || 0);
      const cx = typeof child.x === "number" ? child.x : (child.position?.x || 0);
      maxBottom = Math.max(maxBottom, cy + ch);
      maxRight = Math.max(maxRight, cx + cw);
    }

    if (maxBottom > 0) {
      const totalH = Math.round((maxBottom + rootPadB) * 100) / 100;
      if (typeof root.h !== "number" || root.h < totalH) {
        root.h = totalH;
      }
    }
    if (maxRight > 0) {
      const totalW = Math.round((maxRight + rootPadR) * 100) / 100;
      if (typeof root.w !== "number" || root.w < totalW) {
        root.w = totalW;
      }
    }
  }

  // Post-passes: gap recovery (needs margins).
  // Note: DOM order is strictly preserved; z-index is handled by CSS stacking context.
  for (const node of conv.all) recoverFlexGap(node, conv);
  preserveMeasuredLayout(conv);

  // Re-check unclipped root container heights AFTER preserveMeasuredLayout
  // so an overflow:visible wrapper (e.g. body / min-height:100vh) covers its in-flow footer.
  for (const root of roots) {
    if (!root.childIds || root.childIds.length === 0 || root.clipContent || root.grid) continue;
    if (root.flex && root.flex.direction !== "column") continue;
    if (root.flex && root.hMode === "Fixed") continue;
    const rootInfo = conv.info.get(root.id);
    const rootPadT = rootInfo?.padding?.top || 0;
    const rootPadB = rootInfo?.padding?.bottom || 0;
    const isColFlex = root.flex?.direction === "column";
    let maxBottom = 0;
    let colSum = 0;
    let flowCount = 0;
    for (const cid of root.childIds) {
      const child = conv.byId.get(cid);
      const childInfo = conv.info.get(cid);
      if (!child || child.hidden || childInfo?.absolute) continue;
      const ch = child.type === "text" && child.hMode === "Fit"
        ? nodeHeight(child, root.w || 200, conv)
        : (typeof child.h === "number" ? child.h : (child.size?.h?.px || 0));
      const cy = typeof child.y === "number" ? child.y : (child.position?.y || 0);
      maxBottom = Math.max(maxBottom, cy + ch);
      colSum += ch;
      flowCount += 1;
    }
    const flexGap = isColFlex ? (root.flex?.gap?.value || 0) * Math.max(0, flowCount - 1) : 0;
    const contentBottom = isColFlex ? (rootPadT + colSum + flexGap) : maxBottom;
    if (contentBottom > 0) {
      const totalH = Math.round((contentBottom + rootPadB) * 100) / 100;
      if (typeof root.h !== "number" || totalH > root.h) {
        root.h = totalH;
      }
    }
  }
  if (roots.length === 1 && roots[0].type === "frame" && (!roots[0].fills || roots[0].fills.length === 0) && opts.measurements?.__documentBg) {
    const bgCol = parseColor(opts.measurements.__documentBg);
    if (bgCol && bgCol.opacity > 0) {
      roots[0].fills = [createPaint({ type: "solid", color: bgCol.hex, opacity: bgCol.opacity })];
    }
  }
  // In freeform containers, x/y already bake in any CSS margin; clear child margin so
  // CanvasNode's styleProps never double-applies marginTop/marginLeft on position:absolute.
  for (const parent of conv.all) {
    if (parent.flex || parent.grid) continue;
    for (const cid of parent.childIds || []) {
      const ci = conv.info.get(cid);
      if (ci) ci.margin = null;
      const cn = conv.byId.get(cid);
      if (cn) delete cn.margin;
    }
  }
  const orderedRoots = roots;

  return { roots: orderedRoots, all: conv.all, byId: conv.byId, stats, imageJobs: conv.imageJobs };
}

/** HTML string → conversion result (parse + convert). */
export function convertHtml(html, opts = {}) {
  return convertPlainTree(parseHtmlFragment(html), opts);
}

/**
 * Resolve converted image jobs through an injected async resolver
 * (src) → dataURL string | null. Successes are written into the nodes
 * (node.src for image nodes, paint.image.src for background paints);
 * failures strip the source and leave a neutral placeholder fill on
 * image nodes. Returns { applied, failed } — the caller groups all
 * failures into ONE "Failed to load N images" toast.
 */
export async function resolveImportedImages(result, resolver, concurrency = 6) {
  let applied = 0;
  let failed = 0;
  const jobs = result.imageJobs || [];
  if (jobs.length === 0) return { applied, failed };

  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, jobs.length));
  const runWorker = async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const node = result.byId.get(job.nodeId);
      if (!node) continue;
      let data = null;
      try {
        data = await resolver(job.src);
      } catch {
        data = null;
      }
      if (data) {
        applied += 1;
        if (job.paintId) {
          const paint = (node.fills || []).find((f) => f.id === job.paintId);
          if (paint && paint.image) paint.image.src = data;
        } else {
          node.src = data;
        }
      } else {
        failed += 1;
        if (job.paintId) {
          node.fills = (node.fills || []).filter((f) => f.id !== job.paintId);
        } else {
          node.src = null;
          if (!node.fills || node.fills.length === 0) {
            node.fills = [createPaint({ type: "solid", color: "#E5E5E5" })];
          }
        }
      }
    }
  };
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return { applied, failed };
}

/**
 * Format a pure converter node to fit Canvas Tool's document model schema:
 * position, size, layout (flex/freeform), style (fills, borders, radius, shadows, blendMode, opacity),
 * clipContent, rotation, text, image, and svg.
 */
export function formatNodeForCanvasTool(node) {
  let posX = typeof node.x === "number" ? Math.round(node.x * 100) / 100 : 0;
  let posY = typeof node.y === "number" ? Math.round(node.y * 100) / 100 : 0;
  if (!node.absolutePosition) {
    if (Math.abs(posX) < 0.05) posX = 0;
  }
  const widthPx = typeof node.w === "number" ? (node.w === 0 ? 0 : Math.max(1, Math.round(node.w * 100) / 100)) : 100;
  const heightPx = typeof node.h === "number" ? (node.h === 0 ? 0 : Math.max(1, Math.round(node.h * 100) / 100)) : 100;

  node.position = {
    x: posX,
    y: posY,
    ...(node.absolutePosition ? { absolute: true } : { absolute: false }),
  };

  const wKind = node.wMode === "Fit" ? "fit" : (node.wMode === "Fill" ? "fill" : (node.wMode === "Auto" ? "auto" : (node.wMode === "Relative" ? "relative" : "fixed")));
  const hKind = node.hMode === "Fit" ? "fit" : (node.hMode === "Fill" ? "fill" : (node.hMode === "Auto" ? "auto" : (node.hMode === "Relative" ? "relative" : "fixed")));
  node.size = {
    w: { kind: wKind, px: widthPx, ...(node.wMode === "Relative" ? { pct: node.w } : {}) },
    h: { kind: hKind, px: heightPx, ...(node.hMode === "Relative" ? { pct: node.h } : {}) },
  };

  if (node.flex) {
    const padTop = node.flex.padding?.top?.value ?? 0;
    const padRight = node.flex.padding?.right?.value ?? 0;
    const padBottom = node.flex.padding?.bottom?.value ?? 0;
    const padLeft = node.flex.padding?.left?.value ?? 0;
    node.layout = {
      mode: "flex",
      direction: node.flex.direction || "row",
      reverse: Boolean(node.flex.reverse),
      wrap: Boolean(node.flex.wrap),
      gap: node.flex.gap?.value ?? (typeof node.flex.gap === "number" ? node.flex.gap : 0),
      alignMain: node.flex.alignMain || "start",
      alignCross: node.flex.alignCross || "start",
      padding: {
        t: padTop,
        r: padRight,
        b: padBottom,
        l: padLeft,
        h: padLeft === padRight ? padLeft : padLeft,
        v: padTop === padBottom ? padTop : padTop,
      },
    };
  } else if (node.grid) {
    node.layout = {
      ...node.grid,
      mode: "grid",
    };
  } else {
    node.layout = { mode: "freeform" };
  }

  const pad = (node.padding ? { top: node.padding.t, right: node.padding.r, bottom: node.padding.b, left: node.padding.l } : parseBoxEdges(node.rawStyle || {}, "padding"));
  if (pad.top || pad.right || pad.bottom || pad.left) {
    const padObj = {
      t: pad.top || 0,
      r: pad.right || 0,
      b: pad.bottom || 0,
      l: pad.left || 0,
      h: pad.left || 0,
      v: pad.top || 0,
    };
    node.padding = padObj;
    if (node.layout) node.layout.padding = padObj;
  }
  const mar = node.margin
    ? {
        top: node.margin.t === "auto" ? 0 : node.margin.t,
        right: node.margin.r === "auto" ? 0 : node.margin.r,
        bottom: node.margin.b === "auto" ? 0 : node.margin.b,
        left: node.margin.l === "auto" ? 0 : node.margin.l,
        auto: node.margin.auto || {
          top: node.margin.t === "auto" || Boolean(node.margin.autoV),
          right: node.margin.r === "auto" || Boolean(node.margin.autoH),
          bottom: node.margin.b === "auto" || Boolean(node.margin.autoV),
          left: node.margin.l === "auto" || Boolean(node.margin.autoH),
        },
      }
    : parseBoxEdges(node.rawStyle || {}, "margin");
  const hasAnyMargin =
    mar.top ||
    mar.right ||
    mar.bottom ||
    mar.left ||
    mar.auto?.left ||
    mar.auto?.right ||
    mar.auto?.top ||
    mar.auto?.bottom ||
    node.centerX ||
    node.centerY;
  if (hasAnyMargin) {
    const isAutoH = Boolean(mar.auto?.left && mar.auto?.right) || Boolean(node.centerX);
    const isAutoV = Boolean(mar.auto?.top && mar.auto?.bottom) || Boolean(node.centerY);
    const autoL = isAutoH || Boolean(mar.auto?.left);
    const autoR = isAutoH || Boolean(mar.auto?.right);
    const autoT = isAutoV || Boolean(mar.auto?.top);
    const autoB = isAutoV || Boolean(mar.auto?.bottom);
    const marObj = {
      t: autoT ? "auto" : (mar.top || 0),
      r: autoR ? "auto" : (mar.right || 0),
      b: autoB ? "auto" : (mar.bottom || 0),
      l: autoL ? "auto" : (mar.left || 0),
      h: isAutoH ? "auto" : (mar.left || 0),
      v: isAutoV ? "auto" : (mar.top || 0),
      autoH: isAutoH,
      autoV: isAutoV,
      ...(mar.auto ? { auto: mar.auto } : {}),
    };
    node.margin = marObj;
    if (node.layout) node.layout.margin = marObj;
  }

  // Format fills for CanvasNode / Inspector
  const fills = (node.fills || []).map((f) => {
    if (f.type === "gradient" || f.kind === "gradient") {
      const g = f.gradient || f;
      return {
        kind: "gradient",
        gradientType: g.kind === "radial" ? "radial" : (g.kind === "conic" ? "conic" : "linear"),
        angle: g.angle ?? 180,
        stops: (g.stops || []).map((s) => ({
          color: s.color,
          alpha: s.opacity != null ? (s.opacity > 1 ? s.opacity / 100 : s.opacity) : (s.alpha ?? 1),
          at: s.at ?? 0,
        })),
        css: f.css || g.css || undefined,
      };
    }
    if (f.type === "image" || f.kind === "image") {
      const rawFit = mapObjectFit(f.image?.fit || f.fit || node.rawStyle?.["object-fit"]);
      return {
        kind: "image",
        url: f.image?.src || f.url || "",
        fit: rawFit || (f.image?.fit || f.fit || "fill"),
      };
    }
    return {
      kind: "solid",
      color: f.color || "#000000",
      alpha: f.opacity != null ? (f.opacity > 1 ? f.opacity / 100 : f.opacity) : (f.alpha ?? 1),
    };
  });

  // Format borders
  const borders = [];
  if (Array.isArray(node.borders)) {
    for (const b of node.borders) {
      if (b && b.width > 0) {
        const hex = b.color?.hex || b.color || "#000000";
        const op = b.color?.opacity ?? b.opacity ?? 100;
        borders.push({
          side: (b.side || "all").toLowerCase(),
          width: b.width,
          style: b.style || "solid",
          color: hex,
          opacity: op,
          alpha: op > 1 ? op / 100 : op,
          paint: b.paint || { kind: "solid", color: hex, alpha: op > 1 ? op / 100 : op },
        });
      }
    }
    if (borders.length === 4) {
      const first = borders[0];
      const allSame = borders.every(
        (b) => b.width === first.width && b.style === first.style && b.paint?.color === first.paint?.color && b.paint?.alpha === first.paint?.alpha
      );
      if (allSame) {
        borders.splice(0, 4, {
          side: "all",
          width: first.width,
          style: first.style,
          color: first.color,
          opacity: first.opacity,
          alpha: first.alpha,
          paint: first.paint,
        });
      }
    }
  }

  // Format radius
  let radius = 0;
  if (node.radius) {
    if (typeof node.radius === "number") {
      radius = Math.min(9999, Math.max(0, node.radius));
    } else if (Array.isArray(node.radius.corners)) {
      const [tl, tr, br, bl] = node.radius.corners;
      radius = {
        tl: Math.min(9999, Math.max(0, tl || 0)),
        tr: Math.min(9999, Math.max(0, tr || 0)),
        br: Math.min(9999, Math.max(0, br || 0)),
        bl: Math.min(9999, Math.max(0, bl || 0)),
      };
    } else if (typeof node.radius.value === "number") {
      radius = Math.min(9999, Math.max(0, node.radius.value));
    }
  }

  const customCss = {};
  if (node.rawStyle && typeof node.rawStyle === "object") {
    for (const [k, v] of Object.entries(node.rawStyle)) {
      if (v != null && String(v).trim() !== "" && !isIgnoredOtherStyle(k, v)) {
        customCss[k] = { value: String(v).trim(), enabled: true };
      }
    }
    // Also prune ignored props from node.rawStyle so it stays completely clean
    for (const k of Object.keys(node.rawStyle)) {
      if (isIgnoredOtherStyle(k, node.rawStyle[k])) {
        delete node.rawStyle[k];
      }
    }
    if (Object.keys(node.rawStyle).length === 0) {
      delete node.rawStyle;
    }
  }

  const formatShadowList = (list) => (list || []).map((s) => {
    const op = s.opacity ?? 100;
    const alpha = s.alpha ?? (op > 1 ? op / 100 : op);
    return {
      x: s.x ?? 0,
      y: s.y ?? 0,
      blur: s.blur ?? 0,
      spread: s.spread ?? 0,
      color: s.color || "#000000",
      opacity: op,
      alpha,
    };
  });
  const formattedShadows = formatShadowList(node.shadows);
  const formattedInnerShadows = formatShadowList(node.innerShadows);

  node.style = {
    fills,
    fill: fills[0] || null,
    borders,
    border: borders[0] || null,
    radius,
    shadow: formattedShadows,
    shadows: formattedShadows,
    innerShadow: formattedInnerShadows,
    innerShadows: formattedInnerShadows,
    blendMode: node.blendMode || "normal",
    opacity: node.opacity != null ? (node.opacity > 1 ? node.opacity / 100 : node.opacity) : 1,
    overflow: node.clipContent ? "hidden" : "visible",
    ...(node.filters ? { filters: node.filters } : {}),
    ...(Object.keys(customCss).length ? { customCss } : {}),
  };

  node.clipContent = Boolean(node.clipContent);
  node.rotation = node.rotation ?? 0;

  if (node.type === "text" && node.text) {
    const rawContent = node.text.content || "";
    const isItalic = node.text.fontStyle === "Italic" || Boolean(node.text.italic);
    const fs = node.text.fontSize || 16;
    const lh = normalizeLineHeight(node.text.lineHeight, fs);
    const rawWs = (node.rawStyle?.["white-space"] || node.text.whiteSpace || "").toLowerCase();
    const explicitNowrap = rawWs === "nowrap" || rawWs === "pre";
    node.text = {
      content: rawContent,
      fontFamily: node.text.fontFamily || "Inter",
      fontWeight: node.text.fontWeight || 400,
      fontSize: fs,
      lineHeight: lh,
      letterSpacing: node.text.letterSpacing || 0,
      align: node.text.alignX || node.text.align || "left",
      underline: Boolean(node.text.underline),
      case: node.text.textTransform === "uppercase" ? "upper" : (node.text.textTransform === "lowercase" ? "lower" : "none"),
      fontStyle: isItalic ? "Italic" : (node.text.fontStyle || "Regular"),
      italic: isItalic,
      truncation: Boolean(node.text.truncation) || node.rawStyle?.["text-overflow"] === "ellipsis" || undefined,
      wrap: explicitNowrap ? "none" : (node.text.wrap || "wrap"),
      ...(node.text.html ? { html: node.text.html } : {}),
    };
    if (fills.length && fills[0].color) {
      node.style.color = fills[0].color;
    }
  }

  if (node.type === "path" || node.type === "polygon") {
    if (!node.style) node.style = {};
    if (node.fill && node.fill !== "none") {
      const fillObj = { kind: "solid", color: node.fill };
      node.style.fill = fillObj;
      node.style.fills = [fillObj];
    } else {
      node.style.fill = null;
      node.style.fills = [];
    }
    if (node.stroke && node.stroke !== "none") {
      node.style.stroke = {
        width: node.strokeWidth || 1.3,
        paint: { kind: "solid", color: node.stroke, alpha: 1 },
      };
    } else {
      node.style.stroke = null;
    }
  }

  if (node.type === "group") {
    if (!node.style) node.style = {};
    if (node.fill && node.fill !== "none") {
      node.style.fill = { kind: "solid", color: node.fill };
    }
    if (node.stroke && node.stroke !== "none") {
      node.style.stroke = {
        width: node.strokeWidth || 1.3,
        paint: { kind: "solid", color: node.stroke, alpha: 1 },
      };
    }
  }

  if (node.type === "svg") {
    if (!node.svgMarkup && node.rawSvg) node.svgMarkup = node.rawSvg;
    if (node.svgMarkup && !node.svgOuterHtml) node.svgOuterHtml = node.svgMarkup;
    if (node.color) {
      if (!node.style) node.style = {};
      node.style.color = node.color;
    }
  }

  if (node.type === "image" && node.src) {
    const rawFit = mapObjectFit(node.rawStyle?.["object-fit"] || node.image?.fit);
    const fit = rawFit || "cover";
    node.image = { url: node.src, fit };
    if (!node.style) node.style = {};
    if (!node.style.fills || !node.style.fills.some((f) => f && f.kind === "image")) {
      const fileName = node.src.split("/").pop().split("?")[0] || "image";
      const imgFill = {
        kind: "image",
        url: node.src,
        fit,
        fileName,
        name: fileName,
        visible: true,
        blendMode: "normal",
      };
      node.style.fills = [imgFill, ...(node.style.fills || [])];
      node.style.fill = node.style.fills[0];
    }
  }

  return node;
}

/**
 * Measure HTML in a hidden off-screen iframe to recover exact layout geometry.
 */
export async function measureHtml(html, plainRoots) {
  if (typeof document === "undefined") return null;
  try {
    const plain = flattenElements(plainRoots);
    if (!plain.length) return null;
    const rootStyle = parseStyleAttribute(plainRoots[0]?.attrs?.style || "");
    const frameW = px(rootStyle.width) || px(rootStyle["min-width"]) || px(rootStyle["max-width"]) || 1440;
    const frameH = px(rootStyle.height) || 900;
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = `position:fixed;left:-100000px;top:0;width:${frameW}px;height:${frameH}px;visibility:hidden;pointer-events:none;border:0;`;
    document.body.appendChild(iframe);
    try {
      const doc = iframe.contentDocument;
      if (!doc) return null;

      // Scan font families from HTML; always include Inter
      const fontsToLoad = new Set(["Inter"]);
      try {
        const extracted = extractFontFamiliesFromHtml(html);
        for (const f of extracted) fontsToLoad.add(f);
      } catch {}
      const fontLinks = buildGoogleFontLinks(fontsToLoad);

      // Determine if the HTML is a full document or a Paper/clipboard snapshot.
      // A "Paper snapshot" wraps in <x-paper-html> and carries all computed styles inline.
      // We detect it to avoid injecting Tailwind CDN (which would re-interpret UA styles).
      const isPaperSnapshot = /<x-paper-html[\s>]/i.test(html) || /paper-snapshot-original-tag/i.test(html);
      // isFullDoc: contains a real <html> element that is part of the actual content (not clipboard wrapper).
      // For clipboard-wrapped Paper snapshots, the outer <html><body> is the OS clipboard artifact.
      const isFullDoc = !isPaperSnapshot && /^<!doctype\s|^<html[\s>]/i.test(html.trim());
      const tailwindScript = `<script src="https://cdn.tailwindcss.com"></script>`;
      const defaultVars = `
<style>
  :root {
    --background: 0 0% 100%;
    --foreground: 240 10% 3.9%;
    --card: 0 0% 100%;
    --card-foreground: 240 10% 3.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 10% 3.9%;
    --primary: 240 5.9% 10%;
    --primary-foreground: 0 0% 98%;
    --secondary: 240 4.8% 95.9%;
    --secondary-foreground: 240 5.9% 10%;
    --muted: 240 4.8% 95.9%;
    --muted-foreground: 240 3.8% 46.1%;
    --accent: 240 4.8% 95.9%;
    --accent-foreground: 240 5.9% 10%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 0 0% 98%;
    --border: 240 5.9% 90%;
    --input: 240 5.9% 90%;
    --ring: 240 5.9% 10%;
    --radius: 0.5rem;
  }
</style>`;

      doc.open();
      const uaFormResetRule = `button, [type="button"], [type="submit"], [type="reset"], input:where(:not([type="checkbox"], [type="radio"], [type="range"], [type="color"])), select, textarea { background-color: transparent; background-image: none; font: inherit; color: inherit; border-width: 0; }`;
      if (isFullDoc) {
        const fullDocReset = `<style>${uaFormResetRule}</style>`;
        const docWithReset = /<head[^>]*>/i.test(html)
          ? html.replace(/<head([^>]*)>/i, `<head$1>${fullDocReset}`)
          : `${fullDocReset}${html}`;
        doc.write(docWithReset);
      } else if (isPaperSnapshot) {
        // Paper snapshot: all styles are inline computed values. We do NOT inject Tailwind
        // (it would recalculate classes and produce wrong sizes). We only inject fonts and
        // a minimal base reset to suppress UA defaults (including UA buttonface / input field fill) from causing noise.
        const paperReset = `<style>
*, *::before, *::after { box-sizing: border-box; border-width: 0; border-style: none; }
body { margin: 0; padding: 0; }
${uaFormResetRule}
x-paper-html, x-snap { display: contents; }
</style>`;
        // Extract the raw <x-paper-html>…</x-paper-html> fragment from the clipboard wrapper
        let fragment = html;
        const paperStart = html.indexOf("<x-paper-html");
        if (paperStart !== -1) fragment = html.slice(paperStart);
        doc.write(`<!doctype html><html><head><meta charset="utf-8">\n${fontLinks}\n${paperReset}\n</head><body style="margin:0;padding:0">${fragment}</body></html>`);
      } else {
        const baseReset = `<style>${uaFormResetRule}</style>`;
        doc.write(`<!doctype html><html><head><meta charset="utf-8">\n${fontLinks}\n${baseReset}\n${tailwindScript}\n${defaultVars}\n</head><body style="margin:0;padding:0">${html}</body></html>`);
      }
      doc.close();

      // Wait for fonts to be ready (up to 4000ms)
      await Promise.race([
        doc.fonts ? doc.fonts.ready : Promise.resolve(),
        new Promise((r) => setTimeout(r, 4000)),
      ]);

      // Wait for images to load (up to 4000ms)
      await Promise.race([
        Promise.all(
          Array.from(doc.images || []).map((img) =>
            img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; })
          )
        ),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
      // For non-Paper fragments with classes, wait briefly for Tailwind CDN to inject its stylesheet
      if (!isPaperSnapshot && !isFullDoc && /\bclass\s*=/.test(html)) {
        const twDeadline = Date.now() + 400;
        while (Date.now() < twDeadline) {
          const hasTwStyle = Array.from(doc.head?.querySelectorAll("style") || []).some(
            (st) => (st.textContent || "").includes("--tw-")
          );
          if (hasTwStyle) break;
          await new Promise((r) => setTimeout(r, 25));
        }
      }
      await new Promise((r) => setTimeout(r, 30));

      let domRoots = Array.from(doc.body.children || []).filter(
        (c) => c && !DROP_TAGS.has((c.tagName || "").toLowerCase())
      );
      // Unwrap <html>, <body>, <x-paper-html>, <x-snap> wrappers matching unwrapRoots()
      for (let depth = 0; depth < 5; depth++) {
        if (domRoots.length === 1) {
          const first = domRoots[0];
          const t = first.tagName.toLowerCase();
          if (t === "x-paper-html" || t === "x-snap" || t === "body" || t === "html") {
            domRoots = Array.from(first.children || []).filter(
              (c) => c && !DROP_TAGS.has((c.tagName || "").toLowerCase())
            );
            continue;
          }
        }
        break;
      }

      const originEl = domRoots[0] || doc.body.firstElementChild || doc.body;
      const origin = originEl.getBoundingClientRect();
      const map = new Map();
      if (doc.defaultView) {
        const bodyCs = doc.defaultView.getComputedStyle(doc.body);
        const htmlCs = doc.defaultView.getComputedStyle(doc.documentElement);
        const bodyBg = bodyCs?.backgroundColor;
        const htmlBg = htmlCs?.backgroundColor;
        const isOpaqueBg = (c) => c && c !== "transparent" && c !== "rgba(0, 0, 0, 0)";
        if (isOpaqueBg(bodyBg)) map.__documentBg = bodyBg;
        else if (isOpaqueBg(htmlBg)) map.__documentBg = htmlBg;
      }

      function extractPseudoMetrics(domEl, parentRect, pseudoName) {
        const pcs = doc.defaultView ? doc.defaultView.getComputedStyle(domEl, pseudoName) : null;
        if (!pcs) return null;
        const rawContent = String(pcs.content || "").trim();
        if (!rawContent || rawContent === "none" || rawContent === "normal") return null;
        if (pcs.display === "none" || pcs.visibility === "hidden" || pcs.opacity === "0") return null;

        let text = "";
        if ((rawContent.startsWith('"') && rawContent.endsWith('"')) || (rawContent.startsWith("'") && rawContent.endsWith("'"))) {
          text = rawContent.slice(1, -1);
        }
        const pw = parseFloat(pcs.width) || 0;
        const ph = parseFloat(pcs.height) || 0;
        const hasBg =
          (pcs.backgroundColor && pcs.backgroundColor !== "rgba(0, 0, 0, 0)" && pcs.backgroundColor !== "transparent") ||
          (pcs.backgroundImage && pcs.backgroundImage !== "none");
        const hasBorder = [pcs.borderTopWidth, pcs.borderRightWidth, pcs.borderBottomWidth, pcs.borderLeftWidth].some(
          (v) => v && v !== "0px"
        );
        const hasShadow = Boolean(pcs.boxShadow && pcs.boxShadow !== "none");
        if (!text && !((hasBg || hasBorder || hasShadow) && pw > 0 && ph > 0)) return null;

        let relX = 0;
        let relY = 0;
        if (pcs.position === "absolute" || pcs.position === "fixed") {
          const leftVal = parseFloat(pcs.left);
          const rightVal = parseFloat(pcs.right);
          const topVal = parseFloat(pcs.top);
          const bottomVal = parseFloat(pcs.bottom);
          if (Number.isFinite(leftVal)) relX = leftVal;
          else if (Number.isFinite(rightVal)) relX = parentRect.width - pw - rightVal;
          if (Number.isFinite(topVal)) relY = topVal;
          else if (Number.isFinite(bottomVal)) relY = parentRect.height - ph - bottomVal;
        }
        return {
          text,
          w: pw,
          h: ph,
          relX: Math.round(relX * 100) / 100,
          relY: Math.round(relY * 100) / 100,
          position: pcs.position,
          display: pcs.display,
          zIndex: pcs.zIndex,
          backgroundColor: pcs.backgroundColor,
          backgroundImage: pcs.backgroundImage,
          borderTopWidth: pcs.borderTopWidth,
          borderRightWidth: pcs.borderRightWidth,
          borderBottomWidth: pcs.borderBottomWidth,
          borderLeftWidth: pcs.borderLeftWidth,
          borderTopStyle: pcs.borderTopStyle,
          borderRightStyle: pcs.borderRightStyle,
          borderBottomStyle: pcs.borderBottomStyle,
          borderLeftStyle: pcs.borderLeftStyle,
          borderTopColor: pcs.borderTopColor,
          borderRightColor: pcs.borderRightColor,
          borderBottomColor: pcs.borderBottomColor,
          borderLeftColor: pcs.borderLeftColor,
          borderTopLeftRadius: pcs.borderTopLeftRadius,
          borderTopRightRadius: pcs.borderTopRightRadius,
          borderBottomRightRadius: pcs.borderBottomRightRadius,
          borderBottomLeftRadius: pcs.borderBottomLeftRadius,
          boxShadow: pcs.boxShadow,
          opacity: pcs.opacity,
          color: pcs.color,
          fontFamily: pcs.fontFamily,
          fontSize: pcs.fontSize,
          fontWeight: pcs.fontWeight,
          lineHeight: pcs.lineHeight,
          transform: pcs.transform,
          mixBlendMode: pcs.mixBlendMode,
          filter: pcs.filter,
          backdropFilter: pcs.webkitBackdropFilter || pcs.backdropFilter,
        };
      }

      function extractInlineTextRect(domEl) {
        if (!doc.createRange) return null;
        try {
          const textNodes = Array.from(domEl.childNodes || []).filter(
            (c) => c && c.nodeType === 3 && c.textContent && c.textContent.trim(),
          );
          if (!textNodes.length) return null;
          const range = doc.createRange();
          range.selectNodeContents(domEl);
          const tr = range.getBoundingClientRect();
          if (!tr || (tr.width <= 0 && tr.height <= 0)) return null;
          return {
            x: Math.round((tr.left - origin.left) * 100) / 100,
            y: Math.round((tr.top - origin.top) * 100) / 100,
            w: Math.round(tr.width * 100) / 100,
            h: Math.round(tr.height * 100) / 100,
          };
        } catch {
          return null;
        }
      }

      function extractDomMetrics(domEl) {
        const r = domEl.getBoundingClientRect();
        const cs = doc.defaultView ? doc.defaultView.getComputedStyle(domEl) : null;
        return {
          x: Math.round((r.left - origin.left) * 100) / 100,
          y: Math.round((r.top - origin.top) * 100) / 100,
          w: Math.round(r.width * 100) / 100,
          h: Math.round(r.height * 100) / 100,
          offsetW: typeof domEl.offsetWidth === "number" ? domEl.offsetWidth : undefined,
          offsetH: typeof domEl.offsetHeight === "number" ? domEl.offsetHeight : undefined,
          inlineTextRect: extractInlineTextRect(domEl),
          pseudoBefore: extractPseudoMetrics(domEl, r, "::before"),
          pseudoAfter: extractPseudoMetrics(domEl, r, "::after"),
          computedWidth: cs ? cs.width : undefined,
          computedHeight: cs ? cs.height : undefined,
          computedDisplay: cs ? cs.display : undefined,
          computedBoxSizing: cs ? cs.boxSizing : undefined,
          computedFlex: cs ? cs.flex : undefined,
          computedFlexDirection: cs ? cs.flexDirection : undefined,
          computedFlexWrap: cs ? cs.flexWrap : undefined,
          computedFlexGrow: cs ? cs.flexGrow : undefined,
          computedFlexShrink: cs ? cs.flexShrink : undefined,
          computedJustifyContent: cs ? cs.justifyContent : undefined,
          computedAlignItems: cs ? cs.alignItems : undefined,
          computedRowGap: cs ? cs.rowGap : undefined,
          computedColumnGap: cs ? cs.columnGap : undefined,
          computedGap: cs ? cs.gap : undefined,
          computedGridTemplateColumns: cs ? cs.gridTemplateColumns : undefined,
          computedGridTemplateRows: cs ? cs.gridTemplateRows : undefined,
          computedGridAutoFlow: cs ? cs.gridAutoFlow : undefined,
          computedGridColumn: cs ? cs.gridColumn : undefined,
          computedGridRow: cs ? cs.gridRow : undefined,
          computedAlignSelf: cs ? cs.alignSelf : undefined,
          computedMargin: cs ? cs.margin : undefined,
          computedMarginTop: cs ? cs.marginTop : undefined,
          computedMarginRight: cs ? cs.marginRight : undefined,
          computedMarginBottom: cs ? cs.marginBottom : undefined,
          computedMarginLeft: cs ? cs.marginLeft : undefined,
          computedPadding: cs ? cs.padding : undefined,
          computedPaddingTop: cs ? cs.paddingTop : undefined,
          computedPaddingRight: cs ? cs.paddingRight : undefined,
          computedPaddingBottom: cs ? cs.paddingBottom : undefined,
          computedPaddingLeft: cs ? cs.paddingLeft : undefined,
          computedBackgroundColor: cs ? cs.backgroundColor : undefined,
          computedColor: cs ? cs.color : undefined,
          computedFontSize: cs ? cs.fontSize : undefined,
          computedFontWeight: cs ? cs.fontWeight : undefined,
          computedFontFamily: cs ? cs.fontFamily : undefined,
          computedLineHeight: cs ? cs.lineHeight : undefined,
          computedBorderTopWidth: cs ? cs.borderTopWidth : undefined,
          computedBorderRightWidth: cs ? cs.borderRightWidth : undefined,
          computedBorderBottomWidth: cs ? cs.borderBottomWidth : undefined,
          computedBorderLeftWidth: cs ? cs.borderLeftWidth : undefined,
          computedBorderTopColor: cs ? cs.borderTopColor : undefined,
          computedBorderRightColor: cs ? cs.borderRightColor : undefined,
          computedBorderBottomColor: cs ? cs.borderBottomColor : undefined,
          computedBorderLeftColor: cs ? cs.borderLeftColor : undefined,
          computedBorderTopStyle: cs ? cs.borderTopStyle : undefined,
          computedBorderRightStyle: cs ? cs.borderRightStyle : undefined,
          computedBorderBottomStyle: cs ? cs.borderBottomStyle : undefined,
          computedBorderLeftStyle: cs ? cs.borderLeftStyle : undefined,
          computedBorderTopLeftRadius: cs ? cs.borderTopLeftRadius : undefined,
          computedBorderTopRightRadius: cs ? cs.borderTopRightRadius : undefined,
          computedBorderBottomRightRadius: cs ? cs.borderBottomRightRadius : undefined,
          computedBorderBottomLeftRadius: cs ? cs.borderBottomLeftRadius : undefined,
          computedBoxShadow: cs ? cs.boxShadow : undefined,
          computedMaxWidth: cs ? cs.maxWidth : undefined,
          computedMinWidth: cs ? cs.minWidth : undefined,
          computedTextAlign: cs ? cs.textAlign : undefined,
          computedAlignContent: cs ? cs.alignContent : undefined,
          computedJustifyItems: cs ? cs.justifyItems : undefined,
          computedFlexBasis: cs ? cs.flexBasis : undefined,
          computedBackgroundImage: cs ? cs.backgroundImage : undefined,
          computedBackgroundClip: cs ? (cs.webkitBackgroundClip || cs.backgroundClip) : undefined,
          computedBackdropFilter: cs ? (cs.webkitBackdropFilter || cs.backdropFilter) : undefined,
          computedFilter: cs ? cs.filter : undefined,
          computedMixBlendMode: cs ? cs.mixBlendMode : undefined,
          computedTransform: cs ? cs.transform : undefined,
          computedObjectFit: cs ? cs.objectFit : undefined,
          computedMinHeight: cs ? cs.minHeight : undefined,
          computedMaxHeight: cs ? cs.maxHeight : undefined,
          computedTextDecorationLine: cs ? cs.textDecorationLine : undefined,
          computedTextTransform: cs ? cs.textTransform : undefined,
          computedTextOverflow: cs ? cs.textOverflow : undefined,
          computedLetterSpacing: cs ? cs.letterSpacing : undefined,
          computedWhiteSpace: cs ? cs.whiteSpace : undefined,
          computedOpacity: cs ? cs.opacity : undefined,
          computedOverflowX: cs ? cs.overflowX : undefined,
          computedOverflowY: cs ? cs.overflowY : undefined,
        };
      }

      // 1. Recursive tree matching: matches plain tree structure to DOM tree structure (ignoring DROP_TAGS)
      function matchSubtree(plainNode, domNode) {
        if (!plainNode || !domNode) return;
        if (domNode.nodeType === 1 && plainNode.tag && domNode.tagName.toLowerCase() === plainNode.tag.toLowerCase()) {
          map.set(plainNode, extractDomMetrics(domNode));
        }
        const plainElementKids = (plainNode.children || []).filter(
          (c) => c && typeof c.text !== "string" && !DROP_TAGS.has((c.tag || "").toLowerCase())
        );
        const domElementKids = Array.from(domNode.children || []).filter(
          (c) => c && !DROP_TAGS.has((c.tagName || "").toLowerCase())
        );
        const len = Math.min(plainElementKids.length, domElementKids.length);
        for (let k = 0; k < len; k++) {
          matchSubtree(plainElementKids[k], domElementKids[k]);
        }
        if (doc.createRange) {
          const plainTextKids = (plainNode.children || []).filter(
            (c) => c && typeof c.text === "string" && c.text.trim()
          );
          const domTextKids = Array.from(domNode.childNodes || []).filter(
            (c) => c && c.nodeType === 3 && c.textContent && c.textContent.trim()
          );
          const tLen = Math.min(plainTextKids.length, domTextKids.length);
          for (let t = 0; t < tLen; t++) {
            try {
              const range = doc.createRange();
              range.selectNodeContents(domTextKids[t]);
              const tr = range.getBoundingClientRect();
              if (tr && (tr.width > 0 || tr.height > 0)) {
                map.set(plainTextKids[t], {
                  x: Math.round((tr.left - origin.left) * 100) / 100,
                  y: Math.round((tr.top - origin.top) * 100) / 100,
                  w: Math.round(tr.width * 100) / 100,
                  h: Math.round(tr.height * 100) / 100,
                });
              }
            } catch {}
          }
        }
      }

      const plainElementRoots = plainRoots.filter(
        (r) => r && typeof r.text !== "string" && !DROP_TAGS.has((r.tag || "").toLowerCase())
      );

      const rootLen = Math.min(plainElementRoots.length, domRoots.length);
      for (let r = 0; r < rootLen; r++) {
        matchSubtree(plainElementRoots[r], domRoots[r]);
      }

      // 2. Preorder sequential matching fallback for any elements not yet matched (excluding DROP_TAGS)
      const domEls = Array.from(doc.body.querySelectorAll("*")).filter(
        (el) => !DROP_TAGS.has((el.tagName || "").toLowerCase())
      );
      const plainVisible = plain.filter((el) => !DROP_TAGS.has((el.tag || "").toLowerCase()));
      if (domEls.length !== plainVisible.length) {
        console.warn(`[measureHtml] Measured element count (${domEls.length}) differs from plain tree count (${plainVisible.length}).`);
      }
      const limit = Math.min(domEls.length, plainVisible.length);
      for (let i = 0; i < limit; i += 1) {
        if (!map.has(plainVisible[i]) && domEls[i].tagName.toLowerCase() === plainVisible[i].tag.toLowerCase()) {
          map.set(plainVisible[i], extractDomMetrics(domEls[i]));
        }
      }
      return map;
    } finally {
      iframe.remove();
    }
  } catch {
    return null;
  }
}

/**
 * Top-level async snapshot-to-canvas converter for clipboard / paste.
 */
export async function convertSnapshotToCanvasNodes(
  html,
  { measure = true, exactLayout = true, resolveImage = null, deferImages = false } = {},
) {
  const paperHtml = extractPaperHtml(html);
  const cleanHtml = paperHtml || html;
  if (typeof document !== "undefined") {
    ensureFonts(cleanHtml);
  }
  const plainRoots = parseHtmlFragment(cleanHtml);
  let measurements = null;
  if (measure && typeof document !== "undefined") {
    // Keep the snapshot wrapper for the measuring iframe. Its styles are
    // already computed inline, and treating it as generic HTML would inject
    // Tailwind and alter the geometry before conversion.
    const measurementHtml = paperHtml !== null
      ? `<x-paper-html>${cleanHtml}</x-paper-html>`
      : cleanHtml;
    measurements = await measureHtml(measurementHtml, plainRoots);
  }
  const result = convertPlainTree(plainRoots, { measurements, exactLayout });
  let imageStats = { applied: 0, failed: 0 };
  if (deferImages || typeof resolveImage === "function") {
    // Also persist large embedded raster data: URLs into R2 storage instead of storing multi-MB inline strings in D1
    for (const node of result.all) {
      if (typeof node.src === "string" && node.src.startsWith("data:image/") && !node.src.startsWith("data:image/svg") && node.src.length > 8192) {
        result.imageJobs.push({ nodeId: node.id, paintId: null, src: node.src });
      }
      for (const f of node.fills || []) {
        const u = f?.image?.src || f?.url;
        if (typeof u === "string" && u.startsWith("data:image/") && !u.startsWith("data:image/svg") && u.length > 8192) {
          result.imageJobs.push({ nodeId: node.id, paintId: f.id, src: u });
        }
      }
    }
    if (deferImages) {
      for (const job of result.imageJobs) {
        const targetNode = result.byId.get(job.nodeId);
        if (targetNode) targetNode.mediaLoading = true;
      }
    } else if (result.imageJobs.length > 0 && typeof resolveImage === "function") {
      imageStats = await resolveImportedImages(result, resolveImage);
    }
  }
  for (const n of result.all) {
    formatNodeForCanvasTool(n);
  }
  return {
    type: "canvas-nodes-clip",
    version: 1,
    rootIds: result.roots.map((r) => r.id),
    nodes: Object.fromEntries(result.all.map((n) => [n.id, n])),
    roots: result.roots,
    all: result.all,
    stats: result.stats,
    imageJobs: result.imageJobs,
    imageStats,
  };
}

