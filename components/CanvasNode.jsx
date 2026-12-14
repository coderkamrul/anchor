"use client";

/**
 * DOM renderer (Phase 5 §3 decision): every document node is a real DOM
 * element inside the Viewport's transformed world div.
 *
 * M2: this component renders the FULL style model — fills (solid, gradient,
 * token), outline, per-side border, shadows + inner shadows, layer and
 * backdrop filters, blend mode, opacity, per-corner radius, rotation — and
 * the flex layout model: a flex frame's element becomes a CSS flex
 * container whose items get their styles from lib/flex.js (including the
 * spec's "first Fill child takes the remainder" rule). Freeform children
 * stay absolutely positioned, parent-relative.
 *
 * Pure rendering only: all pointer interaction lives in Viewport.jsx,
 * which hit-tests via the `data-node-id` attribute below.
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Code2, Laptop, Monitor, Play, Smartphone } from "lucide-react";
import { PHONE_PRESET_GROUPS, applyBreakpointOverrides } from "@/lib/breakpoints";

const PreviewModeContext = createContext(false);
export const PreviewModeProvider = PreviewModeContext.Provider;

const ExternalDocContext = createContext(null);
export const ExternalDocProvider = ExternalDocContext.Provider;

const GroupHoverContext = createContext({ hovered: false, pressed: false });
const VariantOverrideContext = createContext(null);
const InheritedLinkContext = createContext(false);
import { cleanAndNormalizeHtml, applyStyleToRange, normalizeElement } from "@/lib/richtext";
import { buildSharedWebsiteCss, normalizeAnimation } from "@/lib/website-runtime";
import {
  buildFilterCss,
  buildGradientCss,
  buildRadiusCss,
  buildShadowCss,
  cssColor,
  resolvePaint,
  resolvePaintColor,
  buildPatternFillCss,
  buildImageOverlayStyle,
  buildImageMaskCss,
  parseVideoSource,
} from "@/lib/model";
import { anchorsToD, pathBounds } from "@/lib/path";
import ShaderNode from "./ShaderNode";
import TextFormatToolbar from "./TextFormatToolbar";
import { loadGoogleFont, extractFontFamiliesFromHtml } from "@/lib/google-fonts";
import {
  alignItems,
  firstFillIndex,
  flexChildStyle,
  flexDirection,
  flowSizeCss,
  inFlowChildren,
  justifyContent,
  resolveNumeric,
} from "@/lib/flex";
import { getComponentVariations, useEditorStore } from "@/lib/store";
import { subtreeIds } from "@/lib/geometry";
import { probeImageIntrinsicSize } from "@/lib/ai-canvas";
import { toReactStyleKey } from "@/lib/snapshot-import";
import { gridContainerStyle, gridChildStyle } from "@/lib/grid";

export { toReactStyleKey };

const RAW_STYLE_ALLOWLIST = {
  // Transform
  "transform": "transform",
  "perspective": "perspective",
  "backface-visibility": "backfaceVisibility",
  // Sizing constraints
  "max-width": "maxWidth",
  "min-width": "minWidth",
  "max-height": "maxHeight",
  "min-height": "minHeight",
  // Margins
  "margin": "margin",
  "margin-top": "marginTop",
  "margin-bottom": "marginBottom",
  "margin-left": "marginLeft",
  "margin-right": "marginRight",
  "margin-inline-start": "marginInlineStart",
  "margin-inline-end": "marginInlineEnd",
  "margin-block-start": "marginBlockStart",
  "margin-block-end": "marginBlockEnd",
  // Object / image
  "object-fit": "objectFit",
  "object-position": "objectPosition",
  "aspect-ratio": "aspectRatio",
  // Background extended
  "background-size": "backgroundSize",
  "background-position": "backgroundPosition",
  "background-repeat": "backgroundRepeat",
  "background-attachment": "backgroundAttachment",
  "background-origin": "backgroundOrigin",
  "background-clip": "backgroundClip",
  // CSS Masking — critical for gradient text, decorative overlays
  "mask-image": "maskImage",
  "-webkit-mask-image": "WebkitMaskImage",
  "mask-position": "maskPosition",
  "-webkit-mask-position": "WebkitMaskPosition",
  "mask-position-x": "maskPositionX",
  "-webkit-mask-position-x": "WebkitMaskPositionX",
  "mask-position-y": "maskPositionY",
  "-webkit-mask-position-y": "WebkitMaskPositionY",
  "mask-size": "maskSize",
  "-webkit-mask-size": "WebkitMaskSize",
  "mask-repeat": "maskRepeat",
  "-webkit-mask-repeat": "WebkitMaskRepeat",
  "mask-origin": "maskOrigin",
  "-webkit-mask-origin": "WebkitMaskOrigin",
  "mask-clip": "maskClip",
  "-webkit-mask-clip": "WebkitMaskClip",
  "mask-mode": "maskMode",
  "-webkit-mask-mode": "WebkitMaskMode",
  "mask-composite": "maskComposite",
  "-webkit-mask-composite": "WebkitMaskComposite",
  // Clip path
  "clip-path": "clipPath",
  "-webkit-clip-path": "WebkitClipPath",
  // Text
  "text-overflow": "textOverflow",
  "white-space": "whiteSpace",
  "word-break": "wordBreak",
  "overflow-wrap": "overflowWrap",
  "text-transform": "textTransform",
  "text-shadow": "textShadow",
  "text-indent": "textIndent",
  "-webkit-text-stroke": "WebkitTextStroke",
  "-webkit-text-stroke-width": "WebkitTextStrokeWidth",
  "-webkit-text-stroke-color": "WebkitTextStrokeColor",
  "letter-spacing": "letterSpacing",
  // Line clamp
  "-webkit-line-clamp": "WebkitLineClamp",
  "line-clamp": "WebkitLineClamp",
  // Vertical
  "vertical-align": "verticalAlign",
  "writing-mode": "writingMode",
  "direction": "direction",
  // Flex children
  "flex-grow": "flexGrow",
  "flex-shrink": "flexShrink",
  "flex-basis": "flexBasis",
  "align-self": "alignSelf",
  "order": "order",
  // Filter effects
  "filter": "filter",
  "-webkit-filter": "filter",
  "backdrop-filter": "backdropFilter",
  "-webkit-backdrop-filter": "backdropFilter",
  // Interaction
  "cursor": "cursor",
  "pointer-events": "pointerEvents",
  "user-select": "userSelect",
  "-webkit-user-select": "WebkitUserSelect",
  // Animation & Transition
  "animation": "animation",
  "animation-name": "animationName",
  "animation-duration": "animationDuration",
  "animation-timing-function": "animationTimingFunction",
  "animation-delay": "animationDelay",
  "animation-iteration-count": "animationIterationCount",
  "animation-direction": "animationDirection",
  "animation-fill-mode": "animationFillMode",
  "animation-play-state": "animationPlayState",
  "transition": "transition",
  "transition-property": "transitionProperty",
  "transition-duration": "transitionDuration",
  "transition-timing-function": "transitionTimingFunction",
  "transition-delay": "transitionDelay",
  // Appearance & Styling extras
  "appearance": "appearance",
  "-webkit-appearance": "WebkitAppearance",
  "caret-color": "caretColor",
  "accent-color": "accentColor",
  "scrollbar-width": "scrollbarWidth",
  "column-rule-color": "columnRuleColor",
  "column-rule-style": "columnRuleStyle",
  "column-rule-width": "columnRuleWidth",
  "contain": "contain",
  "isolation": "isolation",
  "will-change": "willChange",
  "aspect-ratio": "aspectRatio",
};

export function getRawStyleProps(node, isPreviewMode = false) {
  const raw = node?.rawStyle;
  const custom = node?.style?.customCss;
  if (!raw && !custom) return {};

  const merged = { ...(raw || {}) };
  if (custom && typeof custom === "object") {
    for (const [prop, item] of Object.entries(custom)) {
      if (typeof item === "object" && item !== null) {
        if (item.enabled === false) {
          delete merged[prop];
        } else if (item.value != null && item.value !== "") {
          merged[prop] = item.value;
        }
      } else if (item != null && item !== "") {
        merged[prop] = item;
      }
    }
  }

  // Properties where "none", "auto", "normal" etc. are meaningful values (must NOT be stripped)
  const PRESERVE_ALL_VALUES = new Set([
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
    "clip-path", "-webkit-clip-path",
    "background-clip", "background-origin", "background-attachment",
    "pointer-events", "user-select", "-webkit-user-select",
    "cursor", "direction", "writing-mode",
    "object-fit", "object-position",
    "animation", "animation-name", "animation-duration", "animation-timing-function",
    "animation-delay", "animation-iteration-count", "animation-direction",
    "animation-fill-mode", "animation-play-state",
    "transition", "transition-property", "transition-duration",
    "transition-timing-function", "transition-delay",
    "appearance", "-webkit-appearance", "scrollbar-width",
  ]);

  const out = {};
  for (const [prop, targetProp] of Object.entries(RAW_STYLE_ALLOWLIST)) {
    const val = merged[prop] ?? merged[targetProp];
    if (val == null || val === "") continue;
    // For mask/clip/etc., preserve every non-empty value including "none"/"auto"/"normal"
    if (PRESERVE_ALL_VALUES.has(prop)) {
      out[targetProp] = val;
    } else if (prop === "transform") {
      // Only apply non-trivial transforms
      if (val !== "none") out[targetProp] = val;
    } else {
      out[targetProp] = val;
    }
  }
  // For any remaining properties in merged that are not in RAW_STYLE_ALLOWLIST,
  // apply them as camelCase / custom CSS properties safely
  for (const [prop, val] of Object.entries(merged)) {
    if (val == null || val === "") continue;
    // Borders are managed by node.borders via styleProps; ignore orphan border properties in raw styles
    // (keep border-radius and border-image-* which are not handled by node.borders)
    const isBorderProp = (prop.startsWith("border") || prop.startsWith("-webkit-border")) && !prop.includes("radius") && !prop.startsWith("border-image");
    if (isBorderProp) continue;
    // Padding is managed by node.layout.padding / node.padding; ignore raw padding properties on containers
    const isPaddingProp = prop.startsWith("padding") || prop.startsWith("-webkit-padding");
    if (isPaddingProp && (node.layout?.padding != null || node.padding != null || node.type === "frame")) continue;
    const targetProp = RAW_STYLE_ALLOWLIST[prop] || toReactStyleKey(prop);
    if (targetProp && !out[targetProp]) {
      out[targetProp] = val;
    }
  }
  const clampVal = merged["-webkit-line-clamp"] ?? merged["line-clamp"] ?? merged["WebkitLineClamp"];
  if (clampVal != null && clampVal !== "" && clampVal !== "none") {
    out.WebkitLineClamp = clampVal;
    out.display = "-webkit-box";
    out.WebkitBoxOrient = "vertical";
    out.overflow = "hidden";
  }
  // Canvas elements must never display internal scrollbars
  if (out.overflow === "scroll" || out.overflow === "auto") delete out.overflow;
  if (out.overflowX === "scroll" || out.overflowX === "auto") delete out.overflowX;
  if (out.overflowY === "scroll" || out.overflowY === "auto") delete out.overflowY;
  // Imported CSS pointer-events:none must not block canvas hover/selection/drag in Edit Mode
  if (!isPreviewMode && !node?.locked && out.pointerEvents === "none") {
    delete out.pointerEvents;
  }
  return out;
}

/** Style props shared by every node type, from node.style. */
function styleProps(node, tokens, isPreviewMode = false) {
  const s = node.style ?? {};
  const out = {};

  const isDropShadow = s.shadowType === "drop";
  const normShadow = (sh) => {
    if (!sh) return sh;
    const op = sh.opacity != null ? (sh.opacity > 1 ? sh.opacity / 100 : sh.opacity) : 1;
    return { ...sh, alpha: sh.alpha ?? op };
  };
  const rawDrop = s.shadow ?? s.shadows ?? node.shadows ?? [];
  const rawInner = s.innerShadow ?? s.innerShadows ?? node.innerShadows ?? [];
  const dropList = (Array.isArray(rawDrop) ? rawDrop : [rawDrop]).map(normShadow);
  const innerList = (Array.isArray(rawInner) ? rawInner : [rawInner]).map(normShadow);
  if (isDropShadow) {
    const dropParts = dropList
      .filter((sh) => !sh.hidden)
      .map((sh) => {
        const c = resolvePaintColor({ kind: "solid", color: sh.color, alpha: sh.alpha ?? 1 }, tokens) || sh.color || "rgba(0,0,0,0.2)";
        return `drop-shadow(${sh.x ?? 0}px ${sh.y ?? 2}px ${sh.blur ?? 3}px ${c})`;
      });
    const filter = buildFilterCss(s.filters);
    const combinedFilter = [filter, ...dropParts].filter(Boolean).join(" ");
    if (combinedFilter) out.filter = combinedFilter;
    if (innerList.length) {
      out.boxShadow = buildShadowCss([], innerList);
    }
  } else {
    const shadow = buildShadowCss(dropList, innerList);
    if (shadow) out.boxShadow = shadow;
    const filter = buildFilterCss(s.filters);
    if (filter) out.filter = filter;
  }
  const backdrop = buildFilterCss(s.backdropFilters);
  if (backdrop) out.backdropFilter = backdrop;

  if (s.blendMode && s.blendMode !== "normal") out.mixBlendMode = s.blendMode;
  if (s.opacity != null && s.opacity !== 1) out.opacity = s.opacity;

  const radius = buildRadiusCss(s.radius, tokens);
  if (radius) out.borderRadius = radius;

  if (s.outline && !s.outline.hidden) {
    const color = resolvePaintColor(s.outline.paint, tokens);
    const outlineStyle = s.outline.style || "solid";
    const width = s.outline.width ?? 1;
    if (color && outlineStyle !== "none" && width > 0 && color !== "transparent" && color !== "rgba(0, 0, 0, 0)" && color !== "rgba(0,0,0,0)") {
      out.outline = `${width}px ${outlineStyle} ${color}`;
      if (s.outline.offset) {
        out.outlineOffset = `${s.outline.offset}px`;
      }
    }
  }
  const rawBorders = s.borders ?? (s.border ? [s.border] : (node.borders ?? []));
  const bordersList = Array.isArray(rawBorders) ? rawBorders : [rawBorders];
  for (const b of bordersList) {
    if (!b || b.hidden || b.width <= 0) continue;
    if (b.alpha != null && b.alpha <= 0) continue;
    if (b.opacity != null && b.opacity <= 0) continue;
    if (b.style === "none") continue;
    const color = resolvePaintColor(b.paint, tokens) || (b.color ? cssColor(b.color, b.alpha ?? (b.opacity != null ? (b.opacity > 1 ? b.opacity / 100 : b.opacity) : 1)) : undefined);
    if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)" || color === "rgba(0,0,0,0)") continue;
    const bStyle = b.style || s.borderStyle || "solid";
    const side = (b.side || "all").toLowerCase();
    const value = `${b.width}px ${bStyle} ${color}`;
    if (side === "all") out.border = value;
    else {
      const sideCap = side[0].toUpperCase() + side.slice(1);
      out[`border${sideCap}`] = value;
    }
  }
  if (s.color) out.color = s.color;
  if (node.rotation) {
    out.transform = `rotate(${node.rotation}deg)`;
    out.transformOrigin = "center center";
  }

  // Constraints & sizing
  if (node.maxWidth) {
    out.maxWidth = typeof node.maxWidth === "number" ? `${node.maxWidth}px` : node.maxWidth;
  }
  if (node.minWidth) {
    out.minWidth = typeof node.minWidth === "number" ? `${node.minWidth}px` : node.minWidth;
  }
  if (node.maxHeight) {
    out.maxHeight = typeof node.maxHeight === "number" ? `${node.maxHeight}px` : node.maxHeight;
  }
  if (node.minHeight) {
    out.minHeight = typeof node.minHeight === "number" ? `${node.minHeight}px` : node.minHeight;
  }
  // Margin (from layout.margin or margin)
  const marginLayout = node.layout?.margin ?? node.margin;
  if (marginLayout) {
    const marTop = resolveNumeric(marginLayout.t ?? marginLayout.v ?? 0, tokens);
    const marRight = resolveNumeric(marginLayout.r ?? marginLayout.h ?? 0, tokens);
    const marBottom = resolveNumeric(marginLayout.b ?? marginLayout.v ?? 0, tokens);
    const marLeft = resolveNumeric(marginLayout.l ?? marginLayout.h ?? 0, tokens);
    const centerBothH = Boolean(
      node.centerX ||
      marginLayout.autoH ||
      (marginLayout.auto && marginLayout.auto.left && marginLayout.auto.right),
    );
    const centerBothV = Boolean(
      node.centerY ||
      marginLayout.autoV ||
      (marginLayout.auto && marginLayout.auto.top && marginLayout.auto.bottom),
    );
    const autoT = centerBothV || marginLayout.t === "auto" || Boolean(marginLayout.auto?.top);
    const autoR = centerBothH || marginLayout.r === "auto" || Boolean(marginLayout.auto?.right);
    const autoB = centerBothV || marginLayout.b === "auto" || Boolean(marginLayout.auto?.bottom);
    const autoL = centerBothH || marginLayout.l === "auto" || Boolean(marginLayout.auto?.left);

    out.marginTop = autoT ? "auto" : (marTop ? `${marTop}px` : undefined);
    out.marginRight = autoR ? "auto" : (marRight ? `${marRight}px` : undefined);
    out.marginBottom = autoB ? "auto" : (marBottom ? `${marBottom}px` : undefined);
    out.marginLeft = autoL ? "auto" : (marLeft ? `${marLeft}px` : undefined);
  } else {
    if (node.centerX) {
      out.marginLeft = "auto";
      out.marginRight = "auto";
    }
    if (node.centerY) {
      out.marginTop = "auto";
      out.marginBottom = "auto";
    }
  }

  // Padding (from layout.padding or padding)
  const paddingLayout = node.layout?.padding ?? node.padding;
  if (paddingLayout) {
    const padTop = Math.max(0, resolveNumeric(paddingLayout.t ?? paddingLayout.v ?? 0, tokens) || 0);
    const padRight = Math.max(0, resolveNumeric(paddingLayout.r ?? paddingLayout.h ?? 0, tokens) || 0);
    const padBottom = Math.max(0, resolveNumeric(paddingLayout.b ?? paddingLayout.v ?? 0, tokens) || 0);
    const padLeft = Math.max(0, resolveNumeric(paddingLayout.l ?? paddingLayout.h ?? 0, tokens) || 0);
    out.padding = `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`;
  }

  // Custom CSS (Other styles section)
  if (s.customCss && typeof s.customCss === "object") {
    for (const [prop, raw] of Object.entries(s.customCss)) {
      const isEnabled = typeof raw === "object" && raw !== null ? raw.enabled !== false : Boolean(raw);
      const val = typeof raw === "object" && raw !== null ? raw.value : raw;
      if (isEnabled && val != null && val !== "") {
        const camelProp = toReactStyleKey(prop);
        if (camelProp) {
          out[camelProp] = val;
        }
      }
    }
  }

  // Sanitised allowlist from node.rawStyle applied LAST
  const rawProps = getRawStyleProps(node, isPreviewMode);
  if (!isPreviewMode && !node?.locked && out.pointerEvents === "none") {
    delete out.pointerEvents;
  }
  if (rawProps.transform) {
    if (node.rotation && !rawProps.transform.includes("rotate(")) {
      out.transform = `${rawProps.transform} rotate(${node.rotation}deg)`;
      out.transformOrigin = "center center";
    } else {
      out.transform = rawProps.transform;
      out.transformOrigin = "center center";
    }
    delete rawProps.transform;
  }
  const explicitPadding = out.padding;
  Object.assign(out, rawProps);
  if (explicitPadding !== undefined) {
    out.padding = explicitPadding;
    delete out.paddingLeft;
    delete out.paddingRight;
    delete out.paddingTop;
    delete out.paddingBottom;
    delete out.paddingInline;
    delete out.paddingBlock;
  }
  if (out.overflow === "scroll" || out.overflow === "auto") delete out.overflow;
  if (out.overflowX === "scroll" || out.overflowX === "auto") delete out.overflowX;
  if (out.overflowY === "scroll" || out.overflowY === "auto") delete out.overflowY;

  return out;
}

/** CSS background-size for an image fit keyword. */
function fitCss(fit) {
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

/** Background props from a node's fill paint (single or multiple fills). */
function fillProps(node, tokens, assets) {
  const fills = node.style?.fills?.length
    ? node.style.fills
    : node.style?.fill
      ? [node.style.fill]
      : [];
  if (!fills.length) return {};

  const visibleFills = fills.filter((f) => f && f.visible !== false && !f.hidden);
  if (!visibleFills.length) return {};

  // Single fill: standard CSS properties
  if (visibleFills.length === 1) {
    const fill = visibleFills[0];
    if (fill.kind === "gradient") {
      return { backgroundImage: resolvePaint(fill, tokens) };
    }
    if (fill.kind === "pattern") {
      return buildPatternFillCss(fill) || {};
    }
    if (fill.kind === "image") {
      const url = assets?.[fill.assetId] || fill.url;
      if (!url) return {};
      return {
        backgroundImage: `url(${url})`,
        backgroundSize: fitCss(fill.fit),
        backgroundPosition: "center",
        backgroundRepeat: fill.fit === "tile" ? "repeat" : "no-repeat",
      };
    }
    const css = resolvePaint(fill, tokens);
    return css ? { backgroundColor: css } : {};
  }

  // Multiple fills: layered background images + blend modes
  const bgImages = [];
  const bgSizes = [];
  const bgPositions = [];
  const bgRepeats = [];
  const blendModes = [];

  for (const fill of visibleFills) {
    const blend = fill.blendMode || "normal";
    blendModes.push(blend);

    if (fill.kind === "gradient") {
      bgImages.push(resolvePaint(fill, tokens) || "none");
      bgSizes.push("100% 100%");
      bgPositions.push("center");
      bgRepeats.push("no-repeat");
    } else if (fill.kind === "pattern") {
      const p = buildPatternFillCss(fill);
      if (p?.backgroundImage) {
        // grid pattern emits 2 comma-separated gradients
        const count = fill.patternType === "grid" ? 2 : 1;
        bgImages.push(p.backgroundImage);
        for (let i = 0; i < count; i++) {
          bgSizes.push(p.backgroundSize);
          bgPositions.push(p.backgroundPosition);
          bgRepeats.push(p.backgroundRepeat);
          if (i > 0) blendModes.push(blend);
        }
      }
    } else if (fill.kind === "image") {
      const url = assets?.[fill.assetId] || fill.url;
      if (url) {
        bgImages.push(`url(${url})`);
        bgSizes.push(fitCss(fill.fit));
        bgPositions.push("center");
        bgRepeats.push(fill.fit === "tile" ? "repeat" : "no-repeat");
      }
    } else {
      const cssColor = resolvePaint(fill, tokens) || fill.color || "#FFFFFF";
      bgImages.push(`linear-gradient(${cssColor}, ${cssColor})`);
      bgSizes.push("100% 100%");
      bgPositions.push("center");
      bgRepeats.push("no-repeat");
    }
  }

  if (!bgImages.length) return {};

  return {
    backgroundImage: bgImages.join(", "),
    backgroundSize: bgSizes.join(", "),
    backgroundPosition: bgPositions.join(", "),
    backgroundRepeat: bgRepeats.join(", "),
    backgroundBlendMode: blendModes.join(", "),
  };
}

/** Frame guides (M4): grid columns + v/h lines, drawn over the frame's
 *  children, pointer-events disabled. Positions are frame-local.
 *  Depth-gap batch: while a line guide is being dragged on the canvas,
 *  the store's transient guideDrag position wins over the doc value —
 *  the doc itself (and history) only change on drop. */
function GuideOverlays({ node }) {
  const guideDrag = useEditorStore((s) => s.guideDrag);
  const guides = node.guides ?? [];
  if (guides.length === 0) return null;
  const posOf = (g) =>
    guideDrag && guideDrag.frameId === node.id && guideDrag.guideId === g.id
      ? guideDrag.pos
      : g.pos;
  return (
    <>
      {guides.map((g) => {
        if (g.hidden) return null;
        if (g.kind === "grid") {
          const gridSize = g.size ?? g.count ?? 8;
          const gridColor = g.color || "#003880";
          return (
            <div
              key={g.id}
              data-guide-id={g.id}
              style={{
                position: "absolute",
                inset: 0,
                opacity: g.opacity ?? 0.1,
                pointerEvents: "none",
                backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
                backgroundSize: `${gridSize}px ${gridSize}px`,
                zIndex: 10,
              }}
            />
          );
        }
        if (g.kind === "column") {
          const count = Math.max(1, g.count ?? 12);
          const gutter = g.gutter ?? 8;
          const margin = g.margin ?? 0;
          const align = g.align ?? "stretch";
          const colColor = g.color || "#003880";
          const colAlpha = g.opacity ?? 0.1;

          if (align === "stretch") {
            return (
              <div
                key={g.id}
                data-guide-id={g.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  paddingLeft: `${margin}px`,
                  paddingRight: `${margin}px`,
                  gap: `${gutter}px`,
                  opacity: colAlpha,
                  pointerEvents: "none",
                  zIndex: 10,
                }}
              >
                {Array.from({ length: count }).map((_, i) => (
                  <div key={i} style={{ flex: 1, height: "100%", backgroundColor: colColor }} />
                ))}
              </div>
            );
          } else {
            const colWidth = g.size ?? 40;
            let justify = "flex-start";
            if (align === "center") justify = "center";
            else if (align === "end") justify = "flex-end";

            return (
              <div
                key={g.id}
                data-guide-id={g.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  justifyContent: justify,
                  paddingLeft: align === "start" ? `${margin}px` : undefined,
                  paddingRight: align === "end" ? `${margin}px` : undefined,
                  gap: `${gutter}px`,
                  opacity: colAlpha,
                  pointerEvents: "none",
                  zIndex: 10,
                }}
              >
                {Array.from({ length: count }).map((_, i) => (
                  <div key={i} style={{ width: `${colWidth}px`, flexShrink: 0, height: "100%", backgroundColor: colColor }} />
                ))}
              </div>
            );
          }
        }
        if (g.kind === "row") {
          const count = Math.max(1, g.count ?? 12);
          const gutter = g.gutter ?? 8;
          const margin = g.margin ?? 0;
          const align = g.align ?? "stretch";
          const rowColor = g.color || "#003880";
          const rowAlpha = g.opacity ?? 0.1;

          if (align === "stretch") {
            return (
              <div
                key={g.id}
                data-guide-id={g.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  paddingTop: `${margin}px`,
                  paddingBottom: `${margin}px`,
                  gap: `${gutter}px`,
                  opacity: rowAlpha,
                  pointerEvents: "none",
                  zIndex: 10,
                }}
              >
                {Array.from({ length: count }).map((_, i) => (
                  <div key={i} style={{ flex: 1, width: "100%", backgroundColor: rowColor }} />
                ))}
              </div>
            );
          } else {
            const rowHeight = g.size ?? 40;
            let justify = "flex-start";
            if (align === "center") justify = "center";
            else if (align === "end") justify = "flex-end";

            return (
              <div
                key={g.id}
                data-guide-id={g.id}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: justify,
                  paddingTop: align === "start" ? `${margin}px` : undefined,
                  paddingBottom: align === "end" ? `${margin}px` : undefined,
                  gap: `${gutter}px`,
                  opacity: rowAlpha,
                  pointerEvents: "none",
                  zIndex: 10,
                }}
              >
                {Array.from({ length: count }).map((_, i) => (
                  <div key={i} style={{ height: `${rowHeight}px`, flexShrink: 0, width: "100%", backgroundColor: rowColor }} />
                ))}
              </div>
            );
          }
        }
        if (g.kind === "v") {
          return (
            <div
              key={g.id}
              data-guide-id={g.id}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: posOf(g),
                width: 1,
                background: g.color,
                opacity: g.opacity ?? 0.6,
                pointerEvents: "none",
              }}
            />
          );
        }
        return (
          <div
            key={g.id}
            data-guide-id={g.id}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: posOf(g),
              height: 1,
              background: g.color,
              opacity: g.opacity ?? 0.6,
              pointerEvents: "none",
            }}
          />
        );
      })}
    </>
  );
}

function FrameNameLabel({ node, isSelected }) {
  if (!node || node.hidden || node.visible === false) return null;
  const patchNode = useEditorStore((s) => s.patchNode);
  const activeComponentId = useEditorStore((s) => s.activeComponentId);
  const zoom = useEditorStore((s) => s.viewport.zoom) || 1;
  const invZoom = 1 / zoom;
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(node.name || "");
  const inputRef = useRef(null);

  const activeBp = useEditorStore((s) => s.frameBreakpoints?.[node.id] || "desktop");
  const activePhoneW = useEditorStore((s) => s.activePhoneWidth);
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [phoneGroupId, setPhoneGroupId] = useState("iphone");
  useEffect(() => {
    if (!isEditing) {
      setEditName(node.name || "");
    }
  }, [node.name, isEditing]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    const handleRenameReq = (e) => {
      if (e.detail?.id === node.id) {
        setIsEditing(true);
        setEditName(node.name || "");
      }
    };
    window.addEventListener("canvas:rename-node", handleRenameReq);
    window.addEventListener("canvas:rename-frame-title", handleRenameReq);
    return () => {
      window.removeEventListener("canvas:rename-node", handleRenameReq);
      window.removeEventListener("canvas:rename-frame-title", handleRenameReq);
    };
  }, [node.id, node.name]);

  const commitRename = () => {
    const trimmed = editName.trim();
    if (trimmed && trimmed !== node.name) {
      patchNode(node.id, { name: trimmed });
    }
    setIsEditing(false);
  };

  const cancelRename = () => {
    setEditName(node.name || "");
    setIsEditing(false);
  };

  const marT = Number(node.layout?.margin?.t ?? node.layout?.margin?.v ?? 0) || 0;
  const marL = Number(node.layout?.margin?.l ?? node.layout?.margin?.h ?? 0) || 0;

  const rawX = Number(node.position?.x ?? node.x ?? 0);
  const rawY = Number(node.position?.y ?? node.y ?? 0);
  const posX = (Number.isFinite(rawX) ? rawX : 0) - marL;
  const posY = (Number.isFinite(rawY) ? rawY : 0) - marT;

  const rot = Number(node.rotation ?? 0);
  const maxWNum = typeof node.maxWidth === "number" ? node.maxWidth : parseFloat(node.maxWidth);
  const baseW = Number(node.size?.w?.px ?? node.w ?? 100);
  const rawW = Number.isFinite(maxWNum) && maxWNum > 0 ? Math.min(baseW, maxWNum) : baseW;
  const w =
    activeBp === "phone"
      ? activePhoneW
      : activeBp === "laptop"
        ? Math.min(rawW, 1280)
        : rawW;
  const h = Number(node.size?.h?.px ?? node.h ?? 100);

  const containerStyle = {
    position: "absolute",
    left: posX,
    top: posY,
    width: w,
    height: h,
    transform: rot ? `rotate(${rot}deg)` : undefined,
    transformOrigin: "center center",
    pointerEvents: "none",
    zIndex: isEditing ? 1000 : 20,
  };

  if (isEditing) {
    return (
      <div style={containerStyle}>
        <div
          data-frame-title-editing={node.id}
          style={{
            position: "absolute",
            left: 0,
            bottom: "calc(100% + 6px)",
            transformOrigin: "bottom left",
            transform: `scale(${invZoom})`,
            pointerEvents: "auto",
            zIndex: 1000,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <input
            ref={inputRef}
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                commitRename();
              } else if (e.key === "Escape") {
                e.preventDefault();
                cancelRename();
              }
            }}
            onBlur={commitRename}
            className="rounded px-1.5 py-0.5 font-medium outline-none border border-[var(--accent)] bg-[var(--surface-content)] text-[var(--text-1)] shadow-sm font-sans"
            style={{
              fontSize: "11px",
              minWidth: 70,
              maxWidth: 300,
              height: 22,
              lineHeight: "18px",
            }}
          />
        </div>
      </div>
    );
  }

  if (activeComponentId) return null;

  return (
    <div style={containerStyle}>
      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: "calc(100% + 6px)",
          width: Math.max(96, Math.round(w * zoom)),
          transformOrigin: "bottom left",
          transform: `scale(${invZoom})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          pointerEvents: "none",
        }}
      >
        <div
          data-frame-title-id={node.id}
          onPointerDown={(e) => {
            if (e.detail >= 2) {
              e.stopPropagation();
              e.preventDefault();
              setIsEditing(true);
              setEditName(node.name || "");
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            setIsEditing(true);
            setEditName(node.name || "");
          }}
          style={{
            fontSize: "11px",
            lineHeight: "14px",
            fontFamily: "var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
            color: isSelected ? "var(--accent)" : "var(--text-2)",
            fontWeight: isSelected ? 600 : 400,
            userSelect: "none",
            pointerEvents: "auto",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0,
            cursor: "default",
            padding: "2px 4px",
            borderRadius: "3px",
          }}
          title="Double-click to rename"
        >
          <span>{node.name || "Frame"}</span>
          {Number.isFinite(w) && w > 0 && (
            <span style={{ opacity: 0.6, marginLeft: "4px", fontWeight: 400 }}>
              · {Math.round(w)}
            </span>
          )}
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            flexShrink: 0,
            pointerEvents: "auto",
          }}
        >
        <div
          data-frame-bp-pill={node.id}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          style={{
            position: "relative",
            pointerEvents: "auto",
            display: "inline-flex",
            alignItems: "center",
            gap: "1px",
            padding: "2px",
            marginRight: "4px",
            borderRadius: "6px",
            background: "var(--surface-panel)",
            border: "1px solid var(--line)",
            flexShrink: 0,
          }}
        >
          {[
            { id: "desktop", label: "Desktop", Icon: Monitor },
            { id: "laptop", label: "Laptop (1280px)", Icon: Laptop },
            { id: "phone", label: `Phone (${activePhoneW}px) — click again for models`, Icon: Smartphone },
          ].map(({ id, label, Icon }) => {
            const active = activeBp === id;
            return (
              <button
                key={id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (id === "phone" && activeBp === "phone") {
                    setPhoneMenuOpen((v) => !v);
                  } else {
                    setPhoneMenuOpen(false);
                    useEditorStore.getState().setFrameBreakpoint(node.id, id);
                  }
                }}
                title={`${label}`}
                aria-label={`${label}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "18px",
                  height: "18px",
                  padding: 0,
                  borderRadius: "4px",
                  border: "none",
                  outline: "none",
                  cursor: "pointer",
                  background: active ? "var(--accent)" : "transparent",
                  color: active ? "#FFFFFF" : "var(--text-2)",
                  transition: "background 120ms ease, color 120ms ease",
                }}
              >
                <Icon size={11} strokeWidth={1.7} />
              </button>
            );
          })}
          {phoneMenuOpen && activeBp === "phone" && (
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                right: 0,
                zIndex: 999,
                display: "flex",
                alignItems: "flex-start",
                gap: "4px",
              }}
            >
              <div
                style={{
                  minWidth: "152px",
                  padding: "4px",
                  borderRadius: "8px",
                  background: "var(--surface-panel)",
                  border: "1px solid var(--line)",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1px",
                }}
              >
                {PHONE_PRESET_GROUPS.map((group) => {
                  const isOpen = phoneGroupId === group.id;
                  const hasActive = group.items.some((it) => it.width === activePhoneW);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onMouseEnter={() => setPhoneGroupId(group.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPhoneGroupId(group.id);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        padding: "5px 8px",
                        borderRadius: "5px",
                        border: "none",
                        background: isOpen ? "var(--surface-hover)" : "transparent",
                        color: hasActive ? "var(--accent)" : "var(--text-1)",
                        fontSize: "11px",
                        fontWeight: hasActive ? 600 : 500,
                        cursor: "pointer",
                        textAlign: "left",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span>{group.label}</span>
                      <span style={{ opacity: 0.55, fontSize: "10px" }}>▸</span>
                    </button>
                  );
                })}
              </div>

              {(() => {
                const activeGroup = PHONE_PRESET_GROUPS.find((g) => g.id === phoneGroupId) || PHONE_PRESET_GROUPS[0];
                return (
                  <div
                    style={{
                      minWidth: "184px",
                      padding: "4px",
                      borderRadius: "8px",
                      background: "var(--surface-panel)",
                      border: "1px solid var(--line)",
                      boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "1px",
                    }}
                  >
                    {activeGroup.items.map((preset) => {
                      const selected = activePhoneW === preset.width;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            useEditorStore.getState().setActivePhoneWidth(preset.width);
                            setPhoneMenuOpen(false);
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "10px",
                            padding: "5px 8px",
                            borderRadius: "5px",
                            border: "none",
                            background: selected ? "var(--accent)" : "transparent",
                            color: selected ? "#FFFFFF" : "var(--text-1)",
                            fontSize: "11px",
                            cursor: "pointer",
                            textAlign: "left",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <span>{preset.label}</span>
                          <span style={{ opacity: selected ? 0.9 : 0.6, fontFamily: "monospace" }}>
                            {preset.width}px
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
        <button
          type="button"
          data-frame-code-btn={node.id}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            useEditorStore.getState().setCodeModalFrameId(node.id);
          }}
          title={`View Code for "${node.name || "Frame"}"`}
          aria-label={`View Code for ${node.name || "Frame"}`}
          style={{
            pointerEvents: "auto",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px",
            flexShrink: 0,
            color: isSelected ? "var(--accent)" : "var(--text-2)",
            background: "transparent",
            border: "none",
            outline: "none",
            cursor: "pointer",
            transition: "color 120ms ease, opacity 120ms ease",
          }}
          className="hover:!text-[var(--text-1)]"
        >
          <Code2 size={13} strokeWidth={1.6} />
        </button>

        <button
          type="button"
          data-frame-preview-btn={node.id}
          onPointerDown={(e) => {
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            useEditorStore.getState().setPreviewFrameId(node.id);
          }}
          title={`Preview "${node.name || "Frame"}"`}
          aria-label={`Preview ${node.name || "Frame"}`}
          style={{
            pointerEvents: "auto",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px",
            flexShrink: 0,
            color: isSelected ? "var(--accent)" : "var(--text-2)",
            background: "transparent",
            border: "none",
            outline: "none",
            cursor: "pointer",
            transition: "color 120ms ease, opacity 120ms ease",
          }}
          className="hover:!text-[var(--text-1)]"
        >
          <Play size={13} strokeWidth={1.6} />
        </button>
        </div>
      </div>
    </div>
  );
}

function TextNodeContent({ node, tokens, common, interactiveHandlers = {} }) {
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const setEditingTextId = useEditorStore((s) => s.setEditingTextId);
  const patchNodeText = useEditorStore((s) => s.patchNodeText);
  const isEditing = editingTextId === node.id;
  const t = node.text ?? {};
  const elRef = useRef(null);

  const [selectionCoords, setSelectionCoords] = useState(null);
  const [activeFormats, setActiveFormats] = useState({});
  const savedRangeRef = useRef(null);
  const toolbarActiveRef = useRef(false);

  useEffect(() => {
    if (t.fontFamily) {
      loadGoogleFont(t.fontFamily);
    }
    if (t.html) {
      const fonts = extractFontFamiliesFromHtml(t.html);
      for (const fam of fonts) {
        loadGoogleFont(fam);
      }
    }
  }, [t.fontFamily, t.html]);

  const underline = node.style?.underline ?? (t.underline ? { width: 1, offset: "Auto", paint: { kind: "solid", color: "#000000", alpha: 1 } } : null);
  const stroke = node.style?.textStroke ?? node.style?.stroke ?? (t.stroke ? { width: t.strokeWidth ?? 1, position: t.strokePosition ?? "below", paint: { kind: "solid", color: t.strokeColor ?? "#000000", alpha: 1 } } : null);

  const isTruncated = Boolean(t.truncation);
  const isLineClamped = Boolean(node.rawStyle?.["-webkit-line-clamp"] || node.rawStyle?.["line-clamp"] || t.lineClamp);
  const lineClampVal = node.rawStyle?.["-webkit-line-clamp"] || node.rawStyle?.["line-clamp"] || t.lineClamp;
  const shouldTruncate = isTruncated || Boolean(node.rawStyle?.["text-overflow"] === "ellipsis");
  const activeTruncate = shouldTruncate && !isEditing;

  const hasMaxWidth = Boolean(node.rawStyle?.["max-width"] || t.maxWidth);
  const rawWs = (node.rawStyle?.["white-space"] || node.rawStyle?.whiteSpace || "").toLowerCase();
  const explicitNowrap = rawWs === "nowrap" || rawWs === "pre";

  // Text wraps by default to follow parent width unless explicitly declared nowrap or active ellipsis
  const isNowrap = activeTruncate || explicitNowrap || t.wrap === "none" || t.wrap === "nowrap";

  const textInnerStyle = {
    ...fillPropsAsColor(node, tokens),
    fontFamily: t.fontFamily ? `"${t.fontFamily}", sans-serif` : undefined,
    fontStyle: (t.italic || t.fontStyle === "Italic" || t.fontStyle === "italic") ? "italic" : undefined,
    fontSize: t.fontSize ?? 16,
    fontWeight: t.fontWeight ?? 400,
    lineHeight: t.lineHeight ?? 1.25,
    letterSpacing: (() => {
      const ls = t.letterSpacing;
      if (ls == null || ls === "" || ls === 0 || ls === "0" || ls === "0%") return undefined;
      if (typeof ls === "number") return `${ls / 100}em`;
      const str = String(ls).trim();
      if (str.endsWith("%")) {
        const n = parseFloat(str);
        return !isNaN(n) ? `${n / 100}em` : str;
      }
      if (str.endsWith("px")) return str;
      const n = parseFloat(str);
      return !isNaN(n) ? `${n / 100}em` : str;
    })(),
    textAlign: t.align ?? "left",
    textTransform: t.case && t.case !== "none" ? t.case : t.textTransform || undefined,
    wordBreak: isNowrap ? "normal" : "break-word",
    overflowWrap: isNowrap ? "normal" : "break-word",
    lineBreak: "auto",
    whiteSpace: activeTruncate ? "nowrap" : (isNowrap ? "nowrap" : "pre-wrap"),
    overflow: (activeTruncate || isLineClamped || node.rawStyle?.overflow === "hidden") ? "hidden" : undefined,
    textOverflow: activeTruncate ? "ellipsis" : (node.rawStyle?.["text-overflow"] || undefined),
    ...(underline && !underline.hidden ? {
      textDecorationLine: "underline",
      textDecorationThickness: `${underline.width ?? 1}px`,
      textUnderlineOffset: underline.offset && underline.offset !== "Auto" && underline.offset !== "auto"
        ? (typeof underline.offset === "number" ? `${underline.offset}px` : underline.offset)
        : "auto",
      textDecorationColor: resolvePaintColor(underline.paint, tokens) || "currentColor",
    } : {
      textDecoration: t.textDecoration || undefined,
    }),
    ...(stroke && !stroke.hidden ? {
      WebkitTextStroke: `${stroke.width ?? 1}px ${resolvePaintColor(stroke.paint, tokens) || "#000000"}`,
      paintOrder: (stroke.position === "below" || !stroke.position) ? "stroke fill" : "fill stroke",
    } : {}),
    textShadow: t.textShadow || undefined,
  };

  const handleSelectionChange = () => {
    if (!isEditing || !elRef.current) return;
    if (toolbarActiveRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      if (toolbarActiveRef.current) return;
      setSelectionCoords(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (!elRef.current.contains(range.commonAncestorContainer)) {
      if (toolbarActiveRef.current) return;
      setSelectionCoords(null);
      return;
    }
    const text = range.toString();
    if (!text || text.trim().length === 0) {
      if (toolbarActiveRef.current) return;
      setSelectionCoords(null);
      return;
    }
    savedRangeRef.current = range.cloneRange();
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSelectionCoords({
        x: rect.left + rect.width / 2,
        y: rect.top,
        bottom: rect.bottom,
      });

      let parentSpan = range.commonAncestorContainer;
      if (parentSpan.nodeType === 3) {
        parentSpan = parentSpan.parentElement;
      }
      const isBold =
        document.queryCommandState?.("bold") ||
        parentSpan?.style?.fontWeight === "bold" ||
        parentSpan?.style?.fontWeight === "700" ||
        parentSpan?.closest?.("b, strong") != null;
      const isItalic =
        document.queryCommandState?.("italic") ||
        parentSpan?.style?.fontStyle === "italic" ||
        parentSpan?.closest?.("i, em") != null;
      const isUnderline =
        document.queryCommandState?.("underline") ||
        parentSpan?.style?.textDecoration?.includes("underline") ||
        parentSpan?.closest?.("u") != null;
      const isStrike =
        document.queryCommandState?.("strikeThrough") ||
        parentSpan?.style?.textDecoration?.includes("line-through") ||
        parentSpan?.closest?.("s, strike") != null;
      const color = parentSpan?.style?.color || undefined;
      const spanWithFont = parentSpan?.closest?.("[style*='font-family']");
      const spanFont = spanWithFont?.style?.fontFamily || parentSpan?.style?.fontFamily;
      let resolvedFont = spanFont
        ? spanFont.split(",")[0].replace(/['"]/g, "").trim()
        : null;

      if (!resolvedFont && parentSpan && typeof window !== "undefined") {
        try {
          const comp = window.getComputedStyle(parentSpan).fontFamily;
          if (comp) {
            resolvedFont = comp.split(",")[0].replace(/['"]/g, "").trim();
          }
        } catch {}
      }

      const activeFont = resolvedFont || t.fontFamily || node.text?.fontFamily || "Inter";

      setActiveFormats({
        isBold: Boolean(isBold),
        isItalic: Boolean(isItalic),
        isUnderline: Boolean(isUnderline),
        isStrike: Boolean(isStrike),
        color,
        fontFamily: activeFont,
      });
    }
  };

  useEffect(() => {
    if (!isEditing) {
      setSelectionCoords(null);
      return;
    }
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [isEditing]);

  const applyStyleToSelection = (stylePatch) => {
    toolbarActiveRef.current = true;
    const sel = window.getSelection();
    let range = null;
    if (
      sel &&
      sel.rangeCount > 0 &&
      !sel.isCollapsed &&
      elRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)
    ) {
      range = sel.getRangeAt(0);
    } else if (
      savedRangeRef.current &&
      elRef.current?.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      range = savedRangeRef.current;
      sel.removeAllRanges();
      sel.addRange(range);
    }
    if (!range || !elRef.current) return;

    const newRange = applyStyleToRange(elRef.current, range, stylePatch);
    if (newRange) {
      savedRangeRef.current = newRange.cloneRange();
    }

    // Save active range
    try {
      const activeRange = newRange || (sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : range);
      savedRangeRef.current = activeRange.cloneRange();
      elRef.current.focus();

      // Update coordinates immediately to keep toolbar in position
      const rect = activeRange.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSelectionCoords({
          x: rect.left + rect.width / 2,
          y: rect.top,
          bottom: rect.bottom,
        });
      }
    } catch {}

    // Persist clean HTML to store
    const cleanedHtml = cleanAndNormalizeHtml(elRef.current.innerHTML);
    const rawText = elRef.current.innerText ?? "";
    const cleanText = rawText.replace(/\r\n/g, "\n").replace(/\n$/, "");
    const hasSpans = /<span[^>]*style=/i.test(cleanedHtml);
    const patch = {
      content: cleanText,
      html: hasSpans ? cleanedHtml : undefined,
    };
    if (hasSpans) {
      const fsMatch = cleanedHtml.match(/font-size:\s*(\d+(?:\.\d+)?)\s*px/i);
      if (fsMatch && fsMatch[1]) {
        const parsed = parseFloat(fsMatch[1]);
        if (parsed > 0) patch.fontSize = parsed;
      }
      const fams = extractFontFamiliesFromHtml(cleanedHtml);
      if (fams.length > 0) patch.fontFamily = fams[0];
    }
    patchNodeText(node.id, patch);

    setTimeout(() => {
      toolbarActiveRef.current = false;
      handleSelectionChange();
    }, 10);
  };

  const clearFormattingOnSelection = () => {
    toolbarActiveRef.current = true;
    const sel = window.getSelection();
    let range =
      sel && sel.rangeCount > 0 && !sel.isCollapsed ? sel.getRangeAt(0) : savedRangeRef.current;
    if (!range || !elRef.current) return;

    const text = range.toString();
    const textNode = document.createTextNode(text);
    range.deleteContents();
    range.insertNode(textNode);
    normalizeElement(elRef.current);

    const newRange = document.createRange();
    newRange.selectNodeContents(textNode);
    sel.removeAllRanges();
    sel.addRange(newRange);
    savedRangeRef.current = newRange.cloneRange();
    elRef.current.focus();

    const cleanedHtml = cleanAndNormalizeHtml(elRef.current.innerHTML);
    const rawText = elRef.current.innerText ?? "";
    const cleanText = rawText.replace(/\r\n/g, "\n").replace(/\n$/, "");
    const hasSpans = /<span[^>]*style=/i.test(cleanedHtml);
    const patch = {
      content: cleanText,
      html: hasSpans ? cleanedHtml : undefined,
    };
    if (hasSpans) {
      const fsMatch = cleanedHtml.match(/font-size:\s*(\d+(?:\.\d+)?)\s*px/i);
      if (fsMatch && fsMatch[1]) {
        const parsed = parseFloat(fsMatch[1]);
        if (parsed > 0) patch.fontSize = parsed;
      }
      const fams = extractFontFamiliesFromHtml(cleanedHtml);
      if (fams.length > 0) patch.fontFamily = fams[0];
    }
    patchNodeText(node.id, patch);

    const rect = newRange.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSelectionCoords({
        x: rect.left + rect.width / 2,
        y: rect.top,
        bottom: rect.bottom,
      });
    }

    setTimeout(() => {
      toolbarActiveRef.current = false;
      handleSelectionChange();
    }, 10);
  };

  useLayoutEffect(() => {
    if (!elRef.current) return;
    if (!isEditing) {
      if (t.html) {
        let cleanHtml = cleanAndNormalizeHtml(t.html);
        if (activeTruncate && !isLineClamped) {
          cleanHtml = cleanHtml.replace(/<br\s*\/?>/gi, " ");
        }
        elRef.current.innerHTML = cleanHtml;
      } else if (t.content) {
        if (activeTruncate && !isLineClamped) {
          elRef.current.innerHTML = t.content
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\r?\n/g, " ");
        } else {
          elRef.current.innerHTML = t.content
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\n/g, "<br>");
        }
      } else {
        elRef.current.innerHTML = "";
      }
    }
  }, [isEditing, t.html, t.content, activeTruncate, isLineClamped]);

  useEffect(() => {
    if (isEditing && elRef.current) {
      if (t.html) {
        elRef.current.innerHTML = cleanAndNormalizeHtml(t.html);
      } else if (t.content) {
        elRef.current.innerHTML = t.content
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br>");
      } else {
        elRef.current.innerHTML = "";
      }
      normalizeElement(elRef.current);
      elRef.current.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(elRef.current);
        if (!t.content && !t.html) {
          range.collapse(false);
        }
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
      } catch {}
    }
  }, [isEditing]);

  const commit = () => {
    if (elRef.current) {
      // Reliably extract text preserving newlines from <br> and <div>/ <p> tags
      let cleanText = "";
      try {
        const clone = elRef.current.cloneNode(true);
        clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
        clone.querySelectorAll("div, p").forEach((block) => block.prepend("\n"));
        cleanText = (clone.textContent ?? "").replace(/\r\n/g, "\n").replace(/^\n/, "").replace(/\n$/, "");
      } catch {
        cleanText = (elRef.current.innerText ?? "").replace(/\r\n/g, "\n").replace(/\n$/, "");
      }
      if (!cleanText.trim()) {
        const st = useEditorStore.getState();
        if (typeof st.deleteNodes === "function") {
          st.deleteNodes([node.id]);
        } else if (typeof st.removeNodeTransient === "function") {
          st.removeNodeTransient(node.id);
        }
        setSelectionCoords(null);
        setEditingTextId(null);
        return;
      }
      normalizeElement(elRef.current);
      const cleanedHtml = cleanAndNormalizeHtml(elRef.current.innerHTML);
      const hasSpans = /<span[^>]*style=/i.test(cleanedHtml);
      patchNodeText(node.id, {
        content: cleanText,
        html: hasSpans ? cleanedHtml : undefined,
      });
    }
    setSelectionCoords(null);
    setEditingTextId(null);
  };

  const isNodeHidden = Boolean(
    node.hidden ||
    node.style?.opacity === 0 ||
    common.display === "none" ||
    node.rawStyle?.display === "none" ||
    node.rawStyle?.visibility === "hidden"
  );

  const isTextPreview = useContext(PreviewModeContext);
  const isInsideLink = useContext(InheritedLinkContext);
  const rawProps = getRawStyleProps(node, isTextPreview);
  if (!isNowrap && rawProps.whiteSpace) {
    delete rawProps.whiteSpace;
  }
  if ((node.size?.w?.kind === "fit" || node.size?.w?.kind === "auto" || !node.size?.w) && rawProps.width) {
    delete rawProps.width;
  }

  return (
    <>
      <div
        id={node.anchorId || undefined}
        data-node-id={node.id}
        {...interactiveHandlers}
        onDoubleClick={(e) => {
          e.stopPropagation();
          useEditorStore.getState().setSelection([node.id]);
          setEditingTextId(node.id);
        }}
        style={{
          ...common,
          display: isNodeHidden ? "none" : "flex",
          flexDirection: "column",
          justifyContent:
            t.verticalAlign === "middle"
              ? "center"
              : t.verticalAlign === "bottom"
              ? "flex-end"
              : "flex-start",
          boxSizing: "border-box",
          cursor: isEditing ? "text" : common.cursor,
          ...rawProps,
          width:
            activeTruncate && common.width === "max-content"
              ? (node.size?.w?.px > 0 ? `${node.size.w.px}px` : "100%")
              : common.width,
          maxWidth: activeTruncate ? (common.maxWidth || "100%") : common.maxWidth,
          minWidth: 0,
          overflow: activeTruncate ? "hidden" : (node.rawStyle?.overflow || common.overflow || undefined),
        }}
      >
        <div
          ref={elRef}
          data-text-editor={node.id}
          contentEditable={isEditing}
          suppressContentEditableWarning={true}
          onDoubleClick={(e) => {
            e.stopPropagation();
            useEditorStore.getState().setSelection([node.id]);
            setEditingTextId(node.id);
          }}
          onBlur={(e) => {
            if (!isEditing) return;
            if (toolbarActiveRef.current) {
              toolbarActiveRef.current = false;
              return;
            }
            if (
              e.relatedTarget &&
              (e.relatedTarget.closest?.("[data-rich-text-toolbar]") ||
                document.querySelector("[data-rich-text-toolbar]")?.contains(e.relatedTarget))
            ) {
              return;
            }
            commit();
          }}
          onKeyDown={(e) => {
            if (!isEditing) return;
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              commit();
            } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          onPointerDown={(e) => {
            if (isEditing) e.stopPropagation();
          }}
          onMouseDown={(e) => {
            if (isEditing) e.stopPropagation();
          }}
          style={{
            ...textInnerStyle,
            display: isLineClamped ? "-webkit-box" : "block",
            WebkitBoxOrient: isLineClamped ? "vertical" : undefined,
            WebkitLineClamp: isLineClamped ? lineClampVal : undefined,
            width: "100%",
            maxWidth: "100%",
            minWidth: isEditing ? "1ch" : 0,
            minHeight: isEditing ? "1em" : undefined,
            boxSizing: "border-box",
            userSelect: isEditing ? "text" : "none",
            cursor: isEditing ? "text" : (isInsideLink && isTextPreview ? "pointer" : (common.cursor || "var(--cursor-default, default)")),
            outline: "none",
            whiteSpace: activeTruncate ? "nowrap" : (isNowrap ? "nowrap" : "pre-wrap"),
            overflow: (activeTruncate || isLineClamped || node.rawStyle?.overflow === "hidden") ? "hidden" : undefined,
            textOverflow: activeTruncate ? "ellipsis" : (node.rawStyle?.["text-overflow"] || undefined),
          }}
        />
      </div>

      {isEditing && selectionCoords && (
        <TextFormatToolbar
          coords={selectionCoords}
          activeFormats={activeFormats}
          defaultFontFamily={t.fontFamily || node.text?.fontFamily || "Inter"}
          onApplyStyle={applyStyleToSelection}
          onClearFormatting={clearFormattingOnSelection}
          onClose={() => setSelectionCoords(null)}
          onInteractionStart={() => {
            toolbarActiveRef.current = true;
          }}
          onInteractionEnd={() => {
            setTimeout(() => {
              toolbarActiveRef.current = false;
            }, 50);
          }}
        />
      )}
    </>
  );
}

function resolveSafeLinkUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (s.startsWith("#") || s.startsWith("/")) return s;
  try {
    const u = new URL(s, typeof window !== "undefined" ? window.location.origin : "https://anchor.local");
    if (u.protocol === "http:" || u.protocol === "https:" || u.protocol === "mailto:") {
      return s;
    }
  } catch {
    if (!s.includes(":") && s.includes(".")) return `https://${s}`;
  }
  return null;
}

export default function CanvasNode({
  node: rawNode,
  nodes,
  tokens,
  assets = {},
  flexCtx = null,
  zIndexOverride = null,
  inheritedBp = null,
}) {
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const externalDoc = useContext(ExternalDocContext);
  const storeComponents = useEditorStore((s) => s.doc?.components);
  const storeAllNodes = useEditorStore((s) => s.doc?.nodes);
  const docComponents = externalDoc?.components ?? storeComponents;
  const docAllNodes = externalDoc?.nodes ?? storeAllNodes;
  const activeComponentId = useEditorStore((s) => s.activeComponentId);
  const inspectorStateKey = useEditorStore((s) => s.inspectorStateKey);
  const isRawRoot = !rawNode?.parentId;
  const rootFrameBp = useEditorStore((s) => (isRawRoot && rawNode?.id ? s.frameBreakpoints?.[rawNode.id] || "desktop" : null));
  const activeBreakpoint = isRawRoot ? rootFrameBp : (inheritedBp || "desktop");
  const activePhoneWidth = useEditorStore((s) => s.activePhoneWidth);
  const statePreviewEnabled = useEditorStore((s) => s.statePreviewEnabled);
  const selectionIds = useEditorStore((s) => s.selection);
  const isSelected = selectionIds.includes(rawNode?.id);
  const isPreviewMode = useContext(PreviewModeContext);
  const isInsideLink = useContext(InheritedLinkContext);
  const inheritedVariantOverrides = useContext(VariantOverrideContext);
  const parentGroupHover = useContext(GroupHoverContext);
  const [instanceHovered, setInstanceHovered] = useState(false);
  const [instancePressed, setInstancePressed] = useState(false);
  const previewNodeRef = useRef(null);
  const topLevelAnim =
    isPreviewMode && rawNode?.animation && rawNode.animation.enabled !== false
      ? normalizeAnimation(rawNode.animation)
      : null;

  useEffect(() => {
    if (!isPreviewMode || typeof document === "undefined") return;
    let styleEl = document.getElementById("anchor-website-anim-css");
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "anchor-website-anim-css";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildSharedWebsiteCss();
    if (!topLevelAnim || !rawNode?.id || topLevelAnim.trigger !== "scroll") return;
    const el = previewNodeRef.current;
    if (!el) return;

    // Find nearest scrollable container (e.g. FramePreviewModal / Showcase stage) so
    // scroll reveals work inside scaled full-screen preview modals as well as window.
    let scrollRoot = null;
    let p = el.parentElement;
    while (p && p !== document.body && p !== document.documentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (oy === "auto" || oy === "scroll") {
        scrollRoot = p;
        break;
      }
      p = p.parentElement;
    }

    const revealIfVisible = () => {
      const r = el.getBoundingClientRect();
      const rootRect = scrollRoot ? scrollRoot.getBoundingClientRect() : { top: 0, bottom: window.innerHeight || 900 };
      const inView = r.top < rootRect.bottom + 80;
      if (inView) {
        el.classList.add("anchor-in");
      } else if (!topLevelAnim.once) {
        el.classList.remove("anchor-in");
      }
    };

    el.classList.remove("anchor-in");
    let io = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              el.classList.add("anchor-in");
              if (topLevelAnim.once && io) io.unobserve(el);
            } else if (!topLevelAnim.once) {
              el.classList.remove("anchor-in");
            }
          });
        },
        { root: scrollRoot, threshold: 0.01, rootMargin: "0px 0px 40px 0px" },
      );
      io.observe(el);
    }

    revealIfVisible();
    const t1 = setTimeout(revealIfVisible, 120);
    const t2 = setTimeout(revealIfVisible, 450);
    document.addEventListener("scroll", revealIfVisible, { passive: true, capture: true });
    window.addEventListener("resize", revealIfVisible, { passive: true });
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (io) io.disconnect();
      document.removeEventListener("scroll", revealIfVisible, { capture: true });
      window.removeEventListener("resize", revealIfVisible);
    };
  }, [isPreviewMode, rawNode?.id, topLevelAnim?.preset, topLevelAnim?.trigger, topLevelAnim?.once, topLevelAnim?.duration, topLevelAnim?.delay]);

  // Resolve interactive variation state (Initial / Hover / Pressed) for component instances
  // both in Preview mode AND on the Page canvas (when not inside Component Canvas).
  const compDef =
    (isPreviewMode || !activeComponentId) &&
    rawNode?.componentRef?.componentId &&
    Array.isArray(docComponents)
      ? docComponents.find((c) => c.id === rawNode.componentRef.componentId) || null
      : null;

  let activeInstanceOverrides = inheritedVariantOverrides;
  let hasInteractiveVariant = false;
  if (compDef) {
    const variations = getComponentVariations(compDef);
    const activeVariation =
      variations.find((v) => v.id === rawNode.componentRef?.variationId) || variations[0];
    const hoverState = activeVariation?.states?.hover;
    const pressedState = activeVariation?.states?.pressed;
    hasInteractiveVariant = Boolean(hoverState?.enabled || pressedState?.enabled);

    const isDescendantSelected =
      isSelected ||
      (Array.isArray(selectionIds) &&
        selectionIds.length > 0 &&
        subtreeIds(nodes, rawNode.id).some((sid) => selectionIds.includes(sid)));
    const forcedCompKey =
      !isPreviewMode && !activeComponentId && isDescendantSelected && inspectorStateKey !== "initial"
        ? inspectorStateKey
        : null;
    const allowMouseState = Boolean(isPreviewMode || statePreviewEnabled);
    const targetStateRootId =
      (forcedCompKey === "pressed" && pressedState?.enabled && pressedState?.rootNodeId) ||
      (forcedCompKey === "hover" && hoverState?.enabled && hoverState?.rootNodeId) ||
      (allowMouseState && instancePressed && pressedState?.enabled && pressedState?.rootNodeId) ||
      (allowMouseState && instanceHovered && hoverState?.enabled && hoverState?.rootNodeId) ||
      activeVariation?.states?.initial?.rootNodeId ||
      null;

    const targetTransition =
      (instancePressed && pressedState?.enabled && pressedState?.transition) ||
      (instanceHovered && hoverState?.enabled && hoverState?.transition) ||
      hoverState?.transition ||
      pressedState?.transition ||
      { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 };

    const transitionCss = `all ${Math.max(0, Number(targetTransition.duration ?? 220))}ms ${targetTransition.easing || "cubic-bezier(0.22, 1, 0.36, 1)"} ${Math.max(0, Number(targetTransition.delay ?? 0))}ms`;

    if (targetStateRootId && docAllNodes?.[targetStateRootId]) {
      // Map masterNodeId -> this instance's local child node ID so childIds order
      // (e.g. moving an icon before/after text in V2) maps cleanly onto the instance.
      const masterToInstanceId = {};
      for (const instId of subtreeIds(nodes, rawNode.id)) {
        const instNode = nodes[instId];
        if (instNode) {
          masterToInstanceId[instNode.masterNodeId || instNode.id] = instNode.id;
        }
      }

      const ovMap = { __transitionCss: transitionCss };
      for (const sid of subtreeIds(docAllNodes, targetStateRootId)) {
        const sn = docAllNodes[sid];
        if (!sn) continue;
        const mKey = sn.masterNodeId || sn.id;
        const isStateRoot = sid === targetStateRootId;
        const mappedChildIds = Array.isArray(sn.childIds)
          ? sn.childIds
              .map((cid) => {
                const cMaster = docAllNodes[cid]?.masterNodeId || cid;
                return masterToInstanceId[cMaster] || (docAllNodes[cid] ? cid : null);
              })
              .filter(Boolean)
          : undefined;

        ovMap[mKey] = {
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
          ...(sn.link?.url ? { link: sn.link } : {}),
          ...(mappedChildIds
            ? { childIds: mappedChildIds }
            : {}),
          ...(!isStateRoot
            ? {
                ...(sn.position ? { position: sn.position } : {}),
                ...(sn.x != null ? { x: sn.x } : {}),
                ...(sn.y != null ? { y: sn.y } : {}),
                ...(sn.constraints ? { constraints: sn.constraints } : {}),
              }
            : {}),
        };
      }
      activeInstanceOverrides = ovMap;
    } else {
      activeInstanceOverrides = null;
    }
  }

  const instanceTransitionCss = activeInstanceOverrides?.__transitionCss || null;

  // Per-node Hover / Pressed states (from Right Style Sidebar for any node on a Page)
  const nodeHoverSt = rawNode?.states?.hover;
  const nodePressedSt = rawNode?.states?.pressed;
  const hasNodeStates = Boolean(
    (isPreviewMode || !activeComponentId) &&
      (nodeHoverSt?.enabled || nodePressedSt?.enabled),
  );
  const forcedEditorKey =
    !isPreviewMode && !activeComponentId && isSelected && inspectorStateKey !== "initial"
      ? inspectorStateKey
      : null;
  const allowMouseState = Boolean(isPreviewMode || statePreviewEnabled);
  const isGroupHover = allowMouseState && nodeHoverSt?.trigger === "parent" && parentGroupHover?.hovered;
  const isGroupPressed = allowMouseState && nodePressedSt?.trigger === "parent" && parentGroupHover?.pressed;
  const activeNodeState =
    (forcedEditorKey === "pressed" && nodePressedSt?.enabled && nodePressedSt) ||
    (forcedEditorKey === "hover" && nodeHoverSt?.enabled && nodeHoverSt) ||
    (allowMouseState && (instancePressed || isGroupPressed) && nodePressedSt?.enabled && nodePressedSt) ||
    (allowMouseState && (instanceHovered || isGroupHover) && nodeHoverSt?.enabled && nodeHoverSt) ||
    null;

  const nodeStateTransitionCfg =
    (instancePressed && nodePressedSt?.enabled && nodePressedSt?.transition) ||
    (instanceHovered && nodeHoverSt?.enabled && nodeHoverSt?.transition) ||
    nodeHoverSt?.transition ||
    nodePressedSt?.transition ||
    null;
  const nodeTransitionCss = hasNodeStates && nodeStateTransitionCfg
    ? `all ${Math.max(0, Number(nodeStateTransitionCfg.duration ?? 220))}ms ${nodeStateTransitionCfg.easing || "cubic-bezier(0.22, 1, 0.36, 1)"} ${Math.max(0, Number(nodeStateTransitionCfg.delay ?? 0))}ms`
    : hasNodeStates
      ? "all 220ms cubic-bezier(0.22, 1, 0.36, 1)"
      : null;

  const effectiveTransitionCss = nodeTransitionCss || instanceTransitionCss;

  const nodeMouseHandlers =
    allowMouseState && (hasNodeStates || hasInteractiveVariant)
      ? {
          onMouseEnter: () => setInstanceHovered(true),
          onMouseLeave: () => {
            setInstanceHovered(false);
            setInstancePressed(false);
          },
          onMouseDown: () => setInstancePressed(true),
          onMouseUp: () => setInstancePressed(false),
        }
      : {};

  const masterKey = rawNode?.masterNodeId || rawNode?.id;
  const ovPatch = activeInstanceOverrides && masterKey ? activeInstanceOverrides[masterKey] : null;
  const instOv = rawNode?.instanceOverrides;
  const isAlternateCompState = Boolean(allowMouseState && (instanceHovered || instancePressed));
  const baseWithOv = ovPatch
    ? {
        ...rawNode,
        ...ovPatch,
        ...(ovPatch.style ? { style: { ...(rawNode.style || {}), ...ovPatch.style } } : {}),
        ...(ovPatch.text ? { text: { ...(rawNode.text || {}), ...ovPatch.text } } : {}),
        ...(ovPatch.layout ? { layout: { ...(rawNode.layout || {}), ...ovPatch.layout } } : {}),
        ...(ovPatch.size ? { size: { ...(rawNode.size || {}), ...ovPatch.size } } : {}),
        ...(rawNode.link?.url ? { link: rawNode.link } : {}),
        ...(instOv?.childIds ? { childIds: rawNode.childIds } : {}),
        ...(instOv?.position ? { position: instOv.position, x: instOv.position.x, y: instOv.position.y } : {}),
        ...(!isAlternateCompState && instOv
          ? {
              ...(instOv.style ? { style: { ...(ovPatch.style || rawNode.style || {}), ...instOv.style } } : {}),
              ...(instOv.text ? { text: { ...(ovPatch.text || rawNode.text || {}), ...instOv.text } } : {}),
              ...(instOv.layout ? { layout: { ...(ovPatch.layout || rawNode.layout || {}), ...instOv.layout } } : {}),
              ...(instOv.size ? { size: { ...(ovPatch.size || rawNode.size || {}), ...instOv.size } } : {}),
              ...(instOv.rawStyle ? { rawStyle: { ...(ovPatch.rawStyle || {}), ...instOv.rawStyle } } : {}),
              ...(instOv.input ? { input: { ...(ovPatch.input || rawNode.input || {}), ...instOv.input } } : {}),
              ...(instOv.link !== undefined ? { link: instOv.link } : {}),
              ...(instOv.rotation != null ? { rotation: instOv.rotation } : {}),
              ...(instOv.clipContent != null ? { clipContent: instOv.clipContent } : {}),
            }
          : isAlternateCompState && instOv?.text?.content
            ? {
                text: {
                  ...(ovPatch.text || rawNode.text || {}),
                  content: instOv.text.content,
                },
              }
            : {}),
      }
    : rawNode;
  const effectiveBp = !activeComponentId ? activeBreakpoint : "desktop";
  const bpResolved =
    effectiveBp !== "desktop"
      ? applyBreakpointOverrides(baseWithOv, effectiveBp)
      : baseWithOv;
  const node = activeNodeState
    ? {
        ...bpResolved,
        ...(activeNodeState.style
          ? { style: { ...(bpResolved.style || {}), ...activeNodeState.style } }
          : {}),
        ...(activeNodeState.text
          ? { text: { ...(bpResolved.text || {}), ...activeNodeState.text } }
          : {}),
        ...(activeNodeState.rawStyle !== undefined
          ? { rawStyle: activeNodeState.rawStyle }
          : {}),
        ...(activeNodeState.rotation != null ? { rotation: activeNodeState.rotation } : {}),
        ...(activeNodeState.clipContent != null
          ? { clipContent: activeNodeState.clipContent }
          : {}),
      }
    : bpResolved;

  const responsiveHidden =
    !activeComponentId &&
    ((effectiveBp === "phone" && node.responsive?.hideOnMobile) ||
      (effectiveBp === "desktop" && node.responsive?.hideOnDesktop));
  if (!node || node.hidden || node.visible === false || responsiveHidden) return null;

  const isRootFrame = (node.type === "frame" || node.type === "rect") && (node.parentId === null || !node.parentId);
  const isFlex = node.layout?.mode === "flex";
  const isGrid = node.layout?.mode === "grid";
  const isContainer = node.type === "frame" || isFlex || isGrid;

  // -- box geometry ---------------------------------------------------------
  const defaultWKind = node.wMode === "Fill" ? "fill" : (node.wMode === "Fit" || node.wMode === "Auto" || node.type === "text") ? "fit" : "fixed";
  const defaultHKind = node.hMode === "Fill" ? "fill" : (node.hMode === "Fit" || node.hMode === "Auto" || node.type === "text") ? "fit" : "fixed";
  const rawWSize = node.size?.w || { kind: defaultWKind, px: typeof node.w === "number" ? node.w : 100 };
  const bpWidthCap =
    !activeComponentId && effectiveBp === "phone"
      ? activePhoneWidth
      : !activeComponentId && effectiveBp === "laptop"
        ? 1280
        : null;
  const bpRootW = bpWidthCap
    ? isRootFrame
      ? { kind: "fixed", px: effectiveBp === "phone" ? activePhoneWidth : Math.min(rawWSize.kind === "fixed" ? rawWSize.px || 1280 : 1280, 1280) }
      : rawWSize.kind === "fixed" && rawWSize.px > bpWidthCap
        ? { kind: "fill" }
        : rawWSize
    : rawWSize;
  const nodeSize = {
    w: bpRootW,
    h: node.size?.h || { kind: defaultHKind, px: typeof node.h === "number" ? node.h : 100 },
  };
  const rawNodeX = Number(node.position?.x ?? node.x ?? 0);
  const rawNodeY = Number(node.position?.y ?? node.y ?? 0);
  const nodePos = {
    x: Number.isFinite(rawNodeX) ? rawNodeX : 0,
    y: Number.isFinite(rawNodeY) ? rawNodeY : 0,
  };

  const box = {};
  if (zIndexOverride != null) {
    box.zIndex = zIndexOverride;
  } else if (node.zIndex != null && Number.isFinite(Number(node.zIndex))) {
    box.zIndex = Number(node.zIndex);
  }

  // Check for visible child layers
  const visibleChildren = (node.childIds || [])
    .map((cid) => nodes[cid])
    .filter((c) => c && !c.hidden && c.visible !== false && c.style?.opacity !== 0);
  const hasVisibleChildren = visibleChildren.length > 0;
  const hasFlowChildren = visibleChildren.some((c) => !c.position?.absolute && !c.absolutePosition);

  // Freeform frame content bounds (for non-flex frames hugging children)
  let freeformFitW = null;
  let freeformFitH = null;
  if (isContainer && hasVisibleChildren && !isFlex) {
    const padR = resolveNumeric(node.layout?.padding?.r ?? node.layout?.padding?.h ?? 0, tokens);
    const padB = resolveNumeric(node.layout?.padding?.b ?? node.layout?.padding?.v ?? 0, tokens);
    let maxR = 0;
    let maxB = 0;
    for (const c of visibleChildren) {
      const cx = c.position?.x ?? 0;
      const cy = c.position?.y ?? 0;
      const cw =
        c.size?.w?.kind === "fixed" && typeof c.size.w.px === "number"
          ? c.size.w.px
          : c.type === "text" && c.text
            ? Math.max(1, (c.text.content?.length ?? 0) * (c.text.fontSize ?? 14) * 0.55)
            : (typeof c.size?.w?.px === "number" ? c.size.w.px : 100);
      const ch =
        c.size?.h?.kind === "fixed" && typeof c.size.h.px === "number"
          ? c.size.h.px
          : c.type === "text" && c.text
            ? (c.text.fontSize ?? 14) * (c.text.lineHeight ?? 1.25)
            : (typeof c.size?.h?.px === "number" ? c.size.h.px : 100);
      maxR = Math.max(maxR, cx + cw);
      maxB = Math.max(maxB, cy + ch);
    }
    if (maxR > 0) freeformFitW = maxR + padR;
    if (maxB > 0) freeformFitH = maxB + padB;
  }

  if (flexCtx) {
    // In-flow flex item: lib/flex.js owns size/flex; no left/top.
    // position:relative keeps the element a containing block for its own
    // absolutely-positioned children without affecting flex layout.
    const posType = node.position?.type || (node.position?.absolute ? "absolute" : "relative");
    box.position = isPreviewMode && (posType === "sticky" || posType === "fixed") ? posType : "relative";
    if (isPreviewMode && (posType === "sticky" || posType === "fixed")) {
      for (const side of ["top", "right", "bottom", "left"]) {
        const v = node.position?.[side];
        if (v !== undefined && v !== null && v !== "") {
          box[side] = typeof v === "number" ? `${v}px` : (/^-?\d+(\.\d+)?$/.test(String(v).trim()) ? `${String(v).trim()}px` : String(v));
        }
      }
    }
    Object.assign(box, flexCtx.style);
    if (isContainer && (nodeSize.w?.kind === "fit" || nodeSize.w?.kind === "auto")) {
      if (hasFlowChildren) {
        box.width = isFlex ? (!node.parentId ? "max-content" : "fit-content") : (freeformFitW ? `${freeformFitW}px` : "fit-content");
        delete box.minWidth;
      } else if (hasVisibleChildren && freeformFitW) {
        box.width = `${freeformFitW}px`;
        delete box.minWidth;
      } else {
        box.width = (nodeSize.w?.px != null && nodeSize.w.px >= 0) ? `${nodeSize.w.px}px` : "100px";
        box.minWidth = box.width;
      }
    } else if (node.type === "text" && (nodeSize.w?.kind === "fit" || nodeSize.w?.kind === "auto" || !node.size?.w)) {
      const isNowrap = node.text?.wrap === "none" || node.text?.wrap === "nowrap";
      const isTrunc = Boolean(node.text?.truncation || node.rawStyle?.["text-overflow"] === "ellipsis");
      box.width = isTrunc
        ? (nodeSize.w?.px > 0 ? `${nodeSize.w.px}px` : "100%")
        : (isNowrap ? "max-content" : "fit-content");
      const isAbs = !!(node.position?.absolute || node.absolutePosition);
      if (isAbs) {
        box.maxWidth = node.text?.maxWidth ? `${node.text.maxWidth}px` : undefined;
      } else if (node.parentId && (!isNowrap || node.text?.truncation)) {
        const posX = Math.max(0, nodePos.x);
        box.maxWidth = node.text?.maxWidth
          ? `${node.text.maxWidth}px`
          : (posX > 0 ? `calc(100% - ${posX}px)` : "100%");
      }
      box.minWidth = 0;
    } else if (node.type === "text") {
      box.width = flowSizeCss(nodeSize.w, tokens, node);
      const isAbs = !!(node.position?.absolute || node.absolutePosition);
      if (!isAbs && node.parentId) {
        const posX = Math.max(0, nodePos.x);
        box.maxWidth = node.text?.maxWidth
          ? `${node.text.maxWidth}px`
          : (posX > 0 ? `calc(100% - ${posX}px)` : "100%");
      }
      if (node.text?.truncation || nodeSize.w?.kind === "fill") {
        box.minWidth = 0;
      }
    } else if (!box.width) {
      if (nodeSize.w?.kind === "fixed" && nodeSize.w?.px) {
        box.width = `${nodeSize.w.px}px`;
      } else if (nodeSize.w?.kind === "fill") {
        box.width = "100%";
      } else if (typeof node.w === "number" && node.w > 0) {
        box.width = `${node.w}px`;
      }
    }
    if (isContainer && (nodeSize.h?.kind === "fit" || nodeSize.h?.kind === "auto")) {
      if (hasFlowChildren) {
        box.height = isFlex ? "fit-content" : (freeformFitH ? `${freeformFitH}px` : "fit-content");
        delete box.minHeight;
      } else {
        box.height = (nodeSize.h?.px != null && nodeSize.h.px >= 0) ? `${nodeSize.h.px}px` : "100px";
        box.minHeight = box.height;
      }
    } else if (node.type === "text" && (nodeSize.h?.kind === "fit" || nodeSize.h?.kind === "auto")) {
      box.height = "fit-content";
      delete box.minHeight;
    } else if (node.type === "text") {
      box.height = flowSizeCss(nodeSize.h, tokens, node);
      if (nodeSize.h?.kind === "fixed" && nodeSize.h.px) {
        box.minHeight = `${nodeSize.h.px}px`;
      }
    } else if (!box.height) {
      if (nodeSize.h?.kind === "fixed" && nodeSize.h?.px) {
        box.height = `${nodeSize.h.px}px`;
      } else if (nodeSize.h?.kind === "fill") {
        box.height = "100%";
      } else if (typeof node.h === "number" && node.h > 0) {
        box.height = `${node.h}px`;
      }
    }
  } else {
    const posType = node.position?.type || (node.position?.absolute ? "absolute" : "relative");
    box.position = isPreviewMode && posType === "fixed" ? "fixed" : "absolute";
    const hasTop = node.position?.top !== undefined && node.position?.top !== null && node.position?.top !== "";
    const hasRight = node.position?.right !== undefined && node.position?.right !== null && node.position?.right !== "";
    const hasBottom = node.position?.bottom !== undefined && node.position?.bottom !== null && node.position?.bottom !== "";
    const hasLeft = node.position?.left !== undefined && node.position?.left !== null && node.position?.left !== "";
    const fmtPos = (v) =>
      typeof v === "number"
        ? `${v}px`
        : /^-?\d+(\.\d+)?$/.test(String(v).trim())
        ? `${String(v).trim()}px`
        : String(v);

    const parentNode = node.parentId ? nodes[node.parentId] : null;
    const isAbsoluteConstraint = Boolean(node.parentId && node.position?.absolute && parentNode);
    if (hasTop || hasRight || hasBottom || hasLeft) {
      if (hasTop) box.top = fmtPos(node.position.top);
      if (hasRight) box.right = fmtPos(node.position.right);
      if (hasBottom) box.bottom = fmtPos(node.position.bottom);
      if (hasLeft) box.left = fmtPos(node.position.left);
    } else if (isAbsoluteConstraint) {
      const parentW = Number(parentNode.size?.w?.px) || Number(parentNode.w) || 0;
      const parentH = Number(parentNode.size?.h?.px) || Number(parentNode.h) || 0;
      const nodeW = Number(node.size?.w?.px) || Number(node.w) || 100;
      const nodeH = Number(node.size?.h?.px) || Number(node.h) || 100;

      const hC = node.constraints?.horizontal || "start";
      const vC = node.constraints?.vertical || "start";

      if (parentW > 0 && parentH > 0) {
        if (hC === "end") {
          box.right = parentW - (nodePos.x + nodeW);
        } else if (hC === "center") {
          const offsetFromCenter = nodePos.x - (parentW - nodeW) / 2;
          box.left = `calc(50% + ${Math.round(offsetFromCenter)}px)`;
        } else if (hC === "stretch") {
          box.left = nodePos.x;
          box.right = parentW - (nodePos.x + nodeW);
        } else {
          box.left = nodePos.x;
        }

        if (vC === "end") {
          box.bottom = parentH - (nodePos.y + nodeH);
        } else if (vC === "center") {
          const offsetFromCenter = nodePos.y - (parentH - nodeH) / 2;
          box.top = `calc(50% + ${Math.round(offsetFromCenter)}px)`;
        } else if (vC === "stretch") {
          box.top = nodePos.y;
          box.bottom = parentH - (nodePos.y + nodeH);
        } else {
          box.top = nodePos.y;
        }
      } else {
        if (hC === "end") box.right = 0;
        else box.left = nodePos.x;
        if (vC === "end") box.bottom = 0;
        else box.top = nodePos.y;
      }
    } else {
      box.left = nodePos.x;
      box.top = nodePos.y;
    }
    if (isContainer && (nodeSize.w?.kind === "fit" || nodeSize.w?.kind === "auto")) {
      if (hasFlowChildren) {
        box.width = isFlex ? (!node.parentId ? "max-content" : "fit-content") : (freeformFitW ? `${freeformFitW}px` : "fit-content");
        delete box.minWidth;
      } else if (hasVisibleChildren && freeformFitW) {
        box.width = `${freeformFitW}px`;
        delete box.minWidth;
      } else {
        box.width = (nodeSize.w?.px != null && nodeSize.w.px >= 0) ? `${nodeSize.w.px}px` : "100px";
        box.minWidth = box.width;
      }
    } else if (node.type === "text" && (nodeSize.w?.kind === "fit" || nodeSize.w?.kind === "auto" || !node.size?.w)) {
      const isNowrap = node.text?.wrap === "none" || node.text?.wrap === "nowrap";
      const isTrunc = Boolean(node.text?.truncation || node.rawStyle?.["text-overflow"] === "ellipsis");
      box.width = isTrunc
        ? (nodeSize.w?.px > 0 ? `${nodeSize.w.px}px` : "100%")
        : (isNowrap ? "max-content" : "fit-content");
      const isAbs = !!(node.position?.absolute || node.absolutePosition);
      if (isAbs) {
        box.maxWidth = node.text?.maxWidth ? `${node.text.maxWidth}px` : undefined;
      } else if (node.parentId && (!isNowrap || node.text?.truncation)) {
        const posX = Math.max(0, nodePos.x);
        box.maxWidth = node.text?.maxWidth
          ? `${node.text.maxWidth}px`
          : (posX > 0 ? `calc(100% - ${posX}px)` : "100%");
      }
      box.minWidth = 0;
    } else if (node.type === "text") {
      box.width = flowSizeCss(nodeSize.w, tokens, node);
      const isAbs = !!(node.position?.absolute || node.absolutePosition);
      if (!isAbs && node.parentId) {
        const posX = Math.max(0, nodePos.x);
        box.maxWidth = node.text?.maxWidth
          ? `${node.text.maxWidth}px`
          : (posX > 0 ? `calc(100% - ${posX}px)` : "100%");
      }
      if (node.text?.truncation || nodeSize.w?.kind === "fill") {
        box.minWidth = 0;
      }
    } else if (activeComponentId && !node.parentId && (nodeSize.w?.kind === "fill" || nodeSize.w?.kind === "relative")) {
      const compFallbackW =
        (node.maxWidth != null && Number(node.maxWidth) > 0 ? Number(node.maxWidth) : 0) ||
        (nodeSize.w?.px > 0 ? nodeSize.w.px : 0) ||
        (node.w > 0 ? node.w : 0) ||
        (/drawer|mobile/i.test(node.name || "") ? 340 : 320);
      box.width = `${compFallbackW}px`;
    } else {
      box.width = flowSizeCss(nodeSize.w, tokens, node);
    }
    if (isContainer && (nodeSize.h?.kind === "fit" || nodeSize.h?.kind === "auto")) {
      if (hasFlowChildren) {
        box.height = isFlex ? "fit-content" : (freeformFitH ? `${freeformFitH}px` : "fit-content");
        delete box.minHeight;
      } else {
        box.height = (nodeSize.h?.px != null && nodeSize.h.px >= 0) ? `${nodeSize.h.px}px` : "100px";
        box.minHeight = box.height;
      }
    } else if (node.type === "text" && (nodeSize.h?.kind === "fit" || nodeSize.h?.kind === "auto")) {
      box.height = "fit-content";
    } else if (node.type === "text") {
      box.height = flowSizeCss(nodeSize.h, tokens, node);
      if (nodeSize.h?.kind === "fixed" && nodeSize.h.px) {
        box.minHeight = `${nodeSize.h.px}px`;
      }
    } else {
      box.height = flowSizeCss(nodeSize.h, tokens, node);
    }
  }

function applySafeTransition(styleObj, transitionCss) {
  if (transitionCss) {
    delete styleObj.transitionProperty;
    delete styleObj.transitionDuration;
    delete styleObj.transitionTimingFunction;
    delete styleObj.transitionDelay;
    styleObj.transition = transitionCss;
  } else if (
    styleObj.transition &&
    (styleObj.transitionDuration !== undefined ||
      styleObj.transitionProperty !== undefined ||
      styleObj.transitionTimingFunction !== undefined ||
      styleObj.transitionDelay !== undefined)
  ) {
    delete styleObj.transitionDuration;
    delete styleObj.transitionProperty;
    delete styleObj.transitionTimingFunction;
    delete styleObj.transitionDelay;
  }
  if (styleObj.overflow !== undefined) {
    const ov = styleObj.overflow;
    delete styleObj.overflow;
    if (styleObj.overflowX === undefined) styleObj.overflowX = ov;
    if (styleObj.overflowY === undefined) styleObj.overflowY = ov;
  }
  return styleObj;
}

  const isNodeHidden = Boolean(
    node.hidden ||
    node.style?.opacity === 0 ||
    node.rawStyle?.display === "none" ||
    node.rawStyle?.visibility === "hidden"
  );
  const common = applySafeTransition({
    ...box,
    ...styleProps(node, tokens, isPreviewMode),
    userSelect: isPreviewMode ? "text" : "none",
    boxSizing: "border-box",
    ...(node.clipContent || node.style?.overflow === "hidden" ? { overflow: "hidden" } : {}),
    ...(isNodeHidden ? { display: "none" } : {}),
    ...(node.locked ? { pointerEvents: "none" } : {}),
  }, effectiveTransitionCss || null);
  // Canvas elements must never display internal scrollbars
  if (common.overflow === "scroll" || common.overflow === "auto") delete common.overflow;
  if (common.overflowX === "scroll" || common.overflowX === "auto") delete common.overflowX;
  if (common.overflowY === "scroll" || common.overflowY === "auto") delete common.overflowY;
  if (isRootFrame && !node.clipContent && node.style?.overflow !== "hidden") {
    delete common.overflow;
    delete common.overflowX;
    delete common.overflowY;
  }

  let body;
  if (node.type === "path") {
    // M4: the bézier curve is an <svg> filling the node box; the viewBox
    // is the anchors' own bounds so node-local coords map 1:1. The fill
    // only paints when the path is closed (and gradient fills degrade to
    // their first stop colour, like codegen does). The stroke is the
    // node's style.stroke — deliberately NOT non-scaling: inside the
    // transformed world it scales with zoom, like everything else.
    const anchors = node.path?.anchors ?? [];
    const b = pathBounds(anchors);
    const strokePaint = node.style?.stroke;
    const isAbove = (strokePaint?.position ?? "above") === "above";
    const hasStroke = Boolean(
      strokePaint &&
      !strokePaint.hidden &&
      strokePaint.visible !== false &&
      (strokePaint.width ?? 1) > 0
    );
    const strokeColor = hasStroke
      ? (resolvePaintColor(strokePaint.paint ?? strokePaint, tokens) ?? "#000000")
      : "none";

    const fillPaint = node.style?.fills?.[0] || node.style?.fill;
    let hasFill = true;
    if (node.style?.fills) {
      hasFill = Boolean(node.style.fills.find((f) => f && f.visible !== false && !f.hidden));
    } else if (fillPaint) {
      hasFill = fillPaint.visible !== false && !fillPaint.hidden;
    } else if (!node.path?.closed && !node.d) {
      hasFill = false;
    }

    const fillColor = hasFill
      ? (resolvePaintColor(fillPaint, tokens) ?? (node.path?.closed ? "#000000" : "none"))
      : "none";

    const pathD = node.d || anchorsToD(anchors, node.path?.closed);
    const viewBox = node.d && node.viewBox ? node.viewBox : `0 0 ${Math.max(1, b.w)} ${Math.max(1, b.h)}`;

    body = (
      <div data-node-id={node.id} style={common}>
        <svg
          width="100%"
          height="100%"
          viewBox={viewBox}
          preserveAspectRatio={node.d ? "xMidYMid meet" : "none"}
          style={{ display: "block", overflow: "visible" }}
        >
          <path
            d={pathD}
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth={hasStroke ? (strokePaint.width ?? 1.2) : 0}
            strokeLinecap={node.strokeLinecap || "round"}
            strokeLinejoin={node.strokeLinejoin || "round"}
            fillRule={node.fillRule || node.style?.fillRule || undefined}
            clipRule={node.clipRule || node.style?.clipRule || undefined}
            style={{
              paintOrder: isAbove ? "fill stroke" : "stroke fill",
              fillRule: node.fillRule || node.style?.fillRule || undefined,
              clipRule: node.clipRule || node.style?.clipRule || undefined,
            }}
          />
        </svg>
      </div>
    );
  } else if (node.type === "svg") {
    const children = (node.childIds || [])
      .map((id) => nodes[id])
      .filter(Boolean);

    const renderSvgElement = (child) => {
      if (!child) return null;

      if (child.type === "group") {
        const groupChildren = (child.childIds || [])
          .map((id) => nodes[id])
          .filter(Boolean);

        const groupFill = child.style?.fill
          ? resolvePaintColor(child.style.fill, tokens)
          : undefined;
        const groupStroke = child.style?.stroke
          ? resolvePaintColor(child.style.stroke.paint ?? child.style.stroke, tokens)
          : undefined;

        return (
          <g
            key={child.id}
            data-node-id={child.id}
            transform={child.transform || undefined}
            opacity={child.style?.opacity ?? 1}
            fill={groupFill}
            stroke={groupStroke}
            fillRule={child.fillRule || child.style?.fillRule || undefined}
            clipRule={child.clipRule || child.style?.clipRule || undefined}
            style={{
              fillRule: child.fillRule || child.style?.fillRule || undefined,
              clipRule: child.clipRule || child.style?.clipRule || undefined,
            }}
          >
            {groupChildren.map(renderSvgElement)}
          </g>
        );
      }

      if (
        child.type === "path" ||
        child.type === "polygon" ||
        child.type === "polyline" ||
        child.type === "circle" ||
        child.type === "rect" ||
        child.type === "ellipse" ||
        child.type === "line"
      ) {
        const strokePaint = child.style?.stroke;
        const fillPaint = child.style?.fills?.[0] || child.style?.fill;

        // Visibility check for stroke
        const hasStroke = Boolean(
          strokePaint &&
          !strokePaint.hidden &&
          strokePaint.visible !== false &&
          (strokePaint.width ?? 1) > 0
        );
        const strokeColor = hasStroke
          ? (resolvePaintColor(strokePaint?.paint ?? strokePaint, tokens) || child.stroke || "#000000")
          : "none";
        const strokeWidth = hasStroke
          ? (strokePaint?.width ?? child.strokeWidth ?? 1.3)
          : 0;

        // Visibility check for fill
        let hasFill = true;
        if (child.style?.fills) {
          hasFill = Boolean(child.style.fills.find((f) => f && f.visible !== false && !f.hidden));
        } else if (fillPaint) {
          hasFill = fillPaint.visible !== false && !fillPaint.hidden;
        } else if (child.fill === "none" || child.fill === null) {
          hasFill = false;
        }

        const fillColor = hasFill
          ? (resolvePaintColor(fillPaint, tokens) || (child.fill && child.fill !== "none" ? child.fill : (hasStroke ? "none" : "#18181B")))
          : "none";

        return (
          <path
            key={child.id}
            data-node-id={child.id}
            d={
              child.d ||
              (child.path?.anchors
                ? anchorsToD(child.path.anchors, child.path.closed)
                : "")
            }
            fill={fillColor}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap={child.strokeLinecap || "round"}
            strokeLinejoin={child.strokeLinejoin || "round"}
            transform={child.transform || undefined}
            opacity={child.style?.opacity ?? 1}
            fillRule={child.fillRule || child.style?.fillRule || undefined}
            clipRule={child.clipRule || child.style?.clipRule || undefined}
            style={{
              fillRule: child.fillRule || child.style?.fillRule || undefined,
              clipRule: child.clipRule || child.style?.clipRule || undefined,
            }}
          />
        );
      }

      return null;
    };

    const markup = node.svgOuterHtml || node.svgMarkup || node.rawSvg;
    const svgColor =
      node.color ||
      node.style?.color ||
      resolvePaintColor(node.style?.fill, tokens) ||
      "currentColor";
    const svgFill =
      (typeof node.fill === "string" ? node.fill : null) ||
      resolvePaintColor(node.style?.fill, tokens) ||
      "currentColor";

    body = (
      <div
        id={node.anchorId || undefined}
        data-node-id={node.id}
        {...nodeMouseHandlers}
        style={{
          ...common,
          border: "none",        // SVG nodes must never show CSS borders
          outline: "none",
          color: svgColor,
          flexShrink: 0,
          ...(common.width === "fit-content" || !common.width
            ? { width: `${node.size?.w?.px || 16}px` }
            : {}),
          ...(common.height === "fit-content" || !common.height
            ? { height: `${node.size?.h?.px || 16}px` }
            : {}),
          display: isNodeHidden ? "none" : "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "visible",
          ...getRawStyleProps(node, isPreviewMode),
        }}
      >
        {children.length > 0 ? (
          <svg
            viewBox={node.viewBox || node.rawSvg?.match(/viewbox\s*=\s*["']?([^"'>]+)["']?/i)?.[1] || node.svgMarkup?.match(/viewbox\s*=\s*["']?([^"'>]+)["']?/i)?.[1] || `0 0 ${node.size?.w?.px || 16} ${node.size?.h?.px || 16}`}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            fill={svgFill}
            fillRule={node.fillRule || undefined}
            clipRule={node.clipRule || undefined}
            style={{
              display: "block",
              overflow: "visible",
              fillRule: node.fillRule || undefined,
              clipRule: node.clipRule || undefined,
              color: svgColor,
            }}
          >
            {children.map(renderSvgElement)}
          </svg>
        ) : markup ? (
          <div
            className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: markup }}
          />
        ) : (
          <svg
            viewBox={node.viewBox || node.rawSvg?.match(/viewbox\s*=\s*["']?([^"'>]+)["']?/i)?.[1] || node.svgMarkup?.match(/viewbox\s*=\s*["']?([^"'>]+)["']?/i)?.[1] || `0 0 ${node.size?.w?.px || 16} ${node.size?.h?.px || 16}`}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            fill={svgFill}
            fillRule={node.fillRule || undefined}
            clipRule={node.clipRule || undefined}
            style={{
              display: "block",
              overflow: "visible",
              fillRule: node.fillRule || undefined,
              clipRule: node.clipRule || undefined,
              color: svgColor,
            }}
          >
            {node.svgInnerHtml ? (
              <g dangerouslySetInnerHTML={{ __html: node.svgInnerHtml }} />
            ) : (
              children.map(renderSvgElement)
            )}
          </svg>
        )}
      </div>
    );
  } else if (node.type === "shader") {
    // M5: the WebGL island. Clip the WebGL canvas child when radius is applied
    // so rounded shader boxes round cleanly at any radius.
    body = (
      <div
        id={node.anchorId || undefined}
        data-node-id={node.id}
        {...nodeMouseHandlers}
        style={{
          ...common,
          overflow: "hidden",
        }}
      >
        <ShaderNode node={node} />
      </div>
    );
  } else if (node.type === "image" || node.type === "video") {
    // Paints asset as background or as HTML5 video / YouTube / Vimeo embed when source is video
    const imgFill = node.style?.fills?.find((f) => f && f.kind === "image" && f.visible !== false) || (node.style?.fill?.kind === "image" ? node.style.fill : null);
    const vidCfg = node.video || {};
    const url = (vidCfg.assetId ? assets[vidCfg.assetId] : null)
      || vidCfg.url
      || (node.image ? (assets[node.image.assetId] || node.image.url) : null)
      || (imgFill ? (assets[imgFill.assetId] || imgFill.url) : null)
      || node.src
      || node.style?.fill?.url
      || undefined;
    const fit = vidCfg.fit || imgFill?.fit || node.image?.fit || node.style?.fill?.fit || "cover";
    const isVideoNode = node.type === "video" || (url && /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(url));
    if (url && !isVideoNode && !node.image?.naturalWidth) {
      probeImageIntrinsicSize(url, node.id);
    }

    if (isVideoNode) {
      const parsedVid = parseVideoSource(url, vidCfg);
      const vidOverlayStyle = buildImageOverlayStyle(vidCfg.overlay || node.image?.overlay, tokens, assets);
      const posterUrl = (vidCfg.posterAssetId ? assets[vidCfg.posterAssetId] : null) || vidCfg.poster || node.poster || undefined;
      body = (
        <div
          data-node-id={node.id}
          {...nodeMouseHandlers}
          style={{
            ...common,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: common.position || "relative",
            background: common.background || "#09090B",
          }}
        >
          {vidCfg.uploading ? (
            <div className="relative w-full h-full flex flex-col items-center justify-center gap-2 overflow-hidden bg-zinc-900 text-zinc-300 select-none pointer-events-none">
              <div
                className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent"
                style={{ animation: "anchor-canvas-shimmer 1.4s ease-in-out infinite" }}
              />
              <style>{`@keyframes anchor-canvas-shimmer { 100% { transform: translateX(200%); } }`}</style>
              <div className="relative z-10 w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center animate-pulse">
                <Play size={16} className="text-white/80 ml-0.5" />
              </div>
              <span className="relative z-10 text-[12px] font-medium text-zinc-200">
                Uploading video…
              </span>
              {vidCfg.fileName && (
                <span className="relative z-10 text-[10.5px] text-zinc-400 max-w-[80%] truncate">
                  {vidCfg.fileName}
                </span>
              )}
            </div>
          ) : parsedVid.kind === "empty" ? (
            <div className="flex flex-col items-center justify-center gap-2 text-zinc-400 select-none pointer-events-none px-4 text-center">
              <div className="w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
                <Play size={18} className="text-white ml-0.5" />
              </div>
              <span className="text-[12px] font-medium text-zinc-200">Video</span>
              <span className="text-[10.5px] text-zinc-400">Upload file or paste YouTube / Vimeo / MP4 URL</span>
            </div>
          ) : parsedVid.kind === "youtube" || parsedVid.kind === "vimeo" ? (
            <iframe
              src={parsedVid.embedUrl}
              title={node.name || "Video"}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              style={{
                width: "100%",
                height: "100%",
                border: "none",
                display: "block",
                pointerEvents: isPreviewMode ? "auto" : "none",
              }}
            />
          ) : (
            <video
              src={parsedVid.url}
              poster={posterUrl}
              autoPlay={vidCfg.autoplay !== false && !vidCfg.scrollPlay}
              muted={vidCfg.muted !== false}
              loop={vidCfg.loop !== false}
              controls={Boolean(vidCfg.controls)}
              playsInline={vidCfg.playsInline !== false}
              style={{
                width: "100%",
                height: "100%",
                objectFit: fit === "tile" ? "none" : fitCss(fit),
                pointerEvents: isPreviewMode && vidCfg.controls ? "auto" : "none",
                display: "block",
              }}
            />
          )}
          {vidOverlayStyle && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                ...vidOverlayStyle,
              }}
            />
          )}
        </div>
      );
    } else {
      const maskCss = buildImageMaskCss(node.image?.mask);
      const overlayStyle = buildImageOverlayStyle(node.image?.overlay, tokens, assets);
      const hasMaskCrop = Boolean(maskCss);
      const maskPos = hasMaskCrop
        ? `${node.image.mask.posX ?? 50}% ${node.image.mask.posY ?? 50}%`
        : null;
      const maskScale = hasMaskCrop && Number(node.image.mask.scale ?? 100) > 100
        ? `${Number(node.image.mask.scale)}% auto`
        : null;
      const rawObjPos =
        maskPos ||
        node.rawStyle?.["object-position"] ||
        node.rawStyle?.objectPosition ||
        node.style?.customCss?.["object-position"]?.value ||
        node.image?.position ||
        "center";
      body = (
        <div
          data-node-id={node.id}
          {...nodeMouseHandlers}
          style={{
            ...common,
            ...(node.mediaLoading && !common.position ? { position: "relative" } : {}),
            ...(overlayStyle ? { position: common.position || "relative" } : {}),
            backgroundImage: url ? `url("${url}")` : undefined,
            backgroundSize: maskScale || fitCss(fit),
            backgroundPosition: rawObjPos,
            backgroundRepeat: fit === "tile" ? "repeat" : "no-repeat",
            ...fillProps(node, tokens, assets),
            ...getRawStyleProps(node, isPreviewMode),
            ...(maskPos ? { backgroundPosition: maskPos } : (rawObjPos && rawObjPos !== "center" ? { backgroundPosition: rawObjPos } : {})),
            ...(maskScale ? { backgroundSize: maskScale } : {}),
            ...(maskCss || {}),
          }}
        >
          {overlayStyle && (
            <div
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                ...overlayStyle,
                pointerEvents: "none",
                borderRadius: "inherit",
              }}
            />
          )}
          {node.mediaLoading && (
            <div
              className="anchor-media-shimmer"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                borderRadius: "inherit",
              }}
            />
          )}
        </div>
      );
    }
  } else if (node.type === "input") {
    const inp = node.input && typeof node.input === "object" ? node.input : {};
    const kind = inp.kind || "text";
    const fillCss = fillProps(node, tokens, assets);
    const defaultControlColor = (() => {
      if (node.text?.color) return node.text.color;
      if (node.input?.textColor) return node.input.textColor;
      if (node.style?.color) return node.style.color;
      if (kind === "submit") return "#FFFFFF";
      const isDarkPaint = (n) => {
        const solidFill =
          (Array.isArray(n?.style?.fills) ? n.style.fills.find((f) => f && f.visible !== false && f.kind === "solid") : null) ||
          (n?.style?.fill?.kind === "solid" ? n.style.fill : null);
        if (!solidFill) return null;
        if (solidFill.alpha != null && solidFill.alpha < 0.2) return null;
        const raw = solidFill.color ? String(solidFill.color).trim() : "";
        const m = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (m) {
          const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
          const r = parseInt(hex.slice(0, 2), 16);
          const g = parseInt(hex.slice(2, 4), 16);
          const b = parseInt(hex.slice(4, 6), 16);
          return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.58;
        }
        const rgba = raw.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/i);
        if (rgba) {
          if (rgba[4] != null && parseFloat(rgba[4]) < 0.2) return null;
          return (0.299 * +rgba[1] + 0.587 * +rgba[2] + 0.114 * +rgba[3]) / 255 < 0.58;
        }
        return null;
      };
      let cur = node;
      let guard = 0;
      while (cur && guard < 12) {
        guard++;
        const dark = isDarkPaint(cur);
        if (dark === true) return "#F4F4F5";
        if (dark === false) return "#18181B";
        cur = cur.parentId ? (nodes?.[cur.parentId] || docAllNodes?.[cur.parentId]) : null;
      }
      return "#18181B";
    })();
    const baseTextStyle = {
      fontFamily: node.text?.fontFamily || "Inter, sans-serif",
      fontSize: node.text?.fontSize || 14,
      fontWeight: node.text?.fontWeight || (kind === "submit" ? 600 : 400),
      color: defaultControlColor,
      ...(node.text?.lineHeight ? { lineHeight: node.text.lineHeight } : {}),
      ...(node.text?.letterSpacing ? { letterSpacing: `${node.text.letterSpacing}px` } : {}),
      ...(node.text?.align ? { textAlign: node.text.align } : {}),
      ...(node.text?.italic ? { fontStyle: "italic" } : {}),
      ...(inp.caretColor ? { caretColor: inp.caretColor } : {}),
    };
    const effectiveAccent = inp.accentColor || "#146EE6";
    const inputScopedCss = [
      inp.placeholderColor
        ? `[data-node-id="${node.id}"] input::placeholder, [data-node-id="${node.id}"] textarea::placeholder { color: ${inp.placeholderColor} !important; opacity: 1; }`
        : "",
      inp.focusBorderColor || inp.focusRingColor
        ? `[data-node-id="${node.id}"]:focus-within { ${inp.focusBorderColor ? `border-color: ${inp.focusBorderColor} !important;` : ""} ${inp.focusRingColor ? `box-shadow: 0 0 0 3px ${inp.focusRingColor} !important;` : ""} }`
        : "",
      kind === "switch" && inp.accentColor
        ? `[data-node-id="${node.id}"] input:checked + span { background-color: ${inp.accentColor} !important; }`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const controlBoxStyle = {
      ...common,
      ...fillCss,
      ...getRawStyleProps(node, isPreviewMode),
      display: isNodeHidden ? "none" : "flex",
      alignItems: kind === "textarea" ? "stretch" : "center",
      cursor: isPreviewMode ? (kind === "submit" || kind === "checkbox" || kind === "switch" || kind === "radio" || kind === "file" ? "pointer" : "text") : common.cursor,
    };

    const innerInteraction = {
      pointerEvents: isPreviewMode ? "auto" : "none",
    };

    let controlEl = null;
    if (kind === "textarea") {
      controlEl = (
        <textarea
          name={inp.name || undefined}
          placeholder={inp.placeholder ?? "Write a message..."}
          defaultValue={inp.value ?? ""}
          rows={inp.rows || 4}
          required={Boolean(inp.required)}
          disabled={Boolean(inp.disabled)}
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            width: "100%",
            height: "100%",
            background: "transparent",
            border: "none",
            outline: "none",
            resize: "none",
            padding: "10px 12px",
          }}
        />
      );
    } else if (kind === "select") {
      const opts = Array.isArray(inp.options) && inp.options.length > 0
        ? inp.options
        : ["Option 1", "Option 2", "Option 3"];
      const chevronColor = inp.chevronColor || node.text?.color || "#71717A";
      const leftIconSvg = typeof inp.iconSvg === "string" && inp.iconSvg.trim() ? inp.iconSvg.trim() : null;
      controlEl = (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
          }}
        >
          {leftIconSvg && (
            <span
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: leftIconSvg }}
              style={{
                position: "absolute",
                left: 12,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 15,
                height: 15,
                color: chevronColor,
                opacity: 0.78,
                pointerEvents: "none",
              }}
            />
          )}
          <select
            name={inp.name || undefined}
            defaultValue={inp.value || ""}
            required={Boolean(inp.required)}
            disabled={Boolean(inp.disabled)}
            style={{
              ...baseTextStyle,
              ...innerInteraction,
              width: "100%",
              height: "100%",
              background: "transparent",
              border: "none",
              outline: "none",
              appearance: "none",
              WebkitAppearance: "none",
              MozAppearance: "none",
              padding: leftIconSvg ? "0 36px 0 34px" : "0 36px 0 12px",
              cursor: isPreviewMode ? "pointer" : "default",
            }}
          >
            {inp.placeholder ? (
              <option value="" disabled>
                {inp.placeholder}
              </option>
            ) : null}
            {opts.map((opt, idx) => (
              <option key={`${opt}-${idx}`} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              right: 12,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              color: chevronColor,
              opacity: 0.72,
              pointerEvents: "none",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </div>
      );
    } else if (kind === "checkbox") {
      controlEl = (
        <label
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            alignItems: "center",
            gap: 8,
            width: "100%",
            height: "100%",
            padding: "0 6px",
            cursor: isPreviewMode ? "pointer" : "default",
            userSelect: "none",
          }}
        >
          <input
            type="checkbox"
            name={inp.name || undefined}
            defaultChecked={Boolean(inp.checked)}
            required={Boolean(inp.required)}
            disabled={Boolean(inp.disabled)}
            style={{ width: 16, height: 16, accentColor: effectiveAccent, margin: 0 }}
          />
          <span className="truncate">{inp.label || inp.placeholder || "Accept terms"}</span>
        </label>
      );
    } else if (kind === "radio") {
      const opts = Array.isArray(inp.options) && inp.options.length > 0
        ? inp.options
        : ["Choice A", "Choice B"];
      controlEl = (
        <div
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 6,
            width: "100%",
            height: "100%",
            padding: "6px 8px",
          }}
        >
          {opts.map((opt, idx) => (
            <label
              key={`${opt}-${idx}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                cursor: isPreviewMode ? "pointer" : "default",
              }}
            >
              <input
                type="radio"
                name={inp.name || node.id}
                value={opt}
                defaultChecked={inp.value ? inp.value === opt : idx === 0}
                disabled={Boolean(inp.disabled)}
                style={{ width: 15, height: 15, accentColor: effectiveAccent, margin: 0 }}
              />
              <span className="truncate">{opt}</span>
            </label>
          ))}
        </div>
      );
    } else if (kind === "switch") {
      controlEl = (
        <label
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            width: "100%",
            height: "100%",
            padding: "0 8px",
            cursor: isPreviewMode ? "pointer" : "default",
            userSelect: "none",
          }}
        >
          {inp.label ? <span className="truncate">{inp.label}</span> : null}
          <input
            type="checkbox"
            role="switch"
            defaultChecked={Boolean(inp.checked)}
            disabled={Boolean(inp.disabled)}
            className="peer sr-only"
          />
          <span className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-zinc-300 dark:bg-zinc-700 transition-colors peer-checked:bg-[#146EE6] after:content-[''] after:absolute after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
        </label>
      );
    } else if (kind === "range") {
      controlEl = (
        <div
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            alignItems: "center",
            gap: 10,
            width: "100%",
            height: "100%",
            padding: "0 10px",
          }}
        >
          <input
            type="range"
            name={inp.name || undefined}
            min={inp.min ?? 0}
            max={inp.max ?? 100}
            step={inp.step ?? 1}
            defaultValue={inp.value ?? 50}
            disabled={Boolean(inp.disabled)}
            style={{ width: "100%", accentColor: effectiveAccent, margin: 0 }}
          />
        </div>
      );
    } else if (kind === "color") {
      controlEl = (
        <label
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            alignItems: "center",
            gap: 10,
            width: "100%",
            height: "100%",
            padding: "0 10px",
            cursor: isPreviewMode ? "pointer" : "default",
          }}
        >
          <input
            type="color"
            name={inp.name || undefined}
            defaultValue={typeof inp.value === "string" && inp.value.startsWith("#") ? inp.value : "#146EE6"}
            disabled={Boolean(inp.disabled)}
            style={{ width: 28, height: 28, border: "none", background: "transparent", padding: 0 }}
          />
          <span className="truncate text-xs opacity-75">
            {inp.label || (typeof inp.value === "string" && inp.value) || "#146EE6"}
          </span>
        </label>
      );
    } else if (kind === "file") {
      controlEl = (
        <label
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            height: "100%",
            padding: "0 12px",
            cursor: isPreviewMode ? "pointer" : "default",
          }}
        >
          <input
            type="file"
            name={inp.name || undefined}
            accept={inp.accept || undefined}
            disabled={Boolean(inp.disabled)}
            className="sr-only"
          />
          <span className="truncate text-xs font-medium">
            {inp.placeholder || inp.label || "Choose file..."}
          </span>
        </label>
      );
    } else if (kind === "submit") {
      controlEl = (
        <button
          type="button"
          disabled={Boolean(inp.disabled)}
          onClick={
            isPreviewMode
              ? (e) => {
                  e.stopPropagation();
                  const formEl = e.currentTarget.closest?.("[data-anchor-form='true']");
                  if (!formEl) return;
                  const fields = Array.from(formEl.querySelectorAll("input, textarea, select"));
                  for (const f of fields) {
                    if (f.required && !String(f.value || "").trim()) {
                      f.focus?.();
                      f.reportValidity?.();
                      return;
                    }
                    if (f.type === "email" && f.value && !f.checkValidity?.()) {
                      f.focus?.();
                      f.reportValidity?.();
                      return;
                    }
                  }
                  const msg =
                    formEl.getAttribute("data-anchor-success") ||
                    "Thank you! Your submission has been received.";
                  let note = formEl.querySelector(".anchor-form-success");
                  if (!note) {
                    note = document.createElement("div");
                    note.className = "anchor-form-success";
                    note.style.cssText =
                      "margin-top:10px;padding:10px 14px;border-radius:10px;background:rgba(16,185,129,0.12);color:#059669;font-size:13px;font-weight:500;";
                    formEl.appendChild(note);
                  }
                  note.textContent = msg;
                  for (const f of fields) {
                    if (f.type === "checkbox" || f.type === "radio") f.checked = false;
                    else if (f.tagName === "SELECT") f.selectedIndex = 0;
                    else if (f.type !== "submit" && f.type !== "button") f.value = "";
                  }
                }
              : undefined
          }
          style={{
            ...baseTextStyle,
            ...innerInteraction,
            width: "100%",
            height: "100%",
            background: "transparent",
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: node.text?.fontWeight || 600,
            cursor: isPreviewMode ? "pointer" : "default",
          }}
        >
          {inp.label || inp.placeholder || "Submit"}
        </button>
      );
    } else {
      const iconColor = inp.chevronColor || node.text?.color || "#71717A";
      const customIconSvg = typeof inp.iconSvg === "string" && inp.iconSvg.trim() ? inp.iconSvg.trim() : null;
      const autoSearchIcon = !customIconSvg && kind === "search";
      const hasLeftIcon = Boolean(customIconSvg || autoSearchIcon);
      controlEl = (
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
          }}
        >
          {customIconSvg && (
            <span
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: customIconSvg }}
              style={{
                position: "absolute",
                left: 12,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 15,
                height: 15,
                color: iconColor,
                opacity: 0.78,
                pointerEvents: "none",
              }}
            />
          )}
          {autoSearchIcon && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                left: 12,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: iconColor,
                opacity: 0.65,
                pointerEvents: "none",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
          )}
          <input
            type={kind}
            name={inp.name || undefined}
            placeholder={inp.placeholder ?? "Enter value..."}
            defaultValue={inp.value ?? ""}
            min={kind === "number" ? inp.min : undefined}
            max={kind === "number" ? inp.max : undefined}
            step={kind === "number" ? inp.step : undefined}
            required={Boolean(inp.required)}
            disabled={Boolean(inp.disabled)}
            style={{
              ...baseTextStyle,
              ...innerInteraction,
              width: "100%",
              height: "100%",
              background: "transparent",
              border: "none",
              outline: "none",
              padding: hasLeftIcon ? "0 12px 0 34px" : "0 12px",
            }}
          />
        </div>
      );
    }

    const inputInteractiveHandlers =
      hasNodeStates || hasInteractiveVariant
        ? {
            onMouseEnter: () => setInstanceHovered(true),
            onMouseLeave: () => {
              setInstanceHovered(false);
              setInstancePressed(false);
            },
            onMouseDown: () => setInstancePressed(true),
            onMouseUp: () => setInstancePressed(false),
          }
        : {};

    body = (
      <div data-node-id={node.id} {...inputInteractiveHandlers} style={controlBoxStyle}>
        {inputScopedCss ? <style>{inputScopedCss}</style> : null}
        {controlEl}
      </div>
    );
  } else if (node.type === "text") {
    body = <TextNodeContent node={node} tokens={tokens} common={common} interactiveHandlers={nodeMouseHandlers} />;
  } else if (node.type === "ellipse") {
    const ellipseInteractiveHandlers =
      hasNodeStates || hasInteractiveVariant
        ? {
            onMouseEnter: () => setInstanceHovered(true),
            onMouseLeave: () => {
              setInstanceHovered(false);
              setInstancePressed(false);
            },
            onMouseDown: () => setInstancePressed(true),
            onMouseUp: () => setInstancePressed(false),
          }
        : {};
    // Ellipse: a box with 50% border-radius so it renders as a true
    // oval/circle regardless of aspect ratio.
    body = (
      <div
        id={node.anchorId || undefined}
        data-node-id={node.id}
        {...ellipseInteractiveHandlers}
        style={{
          ...common,
          ...fillProps(node, tokens, assets),
          borderRadius: "50%",
          ...getRawStyleProps(node, isPreviewMode),
          ...(isNodeHidden ? { display: "none" } : {}),
        }}
      />
    );
  } else {
    const children = node.childIds
      .map((id) => {
        const c = nodes[id] || docAllNodes?.[id];
        return c && effectiveBp !== "desktop" ? applyBreakpointOverrides(c, effectiveBp) : c;
      })
      .filter(Boolean);

    let containerProps = {};
    let childCtx = new Map(); // childId -> flexCtx | null
    if (isFlex) {
      const layout = node.layout;
      const gap = resolveNumeric(layout.gap, tokens);
      const padTop = resolveNumeric(layout.padding?.t ?? layout.padding?.v ?? 0, tokens);
      const padRight = resolveNumeric(layout.padding?.r ?? layout.padding?.h ?? 0, tokens);
      const padBottom = resolveNumeric(layout.padding?.b ?? layout.padding?.v ?? 0, tokens);
      const padLeft = resolveNumeric(layout.padding?.l ?? layout.padding?.h ?? 0, tokens);
      containerProps = {
        display: "flex",
        flexDirection: flexDirection(layout),
        flexWrap: layout.wrap ? "wrap" : "nowrap",
        gap,
        padding: `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`,
        justifyContent: justifyContent(layout.alignMain),
        alignItems: alignItems(layout.alignCross),
      };
      const mainAxis = layout.direction === "row" ? "w" : "h";
      const flow = inFlowChildren(children);
      const fillIdx = firstFillIndex(children, mainAxis);
      const firstFillId = fillIdx >= 0 ? flow[fillIdx].id : null;
      for (const child of children) {
        childCtx.set(
          child.id,
          child.position?.absolute
            ? null
            : {
              style: flexChildStyle(
                child,
                layout,
                tokens,
                child.id === firstFillId,
              ),
            },
        );
      }
    } else if (isGrid) {
      const layout = node.layout;
      containerProps = gridContainerStyle(layout, tokens);
      for (const child of children) {
        childCtx.set(
          child.id,
          child.position?.absolute
            ? null
            : {
              style: gridChildStyle(child, layout),
            },
        );
      }
    }

    const frameRawProps = getRawStyleProps(node, isPreviewMode);
    const frameBgOverrides = {};
    for (const bgKey of ["backgroundSize", "backgroundPosition", "backgroundRepeat", "backgroundBlendMode", "backgroundOrigin", "backgroundClip"]) {
      if (frameRawProps[bgKey] !== undefined) frameBgOverrides[bgKey] = frameRawProps[bgKey];
    }

    const linkUrl = isPreviewMode ? resolveSafeLinkUrl(node.link?.url) : null;
    const nodeInteractions = isPreviewMode && Array.isArray(node.interactions) ? node.interactions.filter((it) => it && it.trigger === "click" && it.targetId) : [];
    const nodeAnim = topLevelAnim;

    const handleFrameLinkClick =
      linkUrl || nodeInteractions.length > 0
        ? (e) => {
            if (nodeInteractions.length > 0) {
              e.stopPropagation();
              const triggerEl = e.currentTarget;
              const scopeRoot = triggerEl?.closest?.("[data-anchor-preview-root]") || document;
              for (const it of nodeInteractions) {
                let target = it.targetId ? scopeRoot.querySelector(`[data-node-id="${it.targetId}"]`) : null;
                if (!target && triggerEl?.nextElementSibling) {
                  target = triggerEl.nextElementSibling;
                }
                if (it.action === "switch_variation" && it.variation) {
                  try {
                    useEditorStore.getState().setInstanceVariation?.(it.targetId, it.variation);
                  } catch {}
                  continue;
                }
                if (!target) continue;
                const origDisplay = target.getAttribute("data-orig-display") || "flex";
                if (it.action === "toggle_visibility") {
                  const isHidden = target.getAttribute("data-anchor-hidden") === "true" || getComputedStyle(target).display === "none";
                  target.setAttribute("data-anchor-hidden", isHidden ? "false" : "true");
                  target.style.setProperty("display", isHidden ? origDisplay : "none", "important");
                  triggerEl?.setAttribute("data-anchor-open", isHidden ? "true" : "false");
                  triggerEl?.setAttribute("aria-expanded", isHidden ? "true" : "false");
                } else if (it.action === "show" || it.action === "open_modal") {
                  target.setAttribute("data-anchor-hidden", "false");
                  target.style.setProperty("display", origDisplay, "important");
                  triggerEl?.setAttribute("data-anchor-open", "true");
                  triggerEl?.setAttribute("aria-expanded", "true");
                } else if (it.action === "hide" || it.action === "close_modal") {
                  target.setAttribute("data-anchor-hidden", "true");
                  target.style.setProperty("display", "none", "important");
                  triggerEl?.setAttribute("data-anchor-open", "false");
                  triggerEl?.setAttribute("aria-expanded", "false");
                }
              }
            }
            if (!linkUrl) return;
            e.stopPropagation();
            if (linkUrl.startsWith("#") && !linkUrl.startsWith("#page:")) {
              const targetId = (linkUrl.startsWith("#section:") ? linkUrl.slice(9) : linkUrl.slice(1)).trim();
              if (targetId) {
                const scopeRoot = e.currentTarget?.closest?.("[data-anchor-preview-root]") || document;
                const targetEl =
                  scopeRoot.querySelector(`[id="${targetId}"]`) ||
                  scopeRoot.querySelector(`[data-node-id="${targetId}"]`) ||
                  document.getElementById(targetId);
                if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
              }
              return;
            }
            if (linkUrl.startsWith("#page:")) {
              const targetPageId = linkUrl.slice(6).trim();
              if (targetPageId) {
                try {
                  useEditorStore.getState().setActivePage(targetPageId);
                } catch {}
              }
              return;
            }
            if (node.link?.target === "_self") {
              window.location.assign(linkUrl);
            } else {
              window.open(linkUrl, "_blank", "noopener,noreferrer");
            }
          }
        : undefined;

    const hasGroupHoverChildren =
      (isPreviewMode || !activeComponentId) &&
      subtreeIds(nodes, rawNode.id).some((sid) => {
        if (sid === rawNode.id) return false;
        const sn = nodes[sid];
        const hGroup = sn?.states?.hover?.enabled && sn.states.hover.trigger === "parent";
        const pGroup = sn?.states?.pressed?.enabled && sn.states.pressed.trigger === "parent";
        if (!hGroup && !pGroup) return false;
        const hTarget = sn?.states?.hover?.groupId;
        const pTarget = sn?.states?.pressed?.groupId;
        if (hTarget || pTarget) {
          return hTarget === rawNode.id || pTarget === rawNode.id;
        }
        return true;
      });
    const hasInteractiveState = allowMouseState && (hasInteractiveVariant || hasNodeStates || hasGroupHoverChildren);

    const innerFrameBody = (
      <div
        ref={previewNodeRef}
        id={node.anchorId || undefined}
        data-node-id={node.id}
        data-anchor-anim={nodeAnim ? nodeAnim.preset : undefined}
        data-anchor-trigger={nodeAnim ? nodeAnim.trigger : undefined}
        data-anchor-once={nodeAnim ? String(nodeAnim.once) : undefined}
        data-anchor-interactions={nodeInteractions.length > 0 ? "preview" : undefined}
        data-orig-display={containerProps.display || "flex"}
        data-anchor-hidden={isPreviewMode && isNodeHidden ? "true" : undefined}
        data-anchor-form={node.tag === "form" ? "true" : undefined}
        data-anchor-success={
          node.tag === "form"
            ? node.formConfig?.successMessage || "Thank you! Your submission has been received."
            : undefined
        }
        onClick={handleFrameLinkClick}
        onMouseEnter={hasInteractiveState ? () => setInstanceHovered(true) : undefined}
        onMouseLeave={
          hasInteractiveState
            ? () => {
                setInstanceHovered(false);
                setInstancePressed(false);
              }
            : undefined
        }
        onMouseDown={hasInteractiveState ? () => setInstancePressed(true) : undefined}
        onMouseUp={hasInteractiveState ? () => setInstancePressed(false) : undefined}
        style={applySafeTransition({
          ...common,
          ...frameRawProps,
          ...fillProps(node, tokens, assets),
          ...frameBgOverrides,
          ...(nodeAnim
            ? {
                "--anchor-anim-name": `anchor-${nodeAnim.preset}`,
                "--anchor-anim-dur": `${nodeAnim.duration}ms`,
                "--anchor-anim-ease": nodeAnim.easing,
                "--anchor-anim-delay": `${nodeAnim.delay}ms`,
              }
            : {}),
          ...containerProps,
          ...(effectiveBp === "phone" && node.layout?.mode === "flex" && node.layout?.direction === "row" && node.animation?.preset !== "marquee"
            ? node.responsive?.stackOnMobile
              ? { flexDirection: "column", alignItems: "stretch" }
              : node.bpOverrides?.phone?.layout?.wrap === undefined
                ? { flexWrap: "wrap" }
                : {}
            : {}),
          ...(isRootFrame && bpWidthCap ? { width: `${bpRootW.px}px`, maxWidth: `${bpRootW.px}px`, minWidth: 0, overflowX: "clip", boxSizing: "border-box" } : {}),
          ...(bpWidthCap && !isRootFrame ? { maxWidth: "100%", minWidth: 0, boxSizing: "border-box" } : {}),
          ...(node.animation?.enabled !== false && node.animation?.preset === "marquee"
            ? { overflowX: "clip", overflowY: "visible", maxWidth: "100%" }
            : {}),
          ...(linkUrl || (isPreviewMode && (isInsideLink || nodeInteractions.length > 0))
            ? { cursor: "pointer" }
            : {}),
          ...(isNodeHidden ? { display: "none" } : {}),
        }, effectiveTransitionCss || (hasInteractiveState || activeInstanceOverrides ? "all 220ms cubic-bezier(0.22, 1, 0.36, 1)" : null))}
      >
        {node.mediaLoading && (
          <div
            className="anchor-media-shimmer"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              borderRadius: "inherit",
              zIndex: 0,
            }}
          />
        )}
        {(() => {
          const seenKeys = new Map();
          return children.map((child, idx) => {
            const baseKey = child.masterNodeId || child.id;
            const occ = seenKeys.get(baseKey) || 0;
            seenKeys.set(baseKey, occ + 1);
            const stableKey = occ === 0 ? baseKey : `${baseKey}__${occ}`;
            return (
              <CanvasNode
                key={stableKey}
                node={child}
                nodes={nodes}
                tokens={tokens}
                assets={assets}
                flexCtx={childCtx.get(child.id) ?? null}
                zIndexOverride={idx + 1}
                inheritedBp={effectiveBp}
              />
            );
          });
        })()}
        {!isPreviewMode && node.type === "frame" && <GuideOverlays node={node} />}
      </div>
    );

    const wrappedWithGroup = hasGroupHoverChildren ? (
      <GroupHoverContext.Provider value={{ hovered: instanceHovered, pressed: instancePressed }}>
        {innerFrameBody}
      </GroupHoverContext.Provider>
    ) : (
      innerFrameBody
    );

    const wrappedWithVariant = compDef ? (
      <VariantOverrideContext.Provider value={activeInstanceOverrides}>
        {wrappedWithGroup}
      </VariantOverrideContext.Provider>
    ) : (
      wrappedWithGroup
    );

    body = linkUrl ? (
      <InheritedLinkContext.Provider value={true}>
        {wrappedWithVariant}
      </InheritedLinkContext.Provider>
    ) : (
      wrappedWithVariant
    );
  }

  // Root frames get a name label above them, like design tools show.
  if (isRootFrame && !isPreviewMode) {
    return (
      <>
        <FrameNameLabel node={node} isSelected={isSelected} />
        {body}
      </>
    );
  }
  return body;
}

/** Text nodes take their colour from the fill paint (not a background). */
function fillPropsAsColor(node, tokens) {
  let fill = null;
  if (Array.isArray(node.style?.fills) && node.style.fills.length) {
    fill = node.style.fills.find((f) => f && f.visible !== false && !f.hidden);
  } else if (node.style?.fill && node.style.fill.visible !== false && !node.style.fill.hidden) {
    fill = node.style.fill;
  }
  if (!fill) {
    fill = node.style?.color || node.text?.color;
  }
  if (!fill) return {};
  if (typeof fill === "string") return { color: fill };
  if (fill.kind === "gradient") {
    const grad = buildGradientCss(fill);
    if (grad) {
      return {
        backgroundImage: grad,
        WebkitBackgroundImage: grad,
        backgroundClip: "text",
        WebkitBackgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      };
    }
  }
  const color = resolvePaintColor(fill, tokens);
  return color ? { color } : {};
}
