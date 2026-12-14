"use client";

/**
 * Right-sidebar inspector (M2) — working controls for the whole style
 * model, organised after the spec's per-layout sidebar map (Phase 1 v2.5):
 *
 *   Layout (X/Y, rotation, W/H sizing) [+ Flex panel / flex-child state]
 *   Appearance (opacity, blend mode, radius)
 *   Fill (solid / gradient / token-bound)
 *   Outline · Border (per-side)
 *   Shadow · Inner shadow (lists)
 *   Filters (layer + backdrop, 8 sliders each)
 *   Text (for text nodes)
 *
 * Everything commits straight to the Zustand store; the canvas re-renders
 * from the document, so token edits propagate live. X/Y show "–" for
 * multi-selects and are disabled for in-flow flex children (spec).
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ANIMATION_EASINGS,
  ANIMATION_PRESETS,
  ANIMATION_TRIGGERS,
  GSAP_EASINGS,
  INTERACTION_ACTIONS,
  SEMANTIC_TAGS,
  normalizeAnimation,
} from "@/lib/website-runtime";
import { applyBreakpointOverrides } from "@/lib/breakpoints";
import {
  FILTER_DEFS,
  PATTERN_TYPES,
  defaultFilters,
  defaultShadow,
  getToken,
  isTokenRef,
  resolveNumeric,
  resolvePaint,
  resolvePaintColor,
  resolveToken,
  sizePx,
  toHexInput,
  parseVideoSource,
} from "@/lib/model";
import {
  nodeToCss,
  nodeToHtmlDocument,
  nodeToReact,
  nodeToTailwind,
  nodeToReactJsx,
  nodeToReactTsx,
  nodeToAstro,
  slugify,
} from "@/lib/codegen";
import {
  colorToRgb,
  formatOklch,
  hslToRgb,
  oklchToHex,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
  normalizeCssColor,
} from "@/lib/color";
import { fileToAsset, videoFileToAsset } from "@/lib/images";
import { isIgnoredOtherStyle } from "@/lib/snapshot-import";
import { subtreeIds } from "@/lib/geometry";
import {
  PARAM_DEFS as SHADER_PARAM_DEFS,
  PRESETS as SHADER_PRESETS,
  applyPreset as applyShaderPreset,
  defaultShader,
} from "@/lib/shader";
import {
  getComponentVariations,
  resolveNodeWithInspectorState,
  useEditorStore,
} from "@/lib/store";
import { INPUT_PRESETS } from "@/lib/input-presets";
import ColorPickerModal from "./ColorPickerModal";
import ThemeColorPopover from "./ThemeColorPopover";
import ThemeFontPopover from "./ThemeFontPopover";
import ConnectAgentModal from "./ConnectAgentModal";
import { FontPicker } from "./FontPicker";
import { TextFormattingPopover } from "./TextFormattingPopover";
import {
  Sliders,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Grid,
  Pipette,
  ChevronDown,
  Check,
  X,
  Trash2,
  ArrowDown,
  ArrowRight,
  RotateCw,
  RotateCcw,
  FoldVertical,
  Maximize2,
  FlipHorizontal,
  FlipVertical,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Image as ImageIcon,
  Droplet,
  Gauge,
  Copy,
  Link2,
  Play,
  Search,
} from "lucide-react";
import { ScrubbableNumberInput, startScrubbing } from "./ScrubbableNumberInput";
import { ColorOpacityInput } from "./ColorOpacityInput";
import LayoutSection from "./LayoutSection";

const BLEND_MODES = [
  "normal",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "plus-lighter",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
];

// ---------------------------------------------------------------------------
// Small controls
// ---------------------------------------------------------------------------

const inputCls =
  "h-[var(--row-field-h)] w-full rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[var(--text-1)] disabled:opacity-60";
const selectCls = inputCls;
const miniBtnCls =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)]";
const addBtnCls =
  "rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-1 hover:bg-[var(--surface-hover)]";

/** Number input that edits locally, supports horizontal drag scrubbing, and commits on Enter/blur. */
function NumInput({ value, onCommit, disabled = false, min, max, step = 1, precision = 1 }) {
  return (
    <ScrubbableNumberInput
      value={value}
      onCommit={onCommit}
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      precision={precision}
      className={inputCls}
      inputClassName="w-full text-right text-xs text-[var(--text-1)]"
    />
  );
}

/** Labelled number field (X/Y/W/H style rows) with mouse scrubbing. */
function NumField({ label, value, onCommit, disabled = false, step = 1, min, max, precision = 1 }) {
  return (
    <ScrubbableNumberInput
      label={label}
      value={value}
      onCommit={onCommit}
      disabled={disabled}
      step={step}
      min={min}
      max={max}
      precision={precision}
      className="flex items-center justify-between w-full rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-0.5 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors"
      labelClassName="w-4 shrink-0 font-medium text-xs text-[var(--text-2)] hover:text-[var(--text-1)] select-none"
      inputClassName="w-full text-right text-xs text-[var(--text-1)]"
    />
  );
}

/** Text input with the same commit-on-blur pattern (hex fields, names). */
function CommitText({ value, onCommit, disabled = false, placeholder }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value ?? "");
  }, [value, focused]);
  return (
    <input
      value={text}
      disabled={disabled || !onCommit}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        if (onCommit && text !== value) onCommit(text);
      }}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setText(value ?? "");
          e.currentTarget.blur();
        }
        e.stopPropagation();
      }}
      className={inputCls}
    />
  );
}

function Section({ title, action, children }) {
  return (
    <div className="mb-4 border-b border-[var(--line)] pb-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[var(--type-label)] font-medium text-[var(--text-2)]">
          {title}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

/**
 * Small labelled numeric field for the colour modes. Like NumInput
 * (local text, commit on Enter/blur) but with a configurable display
 * precision — OKLCH lightness/chroma need 3 decimals, NumInput's fixed
 * 2 would corrupt them on display.
 */
function ColorNum({ label, value, decimals = 0, min, max, onCommit }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) {
      setText(
        value == null || Number.isNaN(value) ? "" : value.toFixed(decimals),
      );
    }
  }, [value, focused, decimals]);
  const commit = () => {
    const parsed = parseFloat(text);
    if (!Number.isFinite(parsed)) return;
    onCommit(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed)));
  };
  return (
    <label className="flex min-w-0 flex-1 items-center gap-1">
      <span className="shrink-0 text-[var(--text-2)]">{label}</span>
      <input
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") e.currentTarget.blur();
          e.stopPropagation();
        }}
        className={inputCls}
      />
    </label>
  );
}

const COLOR_MODES = [
  { id: "hex", label: "Hex" },
  { id: "rgb", label: "RGB" },
  { id: "hsl", label: "HSL" },
  { id: "oklch", label: "OKLCH" },
];

/**
 * Colour editor row (depth-gap batch): native picker + a Hex / RGB /
 * HSL / OKLCH mode switch + alpha %. The stored value stays a hex
 * string (+ the paint's separate alpha) in EVERY mode — lib/color.js
 * is only a conversion view over it. Committing a field in any mode
 * converts back to hex immediately.
 */
function ColorRow({
  color,
  alpha = 1,
  onChange,
  showAlpha = true,
  tokens = [],
  onBindToken = null,
  tokenName = null,
  tokenId = null,
  unified = false,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [hexInput, setHexInput] = useState("");
  const [isEditingHex, setIsEditingHex] = useState(false);
  const [localTokenName, setLocalTokenName] = useState(null);
  const rowRef = useRef(null);

  const norm = normalizeCssColor(color);
  const cleanHex = (norm.hex || "#163300").replace("#", "").toUpperCase();
  const effectiveAlpha = (alpha != null && !isNaN(alpha)) ? alpha : (norm.alpha ?? 1);

  useEffect(() => {
    if (!isEditingHex) {
      setHexInput(cleanHex);
    }
  }, [cleanHex, isEditingHex]);

  useEffect(() => {
    setLocalTokenName(null);
  }, [color]);

  const displayTokenName =
    tokenName ||
    localTokenName ||
    (tokenId ? tokens?.find((t) => t.id === tokenId)?.name : null);

  const commitHex = (val) => {
    setIsEditingHex(false);
    setLocalTokenName(null);
    let h = val.trim().replace("#", "");
    if (/^[0-9A-Fa-f]{3}$/.test(h)) {
      h = h
        .split("")
        .map((c) => c + c)
        .join("");
    }
    if (/^[0-9A-Fa-f]{6}$/.test(h)) {
      onChange(`#${h.toUpperCase()}`, effectiveAlpha);
    } else {
      setHexInput(cleanHex);
    }
  };

  const handleEyeDropper = async (e) => {
    e.stopPropagation();
    setLocalTokenName(null);
    if (typeof window !== "undefined" && "EyeDropper" in window) {
      try {
        const eyeDropper = new window.EyeDropper();
        const res = await eyeDropper.open();
        if (res?.sRGBHex) {
          onChange(res.sRGBHex.toUpperCase(), alpha);
        }
      } catch {
        // user canceled
      }
    } else {
      alert(
        "EyeDropper is supported in Chromium browsers (Chrome, Edge, Opera).",
      );
    }
  };

  if (unified) {
    return (
      <div className="relative flex items-center w-full">
        {/* Unified Color Field Pill matching Guides Screenshot */}
        <div
          ref={rowRef}
          data-color-opener="true"
          onClick={() => setPickerOpen((prev) => !prev)}
          className={`w-full flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border bg-[var(--surface-content)] px-2 transition-all cursor-pointer shadow-2xs ${pickerOpen
            ? "border-[#0D99FF] ring-1 ring-[#0D99FF]"
            : "border-[var(--line)] hover:border-[var(--text-2)]"
            }`}
        >
          <div className="flex items-center min-w-0 flex-1">
            {/* Color Swatch Square */}
            <div
              className="relative w-4 h-4 rounded shrink-0 overflow-hidden border border-black/15 shadow-2xs mr-2 cursor-pointer"
              style={{
                backgroundImage: `
                  linear-gradient(45deg, #ddd 25%, transparent 25%),
                  linear-gradient(-45deg, #ddd 25%, transparent 25%),
                  linear-gradient(45deg, transparent 75%, #ddd 75%),
                  linear-gradient(-45deg, transparent 75%, #ddd 75%)
                `,
                backgroundSize: "6px 6px",
              }}
            >
              <div
                className="w-full h-full"
                style={{
                  backgroundColor: norm.hex || "#003880",
                  opacity: effectiveAlpha ?? 0.1,
                }}
              />
            </div>

            {/* Hex / Token Name Input */}
            <div className="flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
              {displayTokenName ? (
                <span
                  onClick={() => setThemePopoverOpen((prev) => !prev)}
                  className="text-xs font-medium text-[var(--text-1)] truncate block cursor-pointer select-none"
                  title={`Variable: ${displayTokenName}`}
                >
                  {displayTokenName}
                </span>
              ) : isEditingHex ? (
                <input
                  autoFocus
                  value={hexInput}
                  onChange={(e) => setHexInput(e.target.value)}
                  onBlur={() => commitHex(hexInput)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitHex(hexInput);
                    if (e.key === "Escape") {
                      setHexInput(cleanHex);
                      setIsEditingHex(false);
                    }
                  }}
                  className="w-20 bg-transparent font-mono text-xs font-semibold text-[var(--text-1)] uppercase outline-none"
                />
              ) : (
                <span
                  onClick={() => setIsEditingHex(true)}
                  className="font-mono text-xs font-semibold text-[var(--text-1)] uppercase select-none tracking-wide cursor-text block"
                >
                  {cleanHex}
                </span>
              )}
            </div>
          </div>

          {/* Right side icons embedded inside pill */}
          <div
            className="flex items-center gap-1 shrink-0 ml-1"
            onClick={(e) => e.stopPropagation()}
          >
            {showAlpha && (
              <ColorOpacityInput
                value={Math.round((effectiveAlpha ?? 1) * 100)}
                onChange={(v) => onChange(norm.hex, v / 100)}
                className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text-1)] text-right w-10 mr-1"
              />
            )}

            {/* Theme Variable Button (Selection colors 4-circle outline icon) */}
            <button
              type="button"
              data-token-popover-trigger="true"
              onClick={(e) => {
                e.stopPropagation();
                setThemePopoverOpen((prev) => !prev);
              }}
              className={`flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ml-1 ${themePopoverOpen || Boolean(displayTokenName) ? "text-[var(--accent)]" : ""
                }`}
              title="Theme color variables"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
                <circle cx="4" cy="4" r="1.8" />
                <circle cx="10" cy="4" r="1.8" />
                <circle cx="4" cy="10" r="1.8" />
                <circle cx="10" cy="10" r="1.8" />
              </svg>
            </button>

            {/* Eyedropper Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleEyeDropper(e);
              }}
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ml-0.5"
              title="Sample color from screen (EyeDropper)"
            >
              <Pipette size={13} />
            </button>
          </div>
        </div>

        {/* Color Picker Modal */}
        {pickerOpen && (
          <ColorPickerModal
            color={norm.hex || "#003880"}
            alpha={effectiveAlpha ?? 1}
            position={rowRef.current?.getBoundingClientRect()}
            onChange={(newHex, newAlpha) => {
              setLocalTokenName(null);
              onChange(newHex, newAlpha);
            }}
            onClose={() => setPickerOpen(false)}
          />
        )}

        {/* Theme Color Popover */}
        {themePopoverOpen && (
          <ThemeColorPopover
            tokens={tokens}
            currentColor={color || "#003880"}
            selectedId={tokenId}
            onSelectToken={(tok) => {
              setLocalTokenName(tok.name);
              if (onBindToken) {
                onBindToken(tok);
              } else {
                onChange(tok.value, alpha);
              }
            }}
            onClose={() => setThemePopoverOpen(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-1.5 w-full">
      {/* Main Color Field Pill matching Screenshot 1 & 2 */}
      <div
        ref={rowRef}
        data-color-opener="true"
        onClick={() => setPickerOpen((prev) => !prev)}
        className={`flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border bg-[var(--surface-content)] px-1.5 transition-all cursor-pointer ${pickerOpen || themePopoverOpen
          ? "border-[#0D99FF] ring-1 ring-[#0D99FF]"
          : "border-[var(--line)] hover:border-[var(--text-2)]"
          }`}
      >
        {/* Color Swatch Square */}
        <div
          className="relative w-4 h-4 rounded shrink-0 overflow-hidden border border-black/15 shadow-2xs mr-2"
          style={{
            backgroundImage: `
              linear-gradient(45deg, #ddd 25%, transparent 25%),
              linear-gradient(-45deg, #ddd 25%, transparent 25%),
              linear-gradient(45deg, transparent 75%, #ddd 75%),
              linear-gradient(-45deg, transparent 75%, #ddd 75%)
            `,
            backgroundSize: "6px 6px",
          }}
        >
          <div
            className="w-full h-full"
            style={{
              backgroundColor: norm.hex || "#163300",
              opacity: effectiveAlpha ?? 1,
            }}
          />
        </div>

        {/* Hex / Token Name Input */}
        <div className="flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
          {displayTokenName ? (
            <span
              onClick={() => setThemePopoverOpen((prev) => !prev)}
              className="text-xs font-medium text-[var(--text-1)] truncate block cursor-pointer select-none"
              title={`Variable: ${displayTokenName}`}
            >
              {displayTokenName}
            </span>
          ) : isEditingHex ? (
            <input
              autoFocus
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              onBlur={() => commitHex(hexInput)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitHex(hexInput);
                if (e.key === "Escape") {
                  setHexInput(cleanHex);
                  setIsEditingHex(false);
                }
              }}
              className="w-full bg-transparent font-mono text-xs font-semibold text-[var(--text-1)] uppercase outline-none"
            />
          ) : (
            <span
              onClick={() => setIsEditingHex(true)}
              className="font-mono text-xs font-semibold text-[var(--text-1)] uppercase select-none tracking-wide cursor-text block"
            >
              {cleanHex}
            </span>
          )}
        </div>

        {/* Opacity */}
        {showAlpha && (
          <div className="shrink-0 ml-1" onClick={(e) => e.stopPropagation()}>
            <ColorOpacityInput
              value={Math.round((effectiveAlpha ?? 1) * 100)}
              onChange={(v) => onChange(norm.hex, v / 100)}
              className="text-xs font-medium text-[var(--text-2)] hover:text-[var(--text-1)] text-right w-11"
            />
          </div>
        )}
      </div>

      {/* Theme Variable Button (Selection colors 4-circle outline icon) */}
      <button
        type="button"
        data-token-popover-trigger="true"
        onClick={() => setThemePopoverOpen((prev) => !prev)}
        className={`flex h-[var(--row-field-h)] w-7 items-center justify-center rounded-[var(--radius-md)] border transition-colors cursor-pointer shrink-0 ${themePopoverOpen || Boolean(displayTokenName)
          ? "border-[var(--accent)] bg-[var(--surface-hover)] text-[var(--accent)]"
          : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
          }`}
        title="Theme color variables"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
          <circle cx="4" cy="4" r="1.8" />
          <circle cx="10" cy="4" r="1.8" />
          <circle cx="4" cy="10" r="1.8" />
          <circle cx="10" cy="10" r="1.8" />
        </svg>
      </button>

      {/* Eyedropper Button (Screenshot 1 & 2) */}
      <button
        type="button"
        onClick={handleEyeDropper}
        className="flex h-[var(--row-field-h)] w-7 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
        title="Sample color from screen (EyeDropper)"
      >
        <Pipette size={13} />
      </button>

      {/* Color Picker Modal (Screenshot 1) */}
      {pickerOpen && (
        <ColorPickerModal
          color={norm.hex || "#EA4133"}
          alpha={effectiveAlpha ?? 1}
          position={rowRef.current?.getBoundingClientRect()}
          onChange={(newHex, newAlpha) => {
            setLocalTokenName(null);
            onChange(newHex, newAlpha);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {/* Theme Color Popover (Screenshot 2) */}
      {themePopoverOpen && (
        <ThemeColorPopover
          tokens={tokens}
          currentColor={color || "#EA4133"}
          selectedId={tokenId}
          onSelectToken={(tok) => {
            setLocalTokenName(tok.name);
            if (onBindToken) {
              onBindToken(tok);
            } else {
              onChange(tok.value, alpha);
            }
          }}
          onClose={() => setThemePopoverOpen(false)}
        />
      )}
    </div>
  );
}

/** Bound-token chip: swatch (colour tokens), name, detach button. */
function TokenChip({ token, tokens, onDetach }) {
  if (!token) return null;
  const resolved = resolveToken(tokens, token.id);
  return (
    <div className="flex items-center gap-2">
      {token.type === "color" && (
        <span
          className="h-6 w-6 shrink-0 rounded-[var(--radius-sm)] border border-[var(--line)]"
          style={{ background: resolved }}
        />
      )}
      <span className="min-w-0 flex-1 truncate">
        {token.name}
        {token.type !== "color" && (
          <span className="text-[var(--text-2)]"> · {String(resolved)}</span>
        )}
      </span>
      <button
        className={miniBtnCls}
        title="Detach token (restores the literal value)"
        onClick={onDetach}
      >
        ×
      </button>
    </div>
  );
}

/** Dropdown of tokens (filtered by type) for binding a property. */
function TokenBindSelect({ tokens, types, onBind, label = "Bind token…" }) {
  const options = tokens.filter((t) => types.includes(t.type));
  if (options.length === 0) return null;
  return (
    <select
      value=""
      onChange={(e) => {
        if (e.target.value) onBind(e.target.value);
      }}
      className={selectCls}
      title="Bind a token"
    >
      <option value="">{label}</option>
      {options.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name} ({String(resolveToken(tokens, t.id))})
        </option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// Sizing (W/H) rows
// ---------------------------------------------------------------------------

function SizingRow({ label, sizing, node, parentIsFlex, tokens, onChange }) {
  const allowFit = node.type === "text" || node.type === "frame" || node.layout?.mode === "flex";
  const showTokens = parentIsFlex || node.type === "frame" || node.layout?.mode === "flex";
  const bindable = tokens.filter(
    (t) => t.type === "spacing" || t.type === "container",
  );
  const selectValue =
    sizing.kind === "token" ? `token:${sizing.tokenId}` : sizing.kind;

  const handleSelect = (v) => {
    if (v.startsWith("token:")) {
      onChange({ kind: "token", tokenId: v.slice("token:".length) });
    } else if (v === "fixed") {
      onChange({ kind: "fixed", px: sizePx(sizing) ?? 100 });
    } else if (v === "relative") {
      onChange({ kind: "relative", pct: 100 });
    } else {
      onChange({ kind: v });
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="w-4 shrink-0 text-[var(--text-2)]">{label}</span>
      <select
        value={selectValue}
        onChange={(e) => handleSelect(e.target.value)}
        className={selectCls}
      >
        <option value="fixed">Fixed</option>
        {allowFit && (
          <>
            <option value="auto">Auto</option>
            <option value="fit">Fit</option>
          </>
        )}
        <option value="fill">Fill</option>
        <option value="relative">Relative</option>
        {showTokens &&
          bindable.map((t) => (
            <option key={t.id} value={`token:${t.id}`}>
              Token: {t.name}
            </option>
          ))}
      </select>
      {sizing.kind === "fixed" && (
        <div className="w-20 shrink-0">
          <NumInput
            value={sizing.px}
            onCommit={(v) => onChange({ kind: "fixed", px: Math.max(1, v) })}
          />
        </div>
      )}
      {sizing.kind === "relative" && (
        <div className="flex w-20 shrink-0 items-center gap-1">
          <NumInput
            value={sizing.pct}
            onCommit={(v) => onChange({ kind: "relative", pct: v })}
          />
          <span className="text-[var(--text-2)]">%</span>
        </div>
      )}
      {sizing.kind === "token" && (
        <span className="shrink-0 text-[var(--text-2)]">
          {String(resolveToken(tokens, sizing.tokenId) ?? "?")}px
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fill section
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Blend Mode Menu & Multi-layer Fill section (Screenshot 1, 3, 4, 5)
// ---------------------------------------------------------------------------

const BLEND_MODE_GROUPS = [
  [{ label: "Normal", value: "normal" }],
  [
    { label: "Darken", value: "darken" },
    { label: "Multiply", value: "multiply" },
    { label: "Color Burn", value: "color-burn" },
  ],
  [
    { label: "Lighten", value: "lighten" },
    { label: "Screen", value: "screen" },
    { label: "Plus Lighter", value: "plus-lighter" },
    { label: "Color Dodge", value: "color-dodge" },
  ],
  [
    { label: "Overlay", value: "overlay" },
    { label: "Soft Light", value: "soft-light" },
    { label: "Hard Light", value: "hard-light" },
  ],
  [
    { label: "Difference", value: "difference" },
    { label: "Exclusion", value: "exclusion" },
  ],
  [
    { label: "Hue", value: "hue" },
    { label: "Saturation", value: "saturation" },
    { label: "Color", value: "color" },
    { label: "Luminosity", value: "luminosity" },
  ],
];

function BlendModeMenu({ currentMode = "normal", onSelect, onClose }) {
  const menuRef = useRef(null);

  useEffect(() => {
    const handleDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        if (!e.target.closest("[data-blend-trigger]")) {
          onClose();
        }
      }
    };
    window.addEventListener("mousedown", handleDown);
    return () => window.removeEventListener("mousedown", handleDown);
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="absolute right-0 top-full z-50 mt-1.5 flex w-44 flex-col rounded-xl border border-[var(--line)] bg-[var(--surface-content)] py-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100 font-sans"
    >
      {BLEND_MODE_GROUPS.map((group, gIdx) => (
        <div key={gIdx}>
          {gIdx > 0 && <div className="my-1 border-t border-[var(--line)]" />}
          {group.map((item) => {
            const isSelected = (currentMode || "normal") === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  onSelect(item.value);
                  onClose();
                }}
                className="flex w-full items-center px-2 py-1 text-left text-xs text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <span className="flex w-5 items-center justify-start text-[var(--text-1)]">
                  {isSelected && <Check size={13} className="shrink-0" />}
                </span>
                <span className={isSelected ? "font-medium" : ""}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function FillLayerItem({
  fill,
  index,
  totalFills,
  tokens,
  assets,
  addAsset,
  fallbackUrl,
  onUpdate,
  onRemove,
  onToggleVisible,
}) {
  const [blendMenuOpen, setBlendMenuOpen] = useState(false);
  const imgFileRef = useRef(null);
  const [imgError, setImgError] = useState(null);
  const [isUrlPromptOpen, setIsUrlPromptOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [maskOpen, setMaskOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [imgDims, setImgDims] = useState(() => ({
    w: fill.width || null,
    h: fill.height || null,
  }));
  const [selectedStopIdx, setSelectedStopIdx] = useState(0);
  const [openStopTokenIdx, setOpenStopTokenIdx] = useState(null);
  const [openStopPickerIdx, setOpenStopPickerIdx] = useState(null);
  const [isGradientOptionsOpen, setIsGradientOptionsOpen] = useState(false);
  const [gradientInterpolation, setGradientInterpolation] = useState("Average color");
  const gradientBarRef = useRef(null);
  const stopRowRefs = useRef({});

  useEffect(() => {
    if (fill.width && fill.height) {
      setImgDims({ w: fill.width, h: fill.height });
      return;
    }
    const url = (fill.assetId && assets?.[fill.assetId]) || fill.url || fill.src || fallbackUrl;
    if (url) {
      const img = new Image();
      img.onload = () => {
        setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
      };
      img.src = url;
    }
  }, [fill.assetId, fill.url, fill.src, fallbackUrl, fill.width, fill.height, assets]);

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { fileId, doc } = useEditorStore.getState();
      const asset = await fileToAsset(file, { projectId: fileId || doc?.id });
      addAsset(asset);
      setImgDims({ w: asset.width, h: asset.height });
      onUpdate({
        ...fill,
        kind: "image",
        assetId: asset.id,
        url: asset.dataUrl || asset.url,
        fit: fill.fit ?? "cover",
        fileName: file.name,
        width: asset.width,
        height: asset.height,
      });
      setImgError(null);
    } catch (err) {
      setImgError(err.message);
    }
  };

  const handleUrlSubmit = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const fileName = trimmed.split("/").pop().split("?")[0] || "image";
    onUpdate({
      ...fill,
      kind: "image",
      assetId: undefined,
      url: trimmed,
      fit: fill.fit ?? "cover",
      fileName,
    });
    setUrlInput("");
    setIsUrlPromptOpen(false);
  };

  const gradientStops =
    fill.kind === "gradient" && fill.stops && fill.stops.length >= 2
      ? fill.stops
      : [
        { color: fill.color || "#163300", alpha: 1, at: 0 },
        { color: "#335120", alpha: 1, at: 100 },
      ];

  const handleInvertStops = () => {
    const inverted = gradientStops
      .map((s) => ({ ...s, at: 100 - s.at }))
      .reverse();
    onUpdate({ ...fill, stops: inverted });
  };

  const handleAddStop = (pos = 50) => {
    const newStop = { color: "#335120", alpha: 1, at: Math.max(0, Math.min(100, pos)) };
    const newStops = [...gradientStops, newStop].sort((a, b) => a.at - b.at);
    onUpdate({ ...fill, stops: newStops });
    setSelectedStopIdx(newStops.findIndex((s) => s === newStop));
  };

  const handleRemoveStop = (idx) => {
    if (gradientStops.length <= 2) return;
    const newStops = gradientStops.filter((_, i) => i !== idx);
    onUpdate({ ...fill, stops: newStops });
    if (selectedStopIdx >= newStops.length) {
      setSelectedStopIdx(Math.max(0, newStops.length - 1));
    }
  };

  const handleDistributeStops = () => {
    const count = gradientStops.length;
    if (count <= 1) return;
    const step = 100 / (count - 1);
    const distributed = gradientStops.map((s, i) => ({
      ...s,
      at: Math.round(i * step),
    }));
    onUpdate({ ...fill, stops: distributed });
  };

  const handleBarClick = (e) => {
    if (!gradientBarRef.current) return;
    const rect = gradientBarRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.round((clickX / rect.width) * 100);
    handleAddStop(pct);
  };

  const handleDragStop = (e, stopIndex) => {
    e.preventDefault();
    e.stopPropagation();
    if (!gradientBarRef.current) return;
    const rect = gradientBarRef.current.getBoundingClientRect();

    const onPointerMove = (ev) => {
      const x = ev.clientX - rect.left;
      const at = Math.max(0, Math.min(100, Math.round((x / rect.width) * 100)));
      const updated = gradientStops.map((s, i) => (i === stopIndex ? { ...s, at } : s));
      onUpdate({ ...fill, stops: updated });
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleDragMidpoint = (e, index, minAt, maxAt) => {
    e.preventDefault();
    e.stopPropagation();
    if (!gradientBarRef.current) return;
    const rect = gradientBarRef.current.getBoundingClientRect();

    const updatePos = (clientX) => {
      const x = clientX - rect.left;
      const rawPct = Math.round((x / rect.width) * 100);
      const clampedPct = Math.max(minAt, Math.min(maxAt, rawPct));
      const updated = gradientStops.map((s, i) =>
        i === index ? { ...s, midpoint: clampedPct } : s
      );
      onUpdate({ ...fill, stops: updated });
    };

    const onPointerMove = (ev) => {
      updatePos(ev.clientX);
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("mouseup", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("mousemove", onPointerMove);
    window.addEventListener("mouseup", onPointerUp);
  };

  const isBlendModeActive = fill.blendMode && fill.blendMode !== "normal";

  return (
    <div className="group/layer flex flex-col gap-2">
      <input
        ref={imgFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onPickImage}
      />

      {/* Row 1: Segmented buttons on left, Droplet + Eye + Minus on right */}
      <div className="flex items-center justify-between">
        <div className="flex items-center rounded-[var(--radius-md)] bg-[var(--surface-hover)] p-0.5">
          <button
            type="button"
            onClick={() =>
              onUpdate({
                ...fill,
                kind: "solid",
                color: fill.color || "#163300",
                alpha: fill.alpha ?? 1,
              })
            }
            className={`flex h-6 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${fill.kind === "solid" || fill.kind === "token" || !fill.kind
              ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
              : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            title="Solid fill"
          >
            <div className="h-3 w-3.5 rounded-xs border border-current" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (fill.kind !== "gradient") {
                onUpdate({
                  ...fill,
                  kind: "gradient",
                  gradientType: "linear",
                  angle: 180,
                  stops: [
                    { color: fill.color || "#163300", alpha: 1, at: 0 },
                    { color: "#335120", alpha: 1, at: 100 },
                  ],
                });
              }
            }}
            className={`flex h-6 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${fill.kind === "gradient"
              ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
              : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            title="Gradient fill"
          >
            <div className="h-3 w-3.5 rounded-xs bg-gradient-to-r from-emerald-600 to-lime-500 border border-current/30" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (fill.kind !== "image") {
                const existingUrl = (fill.assetId && assets?.[fill.assetId]) || fill.url || fill.src;
                if (existingUrl) {
                  onUpdate({ ...fill, kind: "image", fit: fill.fit ?? "cover" });
                } else {
                  onUpdate({ ...fill, kind: "image", fit: fill.fit ?? "cover" });
                  imgFileRef.current?.click();
                }
              }
            }}
            className={`flex h-6 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${fill.kind === "image"
              ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
              : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            title="Image fill"
          >
            <ImageIcon size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (fill.kind !== "pattern") {
                onUpdate({
                  ...fill,
                  kind: "pattern",
                  patternType: fill.patternType || "dots",
                  color: fill.color || "#FFFFFF",
                  alpha: fill.alpha != null && fill.alpha < 1 ? fill.alpha : 0.16,
                  patternSize: fill.patternSize ?? 1.2,
                  patternSpacing: fill.patternSpacing ?? 24,
                });
              }
            }}
            className={`flex h-6 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${fill.kind === "pattern"
              ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs font-semibold"
              : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            title="Pattern / Noise fill"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <circle cx="2" cy="2" r="1" />
              <circle cx="6" cy="2" r="1" />
              <circle cx="10" cy="2" r="1" />
              <circle cx="2" cy="6" r="1" />
              <circle cx="6" cy="6" r="1" />
              <circle cx="10" cy="6" r="1" />
              <circle cx="2" cy="10" r="1" />
              <circle cx="6" cy="10" r="1" />
              <circle cx="10" cy="10" r="1" />
            </svg>
          </button>
        </div>

        {/* Action icons: Invert (gradient only), Droplet, Eye, Minus */}
        <div className="flex items-center gap-1 text-[var(--text-2)]">
          {fill.kind === "gradient" && (
            <button
              type="button"
              onClick={handleInvertStops}
              className="rounded p-1 hover:bg-[var(--surface-hover)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
              title="Invert gradient stops"
            >
              <RotateCcw size={12} />
            </button>
          )}

          {/* Droplet button for Blend Mode */}
          <div className="relative">
            <button
              type="button"
              data-blend-trigger="true"
              onClick={() => setBlendMenuOpen((prev) => !prev)}
              className={`rounded p-1 transition-all cursor-pointer ${blendMenuOpen || isBlendModeActive
                ? "bg-[var(--surface-hover)] text-[var(--text-1)] opacity-100"
                : "opacity-0 group-hover/layer:opacity-100 hover:bg-[var(--surface-hover)] hover:text-[var(--text-1)]"
                }`}
              title={`Blend mode: ${fill.blendMode || "normal"}`}
            >
              <Droplet size={12} />
            </button>

            {blendMenuOpen && (
              <BlendModeMenu
                currentMode={fill.blendMode || "normal"}
                onSelect={(mode) => onUpdate({ ...fill, blendMode: mode })}
                onClose={() => setBlendMenuOpen(false)}
              />
            )}
          </div>

          <button
            type="button"
            onClick={onToggleVisible}
            className="rounded p-1 hover:bg-[var(--surface-hover)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
            title="Toggle visibility"
          >
            {fill.visible !== false ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>

          <button
            type="button"
            onClick={onRemove}
            className="rounded p-1 hover:bg-red-50 hover:text-red-500 transition-colors cursor-pointer"
            title="Remove fill"
          >
            <Minus size={12} />
          </button>
        </div>
      </div>

      {/* Row 2: Solid / Token / Gradient / Image (Unified Pill matching reference) */}
      {(fill.kind === "solid" || fill.kind === "token" || !fill.kind) && (
        <ColorRow
          color={fill.color || "#FFFFFF"}
          alpha={fill.alpha ?? 1}
          unified={true}
          tokenName={fill.tokenName || (fill.tokenId ? tokens?.find((t) => t.id === fill.tokenId)?.name : null)}
          tokenId={fill.tokenId}
          onChange={(color, alpha) =>
            onUpdate({ ...fill, kind: "solid", color, alpha, tokenName: undefined, tokenId: undefined })
          }
          tokens={tokens}
          onBindToken={(tok) =>
            onUpdate({
              ...fill,
              kind: "solid",
              color: tok.value,
              tokenName: tok.name,
              tokenId: tok.id,
            })
          }
        />
      )}

      {/* Pattern / Noise Fill controls */}
      {fill.kind === "pattern" && (
        <div className="flex flex-col gap-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2 items-center">
            <span className="text-[11px] font-medium text-[var(--text-2)]">Pattern</span>
            <select
              value={fill.patternType || "dots"}
              onChange={(e) => onUpdate({ ...fill, kind: "pattern", patternType: e.target.value })}
              className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
            >
              {PATTERN_TYPES.map((pt) => (
                <option key={pt.id} value={pt.id}>{pt.label}</option>
              ))}
            </select>
          </div>

          {(fill.patternType || "dots") !== "noise" && (
            <div className="grid grid-cols-2 gap-2 items-center">
              <span className="text-[11px] font-medium text-[var(--text-2)]">Color</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={toHexInput(fill.color || "#FFFFFF")}
                  onChange={(e) => onUpdate({ ...fill, color: e.target.value })}
                  className="h-6 w-7 rounded border border-[var(--line)] bg-transparent cursor-pointer p-0"
                />
                <input
                  type="text"
                  value={fill.color || "#FFFFFF"}
                  onChange={(e) => onUpdate({ ...fill, color: e.target.value })}
                  className="h-7 flex-1 min-w-0 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-panel)] px-1.5 text-[11px] font-mono text-[var(--text-1)] outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-2)] font-medium">Opacity</span>
              <span className="text-[var(--text-1)] font-mono">{Math.round((fill.alpha ?? 0.16) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((fill.alpha ?? 0.16) * 100)}
              onChange={(e) => onUpdate({ ...fill, alpha: Number(e.target.value) / 100 })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>

          {(fill.patternType || "dots") !== "noise" && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--text-2)] font-medium">
                  {fill.patternType === "dots" ? "Dot Size" : "Thickness"}
                </span>
                <span className="text-[var(--text-1)] font-mono">{fill.patternSize ?? 1.2}px</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={8}
                step={0.5}
                value={fill.patternSize ?? 1.2}
                onChange={(e) => onUpdate({ ...fill, patternSize: Number(e.target.value) })}
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-2)] font-medium">
                {fill.patternType === "noise" ? "Grain Scale" : "Spacing"}
              </span>
              <span className="text-[var(--text-1)] font-mono">{fill.patternSpacing ?? 24}px</span>
            </div>
            <input
              type="range"
              min={6}
              max={80}
              step={2}
              value={fill.patternSpacing ?? 24}
              onChange={(e) => onUpdate({ ...fill, patternSpacing: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Gradient Fill controls */}
      {fill.kind === "gradient" && (
        <div className="flex flex-col gap-2.5">
          <div className="relative pt-2 pb-3.5 px-0.5">
            {/* Movable Midpoint Diamonds */}
            {gradientStops.slice(0, -1).map((s1, i) => {
              const s2 = gradientStops[i + 1];
              if (!s2) return null;
              const minAt = Math.min(s1.at, s2.at);
              const maxAt = Math.max(s1.at, s2.at);
              if (maxAt - minAt <= 1) return null;

              let midPos =
                typeof s1.midpoint === "number"
                  ? s1.midpoint
                  : Math.round((minAt + maxAt) / 2);
              midPos = Math.max(minAt + 1, Math.min(maxAt - 1, midPos));

              return (
                <div
                  key={`mid-${i}`}
                  onMouseDown={(e) =>
                    handleDragMidpoint(e, i, minAt + 1, maxAt - 1)
                  }
                  style={{ left: `${midPos}%` }}
                  className="group/mid absolute -top-1.5 z-20 flex -translate-x-1/2 cursor-ew-resize flex-col items-center"
                  title={`Midpoint: ${midPos}% (drag to customize transition)`}
                >
                  <div className="h-2.5 w-2.5 rotate-45 border border-black/40 bg-[var(--text-2)] group-hover/mid:bg-[var(--accent)] group-hover/mid:border-[var(--accent)] group-hover/mid:scale-125 transition-all shadow-xs cursor-ew-resize" />
                </div>
              );
            })}
            <div
              ref={gradientBarRef}
              onClick={handleBarClick}
              style={{
                background: `linear-gradient(90deg, ${gradientStops
                  .map((s, i, arr) => {
                    const base = `${s.color} ${s.at}%`;
                    const next = arr[i + 1];
                    if (typeof s.midpoint === "number" && next) {
                      return `${base}, ${s.midpoint}%`;
                    }
                    return base;
                  })
                  .join(", ")})`,
              }}
              className="relative h-4 w-full cursor-crosshair rounded-sm border border-[var(--line)] shadow-inner"
              title="Click anywhere on the bar to add a color stop"
            />
            {gradientStops.map((stop, i) => {
              const isSelected = selectedStopIdx === i;
              return (
                <div
                  key={i}
                  onMouseDown={(e) => {
                    setSelectedStopIdx(i);
                    handleDragStop(e, i);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStopIdx(i);
                  }}
                  style={{ left: `${stop.at}%` }}
                  className="group/stop absolute bottom-0 z-20 flex -translate-x-1/2 cursor-ew-resize flex-col items-center"
                  title={`${stop.color} (${stop.at}%)`}
                >
                  <div
                    style={{ borderBottomColor: stop.color }}
                    className="h-0 w-0 border-x-3.5 border-x-transparent border-b-3.5"
                  />
                  <div
                    style={{ backgroundColor: stop.color }}
                    className={`h-3.5 w-3.5 rounded-xs border shadow-xs transition-transform ${isSelected
                      ? "border-white ring-1 ring-[var(--accent)] scale-110"
                      : "border-black/40"
                      }`}
                  />
                </div>
              );
            })}
          </div>

          <div className="relative flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-1">
            <div className="relative flex flex-1 items-center gap-2">
              <div
                style={{
                  background: `linear-gradient(135deg, ${gradientStops
                    .map((s) => `${s.color} ${s.at}%`)
                    .join(", ")})`,
                }}
                className="h-4 w-4 shrink-0 rounded border border-[var(--line)] shadow-2xs"
              />
              <select
                value={fill.gradientType ?? "linear"}
                onChange={(e) =>
                  onUpdate({ ...fill, gradientType: e.target.value })
                }
                className="bg-transparent text-xs font-medium text-[var(--text-1)] capitalize outline-none cursor-pointer"
              >
                <option value="linear">Linear</option>
                <option value="radial">Radial</option>
                <option value="conic">Conic</option>
              </select>
            </div>

            <div className="flex items-center gap-2 text-[var(--text-2)]">
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setIsGradientOptionsOpen(!isGradientOptionsOpen)
                  }
                  className={`rounded p-0.5 hover:text-[var(--text-1)] transition-colors ${isGradientOptionsOpen ? "text-[var(--accent)]" : ""
                    }`}
                  title="Gradient options"
                >
                  <Sliders size={12} />
                </button>

                {isGradientOptionsOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 flex w-56 flex-col gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] p-3 text-xs shadow-xl animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-1.5">
                      <span className="font-semibold text-[var(--text-1)]">
                        Gradient options
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsGradientOptionsOpen(false)}
                        className="rounded p-0.5 text-[var(--text-2)] hover:text-[var(--text-1)]"
                      >
                        <X size={12} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-2)]">Angle</span>
                      <div className="w-24">
                        <ScrubbableNumberInput
                          value={fill.angle ?? 180}
                          min={0}
                          max={360}
                          suffix="°"
                          onCommit={(v) => onUpdate({ ...fill, angle: v })}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-2)]">
                        Interpolation
                      </span>
                      <select
                        value={gradientInterpolation}
                        onChange={(e) =>
                          setGradientInterpolation(e.target.value)
                        }
                        className="rounded border border-[var(--line)] bg-[var(--surface-content)] px-1.5 py-0.5 text-xs text-[var(--text-1)] outline-none"
                      >
                        <option value="Average color">Average color</option>
                        <option value="Linear">Linear</option>
                        <option value="Perceptual">Perceptual</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleDistributeStops}
                      className="w-full rounded border border-[var(--line)] bg-[var(--surface-hover)] py-1 text-xs font-medium text-[var(--text-1)] hover:bg-[var(--line)] transition-colors"
                    >
                      Distribute colors
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleAddStop()}
                className="p-0.5 hover:text-[var(--text-1)] transition-colors cursor-pointer"
                title="Add color stop"
              >
                <Plus size={12} />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {gradientStops.map((stop, i) => {
              const isSelected = selectedStopIdx === i;
              const isTokenOpen = openStopTokenIdx === i;
              const stopCleanHex = (stop.color || "#163300").replace("#", "").toUpperCase();
              const stopTokenName =
                stop.tokenName ||
                (stop.tokenId ? tokens?.find((t) => t.id === stop.tokenId)?.name : null);

              return (
                <div
                  key={i}
                  ref={(el) => {
                    if (el) stopRowRefs.current[i] = el;
                  }}
                  onClick={() => setSelectedStopIdx(i)}
                  className={`flex items-center justify-between rounded-[var(--radius-md)] border bg-[var(--surface-content)] px-2 py-1 transition-all ${
                    selectedStopIdx === i
                      ? "border-[var(--accent)]"
                      : "border-[var(--line)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {/* Built-in color picker trigger button */}
                    <button
                      type="button"
                      style={{ backgroundColor: stop.color }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenStopPickerIdx(openStopPickerIdx === i ? null : i);
                        setOpenStopTokenIdx(null);
                      }}
                      className="relative h-4 w-4 shrink-0 overflow-hidden rounded border border-[var(--line)] shadow-2xs cursor-pointer hover:scale-110 transition-transform"
                      title="Open built-in color picker"
                    />

                    {/* Built-in Color Picker Modal */}
                    {openStopPickerIdx === i && (
                      <ColorPickerModal
                        color={stop.color || "#163300"}
                        alpha={stop.alpha ?? 1}
                        position={stopRowRefs.current[i]?.getBoundingClientRect()}
                        onChange={(newHex, newAlpha) => {
                          const stops = gradientStops.map((s, j) =>
                            j === i
                              ? {
                                  ...s,
                                  color: newHex,
                                  alpha: newAlpha !== undefined ? newAlpha : (s.alpha ?? 1),
                                  tokenName: undefined,
                                  tokenId: undefined,
                                }
                              : s
                          );
                          onUpdate({ ...fill, stops });
                        }}
                        onClose={() => setOpenStopPickerIdx(null)}
                      />
                    )}

                    {stopTokenName ? (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenStopTokenIdx(isTokenOpen ? null : i);
                          setOpenStopPickerIdx(null);
                        }}
                        className="text-xs font-medium text-[var(--text-1)] truncate block cursor-pointer select-none"
                        title={`Variable: ${stopTokenName}`}
                      >
                        {stopTokenName}
                      </span>
                    ) : (
                      <input
                        type="text"
                        value={stopCleanHex}
                        onChange={(e) => {
                          const val = `#${e.target.value.replace("#", "")}`;
                          const stops = gradientStops.map((s, j) =>
                            j === i
                              ? { ...s, color: val, tokenName: undefined, tokenId: undefined }
                              : s
                          );
                          onUpdate({ ...fill, stops });
                        }}
                        className="w-16 bg-transparent font-mono text-xs font-semibold uppercase text-[var(--text-1)] outline-none"
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[var(--text-2)] shrink-0 ml-1">
                    <ColorOpacityInput
                      value={Math.round((stop.alpha ?? 1) * 100)}
                      onChange={(op) => {
                        const stops = gradientStops.map((s, j) =>
                          j === i ? { ...s, alpha: op / 100 } : s
                        );
                        onUpdate({ ...fill, stops });
                      }}
                    />

                    {/* Variable select button for gradient stop (Selection colors 4-circle outline icon) */}
                    <div className="relative">
                      <button
                        type="button"
                        data-token-popover-trigger="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenStopTokenIdx(isTokenOpen ? null : i);
                        }}
                        className={`flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer ${
                          isTokenOpen || stopTokenName
                            ? "text-[var(--accent)] bg-[var(--surface-hover)]"
                            : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                        }`}
                        title="Theme color variables"
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
                          <circle cx="4" cy="4" r="1.8" />
                          <circle cx="10" cy="4" r="1.8" />
                          <circle cx="4" cy="10" r="1.8" />
                          <circle cx="10" cy="10" r="1.8" />
                        </svg>
                      </button>

                      {isTokenOpen && (
                        <ThemeColorPopover
                          tokens={tokens}
                          currentColor={stop.color}
                          selectedId={stop.tokenId}
                          onSelectToken={(tok) => {
                            const updatedStops = gradientStops.map((s, j) =>
                              j === i
                                ? {
                                    ...s,
                                    color: tok.value,
                                    tokenName: tok.name,
                                    tokenId: tok.id,
                                  }
                                : s
                            );
                            onUpdate({ ...fill, stops: updatedStops });
                            setOpenStopTokenIdx(null);
                          }}
                          onClose={() => setOpenStopTokenIdx(null)}
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={gradientStops.length <= 2}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveStop(i);
                      }}
                      className="rounded p-0.5 hover:text-red-500 disabled:opacity-30 disabled:hover:text-[var(--text-2)] transition-colors cursor-pointer"
                      title="Remove stop"
                    >
                      <Minus size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Image Fill controls */}
      {fill.kind === "image" && (() => {
        const imageUrl = (fill.assetId && assets?.[fill.assetId]) || fill.url || fill.src || fallbackUrl;
        return (
          <div className="flex flex-col gap-1.5 mt-1">
            {isUrlPromptOpen && (
              <div className="flex items-center gap-1 mb-1">
                <input
                  type="text"
                  placeholder="https://example.com/image.png"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleUrlSubmit();
                    if (e.key === "Escape") setIsUrlPromptOpen(false);
                  }}
                  className="flex-1 h-6 rounded border border-[var(--line)] bg-[var(--surface-content)] px-1.5 text-xs text-[var(--text-1)] placeholder-[var(--text-2)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={handleUrlSubmit}
                  className="h-6 px-1.5 rounded bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Apply
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center min-w-0 flex-1">
                {/* Thumbnail with hover edit overlay */}
                <div
                  onClick={() => imgFileRef.current?.click()}
                  className="relative w-9 h-9 rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden shrink-0 group/thumb cursor-pointer bg-[var(--surface-hover)] shadow-2xs"
                  title="Click to replace image"
                >
                  {imageUrl ? (
                    <div
                      className="w-full h-full bg-cover bg-center"
                      style={{
                        backgroundImage: `url(${imageUrl})`,
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--text-2)]">
                      <ImageIcon size={14} />
                    </div>
                  )}
                  {/* Hover Edit overlay */}
                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity">
                    <span className="text-[11px] font-medium text-white tracking-wide">Edit</span>
                  </div>
                </div>

                {/* Filename & Dimensions */}
                <div
                  className="flex-1 min-w-0 flex flex-col justify-center ml-2.5 cursor-pointer"
                  onClick={() => imgFileRef.current?.click()}
                  title="Click to replace image"
                >
                  <span className="text-xs font-normal text-[var(--text-1)] truncate leading-tight hover:text-[var(--accent)] transition-colors">
                    {fill.fileName || fill.name || (imageUrl ? imageUrl.split("/").pop().split("?")[0] : "Choose image…")}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] font-normal text-[#4f80ff] leading-tight">
                      {imgDims.w && imgDims.h
                        ? `${imgDims.w}×${imgDims.h}`
                        : imageUrl
                        ? "Image loaded"
                        : "Upload image"}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsUrlPromptOpen((v) => !v);
                      }}
                      className="text-[10px] text-[var(--text-2)] hover:text-[var(--text-1)] underline decoration-dotted transition-colors"
                      title="Set by URL"
                    >
                      URL
                    </button>
                  </div>
                </div>
              </div>

              {/* Right side: Preview eye + Dropdown for cover / contain / fill / tile */}
              <div className="flex items-center gap-1 shrink-0">
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    title="Preview image"
                    aria-label="Preview image"
                    className="h-[var(--row-field-h)] w-[var(--row-field-h)] flex items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer shrink-0"
                  >
                    <Eye size={13} />
                  </button>
                )}
                <div className="relative shrink-0">
                  <select
                    value={fill.fit ?? "cover"}
                    onChange={(e) => onUpdate({ ...fill, fit: e.target.value })}
                    className="h-[var(--row-field-h)] appearance-none rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] pl-2 pr-6 text-xs font-medium text-[var(--text-1)] hover:border-[var(--text-2)] focus:border-[var(--accent)] focus:outline-none cursor-pointer transition-colors"
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                    <option value="fill">Fill</option>
                    <option value="tile">Tile</option>
                  </select>
                  <svg
                    width="8"
                    height="6"
                    viewBox="0 0 8 6"
                    fill="none"
                    stroke="currentColor"
                    className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-2)]"
                  >
                    <path d="M0.75 1.5L4 4.75L7.25 1.5" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>
            </div>
            {previewOpen && imageUrl && (
              <InspectorImagePreviewModal
                src={imageUrl}
                alt={fill.fileName || fill.name || "Image preview"}
                onClose={() => setPreviewOpen(false)}
              />
            )}
          </div>
        );
      })()}
    </div>
  );
}

function resolveInspectorAssetUrl(asset) {
  if (!asset) return undefined;
  return typeof asset === "string" ? asset : asset.dataUrl || asset.url || undefined;
}

function InspectorImagePreviewModal({ src, alt = "Image preview", onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined" || !src) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 backdrop-blur-sm p-6"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="Close preview"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed top-5 right-5 z-[10001] w-10 h-10 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
      >
        <X size={20} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="max-w-[92vw] max-h-[88vh] object-contain rounded-lg shadow-2xl select-none"
        onClick={(e) => e.stopPropagation()}
      />
    </div>,
    document.body,
  );
}

function VideoInfoTip({ text }) {
  const iconRef = useRef(null);
  const [pos, setPos] = useState(null);

  const show = () => {
    const el = iconRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = 220;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const placeBelow = r.top < 110;
    setPos({
      left,
      top: placeBelow ? r.bottom + 6 : r.top - 6,
      placeBelow,
    });
  };
  const hide = () => setPos(null);

  return (
    <span className="relative inline-flex items-center ml-1 align-middle">
      <span
        ref={iconRef}
        tabIndex={0}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--line)] text-[9px] font-semibold leading-none text-[var(--text-2)] hover:border-[var(--text-2)] hover:text-[var(--text-1)] cursor-help select-none"
      >
        i
      </span>
      {pos && typeof document !== "undefined" && createPortal(
        <div
          style={{
            position: "fixed",
            left: pos.left,
            top: pos.top,
            transform: pos.placeBelow ? "translateY(0)" : "translateY(-100%)",
            width: 220,
            zIndex: 10050,
          }}
          className="pointer-events-none rounded-[var(--radius-md)] border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-[10.5px] font-normal leading-snug text-zinc-100 shadow-xl"
        >
          {text}
        </div>,
        document.body,
      )}
    </span>
  );
}

function VideoSection({ node, tokens, assets, addAsset, patchNode }) {
  const vidFileRef = useRef(null);
  const posterFileRef = useRef(null);
  const v = node.video || {};
  const currentUrl = (v.assetId ? assets[v.assetId] : null) || v.url || node.src || "";
  const parsed = parseVideoSource(currentUrl, v);
  const [urlInput, setUrlInput] = useState(!currentUrl.startsWith("data:") ? currentUrl : "");
  const [isUrlPromptOpen, setIsUrlPromptOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const patchVideo = (patch) => {
    patchNode(node.id, { video: { ...v, ...patch } });
  };

  const onPickVideo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    patchVideo({ uploading: true, fileName: file.name });
    try {
      const projectId = useEditorStore.getState().activeFileId || undefined;
      const asset = await videoFileToAsset(file, { projectId });
      if (typeof addAsset === "function") addAsset({ id: asset.id, dataUrl: asset.dataUrl });
      patchVideo({
        assetId: asset.id,
        url: asset.remote ? asset.dataUrl : "",
        fileName: file.name,
        uploading: false,
      });
      setUrlInput(asset.remote ? asset.dataUrl : "");
      setIsUrlPromptOpen(false);
    } catch {
      patchVideo({ uploading: false });
    } finally {
      setIsUploading(false);
    }
  };

  const onPickPoster = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const projectId = useEditorStore.getState().activeFileId || undefined;
      const asset = await fileToAsset(file, { projectId });
      if (typeof addAsset === "function") addAsset({ id: asset.id, dataUrl: asset.dataUrl });
      patchVideo({ posterAssetId: asset.id, poster: "" });
    } catch {
      // ignore
    }
  };

  const handleUrlSubmit = () => {
    const clean = urlInput.trim();
    patchVideo({ url: clean, assetId: undefined, fileName: undefined, uploading: false });
    setIsUrlPromptOpen(false);
  };

  const overlayObj = v.overlay || { enabled: false, mode: "color", color: "#000000", alpha: 0.4 };
  const overlayPaint =
    overlayObj.mode === "gradient" && overlayObj.gradient
      ? overlayObj.gradient
      : overlayObj.mode === "pattern" && overlayObj.pattern
        ? overlayObj.pattern
        : { kind: "solid", color: overlayObj.color || "#000000", alpha: overlayObj.alpha ?? 0.4 };

  const posterThumb = (v.posterAssetId ? assets[v.posterAssetId] : null) || v.poster || parsed.thumbUrl || "";
  const isRemoteUrl = Boolean(currentUrl && !currentUrl.startsWith("data:") && !currentUrl.startsWith("blob:"));
  const uploadingNow = isUploading || Boolean(v.uploading);

  const displayTitle = uploadingNow
    ? v.fileName || "Uploading video…"
    : v.fileName ||
      (parsed.kind === "youtube"
        ? "YouTube Video"
        : parsed.kind === "vimeo"
          ? "Vimeo Video"
          : currentUrl
            ? currentUrl.split("/").pop().split("?")[0] || "Hosted Video"
            : "Choose video…");

  const subLabel = uploadingNow
    ? "Uploading…"
    : parsed.kind === "youtube"
      ? "YouTube Embed"
      : parsed.kind === "vimeo"
        ? "Vimeo Embed"
        : v.assetId
          ? "Video loaded"
          : parsed.kind === "native"
            ? "Hosted Media"
            : "Upload video";

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <input
        ref={vidFileRef}
        type="file"
        accept="video/mp4,video/webm,video/ogg,video/quicktime,video/*"
        className="hidden"
        onChange={onPickVideo}
      />
      <input
        ref={posterFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onPickPoster}
      />
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Video</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setIsUrlPromptOpen((prev) => {
                const next = !prev;
                if (next && !urlInput && isRemoteUrl) setUrlInput(currentUrl);
                return next;
              });
            }}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            URL
          </button>
          <button
            type="button"
            onClick={() => vidFileRef.current?.click()}
            className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            Replace
          </button>
        </div>
      </div>

      {isUrlPromptOpen && (
        <div className="mb-2 flex items-center gap-1">
          <input
            type="text"
            placeholder="YouTube, Vimeo, or .mp4/.webm URL"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleUrlSubmit();
              if (e.key === "Escape") setIsUrlPromptOpen(false);
            }}
            className="flex-1 h-7 rounded border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] placeholder-[var(--text-2)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={handleUrlSubmit}
            className="h-7 px-2 rounded bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            Apply
          </button>
        </div>
      )}

      {/* Thumbnail + Info + Fit (matches ImageSection) */}
      <div className="flex items-center justify-between gap-2 mt-1 mb-2.5">
        <div className="flex items-center min-w-0 flex-1">
          <div
            onClick={() => vidFileRef.current?.click()}
            className="relative w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden shrink-0 group/thumb cursor-pointer bg-zinc-900 shadow-2xs"
            title="Click to upload or replace video"
          >
            {uploadingNow ? (
              <div className="relative w-full h-full bg-zinc-800 overflow-hidden flex items-center justify-center">
                <div
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent"
                  style={{ animation: "anchor-vid-shimmer 1.2s ease-in-out infinite" }}
                />
                <style>{`@keyframes anchor-vid-shimmer { 100% { transform: translateX(200%); } }`}</style>
              </div>
            ) : posterThumb ? (
              <div
                className="w-full h-full bg-cover bg-center"
                style={{ backgroundImage: `url(${posterThumb})` }}
              />
            ) : parsed.kind === "native" && currentUrl ? (
              <video
                src={currentUrl}
                muted
                playsInline
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-zinc-400">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
                  <polygon points="8 5 19 12 8 19 8 5" />
                </svg>
              </div>
            )}
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity">
              <span className="text-[10px] font-medium text-white tracking-wide">Change</span>
            </div>
          </div>

          <div
            className="flex-1 min-w-0 flex flex-col justify-center ml-2.5 cursor-pointer"
            onClick={() => vidFileRef.current?.click()}
            title="Click to upload or replace video"
          >
            <span className="text-xs font-normal text-[var(--text-1)] truncate leading-tight hover:text-[var(--accent)] transition-colors">
              {displayTitle}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[11px] font-normal text-[#4f80ff] leading-tight">
                {subLabel}
              </span>
              {isRemoteUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUrlInput(currentUrl);
                    setIsUrlPromptOpen(true);
                  }}
                  className="text-[10px] text-[var(--text-2)] hover:text-[var(--text-1)] underline decoration-dotted transition-colors cursor-pointer"
                  title="Edit video URL"
                >
                  URL
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {currentUrl && (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              title="Preview video"
              aria-label="Preview video"
              className="h-[var(--row-field-h)] w-[var(--row-field-h)] flex items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer shrink-0"
            >
              <Eye size={13} />
            </button>
          )}
          <select
            value={v.fit || "cover"}
            onChange={(e) => patchVideo({ fit: e.target.value })}
            className="h-[var(--row-field-h)] shrink-0 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-medium text-[var(--text-1)] hover:border-[var(--text-2)] focus:border-[var(--accent)] outline-none cursor-pointer transition-colors"
          >
            <option value="cover">Cover</option>
            <option value="contain">Contain</option>
            <option value="fill">Fill</option>
          </select>
        </div>
      </div>

      {/* Poster & Playback Speed */}
      <div className="grid grid-cols-2 gap-1.5 mb-2.5">
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center text-[10px] text-[var(--text-2)]">
            Poster
            <VideoInfoTip text="Thumbnail image shown before the video loads or plays. Paste an image URL or click Img to upload." />
          </span>
          <div className="flex items-center gap-1">
            <input
              type="text"
              placeholder="Poster URL"
              value={v.poster || ""}
              onChange={(e) => patchVideo({ poster: e.target.value, posterAssetId: undefined })}
              className="h-7 w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => posterFileRef.current?.click()}
              className="h-7 shrink-0 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 text-[10px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
              title="Upload poster image"
            >
              Img
            </button>
          </div>
        </div>
        <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
          <span className="inline-flex items-center">
            Speed
            <VideoInfoTip text="Normal playback speed (0.5x–2x). Ignored when Scroll-Play is turned On." />
          </span>
          <select
            value={v.playbackRate ?? 1}
            onChange={(e) => patchVideo({ playbackRate: Number(e.target.value) || 1 })}
            className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
          >
            <option value={0.5}>0.5x</option>
            <option value={0.75}>0.75x</option>
            <option value={1}>1x (Normal)</option>
            <option value={1.25}>1.25x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2x</option>
          </select>
        </label>
      </div>

      {/* Sleek Playback Pill Toggles */}
      <div className="mb-2.5">
        <div className="mb-1 inline-flex items-center text-[10px] text-[var(--text-2)]">
          Playback
          <VideoInfoTip text="Autoplay starts automatically (browsers require Muted). Inline keeps video inside the page on mobile instead of fullscreen." />
        </div>
        <div className="flex flex-wrap gap-1">
          {[
            ["autoplay", "Autoplay", true],
            ["loop", "Loop", true],
            ["muted", "Muted", true],
            ["controls", "Controls", false],
            ["playsInline", "Inline", true],
          ].map(([key, label, def]) => {
            const active = v[key] !== undefined ? Boolean(v[key]) : def;
            return (
              <button
                key={key}
                type="button"
                onClick={() => patchVideo({ [key]: !active })}
                className={`rounded-[var(--radius-sm)] border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scroll-Playing Video (GSAP ScrollTrigger) */}
      <div className="border-t border-[var(--line)] pt-2.5 mb-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center text-[11px] font-medium text-[var(--text-1)]">
            Scroll-Play Video
            <VideoInfoTip text="Plays the video frame-by-frame as you scroll (like Apple product pages). Works with uploaded or direct .mp4/.webm videos." />
          </span>
          <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => patchVideo({ scrollPlay: false })}
              className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                !v.scrollPlay
                  ? "bg-[var(--surface-hover)] text-[var(--text-1)] shadow-2xs"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              Off
            </button>
            <button
              type="button"
              onClick={() => patchVideo({ scrollPlay: true })}
              className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                v.scrollPlay
                  ? "bg-[var(--accent)] text-white shadow-2xs"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              On
            </button>
          </div>
        </div>
        {v.scrollPlay && (
          <div className="mt-2.5 flex flex-col gap-2">
            {/* Framer / Webflow-style Quick Toggles: Smooth, Pin, Reverse */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                title="Smoothly eases video frames so scrolling feels silky instead of choppy"
                onClick={() => patchVideo({ scrollSmooth: v.scrollSmooth === false })}
                className={`rounded-[var(--radius-sm)] border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                  v.scrollSmooth !== false
                    ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {v.scrollSmooth !== false ? "Smooth ✓" : "Smooth"}
              </button>
              <button
                type="button"
                title="Freezes the video on screen while scrolling through Trigger End distance"
                onClick={() => {
                  const nextPin = !v.scrollPin;
                  const patch = { scrollPin: nextPin };
                  if (nextPin) {
                    if (!v.scrollStart || v.scrollStart === "top bottom") patch.scrollStart = "top top";
                    if (!v.scrollEnd || v.scrollEnd === "bottom top") patch.scrollEnd = "+=1500";
                  }
                  patchVideo(patch);
                }}
                className={`rounded-[var(--radius-sm)] border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                  v.scrollPin
                    ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {v.scrollPin ? "Pin Video ✓" : "Pin Video"}
              </button>
              <button
                type="button"
                title="Plays the video backwards as the user scrolls down"
                onClick={() => patchVideo({ scrollReverse: !v.scrollReverse })}
                className={`rounded-[var(--radius-sm)] border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                  v.scrollReverse
                    ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {v.scrollReverse ? "Reverse ✓" : "Reverse"}
              </button>
            </div>

            {/* Smooth Damping Slider */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] text-[var(--text-2)]">
                <span className="inline-flex items-center">
                  Smoothness
                  <VideoInfoTip text="How long the video takes to glide to your scroll position. 0.8s–1.8s feels silky; 0.2s is instant." />
                </span>
                <span className="tabular-nums text-[var(--text-1)]">{(v.scrollScrub ?? 1.0).toFixed(2)}s</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={3}
                step={0.05}
                value={v.scrollScrub ?? 1.0}
                onChange={(e) => patchVideo({ scrollScrub: Number(e.target.value) })}
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
            </div>

            {/* Trigger Start / End */}
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                <span className="inline-flex items-center">
                  Start Point
                  <VideoInfoTip text="When scrubbing starts ('video viewport'). 'top top' = when video top hits screen top. 'top bottom' = when it enters screen." />
                </span>
                <input
                  type="text"
                  value={v.scrollStart || "top bottom"}
                  onChange={(e) => patchVideo({ scrollStart: e.target.value })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                <span className="inline-flex items-center">
                  Scroll Length
                  <VideoInfoTip text="How far to scroll before video ends. '+=1500' = 1500px of scroll (larger = slower playback). 'bottom top' = until video leaves." />
                </span>
                <input
                  type="text"
                  value={v.scrollEnd || "bottom top"}
                  onChange={(e) => patchVideo({ scrollEnd: e.target.value })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                />
              </label>
            </div>

            {/* Clip Range (% of video) */}
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                <span className="inline-flex items-center">
                  Start Clip (%)
                  <VideoInfoTip text="Percentage of the video to start from (e.g. 10 skips the first 10%)." />
                </span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={v.scrollStartPct ?? 0}
                  onChange={(e) => patchVideo({ scrollStartPct: Math.max(0, Math.min(99, Number(e.target.value) || 0)) })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                <span className="inline-flex items-center">
                  End Clip (%)
                  <VideoInfoTip text="Percentage of the video to finish at (e.g. 85 stops before the outro)." />
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={v.scrollEndPct ?? 100}
                  onChange={(e) => patchVideo({ scrollEndPct: Math.max(1, Math.min(100, Number(e.target.value) || 100)) })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Video Overlay */}
      <div className="border-t border-[var(--line)] pt-2">
        <div className="flex h-7 items-center justify-between text-xs">
          <span className="inline-flex items-center font-medium text-[var(--text-1)]">
            Overlay
            <VideoInfoTip text="Adds a color, gradient, or pattern tint over the video to improve text contrast." />
          </span>
          <button
            type="button"
            onClick={() => patchVideo({ overlay: { ...overlayObj, enabled: !overlayObj.enabled } })}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            {overlayObj.enabled ? "Remove" : "+ Add"}
          </button>
        </div>
        {overlayObj.enabled && (
          <div className="mt-1">
            <FillLayerItem
              layer={overlayPaint}
              tokens={tokens}
              canRemove={false}
              onChange={(nextPaint) => {
                if (nextPaint.kind === "gradient") {
                  patchVideo({ overlay: { ...overlayObj, enabled: true, mode: "gradient", gradient: nextPaint } });
                } else if (nextPaint.kind === "pattern") {
                  patchVideo({ overlay: { ...overlayObj, enabled: true, mode: "pattern", pattern: nextPaint } });
                } else {
                  patchVideo({ overlay: { ...overlayObj, enabled: true, mode: "color", color: nextPaint.color, alpha: nextPaint.alpha ?? 1 } });
                }
              }}
            />
          </div>
        )}
      </div>

      {/* Video Lightbox Preview */}
      {previewOpen && currentUrl && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 backdrop-blur-sm p-6"
          onClick={() => setPreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            aria-label="Close preview"
            className="fixed top-5 right-5 z-[10001] w-10 h-10 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
          <div
            className="relative max-w-[90vw] max-h-[85vh] w-[900px] aspect-video rounded-xl overflow-hidden shadow-2xl border border-white/15 bg-black flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {parsed.kind === "youtube" || parsed.kind === "vimeo" ? (
              <iframe
                src={parsed.embedUrl}
                title={displayTitle}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : (
              <video
                src={parsed.url}
                poster={posterThumb || undefined}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function ImageSection({ node, tokens, assets, addAsset, patchNode, patchStyle }) {
  const imgFileRef = useRef(null);
  const [imgDims, setImgDims] = useState(() => ({
    w: node.image?.width || null,
    h: node.image?.height || null,
  }));
  const [isUrlPromptOpen, setIsUrlPromptOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [maskOpen, setMaskOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");

  const imageFill =
    (Array.isArray(node.style?.fills)
      ? node.style.fills.find((f) => f && f.kind === "image" && f.visible !== false)
      : null) ||
    (Array.isArray(node.style?.fills)
      ? node.style.fills.find((f) => f && f.kind === "image")
      : null) ||
    (node.style?.fill?.kind === "image" ? node.style.fill : null);

  const currentUrl =
    (imageFill?.assetId && resolveInspectorAssetUrl(assets?.[imageFill.assetId])) ||
    imageFill?.url ||
    imageFill?.src ||
    (node.image?.assetId && resolveInspectorAssetUrl(assets?.[node.image.assetId])) ||
    node.image?.url ||
    node.src ||
    undefined;
  const currentFit = imageFill?.fit || node.image?.fit || node.style?.fill?.fit || "cover";
  const isRemoteUrl = typeof currentUrl === "string" && /^https?:\/\//i.test(currentUrl);

  useEffect(() => {
    if (currentUrl) {
      const img = new Image();
      img.onload = () => {
        setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
      };
      img.src = currentUrl;
    }
  }, [currentUrl]);

  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.id === node.id) {
        imgFileRef.current?.click();
      }
    };
    window.addEventListener("inspector:replace-image", handler);
    return () => window.removeEventListener("inspector:replace-image", handler);
  }, [node.id]);

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { fileId, doc } = useEditorStore.getState();
      const asset = await fileToAsset(file, { projectId: fileId || doc?.id });
      addAsset(asset);
      setImgDims({ w: asset.width, h: asset.height });
      const nextImage = {
        assetId: asset.id,
        url: asset.dataUrl || asset.url,
        fit: currentFit,
        width: asset.width,
        height: asset.height,
        fileName: file.name,
      };
      patchNode({
        src: asset.dataUrl || asset.url,
        image: nextImage,
      });
      const fills = Array.isArray(node.style?.fills) ? [...node.style.fills] : [];
      const imgFillIdx = fills.findIndex((f) => f && f.kind === "image");
      const updatedFill = {
        kind: "image",
        assetId: asset.id,
        url: asset.dataUrl || asset.url,
        fit: currentFit,
        fileName: file.name,
        width: asset.width,
        height: asset.height,
        visible: true,
      };
      if (imgFillIdx >= 0) {
        fills[imgFillIdx] = updatedFill;
      } else {
        fills.unshift(updatedFill);
      }
      patchStyle({ fills, fill: fills[0] });
    } catch (err) {
      console.error("Failed to load image asset:", err);
    }
  };

  const handleFitChange = (newFit) => {
    patchNode({
      image: {
        ...(node.image || {}),
        fit: newFit,
      },
    });
    const fills = Array.isArray(node.style?.fills) ? [...node.style.fills] : [];
    const imgFillIdx = fills.findIndex((f) => f && f.kind === "image");
    if (imgFillIdx >= 0) {
      fills[imgFillIdx] = { ...fills[imgFillIdx], fit: newFit };
      patchStyle({ fills, fill: fills[0] });
    }
  };

  const handleUrlSubmit = () => {
    if (!urlInput.trim()) return;
    const cleanUrl = urlInput.trim();
    patchNode({
      src: cleanUrl,
      image: {
        ...(node.image || {}),
        url: cleanUrl,
        assetId: undefined,
        fit: currentFit,
      },
    });
    const fills = Array.isArray(node.style?.fills) ? [...node.style.fills] : [];
    const imgFillIdx = fills.findIndex((f) => f && f.kind === "image");
    const updatedFill = {
      kind: "image",
      url: cleanUrl,
      fit: currentFit,
      fileName: cleanUrl.split("/").pop().split("?")[0] || "image",
      visible: true,
    };
    if (imgFillIdx >= 0) {
      fills[imgFillIdx] = updatedFill;
    } else {
      fills.unshift(updatedFill);
    }
    patchStyle({ fills, fill: fills[0] });
    setUrlInput("");
    setIsUrlPromptOpen(false);
  };

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <input
        ref={imgFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onPickImage}
      />
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Image</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMaskOpen(true)}
            className={`relative rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              node.image?.mask?.enabled && node.image?.mask?.svgMarkup
                ? "text-[var(--accent)] bg-[var(--accent)]/10 hover:bg-[var(--accent)]/15"
                : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
            }`}
            title="Configure SVG mask"
          >
            Mask
          </button>
          <button
            type="button"
            onClick={() => {
              setIsUrlPromptOpen((v) => {
                const next = !v;
                if (next && !urlInput && currentUrl && !currentUrl.startsWith("data:")) {
                  setUrlInput(currentUrl);
                }
                return next;
              });
            }}
            className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            title="Paste image URL"
          >
            URL
          </button>
          <button
            type="button"
            onClick={() => imgFileRef.current?.click()}
            className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            title="Choose file to replace image"
          >
            Replace
          </button>
        </div>
      </div>

      {isUrlPromptOpen && (
        <div className="mb-2 flex items-center gap-1">
          <input
            type="text"
            placeholder="https://example.com/image.png"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleUrlSubmit();
              if (e.key === "Escape") setIsUrlPromptOpen(false);
            }}
            className="flex-1 h-7 rounded border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] placeholder-[var(--text-2)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={handleUrlSubmit}
            className="h-7 px-2 rounded bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            Apply
          </button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mt-1">
        <div className="flex items-center min-w-0 flex-1">
          <div
            onClick={() => imgFileRef.current?.click()}
            className="relative w-10 h-10 rounded-[var(--radius-sm)] border border-[var(--line)] overflow-hidden shrink-0 group/thumb cursor-pointer bg-[var(--surface-hover)] shadow-2xs"
            title="Click to replace image"
          >
            {currentUrl ? (
              <div
                className="w-full h-full bg-cover bg-center"
                style={{ backgroundImage: `url(${currentUrl})` }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[var(--text-2)]">
                <ImageIcon size={16} />
              </div>
            )}
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity">
              <span className="text-[10px] font-medium text-white tracking-wide">Change</span>
            </div>
          </div>

          <div
            className="flex-1 min-w-0 flex flex-col justify-center ml-2.5 cursor-pointer"
            onClick={() => imgFileRef.current?.click()}
            title="Click to replace image"
          >
            <span className="text-xs font-normal text-[var(--text-1)] truncate leading-tight hover:text-[var(--accent)] transition-colors">
              {node.name && node.name !== "Image"
                ? node.name
                : (imageFill?.fileName || (currentUrl ? currentUrl.split("/").pop().split("?")[0] : "Choose image…"))}
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-[11px] font-normal text-[#4f80ff] leading-tight">
                {imgDims.w && imgDims.h
                  ? `${imgDims.w}×${imgDims.h}`
                  : currentUrl
                  ? "Image loaded"
                  : "Upload image"}
              </span>
              {isRemoteUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUrlInput(currentUrl);
                    setIsUrlPromptOpen(true);
                  }}
                  className="text-[10px] text-[var(--text-2)] hover:text-[var(--text-1)] underline decoration-dotted transition-colors cursor-pointer"
                  title="Edit image URL"
                >
                  URL
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preview eye + Fit mode selector */}
        <div className="flex items-center gap-1 shrink-0">
          {currentUrl && (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              title="Preview image"
              aria-label="Preview image"
              className="h-[var(--row-field-h)] w-[var(--row-field-h)] flex items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer shrink-0"
            >
              <Eye size={13} />
            </button>
          )}
          <div className="relative shrink-0">
            <select
              value={currentFit}
              onChange={(e) => handleFitChange(e.target.value)}
              className="h-[var(--row-field-h)] appearance-none rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] pl-2.5 pr-6 text-xs font-medium text-[var(--text-1)] hover:border-[var(--text-2)] focus:border-[var(--accent)] focus:outline-none cursor-pointer transition-colors"
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
              <option value="fill">Fill</option>
            </select>
            <svg
              width="8"
              height="6"
              viewBox="0 0 8 6"
              fill="none"
              stroke="currentColor"
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-2)]"
            >
              <path d="M0.75 1.5L4 4.75L7.25 1.5" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------ Overlay (reuses exact FillLayerItem UI: Color, Gradient, Image, Pattern) */}
      {(() => {
        const ov = node.image?.overlay || null;
        const hasOverlay = Boolean(ov && typeof ov === "object");
        const setOverlay = (nextOv) => {
          const nextImg = { ...(node.image || {}) };
          if (nextOv) nextImg.overlay = nextOv;
          else delete nextImg.overlay;
          patchNode(node.id, { image: nextImg });
        };
        const addDefaultOverlay = () => {
          setOverlay({
            kind: "solid",
            color: "#000000",
            alpha: 0.4,
            visible: true,
            blendMode: "normal",
          });
        };
        const normalizedOv = hasOverlay
          ? {
              kind: ov.kind || "solid",
              color: ov.color || "#000000",
              alpha: ov.alpha != null ? ov.alpha : (ov.opacity != null ? ov.opacity : 0.4),
              visible: ov.visible !== false && ov.enabled !== false,
              ...ov,
            }
          : null;
        return (
          <div className="mt-2 pt-2 border-t border-[var(--line)]">
            <div className="flex h-9 items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-1)]">Overlay</span>
              {!hasOverlay && (
                <button
                  type="button"
                  onClick={addDefaultOverlay}
                  className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
                  title="Add overlay"
                >
                  <Plus size={13} />
                </button>
              )}
            </div>
            {normalizedOv && (
              <div className="flex flex-col gap-2.5 pb-1">
                <FillLayerItem
                  fill={normalizedOv}
                  index={0}
                  totalFills={1}
                  tokens={tokens}
                  assets={assets}
                  addAsset={addAsset}
                  onUpdate={(updated) => setOverlay({ ...updated, enabled: updated.visible !== false })}
                  onRemove={() => setOverlay(null)}
                  onToggleVisible={() => {
                    const nextVis = !(normalizedOv.visible !== false);
                    setOverlay({ ...normalizedOv, visible: nextVis, enabled: nextVis });
                  }}
                />
              </div>
            )}
          </div>
        );
      })()}

      {/* ------------------------------------------------ SVG Mask Modal */}
      {maskOpen && typeof document !== "undefined" && (() => {
        const mask = node.image?.mask || {};
        const hasMask = Boolean(mask.enabled && mask.svgMarkup);
        const maskFit = mask.fit || "contain";
        const posX = Number(mask.posX ?? 50);
        const posY = Number(mask.posY ?? 50);
        const zoom = Number(mask.scale ?? 100);
        const patchMask = (partial) => {
          patchNode(node.id, {
            image: {
              ...(node.image || {}),
              mask: { ...mask, ...partial },
            },
          });
        };
        const clearMask = () => {
          const nextImg = { ...(node.image || {}) };
          delete nextImg.mask;
          patchNode(node.id, { image: nextImg });
        };
        const openMaskSvgPicker = () => {
          window.dispatchEvent(
            new CustomEvent("canvastool:open-add-svg-modal", {
              detail: {
                onSelect: (svgMarkup) => {
                  patchMask({
                    enabled: true,
                    svgMarkup,
                    fit: mask.fit || "contain",
                    posX: mask.posX ?? 50,
                    posY: mask.posY ?? 50,
                    scale: mask.scale ?? 100,
                  });
                },
              },
            }),
          );
        };
        let encodedMaskUrl = null;
        if (hasMask) {
          let svg = mask.svgMarkup.trim();
          if (!/\bxmlns=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
          if (!/\bpreserveAspectRatio=/i.test(svg) && maskFit === "stretch") {
            svg = svg.replace(/<svg\b/i, '<svg preserveAspectRatio="none"');
          }
          encodedMaskUrl = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
        }
        const maskCssSize = maskFit === "cover" ? "cover" : maskFit === "stretch" ? "100% 100%" : "contain";
        const renderModalSlider = (label, value, min, max, unit, onChangeVal) => {
          const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
          return (
            <div className="flex items-center gap-2.5">
              <span className="w-14 shrink-0 text-[11px] font-medium text-[var(--text-2)]">{label}</span>
              <div className="relative flex flex-1 items-center py-2">
                <div className="h-[3px] w-full rounded-full bg-[var(--line)] overflow-hidden">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                </div>
                <div
                  className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full border border-[var(--line)] bg-white shadow-sm"
                  style={{ left: `${pct}%` }}
                />
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={value}
                  onChange={(e) => onChangeVal(Number(e.target.value))}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>
              <div className="flex h-7 w-14 shrink-0 items-center justify-end rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-[11px] font-medium text-[var(--text-1)] tabular-nums">
                {value}
                <span className="text-[10px] text-[var(--text-2)] ml-0.5">{unit}</span>
              </div>
            </div>
          );
        };
        return createPortal(
          <div
            className="fixed inset-0 z-[10050] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMaskOpen(false);
            }}
          >
            <div className="w-full max-w-[360px] rounded-2xl border border-[var(--line)] bg-[var(--surface-content)] shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[var(--text-1)]">SVG Mask</span>
                  <span className="text-[10.5px] text-[var(--text-2)]">Clip this image with any SVG shape</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {hasMask && (
                    <button
                      type="button"
                      onClick={clearMask}
                      className="rounded-[var(--radius-sm)] px-2 py-1 text-[11px] font-medium text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMaskOpen(false)}
                    className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="p-4 flex flex-col gap-3.5">
                {/* Live masked preview */}
                <div
                  className="relative flex h-44 w-full items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] overflow-hidden"
                  style={{
                    backgroundImage:
                      "linear-gradient(45deg, rgba(128,128,128,0.08) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.08) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.08) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.08) 75%)",
                    backgroundSize: "16px 16px",
                    backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                  }}
                >
                  {currentUrl ? (
                    <div
                      className="h-36 w-full max-w-[260px]"
                      style={{
                        backgroundImage: `url("${currentUrl}")`,
                        backgroundSize: zoom > 100 ? `${zoom}% auto` : "cover",
                        backgroundPosition: `${posX}% ${posY}%`,
                        backgroundRepeat: "no-repeat",
                        ...(encodedMaskUrl
                          ? {
                              maskImage: encodedMaskUrl,
                              WebkitMaskImage: encodedMaskUrl,
                              maskSize: maskCssSize,
                              WebkitMaskSize: maskCssSize,
                              maskPosition: "center",
                              WebkitMaskPosition: "center",
                              maskRepeat: "no-repeat",
                              WebkitMaskRepeat: "no-repeat",
                            }
                          : {}),
                      }}
                    />
                  ) : (
                    <span className="text-xs text-[var(--text-2)]">No image loaded</span>
                  )}
                </div>

                {/* Pick / Change SVG */}
                <button
                  type="button"
                  onClick={openMaskSvgPicker}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-panel)] text-xs font-medium text-[var(--text-1)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  {hasMask ? "Change SVG shape" : "Select SVG shape…"}
                </button>

                {hasMask && (
                  <div className="flex flex-col gap-2.5 pt-1 border-t border-[var(--line)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--text-2)]">Mask fit</span>
                      <div className="grid grid-cols-3 gap-0.5 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-panel)] p-0.5">
                        {[
                          { id: "contain", label: "Contain" },
                          { id: "cover", label: "Cover" },
                          { id: "stretch", label: "Stretch" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => patchMask({ fit: opt.id })}
                            className={`rounded-[calc(var(--radius-md)-2px)] px-2.5 py-1 text-[10.5px] font-medium transition-colors cursor-pointer ${
                              maskFit === opt.id
                                ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-2xs"
                                : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {renderModalSlider("Image X", posX, 0, 100, "%", (v) => patchMask({ posX: v }))}
                    {renderModalSlider("Image Y", posY, 0, 100, "%", (v) => patchMask({ posY: v }))}
                    {renderModalSlider("Zoom", zoom, 100, 250, "%", (v) => patchMask({ scale: v }))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--surface-panel)]/50 px-4 py-2.5">
                {hasMask ? (
                  <button
                    type="button"
                    onClick={() => patchMask({ posX: 50, posY: 50, scale: 100, fit: "contain" })}
                    className="text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
                  >
                    Reset crop
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setMaskOpen(false)}
                  className="h-7 rounded-[var(--radius-md)] bg-[var(--accent)] px-3.5 text-[11px] font-medium text-white hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        );
      })()}

      {previewOpen && currentUrl && (
        <InspectorImagePreviewModal
          src={currentUrl}
          alt={node.name || "Image preview"}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}

function FillSection({ node, tokens, patchStyle, patchNode }) {
  const assets = useEditorStore((s) => s.doc.assets ?? {});
  const addAsset = useEditorStore((s) => s.addAsset);

  const isImageNode = node.type === "image";
  const nodeImgUrl = (node.image?.assetId && assets?.[node.image.assetId]) || node.image?.url || node.src || undefined;
  const nodeImgAssetId = node.image?.assetId;
  const nodeImgFit = node.image?.fit || "cover";

  // Normalize fills list: node.style.fills or fallback to single node.style.fill
  const rawFills = Array.isArray(node.style?.fills) && node.style.fills.length > 0
    ? node.style.fills
    : node.style?.fill
      ? [node.style.fill]
      : [];

  let fills = [...rawFills];
  if (isImageNode && (nodeImgUrl || nodeImgAssetId)) {
    // Keep any existing image fill backfilled for data consistency,
    // but do NOT auto-inject or display duplicate image rows in FillSection.
    fills = fills.map((f) => {
      if (f && f.kind === "image" && !f.url && !f.assetId) {
        return {
          ...f,
          url: nodeImgUrl || "",
          assetId: nodeImgAssetId || undefined,
          fileName: f.fileName || (node.name && node.name !== "Image" ? node.name : (nodeImgUrl ? nodeImgUrl.split("/").pop().split("?")[0] : "image")),
        };
      }
      return f;
    });
  }

  const handleAddFill = () => {
    let newFill;
    if (isImageNode) {
      newFill = {
        kind: "solid",
        color: "#F4F4F5",
        alpha: 1,
        visible: true,
      };
    } else {
      newFill = {
        kind: "solid",
        color: fills.length > 0 ? (fills[0].color || "#DDDDDD") : "#F2F2F2",
        alpha: 1,
        visible: true,
        blendMode: "normal",
      };
    }
    const nextFills = [newFill, ...fills];
    patchStyle({
      fills: nextFills,
      fill: nextFills[0],
    });
  };

  const handleUpdateFill = (index, updated) => {
    const nextFills = fills.map((f, i) => (i === index ? updated : f));
    patchStyle({
      fills: nextFills,
      fill: nextFills[0],
    });
    if (isImageNode && updated.kind === "image" && patchNode) {
      const patch = {
        image: {
          ...(node.image || {}),
          assetId: updated.assetId,
          url: updated.url,
          fit: updated.fit || node.image?.fit || "cover",
        },
      };
      if (updated.url) patch.src = updated.url;
      else if (updated.assetId && assets?.[updated.assetId]) patch.src = assets[updated.assetId];
      patchNode(patch);
    }
  };

  const handleRemoveFill = (index) => {
    const nextFills = fills.filter((_, i) => i !== index);
    patchStyle({
      fills: nextFills.length > 0 ? nextFills : undefined,
      fill: nextFills[0] || undefined,
    });
  };

  const handleToggleVisible = (index) => {
    const nextFills = fills.map((f, i) =>
      i === index ? { ...f, visible: f.visible === false ? true : false } : f
    );
    patchStyle({
      fills: nextFills,
      fill: nextFills[0],
    });
  };

  if (!fills.length) {
    return (
      <div
        onClick={handleAddFill}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Fill</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddFill();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add fill"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Fill</span>
        <button
          type="button"
          onClick={handleAddFill}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
          title="Add fill"
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="flex flex-col gap-2.5">
        {fills
          .map((fillItem, idx) => ({ fillItem, idx }))
          .filter(({ fillItem }) => !(isImageNode && fillItem?.kind === "image"))
          .map(({ fillItem, idx }, visIdx) => (
          <div key={idx} className="flex flex-col gap-2.5">
            {visIdx > 0 && <div className="border-t border-[var(--line)] pt-2" />}
            <FillLayerItem
              fill={fillItem}
              index={idx}
              totalFills={fills.length}
              tokens={tokens}
              assets={assets}
              addAsset={addAsset}
              fallbackUrl={isImageNode ? nodeImgUrl : undefined}
              onUpdate={(updated) => handleUpdateFill(idx, updated)}
              onRemove={() => handleRemoveFill(idx)}
              onToggleVisible={() => handleToggleVisible(idx)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stroke colour (outline / border paints: solid or token)
// ---------------------------------------------------------------------------

function StrokePaintRow({ paint, tokens, onChange, unified = true }) {
  const isToken = paint?.kind === "token" || Boolean(paint?.tokenId) || Boolean(paint?.tokenName);
  const token = isToken
    ? (getToken(tokens, paint.tokenId) || (paint?.tokenName ? { name: paint.tokenName, value: paint.color } : null))
    : null;
  const tokenColor = isToken ? (resolveToken(tokens, paint.tokenId) ?? paint?.color ?? "#000000") : null;

  if (isToken && !unified) {
    return (
      <TokenChip
        token={token}
        tokens={tokens}
        onDetach={() =>
          onChange({
            kind: "solid",
            color: tokenColor,
            alpha: 1,
          })
        }
      />
    );
  }
  const solid = isToken
    ? { color: tokenColor, alpha: 1 }
    : (paint?.kind === "solid" ? paint : { color: "#000000", alpha: 1 });

  return (
    <ColorRow
      color={solid.color}
      alpha={solid.alpha ?? 1}
      tokenName={token?.name || paint?.tokenName}
      tokenId={paint?.tokenId}
      onChange={(color, alpha) => onChange({ kind: "solid", color, alpha, tokenName: undefined, tokenId: undefined })}
      tokens={tokens}
      unified={unified}
      onBindToken={(tok) => onChange({ kind: "token", tokenId: tok.id || tok.name, tokenName: tok.name, color: tok.value, alpha: solid.alpha ?? 1 })}
    />
  );
}

function OutlineSection({ node, tokens, patchStyle }) {
  const style = node.style ?? {};
  const outline = style.outline;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [settingsOpen]);

  const handleAddOutline = () => {
    patchStyle({
      outline: {
        width: 1,
        offset: 0,
        style: "solid",
        paint: { kind: "solid", color: "#000000", alpha: 1 },
        hidden: false,
      },
    });
  };

  const handleRemoveOutline = () => {
    patchStyle({ outline: undefined });
  };

  const handleToggleVisibility = () => {
    if (!outline) return;
    patchStyle({
      outline: {
        ...outline,
        hidden: !outline.hidden,
      },
    });
  };

  const currentStyle = outline?.style || "solid";

  if (!outline) {
    return (
      <div
        onClick={handleAddOutline}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Outline</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddOutline();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add outline"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      {/* Header Row: "Outline" and Settings Icon Button [ ⊶ ] */}
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Outline</span>
        <div className="relative" ref={settingsRef}>
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            className={`flex h-5 w-5 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ${
              settingsOpen ? "text-[var(--text-1)] bg-[var(--surface-hover)]" : ""
            }`}
            title="Outline style"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
              <path d="M3 9.5H2V12H3V9.5Z"></path>
              <path d="M10 6.5H9V12H10V6.5Z"></path>
              <path d="M10 0H9V2.5H10V0Z"></path>
              <path d="M3 0H2V5.5H3V0Z"></path>
              <path
                fill="none"
                stroke="currentColor"
                d="M2.4998 9.5001C3.60427 9.5001 4.49961 8.60475 4.49961 7.50029C4.49961 6.39583 3.60427 5.50049 2.4998 5.50049C1.39534 5.50049 0.5 6.39583 0.5 7.50029C0.5 8.60475 1.39534 9.5001 2.4998 9.5001Z"
              ></path>
              <path
                fill="none"
                stroke="currentColor"
                d="M9.49971 6.4999C10.6041 6.4999 11.4994 5.6046 11.4994 4.5002C11.4994 3.39579 10.6041 2.50049 9.49971 2.50049C8.3953 2.50049 7.5 3.39579 7.5 4.5002C7.5 5.6046 8.3953 6.4999 9.49971 6.4999Z"
              ></path>
            </svg>
          </button>

          {/* Popover dropdown matching screenshot: Solid, Dashed, Dotted with auto-flip to top */}
          {settingsOpen && (() => {
            const r = settingsRef.current?.getBoundingClientRect();
            const openUp = typeof window !== "undefined" && r && (window.innerHeight - r.bottom < 150) && (r.top > 150);
            return (
              <div className={`absolute right-0 z-50 w-32 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] shadow-lg p-1 text-xs animate-in fade-in duration-100 select-none ${
                openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
              }`}>
                {[
                  { label: "Solid", value: "solid" },
                  { label: "Dashed", value: "dashed" },
                  { label: "Dotted", value: "dotted" },
                ].map((opt) => {
                  const isSelected = currentStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        patchStyle({
                          outline: {
                            ...outline,
                            style: opt.value,
                          },
                        });
                        setSettingsOpen(false);
                      }}
                      className="w-full text-left px-2 py-1.5 hover:bg-[var(--surface-hover)] rounded-md flex items-center gap-2 text-[var(--text-1)] cursor-pointer text-xs"
                    >
                      <div className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                        {isSelected && <Check className="w-3.5 h-3.5 text-[var(--text-1)]" />}
                      </div>
                      <span className="font-medium">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
          {/* Row 1: Width Pill, Offset Pill, Visibility Toggle, Remove Button */}
          <div className="flex items-center gap-1.5">
            {/* Width Pill [ 𝌆 1 ] */}
            <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <span
                className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
                title="Click and drag horizontally to scrub width"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  startScrubbing(
                    e,
                    outline.width ?? 1,
                    (newVal) =>
                      patchStyle({
                        outline: { ...outline, width: Math.max(0, newVal) },
                      }),
                    { min: 0, step: 1 }
                  );
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                  <line x1="1" y1="2.5" x2="11" y2="2.5" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="1" y1="6" x2="11" y2="6" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="1" y1="9.5" x2="11" y2="9.5" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </span>
              <ScrubbableNumberInput
                value={outline.width ?? 1}
                min={0}
                onCommit={(v) =>
                  patchStyle({
                    outline: { ...outline, width: Math.max(0, v) },
                  })
                }
                inputClassName="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
              />
            </div>

            {/* Offset Pill [ ⊡ 0 ] */}
            <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <span
                className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
                title="Click and drag horizontally to scrub offset"
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  startScrubbing(
                    e,
                    outline.offset ?? 0,
                    (newVal) =>
                      patchStyle({
                        outline: { ...outline, offset: newVal },
                      }),
                    { step: 1 }
                  );
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                  <rect x="0.75" y="0.75" width="10.5" height="10.5" rx="1.5" strokeWidth="1.2" />
                  <rect x="3.5" y="3.5" width="5" height="5" rx="0.75" strokeWidth="1.2" />
                </svg>
              </span>
              <ScrubbableNumberInput
                value={outline.offset ?? 0}
                onCommit={(v) =>
                  patchStyle({
                    outline: { ...outline, offset: v },
                  })
                }
                inputClassName="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
              />
            </div>

            {/* Visibility Toggle Eye Button */}
            <button
              type="button"
              onClick={handleToggleVisibility}
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
              title={outline.hidden ? "Show outline" : "Hide outline"}
            >
              {outline.hidden ? (
                <EyeOff size={14} className="opacity-50" />
              ) : (
                <Eye size={14} />
              )}
            </button>

            {/* Remove Outline Button [ — ] */}
            <button
              type="button"
              onClick={handleRemoveOutline}
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
              title="Remove outline"
            >
              <Minus size={13} />
            </button>
          </div>

          {/* Row 2: Unified Color Pill */}
          <StrokePaintRow
            paint={outline.paint}
            tokens={tokens}
            unified={true}
            onChange={(paint) =>
              patchStyle({ outline: { ...outline, paint } })
            }
          />
        </div>
      </div>
    );
  }

function SideIcon({ side, className = "text-[var(--text-2)]" }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" className={className}>
      <rect x="1" y="1" width="10" height="10" rx="1" strokeWidth="1" opacity={side === "all" ? "1" : "0.35"} />
      {side === "top" && <line x1="1" y1="1.5" x2="11" y2="1.5" strokeWidth="2" strokeLinecap="round" />}
      {side === "bottom" && <line x1="1" y1="10.5" x2="11" y2="10.5" strokeWidth="2" strokeLinecap="round" />}
      {side === "left" && <line x1="1.5" y1="1.5" x2="1.5" y2="11" strokeWidth="2" strokeLinecap="round" />}
      {side === "right" && <line x1="10.5" y1="1.5" x2="10.5" y2="11" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}

function BorderSection({ node, tokens, patchStyle }) {
  const style = node.style ?? {};
  const rawBorders = style.borders ?? (style.border ? [style.border] : []);
  const borders = rawBorders.map((b, i) => ({
    id: b.id || `border_${i}`,
    width: b.width ?? 1,
    side: b.side || "top",
    style: b.style || style.borderStyle || "solid",
    paint: b.paint || { kind: "solid", color: "#000000", alpha: 1 },
    hidden: Boolean(b.hidden),
  }));

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openSideMenuId, setOpenSideMenuId] = useState(null);
  const settingsRef = useRef(null);

  const globalStyle = borders[0]?.style || style.borderStyle || "solid";

  useEffect(() => {
    if (!settingsOpen && !openSideMenuId) return;
    const handleOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setSettingsOpen(false);
      }
      if (!e.target.closest("[data-border-side-menu]")) {
        setOpenSideMenuId(null);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [settingsOpen, openSideMenuId]);

  const patchBorders = (next) => {
    patchStyle({
      borders: next,
      border: next.length > 0 ? next[0] : undefined,
    });
  };

  const handleAddBorder = () => {
    const existingSides = borders.map((b) => b.side);
    const preferredSides = ["top", "bottom", "left", "right", "all"];
    const nextSide = preferredSides.find((s) => !existingSides.includes(s)) || "all";
    const newBorder = {
      id: `border_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      width: 1,
      side: nextSide,
      style: globalStyle,
      paint: { kind: "solid", color: "#000000", alpha: 1 },
      hidden: false,
    };
    patchBorders([...borders, newBorder]);
  };

  const handleRemoveBorder = (index) => {
    const next = borders.filter((_, i) => i !== index);
    patchBorders(next);
  };

  const updateBorder = (index, patch) => {
    const next = borders.map((b, i) => (i === index ? { ...b, ...patch } : b));
    patchBorders(next);
  };

  const SIDES = [
    { label: "All", value: "all" },
    { label: "Top", value: "top" },
    { label: "Bottom", value: "bottom" },
    { label: "Left", value: "left" },
    { label: "Right", value: "right" },
  ];

  if (!borders.length) {
    return (
      <div
        onClick={handleAddBorder}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Border</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddBorder();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add border"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      {/* Header Row: "Border" and Action Buttons [ ⊶ ] [ + ] */}
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Border</span>
        <div className="flex items-center gap-1">
          {/* Settings button with Solid/Dashed/Dotted dropdown matching Image 2 */}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              className={`flex h-5 w-5 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ${
                settingsOpen ? "text-[var(--text-1)] bg-[var(--surface-hover)]" : ""
              }`}
              title="Border style"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                <path d="M3 9.5H2V12H3V9.5Z"></path>
                <path d="M10 6.5H9V12H10V6.5Z"></path>
                <path d="M10 0H9V2.5H10V0Z"></path>
                <path d="M3 0H2V5.5H3V0Z"></path>
                <path
                  fill="none"
                  stroke="currentColor"
                  d="M2.4998 9.5001C3.60427 9.5001 4.49961 8.60475 4.49961 7.50029C4.49961 6.39583 3.60427 5.50049 2.4998 5.50049C1.39534 5.50049 0.5 6.39583 0.5 7.50029C0.5 8.60475 1.39534 9.5001 2.4998 9.5001Z"
                ></path>
                <path
                  fill="none"
                  stroke="currentColor"
                  d="M9.49971 6.4999C10.6041 6.4999 11.4994 5.6046 11.4994 4.5002C11.4994 3.39579 10.6041 2.50049 9.49971 2.50049C8.3953 2.50049 7.5 3.39579 7.5 4.5002C7.5 5.6046 8.3953 6.4999 9.49971 6.4999Z"
                ></path>
              </svg>
            </button>

            {/* Popover dropdown matching Image 2 with auto-flip to top */}
            {settingsOpen && (() => {
              const r = settingsRef.current?.getBoundingClientRect();
              const openUp = typeof window !== "undefined" && r && (window.innerHeight - r.bottom < 150) && (r.top > 150);
              return (
                <div className={`absolute right-0 z-50 w-32 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] shadow-lg p-1 text-xs animate-in fade-in duration-100 select-none ${
                  openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
                }`}>
                  {[
                    { label: "Solid", value: "solid" },
                    { label: "Dashed", value: "dashed" },
                    { label: "Dotted", value: "dotted" },
                  ].map((opt) => {
                    const isSelected = globalStyle === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          patchStyle({ borderStyle: opt.value });
                          if (borders.length > 0) {
                            patchBorders(borders.map((b) => ({ ...b, style: opt.value })));
                          }
                          setSettingsOpen(false);
                        }}
                        className="w-full text-left px-2 py-1.5 hover:bg-[var(--surface-hover)] rounded-md flex items-center gap-2 text-[var(--text-1)] cursor-pointer text-xs"
                      >
                        <div className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                          {isSelected && <Check className="w-3.5 h-3.5 text-[var(--text-1)]" />}
                        </div>
                        <span className="font-medium">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Plus Add Border Button */}
          <button
            type="button"
            className="flex h-5 w-5 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
            onClick={handleAddBorder}
            title="Add border"
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {borders.map((b, index) => {
            const sideInfo = SIDES.find((s) => s.value === b.side) || SIDES[1];
            const isSideOpen = openSideMenuId === b.id;

            return (
              <div key={b.id} className="flex flex-col gap-1.5">
                {/* Row 1: Width Pill, Side Dropdown Pill, Visibility, Remove */}
                <div className="flex items-center gap-1.5">
                  {/* Width Pill [ 𝌆 1 ] */}
                  <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
                    <span
                      className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
                      title="Click and drag horizontally to scrub width"
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        startScrubbing(
                          e,
                          b.width ?? 1,
                          (newVal) => updateBorder(index, { width: Math.max(0, newVal) }),
                          { min: 0, step: 1 }
                        );
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                        <line x1="1" y1="2.5" x2="11" y2="2.5" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="1" y1="6" x2="11" y2="6" strokeWidth="1.5" strokeLinecap="round" />
                        <line x1="1" y1="9.5" x2="11" y2="9.5" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </span>
                    <ScrubbableNumberInput
                      value={b.width ?? 1}
                      min={0}
                      onCommit={(v) => updateBorder(index, { width: Math.max(0, v) })}
                      inputClassName="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
                    />
                  </div>

                  {/* Side Dropdown Pill [ 🔲 Top ˅ ] */}
                  <div className="flex-1 relative" data-border-side-menu>
                    <button
                      type="button"
                      onClick={() => setOpenSideMenuId(isSideOpen ? null : b.id)}
                      className="w-full flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] transition-colors text-xs font-medium text-[var(--text-1)] cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <SideIcon side={b.side} />
                        <span className="truncate">{sideInfo.label}</span>
                      </div>
                      <ChevronDown size={11} className="text-[var(--text-2)] shrink-0 ml-1" />
                    </button>

                    {/* Side Dropdown Menu matching Image 3 */}
                    {isSideOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-32 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] shadow-lg p-1 z-50 text-xs animate-in fade-in duration-100 select-none">
                        {SIDES.map((s) => {
                          const isSelected = b.side === s.value;
                          return (
                            <button
                              key={s.value}
                              type="button"
                              onClick={() => {
                                updateBorder(index, { side: s.value });
                                setOpenSideMenuId(null);
                              }}
                              className="w-full text-left px-2 py-1.5 hover:bg-[var(--surface-hover)] rounded-md flex items-center gap-2 text-[var(--text-1)] cursor-pointer text-xs"
                            >
                              <div className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                                {isSelected && <Check className="w-3.5 h-3.5 text-[var(--text-1)]" />}
                              </div>
                              <span className="font-medium">{s.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Visibility Toggle Eye Button */}
                  <button
                    type="button"
                    onClick={() => updateBorder(index, { hidden: !b.hidden })}
                    className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                    title={b.hidden ? "Show border" : "Hide border"}
                  >
                    {b.hidden ? (
                      <EyeOff size={14} className="opacity-50" />
                    ) : (
                      <Eye size={14} />
                    )}
                  </button>

                  {/* Remove Border Button [ — ] */}
                  <button
                    type="button"
                    onClick={() => handleRemoveBorder(index)}
                    className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                    title="Remove border"
                  >
                    <Minus size={13} />
                  </button>
                </div>

                {/* Row 2: Unified Color Pill */}
                <StrokePaintRow
                  paint={b.paint}
                  tokens={tokens}
                  unified={true}
                  onChange={(paint) => updateBorder(index, { paint })}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

function ShadowList({
  title,
  shadows,
  shadowType = "box",
  onShadowTypeChange,
  tokens = [],
  onChange,
}) {
  const list = shadows ?? [];
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef(null);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setIsSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isSettingsOpen]);

  const patch = (i, p) =>
    onChange(list.map((s, j) => (j === i ? { ...s, ...p } : s)));

  const renderSettingsMenu = () => (
    <div
      className="absolute right-0 top-full mt-1.5 w-36 rounded-lg bg-[var(--surface-content)] border border-[var(--line)] shadow-xl p-1 z-50 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-100"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => {
          onShadowTypeChange?.("box");
          setIsSettingsOpen(false);
        }}
        className={`flex items-center gap-2 w-full px-2 py-1.5 text-xs text-left rounded-md transition-colors cursor-pointer ${
          shadowType !== "drop"
            ? "bg-[var(--surface-hover)] font-medium text-[var(--text-1)]"
            : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
        }`}
      >
        <div className="w-3.5 flex items-center justify-center shrink-0">
          {shadowType !== "drop" && <Check size={12} className="stroke-[2.5]" />}
        </div>
        <span>Box shadow</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onShadowTypeChange?.("drop");
          setIsSettingsOpen(false);
        }}
        className={`flex items-center gap-2 w-full px-2 py-1.5 text-xs text-left rounded-md transition-colors cursor-pointer ${
          shadowType === "drop"
            ? "bg-[var(--surface-hover)] font-medium text-[var(--text-1)]"
            : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
        }`}
      >
        <div className="w-3.5 flex items-center justify-center shrink-0">
          {shadowType === "drop" && <Check size={12} className="stroke-[2.5]" />}
        </div>
        <span>Drop shadow</span>
      </button>
    </div>
  );

  if (list.length === 0) {
    return (
      <div
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] select-none"
      >
        <span
          onClick={() => onChange([...list, defaultShadow()])}
          className="font-normal hover:text-black dark:hover:text-white cursor-pointer group-hover:text-black dark:group-hover:text-white"
        >
          {title}
        </span>
        <div className="flex items-center gap-1">
          {title === "Shadow" && onShadowTypeChange && (
            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSettingsOpen((v) => !v);
                }}
                className={`flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ${
                  isSettingsOpen ? "bg-[var(--surface-active)] text-[var(--text-1)]" : ""
                }`}
                title="Shadow settings"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                  <path d="M3 9.5H2V12H3V9.5Z" />
                  <path d="M10 6.5H9V12H10V6.5Z" />
                  <path d="M10 0H9V2.5H10V0Z" />
                  <path d="M3 0H2V5.5H3V0Z" />
                  <path fill="none" stroke="currentColor" d="M2.5 9.5C3.6 9.5 4.5 8.6 4.5 7.5C4.5 6.4 3.6 5.5 2.5 5.5C1.4 5.5 0.5 6.4 0.5 7.5C0.5 8.6 1.4 9.5 2.5 9.5Z" />
                  <path fill="none" stroke="currentColor" d="M9.5 6.5C10.6 6.5 11.5 5.6 11.5 4.5C11.5 3.4 10.6 2.5 9.5 2.5C8.4 2.5 7.5 3.4 7.5 4.5C7.5 5.6 8.4 6.5 9.5 6.5Z" />
                </svg>
              </button>
              {isSettingsOpen && renderSettingsMenu()}
            </div>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange([...list, defaultShadow()]);
            }}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            title={`Add ${title.toLowerCase()}`}
          >
            <Plus size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">{title}</span>
        <div className="flex items-center gap-1">
          {title === "Shadow" && onShadowTypeChange && (
            <div className="relative" ref={settingsRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSettingsOpen((v) => !v);
                }}
                className={`flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ${
                  isSettingsOpen ? "bg-[var(--surface-active)] text-[var(--text-1)]" : ""
                }`}
                title="Shadow settings"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                  <path d="M3 9.5H2V12H3V9.5Z" />
                  <path d="M10 6.5H9V12H10V6.5Z" />
                  <path d="M10 0H9V2.5H10V0Z" />
                  <path d="M3 0H2V5.5H3V0Z" />
                  <path fill="none" stroke="currentColor" d="M2.5 9.5C3.6 9.5 4.5 8.6 4.5 7.5C4.5 6.4 3.6 5.5 2.5 5.5C1.4 5.5 0.5 6.4 0.5 7.5C0.5 8.6 1.4 9.5 2.5 9.5Z" />
                  <path fill="none" stroke="currentColor" d="M9.5 6.5C10.6 6.5 11.5 5.6 11.5 4.5C11.5 3.4 10.6 2.5 9.5 2.5C8.4 2.5 7.5 3.4 7.5 4.5C7.5 5.6 8.4 6.5 9.5 6.5Z" />
                </svg>
              </button>
              {isSettingsOpen && renderSettingsMenu()}
            </div>
          )}
          <button
            type="button"
            onClick={() => onChange([...list, defaultShadow()])}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
            title={`Add ${title.toLowerCase()}`}
          >
            <Plus size={13} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {list.map((s, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            {/* Row 1: Segmented Input [ X | Y | Blur | (optional Spread) ] + Eye + Remove */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex h-[var(--row-field-h)] items-center bg-[var(--surface-content)] border border-[var(--line)] rounded-[var(--radius-md)] divide-x divide-[var(--line)] shadow-2xs">
                {/* Segment X */}
                <ScrubbableNumberInput
                  label="X"
                  value={s.x ?? 0}
                  onCommit={(v) => patch(i, { x: v })}
                  className="flex-1 px-1.5 justify-between"
                  labelClassName="text-[var(--text-2)] font-mono text-[10px] mr-1"
                  inputClassName="w-full text-right text-xs text-[var(--text-1)] font-medium"
                />
                {/* Segment Y */}
                <ScrubbableNumberInput
                  label="Y"
                  value={s.y ?? 2}
                  onCommit={(v) => patch(i, { y: v })}
                  className="flex-1 px-1.5 justify-between"
                  labelClassName="text-[var(--text-2)] font-mono text-[10px] mr-1"
                  inputClassName="w-full text-right text-xs text-[var(--text-1)] font-medium"
                />
                {/* Segment Blur (░ dot matrix) */}
                <ScrubbableNumberInput
                  label={
                    <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor" className="text-[var(--text-2)]">
                      <circle cx="4" cy="4" r="1.5" />
                      <circle cx="8" cy="4" r="1.5" />
                      <circle cx="12" cy="4" r="1.5" />
                      <circle cx="4" cy="8" r="1.5" />
                      <circle cx="8" cy="8" r="1.5" />
                      <circle cx="12" cy="8" r="1.5" />
                      <circle cx="4" cy="12" r="1.5" />
                      <circle cx="8" cy="12" r="1.5" />
                      <circle cx="12" cy="12" r="1.5" />
                    </svg>
                  }
                  value={s.blur ?? 3}
                  min={0}
                  onCommit={(v) => patch(i, { blur: Math.max(0, v) })}
                  className="flex-1 px-1.5 justify-between"
                  labelClassName="mr-1 flex items-center"
                  inputClassName="w-full text-right text-xs text-[var(--text-1)] font-medium"
                />
                {/* Segment Spread (⧈ concentric squares) - only for Box shadow */}
                {shadowType !== "drop" && (
                  <ScrubbableNumberInput
                    label={
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--text-2)]">
                        <rect x="2" y="2" width="12" height="12" rx="1.5" />
                        <rect x="5.5" y="5.5" width="5" height="5" rx="0.5" />
                      </svg>
                    }
                    value={s.spread ?? 0}
                    onCommit={(v) => patch(i, { spread: v })}
                    className="flex-1 px-1.5 justify-between"
                    labelClassName="mr-1 flex items-center"
                    inputClassName="w-full text-right text-xs text-[var(--text-1)] font-medium"
                  />
                )}
              </div>

              {/* Eye Button */}
              <button
                type="button"
                onClick={() => patch(i, { hidden: !s.hidden })}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title={s.hidden ? "Show shadow" : "Hide shadow"}
              >
                {s.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>

              {/* Remove Button */}
              <button
                type="button"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Remove shadow"
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                <Minus size={13} />
              </button>
            </div>

            {/* Row 2: Unified Color Pill */}
            <ColorRow
              color={s.color ?? "#000000"}
              alpha={s.alpha ?? 0.2}
              unified={true}
              tokenName={s.tokenName || (s.tokenId ? tokens.find((t) => t.id === s.tokenId)?.name : null)}
              tokenId={s.tokenId}
              onChange={(color, alpha) => patch(i, { color, alpha, tokenName: undefined, tokenId: undefined })}
              tokens={tokens}
              onBindToken={(tok) => patch(i, { color: tok.value, tokenId: tok.id, tokenName: tok.name })}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

function FiltersSection({ node, patchStyle }) {
  const style = node.style ?? {};
  const currentFilters = style.filters;
  const isEnabled = Boolean(
    currentFilters &&
    Object.keys(currentFilters).some((k) => currentFilters[k] !== defaultFilters()[k])
  );

  const [activeKey, setActiveKey] = useState("blur");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [filterHidden, setFilterHidden] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setFilterMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, [filterMenuOpen]);

  const handleAddFilter = () => {
    const base = { ...defaultFilters(), ...(currentFilters || {}) };
    base.blur = base.blur || 4;
    patchStyle({ filters: base });
    setActiveKey("blur");
    setFilterHidden(false);
  };

  const handleRemoveFilter = () => {
    patchStyle({ filters: undefined });
  };

  if (!isEnabled && !style.filters) {
    return (
      <div
        onClick={handleAddFilter}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Filters</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddFilter();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add filter"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  const selectedDef = FILTER_DEFS.find((d) => d.key === activeKey) || FILTER_DEFS[0];
  const currentVal = currentFilters?.[activeKey] ?? selectedDef.def ?? 4;

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Filters</span>
        <button
          type="button"
          onClick={handleAddFilter}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
          title="Add filter"
        >
          <Plus size={13} />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Type dropdown [ ░ Blur ∨ ] */}
        <div className="relative flex-1" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setFilterMenuOpen((v) => !v)}
            className="w-full flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] transition-colors text-xs text-[var(--text-1)] cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" className="text-[var(--text-2)] shrink-0">
                <circle cx="4" cy="4" r="1.5" />
                <circle cx="8" cy="4" r="1.5" />
                <circle cx="12" cy="4" r="1.5" />
                <circle cx="4" cy="8" r="1.5" />
                <circle cx="8" cy="8" r="1.5" />
                <circle cx="12" cy="8" r="1.5" />
                <circle cx="4" cy="12" r="1.5" />
                <circle cx="8" cy="12" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
              </svg>
              <span className="font-medium truncate">{selectedDef.label}</span>
            </div>
            <ChevronDown size={12} className="text-[var(--text-2)] shrink-0 ml-1" />
          </button>

          {filterMenuOpen && (() => {
            const r = dropdownRef.current?.getBoundingClientRect();
            const openUp = typeof window !== "undefined" && r && (window.innerHeight - r.bottom < 180) && (r.top > 180);
            return (
              <div className={`absolute left-0 z-50 w-36 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] shadow-xl p-1 text-xs animate-in fade-in duration-100 select-none ${
                openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
              }`}>
                {FILTER_DEFS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    setActiveKey(d.key);
                    setFilterMenuOpen(false);
                    const base = { ...defaultFilters(), ...(currentFilters || {}) };
                    if (base[d.key] === d.def) {
                      base[d.key] = d.key === "blur" ? 4 : d.def;
                    }
                    patchStyle({ filters: base });
                  }}
                  className={`w-full text-left px-2 py-1.5 hover:bg-[var(--surface-hover)] rounded-md flex items-center justify-between text-[var(--text-1)] cursor-pointer text-xs ${
                    activeKey === d.key ? "font-semibold bg-[var(--surface-hover)]" : ""
                  }`}
                >
                  <span>{d.label}</span>
                  {activeKey === d.key && <Check size={12} className="text-[var(--text-1)]" />}
                </button>
              ))}
            </div>
          );
        })()}
        </div>

        {/* Amount input [ ⏱ 4 ] */}
        <div className="w-24 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] transition-colors shadow-2xs">
          <span className="text-[var(--text-2)] mr-1 flex items-center shrink-0">
            <Gauge size={12} />
          </span>
          <ScrubbableNumberInput
            value={currentVal}
            min={selectedDef.min}
            max={selectedDef.max}
            onCommit={(val) => {
              const base = { ...defaultFilters(), ...(currentFilters || {}) };
              base[activeKey] = val;
              patchStyle({ filters: base });
            }}
            inputClassName="w-full text-right text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
          />
        </div>

        {/* Eye Button */}
        <button
          type="button"
          onClick={() => {
            const nextHidden = !filterHidden;
            setFilterHidden(nextHidden);
            if (nextHidden) {
              patchStyle({ filters: undefined });
            } else {
              const base = { ...defaultFilters() };
              base[activeKey] = currentVal || 4;
              patchStyle({ filters: base });
            }
          }}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          title="Toggle filter visibility"
        >
          {filterHidden ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>

        {/* Minus Button */}
        <button
          type="button"
          onClick={handleRemoveFilter}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-2)] hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
          title="Remove filter"
        >
          <Minus size={13} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Radius
// ---------------------------------------------------------------------------

const CORNERS = [
  ["tl", "TL"],
  ["tr", "TR"],
  ["br", "BR"],
  ["bl", "BL"],
];

function FourCornersIcon({ className = "w-3.5 h-3.5" }) {
  return (
    <svg className={className} viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M1.5 4.5V2.5A1 1 0 0 1 2.5 1.5H4.5" />
      <path d="M9.5 1.5H11.5A1 1 0 0 1 12.5 2.5V4.5" />
      <path d="M12.5 9.5V11.5A1 1 0 0 1 11.5 12.5H9.5" />
      <path d="M4.5 12.5H2.5A1 1 0 0 1 1.5 11.5V9.5" />
    </svg>
  );
}

function CornerIcon({ corner = "tl", className = "w-3.5 h-3.5 shrink-0" }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="none">
      <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="1" opacity="0.3" />
      {corner === "tl" && (
        <path d="M1.5 5.5V3A1.5 1.5 0 0 1 3 1.5H5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {corner === "tr" && (
        <path d="M6.5 1.5H9A1.5 1.5 0 0 1 10.5 3V5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {corner === "bl" && (
        <path d="M1.5 6.5V9A1.5 1.5 0 0 0 3 10.5H5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
      {corner === "br" && (
        <path d="M6.5 10.5H9A1.5 1.5 0 0 0 10.5 9V6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

function RadiusSection({ node, tokens, patchStyle }) {
  const radius = node.style?.radius;
  const isObject = radius != null && typeof radius === "object" && !isTokenRef(radius);
  const [perCorner, setPerCorner] = useState(isObject);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingVal, setEditingVal] = useState(false);

  const single = isTokenRef(radius)
    ? (resolveNumeric(radius, tokens) ?? 0)
    : typeof radius === "number"
    ? radius
    : typeof radius?.tl === "number"
    ? radius.tl
    : 0;

  const [tempVal, setTempVal] = useState(String(single));

  const corners =
    radius != null && typeof radius === "object" && !isTokenRef(radius)
      ? radius
      : { tl: single, tr: single, br: single, bl: single };

  const menuPillRef = useRef(null);

  useEffect(() => {
    if (!editingVal) {
      setTempVal(String(single));
    }
  }, [single, editingVal]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuPillRef.current && !menuPillRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, []);

  const setRadius = (r) => patchStyle({ radius: r });

  // Theme radius tokens
  const themeRadiusTokens = (tokens || [])
    .filter((t) => t.type === "radius")
    .map((t, idx) => {
      const n = typeof t.value === "number" ? t.value : parseFloat(String(t.value ?? ""));
      const cleanName = (t.name || "").replace(/^radius[-\/\s]?/i, "") || t.name || `radius-${idx + 1}`;
      return {
        name: cleanName,
        value: Number.isFinite(n) ? n : 0,
        tokenId: t.id || `${cleanName}-${idx}`,
      };
    });

  const radiusOptions =
    themeRadiusTokens.length > 0
      ? themeRadiusTokens
      : [
          { name: "sm", value: 4 },
          { name: "md", value: 6 },
          { name: "lg", value: 8 },
          { name: "xl", value: 12 },
          { name: "2xl", value: 16 },
          { name: "3xl", value: 24 },
          { name: "full", value: 9999 },
        ];

  return (
    <Section
      title="Radius"
      action={
        <button
          type="button"
          onClick={() => {
            if (!perCorner) {
              setRadius({ ...corners });
            } else {
              setRadius(corners.tl);
            }
            setPerCorner((p) => !p);
          }}
          title="Toggle per-corner radius"
          className={`p-1 rounded transition-colors cursor-pointer ${
            perCorner
              ? "text-[var(--accent)] bg-[var(--surface-hover)]"
              : "text-[var(--text-3)] hover:text-[var(--text-1)]"
          }`}
        >
          <FourCornersIcon className="w-3.5 h-3.5" />
        </button>
      }
    >
      {!perCorner ? (
        /* Uniform Radius: Slider + Value Pill with Dropdown (Images 1 & 3) */
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center">
            <input
              type="range"
              min={0}
              max={100}
              value={Math.min(100, Math.max(0, single))}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="w-full min-w-0 h-2.5 bg-neutral-200 dark:bg-neutral-700 rounded-full appearance-none cursor-pointer accent-white dark:accent-neutral-200 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-300 dark:[&::-webkit-slider-thumb]:border-neutral-600 cursor-pointer"
            />
          </div>

          <div
            ref={menuPillRef}
            className={`relative flex w-[62px] shrink-0 items-center justify-between h-[30px] px-2 rounded-lg border bg-[var(--surface-content)] text-xs text-[var(--text-1)] transition-all cursor-pointer ${
              menuOpen
                ? "border-blue-500 ring-2 ring-blue-500/20"
                : "border-[var(--line)] hover:border-[var(--line-strong)]"
            }`}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <input
              type="text"
              value={editingVal ? tempVal : String(single)}
              onFocus={(e) => {
                setEditingVal(true);
                setTempVal(String(single));
                e.target.select();
              }}
              onChange={(e) => setTempVal(e.target.value.replace(/[^0-9]/g, ""))}
              onBlur={() => {
                setEditingVal(false);
                const parsed = parseInt(tempVal, 10);
                if (!isNaN(parsed)) setRadius(Math.max(0, parsed));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
                else if (e.key === "Escape") setEditingVal(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full min-w-0 bg-transparent text-left font-medium outline-none text-xs text-[var(--text-1)] select-all"
            />
            <ChevronDown size={12} className="shrink-0 text-[var(--text-3)] ml-1" />

            {/* Dropdown Menu (Image 3) with auto-flip to top */}
            {menuOpen && (() => {
              const r = menuPillRef.current?.getBoundingClientRect();
              const openUp = typeof window !== "undefined" && r && (window.innerHeight - r.bottom < 200) && (r.top > 200);
              return (
                <div
                  className={`absolute right-0 z-50 w-48 max-h-60 overflow-y-auto no-scrollbar rounded-xl border border-[var(--line)] bg-[var(--surface-content)] py-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100 font-sans ${
                    openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
                  }`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setRadius(9999);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <span className="font-normal">Full</span>
                    <span className="text-[var(--text-2)] tabular-nums shrink-0">9999</span>
                  </button>
                  <div className="my-1 border-t border-[var(--line)]" />
                  {radiusOptions.map((item, idx) => (
                    <button
                      key={item.tokenId || `${item.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setRadius(item.value);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-xs text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <span className="font-normal truncate">{item.name}</span>
                      <span className="text-[var(--text-2)] tabular-nums shrink-0">{item.value}</span>
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      ) : (
        /* Per-Corner: 4 Segmented Cells (Image 2) */
        <div className="flex items-center w-full h-[32px] rounded-lg border border-[var(--line)] bg-[var(--surface-content)] divide-x divide-[var(--line)] overflow-hidden text-xs text-[var(--text-1)]">
          {[
            { key: "tl", label: "Top Left" },
            { key: "tr", label: "Top Right" },
            { key: "bl", label: "Bottom Left" },
            { key: "br", label: "Bottom Right" },
          ].map(({ key, label }) => (
            <div
              key={key}
              className="flex-1 flex items-center gap-1 px-2 h-full min-w-0"
              title={label}
            >
              <CornerIcon corner={key} className="w-3.5 h-3.5 shrink-0 text-[var(--text-3)]" />
              <input
                type="text"
                defaultValue={corners[key] ?? 0}
                key={`${key}-${corners[key]}`}
                onBlur={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) {
                    setRadius({ ...corners, [key]: Math.max(0, val) });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.target.blur();
                }}
                className="w-full bg-transparent text-left outline-none text-xs font-medium min-w-0 text-[var(--text-1)]"
              />
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Opacity Mesh Icon & Blending Section
// ---------------------------------------------------------------------------

function OpacityMeshIcon({ className = "w-3.5 h-3.5 shrink-0 text-[var(--text-2)]" }) {
  return (
    <svg className={className} viewBox="0 0 14 14" fill="currentColor">
      <rect x="1" y="1" width="2" height="2" rx="0.3" />
      <rect x="5" y="1" width="2" height="2" rx="0.3" />
      <rect x="9" y="1" width="2" height="2" rx="0.3" />
      <rect x="3" y="3.5" width="2" height="2" rx="0.3" />
      <rect x="7" y="3.5" width="2" height="2" rx="0.3" />
      <rect x="11" y="3.5" width="2" height="2" rx="0.3" />
      <rect x="1" y="6" width="2" height="2" rx="0.3" />
      <rect x="5" y="6" width="2" height="2" rx="0.3" />
      <rect x="9" y="6" width="2" height="2" rx="0.3" />
      <rect x="3" y="8.5" width="2" height="2" rx="0.3" />
      <rect x="7" y="8.5" width="2" height="2" rx="0.3" />
      <rect x="11" y="8.5" width="2" height="2" rx="0.3" />
      <rect x="1" y="11" width="2" height="2" rx="0.3" />
      <rect x="5" y="11" width="2" height="2" rx="0.3" />
      <rect x="9" y="11" width="2" height="2" rx="0.3" />
    </svg>
  );
}

function BlendingSection({ node, tokens, patchStyle }) {
  const patchNode = useEditorStore((s) => s.patchNode);
  const selection = useEditorStore((s) => s.selection);
  const setSelection = useEditorStore((s) => s.setSelection);

  const style = node.style ?? {};
  const currentOpacity = typeof style.opacity === "number" ? style.opacity : 1;
  const currentOpacityPct = Math.round(currentOpacity * 100);
  const currentMode = style.blendMode || "normal";
  const currentModeLabel =
    currentMode.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  const isHidden = !!(node.hidden || node.visible === false || node.style?.opacity === 0);

  const [opacityOpen, setOpacityOpen] = useState(false);
  const [blendOpen, setBlendOpen] = useState(false);
  const [opacityEditing, setOpacityEditing] = useState(false);
  const [tempOpacity, setTempOpacity] = useState(String(currentOpacityPct));
  const lastNonZeroOpacityRef = useRef(currentOpacity > 0 ? currentOpacity : 1);

  useEffect(() => {
    if (!opacityEditing) {
      setTempOpacity(String(currentOpacityPct));
    }
    if (currentOpacity > 0) {
      lastNonZeroOpacityRef.current = currentOpacity;
    }
  }, [currentOpacity, currentOpacityPct, opacityEditing]);

  const opacityPillRef = useRef(null);
  const blendPillRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (opacityPillRef.current && !opacityPillRef.current.contains(e.target)) {
        setOpacityOpen(false);
      }
      if (blendPillRef.current && !blendPillRef.current.contains(e.target)) {
        setBlendOpen(false);
      }
    };
    window.addEventListener("mousedown", handleOutside);
    return () => window.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleToggleEye = (e) => {
    e.stopPropagation();
    if (!isHidden) {
      lastNonZeroOpacityRef.current = currentOpacity > 0 ? currentOpacity : 1;
      patchNode(node.id, {
        hidden: true,
        visible: false,
        style: { ...(node.style ?? {}), opacity: 0, display: "none" },
      });
      const nextSelection = selection.filter((id) => id !== node.id);
      if (nextSelection.length !== selection.length) {
        setSelection(nextSelection);
      }
    } else {
      patchNode(node.id, {
        hidden: false,
        visible: true,
        style: { ...(node.style ?? {}), opacity: lastNonZeroOpacityRef.current || 1, display: undefined },
      });
    }
  };

  const docOpacityTokens = (tokens || [])
    .filter((t) => t.type === "opacity")
    .map((t, idx) => {
      const rawStr = String(t.value ?? "").trim();
      const num = parseFloat(rawStr);
      let pct = 100;
      if (Number.isFinite(num)) {
        pct = rawStr.endsWith("%") ? Math.round(num) : Math.round(num <= 1 ? num * 100 : num);
      }
      const cleanName = (t.name || "").replace(/^opacity[-\/\s]?/i, "") || t.name || `Opacity ${idx + 1}`;
      return {
        name: cleanName,
        value: Math.max(0, Math.min(100, pct)),
        id: t.id || `${cleanName}-${idx}`,
      };
    });

  const opacityTokens =
    docOpacityTokens.length > 0
      ? docOpacityTokens
      : [
          { name: "subtle", value: 20 },
          { name: "muted", value: 50 },
          { name: "solid", value: 100 },
        ];

  return (
    <Section
      title="Blending"
      action={
        <button
          type="button"
          onClick={handleToggleEye}
          title={!isHidden ? "Hide layer (display: none)" : "Show layer"}
          className="text-[var(--text-2)] hover:text-[var(--text-1)] p-0.5 rounded transition-colors cursor-pointer"
        >
          {!isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
      }
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {/* Left Pill: Opacity */}
          <div
            ref={opacityPillRef}
            className={`relative flex-1 flex items-center justify-between h-[30px] px-2.5 rounded-lg border bg-[var(--surface-content)] text-xs text-[var(--text-1)] transition-all ${
              opacityOpen
                ? "border-blue-500 ring-2 ring-blue-500/20"
                : "border-[var(--line)] hover:border-[var(--line-strong)]"
            }`}
          >
            <div
              className="flex items-center gap-1.5 min-w-0 flex-1 cursor-text"
              onClick={() => {
                setOpacityOpen(true);
                setBlendOpen(false);
              }}
            >
              <OpacityMeshIcon className="w-3.5 h-3.5 shrink-0 text-[var(--text-2)]" />
              <input
                type="text"
                value={opacityEditing ? tempOpacity : `${currentOpacityPct}%`}
                onFocus={(e) => {
                  setOpacityEditing(true);
                  setTempOpacity(String(currentOpacityPct));
                  e.target.select();
                }}
                onChange={(e) => {
                  setTempOpacity(e.target.value.replace(/[^0-9]/g, ""));
                }}
                onBlur={() => {
                  setOpacityEditing(false);
                  const parsed = parseInt(tempOpacity, 10);
                  if (!isNaN(parsed)) {
                    patchStyle({
                      opacity: Math.max(0, Math.min(100, parsed)) / 100,
                    });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.target.blur();
                  } else if (e.key === "Escape") {
                    setOpacityEditing(false);
                  }
                }}
                className="w-full min-w-0 bg-transparent text-left font-medium outline-none text-xs text-[var(--text-1)] select-all"
              />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpacityOpen((prev) => !prev);
                setBlendOpen(false);
              }}
              className="ml-1 p-0.5 text-[var(--text-3)] hover:text-[var(--text-1)] cursor-pointer"
            >
              <ChevronDown size={12} />
            </button>

            {/* Opacity Presets Dropdown */}
            {opacityOpen && (
              <div className="absolute left-0 top-full z-50 mt-1.5 w-44 max-h-56 overflow-y-auto no-scrollbar rounded-xl border border-[var(--line)] bg-[var(--surface-content)] p-1.5 shadow-xl animate-in fade-in zoom-in-95 duration-100 font-sans">
                {opacityTokens.map((t, idx) => (
                  <button
                    key={t.id || `${t.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      patchStyle({ opacity: t.value / 100 });
                      setOpacityOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <span className="font-normal truncate">{t.name}</span>
                    <span className="text-[var(--text-2)] tabular-nums shrink-0">{t.value}%</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Pill: Blend Mode */}
          <div
            ref={blendPillRef}
            data-blend-trigger="true"
            className={`relative flex-1 flex items-center justify-between h-[30px] px-2.5 rounded-lg border bg-[var(--surface-content)] text-xs text-[var(--text-1)] transition-all cursor-pointer ${
              blendOpen
                ? "border-blue-500 ring-2 ring-blue-500/20"
                : "border-[var(--line)] hover:border-[var(--line-strong)]"
            }`}
            onClick={() => {
              setBlendOpen((prev) => !prev);
              setOpacityOpen(false);
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <Droplet
                size={13}
                className="shrink-0 text-[var(--text-2)]"
                strokeWidth={1.75}
              />
              <span className="truncate font-medium text-xs">
                {currentModeLabel}
              </span>
            </div>
            <span className="ml-1 text-[var(--text-3)]">
              <ChevronDown size={12} />
            </span>

            {/* Blend Mode Dropdown Menu */}
            {blendOpen && (
              <BlendModeMenu
                currentMode={currentMode}
                onSelect={(mode) => patchStyle({ blendMode: mode })}
                onClose={() => setBlendOpen(false)}
              />
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Export + Copy-as (M3)
// ---------------------------------------------------------------------------

const proxiedDataUrlCache = new Map();

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchAsDataUrl(rawUrl) {
  if (!rawUrl || rawUrl.startsWith("data:") || rawUrl.startsWith("blob:")) return rawUrl;
  if (proxiedDataUrlCache.has(rawUrl)) return proxiedDataUrlCache.get(rawUrl);

  const loadPromise = (async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const isSameOrigin = rawUrl.startsWith("/") || (origin && rawUrl.startsWith(origin));
    const targetUrl = isSameOrigin
      ? rawUrl
      : `/api/proxy-image?url=${encodeURIComponent(rawUrl)}`;
    try {
      const res = await fetch(targetUrl);
      if (!res.ok) return rawUrl;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return rawUrl;
      return await blobToDataUrl(blob);
    } catch {
      return rawUrl;
    }
  })();

  proxiedDataUrlCache.set(rawUrl, loadPromise);
  const resolved = await loadPromise;
  proxiedDataUrlCache.set(rawUrl, resolved);
  return resolved;
}

/**
 * Create an isolated offscreen clone of `el` at natural 1:1 origin (no canvas
 * pan/zoom transform, no negative `left`/`top`/`insetInlineStart` frame offset)
 * with external images & WebGL shader canvases inlined so html-to-image never
 * drops CORS images or clips negative-coordinate artboards.
 */
async function createIsolatedExportClone(el, targetW, targetH, bgColor) {
  const host = document.createElement("div");
  host.style.cssText = [
    "position: fixed",
    "left: 0px",
    "top: 0px",
    `width: ${Math.max(1, targetW)}px`,
    `height: ${Math.max(1, targetH)}px`,
    "overflow: hidden",
    "opacity: 0.001",
    "pointer-events: none",
    "z-index: -1",
    "margin: 0",
    "padding: 0",
  ].join("; ");

  const clone = el.cloneNode(true);

  // Preserve WebGL/2D <canvas> frames (e.g. shader nodes) as <img> bitmaps
  const srcCanvases = Array.from(el.querySelectorAll("canvas"));
  const cloneCanvases = Array.from(clone.querySelectorAll("canvas"));
  srcCanvases.forEach((srcCanvas, idx) => {
    const dstCanvas = cloneCanvases[idx];
    if (!dstCanvas || !dstCanvas.parentNode) return;
    try {
      const dataUrl = srcCanvas.toDataURL("image/png");
      if (dataUrl && dataUrl !== "data:,") {
        const snapshotImg = document.createElement("img");
        snapshotImg.src = dataUrl;
        snapshotImg.style.cssText = dstCanvas.style.cssText || "width:100%;height:100%;display:block;object-fit:cover;";
        snapshotImg.className = dstCanvas.className;
        dstCanvas.parentNode.replaceChild(snapshotImg, dstCanvas);
      }
    } catch (_) {}
  });

  // Strip selection rings & guide overlays from export clone
  clone.querySelectorAll(".guide-overlay, [data-guide]").forEach((g) => g.remove());

  // Normalize root clone box so negative canvas x/y never shifts or clips the export
  Object.assign(clone.style, {
    position: "relative",
    left: "0px",
    top: "0px",
    right: "auto",
    bottom: "auto",
    inset: "0px auto auto 0px",
    insetInlineStart: "0px",
    insetBlockStart: "0px",
    transform: "none",
    margin: "0px",
    width: `${targetW}px`,
    height: `${targetH}px`,
    maxWidth: "none",
    maxHeight: "none",
    outline: "none",
  });
  if (bgColor) {
    clone.style.backgroundColor = bgColor;
  }

  host.appendChild(clone);
  document.body.appendChild(host);

  // Collect & inline external image URLs across all elements in clone
  const urlRx = /url\(["']?([^"')]+)["']?\)/g;
  const externalUrls = new Set();
  const allCloneEls = [clone, ...Array.from(clone.querySelectorAll("*"))];
  for (const domEl of allCloneEls) {
    const tag = domEl.tagName?.toLowerCase();
    if (tag === "img") {
      const s = domEl.getAttribute("src") || "";
      if (s && !s.startsWith("data:") && !s.startsWith("blob:")) externalUrls.add(s);
    } else if (tag === "image") {
      const s = domEl.getAttribute("href") || domEl.getAttribute("xlink:href") || "";
      if (s && !s.startsWith("data:") && !s.startsWith("blob:")) externalUrls.add(s);
    }
    for (const prop of ["backgroundImage", "maskImage", "webkitMaskImage"]) {
      const val = domEl.style?.[prop] || "";
      if (!val || val === "none") continue;
      let m;
      urlRx.lastIndex = 0;
      while ((m = urlRx.exec(val)) !== null) {
        if (m[1] && !m[1].startsWith("data:") && !m[1].startsWith("blob:")) {
          externalUrls.add(m[1]);
        }
      }
    }
  }

  const urlList = Array.from(externalUrls);
  const urlMap = new Map();
  const CONCURRENCY = 8;
  for (let i = 0; i < urlList.length; i += CONCURRENCY) {
    const batch = urlList.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (u) => {
        urlMap.set(u, await fetchAsDataUrl(u));
      }),
    );
  }

  for (const domEl of allCloneEls) {
    const tag = domEl.tagName?.toLowerCase();
    if (tag === "img") {
      const s = domEl.getAttribute("src") || "";
      if (urlMap.has(s)) domEl.setAttribute("src", urlMap.get(s));
    } else if (tag === "image") {
      for (const attr of ["href", "xlink:href"]) {
        const s = domEl.getAttribute(attr);
        if (s && urlMap.has(s)) domEl.setAttribute(attr, urlMap.get(s));
      }
    }
    for (const prop of ["backgroundImage", "maskImage", "webkitMaskImage"]) {
      const val = domEl.style?.[prop] || "";
      if (!val || val === "none") continue;
      const nextVal = val.replace(urlRx, (full, captured) =>
        urlMap.has(captured) ? `url("${urlMap.get(captured)}")` : full,
      );
      if (nextVal !== val) domEl.style[prop] = nextVal;
    }
  }

  // Ensure every <img> inside clone finishes decoding before capture
  const cloneImgs = Array.from(clone.querySelectorAll("img"));
  if (cloneImgs.length > 0) {
    await Promise.all(
      cloneImgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((res) => {
          img.onload = () => res();
          img.onerror = () => res();
          setTimeout(res, 1500);
        });
      }),
    );
  }

  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 40)));
  return { clone, cleanup: () => host.remove() };
}

/** Rasterise a node's rendered DOM element via html-to-image's toCanvas. */
async function rasteriseNode(node, scale, doc) {
  const el = document.querySelector(`[data-node-id="${node.id}"]`);
  if (!el) throw new Error("Node is not rendered");
  const { toCanvas } = await import("html-to-image");

  // Determine exact unscaled geometry
  const targetW =
    (node.size?.w?.kind === "fixed" && node.size.w.px) ||
    el.offsetWidth ||
    Math.round(el.getBoundingClientRect().width);
  const targetH =
    (node.size?.h?.kind === "fixed" && node.size.h.px) ||
    el.offsetHeight ||
    Math.round(el.getBoundingClientRect().height);

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch (_) {}
  }

  // Resolve background color if node or frame has one
  let bg = undefined;
  const fills = node.style?.fills?.length ? node.style.fills : (node.style?.fill ? [node.style.fill] : []);
  const visibleFills = fills.filter((f) => f && f.visible !== false && !f.hidden);
  const solidFill = visibleFills.find((f) => f.kind === "solid" || (!f.kind && f.color) || f.kind === "token");
  if (solidFill) {
    bg = resolvePaintColor(solidFill, doc?.tokens) || solidFill.color;
  } else if (node.type === "frame" && visibleFills.length === 0) {
    bg = "#FFFFFF";
  }

  const { clone, cleanup } = await createIsolatedExportClone(el, targetW, targetH, bg);
  try {
    const captureOpts = {
      pixelRatio: scale || 1,
      width: targetW,
      height: targetH,
      skipFonts: true,
      fontEmbedCSS: "",
      cacheBust: false,
      backgroundColor: bg || undefined,
    };

    // Warmup + final high-fidelity pass for Chromium SVG <foreignObject>
    try {
      await toCanvas(clone, captureOpts);
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 50));

    let canvas = await toCanvas(clone, captureOpts);

    const ctx = canvas.getContext("2d");
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      const cx = Math.max(0, Math.floor(canvas.width / 2) - 16);
      const cy = Math.max(0, Math.floor(canvas.height / 2) - 16);
      const sample = ctx.getImageData(cx, cy, Math.min(canvas.width, 32), Math.min(canvas.height, 32)).data;
      let hasVisiblePixels = false;
      for (let i = 3; i < sample.length; i += 4) {
        if (sample[i] > 0) {
          hasVisiblePixels = true;
          break;
        }
      }
      if (!hasVisiblePixels) {
        await new Promise((r) => setTimeout(r, 120));
        canvas = await toCanvas(clone, captureOpts);
      }
    }

    return canvas;
  } finally {
    cleanup();
  }
}

/** Render a node's rendered DOM element to SVG via html-to-image's toSvg. */
async function rasteriseSvg(node, doc) {
  const el = document.querySelector(`[data-node-id="${node.id}"]`);
  if (!el) throw new Error("Node is not rendered");

  // If the node itself is an SVG node, export clean native SVG directly
  if (node.type === "svg") {
    const svgEl = el.tagName?.toLowerCase() === "svg" ? el : el.querySelector("svg");
    if (svgEl) {
      const clone = svgEl.cloneNode(true);
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const computedColor = typeof window !== "undefined" ? window.getComputedStyle(svgEl)?.color : "";
      if (computedColor && !clone.getAttribute("color")) {
        clone.setAttribute("color", computedColor);
      }
      const serializer = new XMLSerializer();
      const str = serializer.serializeToString(clone);
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(str)}`;
    }
  }

  const { toSvg } = await import("html-to-image");
  const targetW =
    (node.size?.w?.kind === "fixed" && node.size.w.px) ||
    el.offsetWidth ||
    Math.round(el.getBoundingClientRect().width);
  const targetH =
    (node.size?.h?.kind === "fixed" && node.size.h.px) ||
    el.offsetHeight ||
    Math.round(el.getBoundingClientRect().height);

  let fontEmbedCSS = "";
  if (typeof document !== "undefined") {
    const fontLinks = Array.from(document.querySelectorAll("link[href*='fonts.googleapis.com'], link[id^='gfont-']"));
    if (fontLinks.length > 0) {
      fontEmbedCSS = fontLinks.map((l) => `@import url('${l.href}');`).join("\n");
    }
  }

  const { clone, cleanup } = await createIsolatedExportClone(el, targetW, targetH);
  try {
    return await toSvg(clone, {
      skipFonts: true,
      fontEmbedCSS: fontEmbedCSS || "",
      cacheBust: false,
      width: targetW,
      height: targetH,
    });
  } finally {
    cleanup();
  }
}

function downloadUrl(urlOrBlob, filename) {
  const a = document.createElement("a");
  if (urlOrBlob instanceof Blob) {
    const url = URL.createObjectURL(urlOrBlob);
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else if (typeof urlOrBlob === "string") {
    if (urlOrBlob.startsWith("data:image/svg+xml")) {
      let svgText = "";
      if (urlOrBlob.startsWith("data:image/svg+xml;charset=utf-8,")) {
        svgText = decodeURIComponent(urlOrBlob.slice("data:image/svg+xml;charset=utf-8,".length));
      } else if (urlOrBlob.startsWith("data:image/svg+xml;base64,")) {
        svgText = atob(urlOrBlob.slice("data:image/svg+xml;base64,".length));
      } else {
        const commaIdx = urlOrBlob.indexOf(",");
        svgText = decodeURIComponent(urlOrBlob.slice(commaIdx + 1));
      }
      const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    a.href = urlOrBlob;
    a.download = filename;
    a.click();
  }
}

/** Generates a standard PDF 1.4 document blob containing the rasterised canvas. */
function canvasToPdfBlob(canvas) {
  // Composite canvas onto white to prevent black background
  const compositeCanvas = document.createElement("canvas");
  compositeCanvas.width = canvas.width;
  compositeCanvas.height = canvas.height;
  const ctx = compositeCanvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, compositeCanvas.width, compositeCanvas.height);
  ctx.drawImage(canvas, 0, 0);

  const dataUrl = compositeCanvas.toDataURL("image/jpeg", 0.95);
  const base64 = dataUrl.split(",")[1];
  const binary = atob(base64);
  const len = binary.length;
  const jpegBytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    jpegBytes[i] = binary.charCodeAt(i);
  }

  // 72 DPI standard PDF points (approx 0.75 pt per screen px)
  const widthPt = Math.max(1, Math.round(canvas.width * 0.75));
  const heightPt = Math.max(1, Math.round(canvas.height * 0.75));

  const header = "%PDF-1.4\n";
  const obj1 = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  const obj2 = `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`;
  const obj3 = `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`;
  const obj4Header = `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${len} >>\nstream\n`;
  const obj4Footer = `\nendstream\nendobj\n`;
  const contentStream = `q ${widthPt} 0 0 ${heightPt} 0 0 cm /Im0 Do Q`;
  const obj5 = `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`;

  const enc = new TextEncoder();
  const partHeader = enc.encode(header);
  const part1 = enc.encode(obj1);
  const part2 = enc.encode(obj2);
  const part3 = enc.encode(obj3);
  const part4H = enc.encode(obj4Header);
  const part4F = enc.encode(obj4Footer);
  const part5 = enc.encode(obj5);

  const offset1 = partHeader.length;
  const offset2 = offset1 + part1.length;
  const offset3 = offset2 + part2.length;
  const offset4 = offset3 + part3.length;
  const offset5 = offset4 + part4H.length + jpegBytes.length + part4F.length;
  const xrefOffset = offset5 + part5.length;

  const xref = `xref\n0 6\n0000000000 65535 f \n` +
    String(offset1).padStart(10, "0") + " 00000 n \n" +
    String(offset2).padStart(10, "0") + " 00000 n \n" +
    String(offset3).padStart(10, "0") + " 00000 n \n" +
    String(offset4).padStart(10, "0") + " 00000 n \n" +
    String(offset5).padStart(10, "0") + " 00000 n \n";
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const partXref = enc.encode(xref + trailer);

  return new Blob([partHeader, part1, part2, part3, part4H, jpegBytes, part4F, part5, partXref], {
    type: "application/pdf",
  });
}

function computeScaleRatio(scaleOption, node) {
  if (typeof scaleOption === "number") return scaleOption;
  if (!node) return 1;
  const nodeW = Math.max(1, node.width || 100);
  const nodeH = Math.max(1, node.height || 100);

  if (scaleOption.endsWith("x")) {
    const val = parseFloat(scaleOption);
    return isNaN(val) ? 1 : val;
  }
  if (scaleOption.endsWith("p")) {
    const targetH = parseInt(scaleOption, 10);
    return isNaN(targetH) ? 1 : targetH / nodeH;
  }
  if (scaleOption.endsWith("w")) {
    const targetW = parseInt(scaleOption, 10);
    return isNaN(targetW) ? 1 : targetW / nodeW;
  }
  if (scaleOption.endsWith("h")) {
    const targetH = parseInt(scaleOption, 10);
    return isNaN(targetH) ? 1 : targetH / nodeH;
  }
  return 1;
}

// ---------------------------------------------------------------------------
function InputColorRow({ label, value, defaultValue = "#18181B", tokens = [], onChange, onClear }) {
  const norm = normalizeCssColor(value || defaultValue);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--text-2)]">{label}</span>
        {value && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="text-[10px] text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
      <ColorRow
        color={norm.hex}
        alpha={norm.alpha ?? 1}
        tokens={tokens}
        onChange={(hex, alpha) => {
          if (alpha != null && alpha < 0.999) {
            const r = parseInt(hex.slice(1, 3), 16);
            const g = parseInt(hex.slice(3, 5), 16);
            const b = parseInt(hex.slice(5, 7), 16);
            onChange(`rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 100) / 100})`);
          } else {
            onChange(hex.toUpperCase());
          }
        }}
      />
    </div>
  );
}

function SelectDropdownCustomizer({ inp, tokens = [], patchInput }) {
  const opts = Array.isArray(inp.options) && inp.options.length > 0 ? inp.options : ["Option 1", "Option 2", "Option 3"];
  const iconMap = inp.optionIcons && typeof inp.optionIcons === "object" ? inp.optionIcons : {};
  const iconPos = inp.optionIconPosition === "right" ? "right" : "left";

  const setOptionLabel = (idx, nextLabel) => {
    const prevLabel = opts[idx];
    const nextOpts = opts.map((o, i) => (i === idx ? nextLabel : o));
    const nextIcons = { ...iconMap };
    if (prevLabel && nextIcons[prevLabel] && prevLabel !== nextLabel) {
      nextIcons[nextLabel] = nextIcons[prevLabel];
      delete nextIcons[prevLabel];
    }
    patchInput({ options: nextOpts, optionIcons: nextIcons });
  };

  const setOptionIcon = (idx, svg) => {
    const key = opts[idx] || String(idx);
    const nextIcons = { ...iconMap };
    if (svg) {
      nextIcons[key] = svg;
    } else {
      delete nextIcons[key];
      delete nextIcons[String(idx)];
    }
    patchInput({ optionIcons: nextIcons });
  };

  const removeOption = (idx) => {
    const key = opts[idx];
    const nextOpts = opts.filter((_, i) => i !== idx);
    const nextIcons = { ...iconMap };
    delete nextIcons[key];
    delete nextIcons[String(idx)];
    patchInput({ options: nextOpts, optionIcons: nextIcons });
  };

  const addOption = () => {
    patchInput({ options: [...opts, `Option ${opts.length + 1}`] });
  };

  const colorField = (label, key, fallback) => (
    <InputColorRow
      label={label}
      value={inp[key] || ""}
      defaultValue={fallback}
      tokens={tokens}
      onChange={(val) => patchInput({ [key]: val })}
      onClear={() => patchInput({ [key]: "" })}
    />
  );

  return (
    <div className="flex flex-col gap-2.5 pt-1">
      {/* Dropdown Menu Styling */}
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-content)] p-2 flex flex-col gap-2">
        <span className="text-[10.5px] font-semibold text-[var(--text-1)]">Dropdown Menu Style</span>
        {colorField("Menu BG", "menuBg", "#11141D")}
        {colorField("Menu Text", "menuTextColor", "#F4F4F5")}
        {colorField("Menu Border", "menuBorderColor", "#2A3142")}
        {colorField("Hover BG", "menuHoverBg", "#4F46E5")}
        {colorField("Option Icon", "optionIconColor", "#A5B4FC")}
        <div className="flex flex-col gap-1.5 pt-0.5">
          <span className="text-[11px] font-medium text-[var(--text-2)]">Menu Radius</span>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 flex items-center">
              <input
                type="range"
                min={0}
                max={40}
                value={Math.min(40, Math.max(0, Number(inp.menuRadius ?? 12)))}
                onChange={(e) => patchInput({ menuRadius: Number(e.target.value) })}
                className="w-full min-w-0 h-2.5 bg-neutral-200 dark:bg-neutral-700 rounded-full appearance-none cursor-pointer accent-white dark:accent-neutral-200 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-neutral-300 dark:[&::-webkit-slider-thumb]:border-neutral-600"
              />
            </div>
            <div className="relative flex w-[62px] shrink-0 items-center justify-between h-[30px] px-2 rounded-lg border border-[var(--line)] hover:border-[var(--line-strong)] bg-[var(--surface-content)] text-xs text-[var(--text-1)] transition-all">
              <input
                type="text"
                inputMode="numeric"
                value={String(inp.menuRadius ?? 12)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9]/g, "");
                  patchInput({ menuRadius: raw === "" ? 0 : Math.min(40, parseInt(raw, 10)) });
                }}
                className="w-8 bg-transparent text-xs text-[var(--text-1)] outline-none"
              />
              <ChevronDown size={11} className="shrink-0 text-[var(--text-3)] pointer-events-none" />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[10.5px] text-[var(--text-2)]">Icon Position</span>
          <div className="flex rounded bg-[var(--surface-hover)] p-0.5 text-[10px]">
            {["left", "right"].map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => patchInput({ optionIconPosition: pos })}
                className={`px-2 py-0.5 rounded capitalize cursor-pointer ${
                  iconPos === pos
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] font-medium shadow-2xs"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {pos}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Options with SVG Icon Picker */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--text-2)]">Options</span>
          <button
            type="button"
            onClick={addOption}
            className="text-[10.5px] font-medium text-[var(--accent)] hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <Plus size={11} /> Add
          </button>
        </div>

        {opts.map((opt, idx) => {
          const icSvg = iconMap[opt] || iconMap[String(idx)] || "";
          return (
            <div key={idx} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(
                    new CustomEvent("canvastool:open-add-svg-modal", {
                      detail: {
                        onSelect: (svg) => setOptionIcon(idx, svg),
                      },
                    }),
                  );
                }}
                title={icSvg ? "Change SVG icon (opens SVG Library)" : "Choose SVG icon (opens SVG Library)"}
                className={`h-7 w-7 shrink-0 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                  icSvg
                    ? "border-[var(--accent)] bg-indigo-500/10 text-[var(--accent)]"
                    : "border-[var(--line)] bg-[var(--surface-content)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {icSvg ? (
                  <span className="w-3.5 h-3.5 flex items-center justify-center [&>svg]:w-3.5 [&>svg]:h-3.5" dangerouslySetInnerHTML={{ __html: icSvg }} />
                ) : (
                  <Plus size={11} />
                )}
              </button>
              <input
                type="text"
                value={opt}
                onChange={(e) => setOptionLabel(idx, e.target.value)}
                className="h-7 flex-1 min-w-0 rounded border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[var(--accent)]"
              />
              {icSvg && (
                <button
                  type="button"
                  onClick={() => setOptionIcon(idx, "")}
                  className="h-7 w-5 shrink-0 flex items-center justify-center text-[var(--text-2)] hover:text-amber-500 cursor-pointer"
                  title="Remove icon"
                >
                  <X size={11} />
                </button>
              )}
              <button
                type="button"
                onClick={() => removeOption(idx)}
                className="h-7 w-6 shrink-0 flex items-center justify-center text-[var(--text-2)] hover:text-red-500 cursor-pointer"
                title="Remove option"
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InputSection({ node, tokens = [], patchNode, patchNodeText }) {
  const [open, setOpen] = useState(true);
  const inp = node?.input && typeof node.input === "object" ? node.input : {};
  const kind = inp.kind || "text";
  const patchInput = (patch) =>
    patchNode(node.id, { input: { ...inp, ...patch } });

  const showPlaceholder = [
    "text",
    "email",
    "password",
    "search",
    "number",
    "url",
    "tel",
    "textarea",
    "select",
    "file",
  ].includes(kind);
  const showLabel = ["checkbox", "switch", "submit", "color", "file"].includes(kind);
  const showOptions = kind === "select" || kind === "radio";
  const showMinMax = kind === "number" || kind === "range";
  const showChecked = kind === "checkbox" || kind === "switch";

  return (
    <div className="border-b border-[var(--line)] pb-2.5 mb-3 select-none">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between cursor-pointer"
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-1)]">
          <ChevronDown size={13} className={`text-[var(--text-2)] transition-transform ${open ? "" : "-rotate-90"}`} />
          <span>Input Settings</span>
        </span>
        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--surface-content)] border border-[var(--line)] text-[var(--text-2)]">
          {kind}
        </span>
      </button>

      {open && (
      <div className="flex flex-col gap-2 pt-1">
        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Type</span>
          <select
            value={kind}
            onChange={(e) => patchInput({ kind: e.target.value })}
            className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
          >
            {INPUT_PRESETS.map((p) => (
              <option key={p.kind} value={p.kind}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {showPlaceholder && (
          <div className="grid grid-cols-12 items-center gap-2">
            <span className="col-span-4 text-[11px] text-[var(--text-2)]">Placeholder</span>
            <input
              type="text"
              value={inp.placeholder ?? ""}
              onChange={(e) => patchInput({ placeholder: e.target.value })}
              placeholder="Placeholder text..."
              className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
            />
          </div>
        )}

        {showLabel && (
          <div className="grid grid-cols-12 items-center gap-2">
            <span className="col-span-4 text-[11px] text-[var(--text-2)]">Label</span>
            <input
              type="text"
              value={inp.label ?? ""}
              onChange={(e) => patchInput({ label: e.target.value })}
              placeholder="Label text..."
              className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
            />
          </div>
        )}

        {!showChecked && kind !== "file" && kind !== "submit" && (
          <div className="grid grid-cols-12 items-center gap-2">
            <span className="col-span-4 text-[11px] text-[var(--text-2)]">Default</span>
            <input
              type="text"
              value={inp.value ?? ""}
              onChange={(e) => patchInput({ value: e.target.value })}
              placeholder="Default value..."
              className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
            />
          </div>
        )}

        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Field name</span>
          <input
            type="text"
            value={inp.name ?? ""}
            onChange={(e) => patchInput({ name: e.target.value })}
            placeholder="e.g. email"
            className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] font-mono text-[var(--text-1)] outline-none focus:border-[#146EE6]"
          />
        </div>

        {showOptions && kind === "select" ? (
          <SelectDropdownCustomizer inp={inp} tokens={tokens} patchInput={patchInput} />
        ) : showOptions ? (
          <div className="grid grid-cols-12 items-start gap-2">
            <span className="col-span-4 pt-1.5 text-[11px] text-[var(--text-2)]">Options</span>
            <textarea
              rows={2}
              value={Array.isArray(inp.options) ? inp.options.join(", ") : ""}
              onChange={(e) =>
                patchInput({
                  options: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Option 1, Option 2, Option 3"
              className="col-span-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-1 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
            />
          </div>
        ) : null}

        {showMinMax && (
          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            <label className="flex flex-col gap-0.5 text-[10px] text-[var(--text-2)]">
              <span>Min</span>
              <input
                type="number"
                value={inp.min ?? 0}
                onChange={(e) => patchInput({ min: Number(e.target.value) })}
                className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-[var(--text-2)]">
              <span>Max</span>
              <input
                type="number"
                value={inp.max ?? 100}
                onChange={(e) => patchInput({ max: Number(e.target.value) })}
                className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] text-[var(--text-2)]">
              <span>Step</span>
              <input
                type="number"
                value={inp.step ?? 1}
                onChange={(e) => patchInput({ step: Number(e.target.value) || 1 })}
                className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[var(--text-1)]">
          {showChecked && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(inp.checked)}
                onChange={(e) => patchInput({ checked: e.target.checked })}
                className="accent-[#146EE6]"
              />
              <span>Checked</span>
            </label>
          )}
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(inp.required)}
              onChange={(e) => patchInput({ required: e.target.checked })}
              className="accent-[#146EE6]"
            />
            <span>Required</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(inp.disabled)}
              onChange={(e) => patchInput({ disabled: e.target.checked })}
              className="accent-[#146EE6]"
            />
            <span>Disabled</span>
          </label>
        </div>

        <div className="mt-1.5 pt-2.5 border-t border-[var(--line)] flex flex-col gap-2.5">
          <span className="text-xs font-medium text-[var(--text-1)]">
            Input Colors
          </span>
          <InputColorRow
            label="Text"
            value={node.text?.color ?? ""}
            defaultValue={kind === "submit" ? "#FFFFFF" : "#18181B"}
            tokens={tokens}
            onChange={(val) =>
              patchNodeText
                ? patchNodeText(node.id, { color: val })
                : patchNode(node.id, { text: { ...(node.text || {}), color: val } })
            }
            onClear={() =>
              patchNodeText
                ? patchNodeText(node.id, { color: kind === "submit" ? "#FFFFFF" : "#18181B" })
                : patchNode(node.id, { text: { ...(node.text || {}), color: kind === "submit" ? "#FFFFFF" : "#18181B" } })
            }
          />
          {showPlaceholder && (
            <InputColorRow
              label="Placeholder"
              value={inp.placeholderColor ?? ""}
              defaultValue="#71717A"
              tokens={tokens}
              onChange={(val) => patchInput({ placeholderColor: val })}
              onClear={() => patchInput({ placeholderColor: "" })}
            />
          )}
          {["checkbox", "radio", "range", "switch"].includes(kind) && (
            <InputColorRow
              label="Accent"
              value={inp.accentColor ?? ""}
              defaultValue="#146EE6"
              tokens={tokens}
              onChange={(val) => patchInput({ accentColor: val })}
              onClear={() => patchInput({ accentColor: "" })}
            />
          )}
          {["text", "email", "password", "search", "number", "url", "tel", "textarea"].includes(kind) && (
            <InputColorRow
              label="Caret"
              value={inp.caretColor ?? ""}
              defaultValue="#18181B"
              tokens={tokens}
              onChange={(val) => patchInput({ caretColor: val })}
              onClear={() => patchInput({ caretColor: "" })}
            />
          )}
          {!["checkbox", "radio", "switch", "range"].includes(kind) && (
            <>
              <InputColorRow
                label="Focus Border"
                value={inp.focusBorderColor ?? ""}
                defaultValue="#146EE6"
                tokens={tokens}
                onChange={(val) => patchInput({ focusBorderColor: val })}
                onClear={() => patchInput({ focusBorderColor: "" })}
              />
              <InputColorRow
                label="Focus Ring"
                value={inp.focusRingColor ?? ""}
                defaultValue="rgba(20, 110, 230, 0.2)"
                tokens={tokens}
                onChange={(val) => patchInput({ focusRingColor: val })}
                onClear={() => patchInput({ focusRingColor: "" })}
              />
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

function TargetLayerPicker({ value, onChange, nodes = [], onJump }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all"); // "all" | "hidden" | "components"
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const selected = useMemo(() => nodes.find((n) => n.id === value) || null, [nodes, value]);
  const hiddenCount = useMemo(() => nodes.filter((n) => n.hidden || n.visible === false).length, [nodes]);
  const isCompNode = (n) =>
    n.type === "instance" ||
    n.type === "component_instance" ||
    Boolean(n.componentId || n.masterId || n.instanceOf || n.isComponent);
  const compCount = useMemo(() => nodes.filter(isCompNode).length, [nodes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes
      .filter((n) => {
        if (tab === "hidden" && !(n.hidden || n.visible === false)) return false;
        if (tab === "components" && !isCompNode(n)) return false;
        if (!q) return true;
        return (
          String(n.name || "").toLowerCase().includes(q) ||
          String(n.id || "").toLowerCase().includes(q) ||
          String(n.anchorId || "").toLowerCase().includes(q) ||
          String(n.type || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ah = a.hidden || a.visible === false ? 1 : 0;
        const bh = b.hidden || b.visible === false ? 1 : 0;
        if (ah !== bh) return bh - ah; // surface hidden menus/drawers first
        return String(a.name || a.type || "").localeCompare(String(b.name || b.type || ""));
      })
      .slice(0, 80);
  }, [nodes, query, tab]);

  const isMissing = Boolean(value) && !selected;

  return (
    <div ref={wrapRef} className="relative flex items-center gap-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`h-7 flex-1 min-w-0 rounded border px-2 text-xs flex items-center justify-between gap-1.5 outline-none cursor-pointer transition-colors ${
          isMissing
            ? "border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-300"
            : "border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-1)] hover:border-[var(--accent)]"
        }`}
        title={selected ? `${selected.name || selected.type} (${selected.id})` : value || "Select target layer"}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {selected && (selected.hidden || selected.visible === false) && (
            <EyeOff size={11} className="shrink-0 text-amber-500" />
          )}
          <span className="truncate">
            {selected
              ? selected.name || selected.type
              : isMissing
                ? `Missing: ${value}`
                : "Select target layer…"}
          </span>
        </span>
        <ChevronDown size={12} className={`shrink-0 opacity-60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {selected && onJump && (
        <button
          type="button"
          onClick={() => onJump(selected.id)}
          className="h-7 w-7 shrink-0 rounded border border-[var(--line)] bg-[var(--surface-panel)] flex items-center justify-center text-[var(--text-2)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
          title={`Select "${selected.name || selected.type}" on canvas`}
        >
          <Eye size={12} />
        </button>
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 z-[10020] rounded-xl border border-[var(--line)] bg-[var(--surface-content)] shadow-2xl p-1.5 flex flex-col gap-1.5 min-w-[230px]">
          <div className="relative flex items-center">
            <Search size={12} className="absolute left-2 text-[var(--text-2)] pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search layer, #id, or type…"
              className="h-7 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] pl-6 pr-6 text-[11.5px] text-[var(--text-1)] placeholder-[var(--text-2)] outline-none focus:border-[var(--accent)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1.5 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 text-[10px]">
            {[
              { id: "all", label: `All (${nodes.length})` },
              { id: "hidden", label: `Hidden (${hiddenCount})` },
              { id: "components", label: `Comp (${compCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-1.5 py-0.5 rounded-md cursor-pointer transition-colors ${
                  tab === t.id
                    ? "bg-[var(--accent)] text-white font-medium"
                    : "bg-[var(--surface-panel)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="max-h-52 overflow-y-auto flex flex-col gap-0.5 pr-0.5">
            {filtered.length === 0 ? (
              <div className="py-4 text-center text-[11px] text-[var(--text-2)]">No matching layers</div>
            ) : (
              filtered.map((pn) => {
                const isHid = pn.hidden || pn.visible === false;
                const isActive = pn.id === value;
                return (
                  <button
                    key={pn.id}
                    type="button"
                    onClick={() => {
                      onChange(pn.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full rounded-lg px-2 py-1.5 text-left flex items-center justify-between gap-2 text-[11.5px] cursor-pointer transition-colors ${
                      isActive
                        ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-medium"
                        : "text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <span className="flex flex-col min-w-0">
                      <span className="flex items-center gap-1.5 truncate">
                        {isHid && <EyeOff size={10} className="shrink-0 text-amber-500" />}
                        <span className="truncate">{pn.name || pn.type}</span>
                      </span>
                      <span className="text-[9.5px] text-[var(--text-2)] font-mono truncate">
                        {pn.type}
                        {pn.anchorId ? ` · #${pn.anchorId}` : ` · ${pn.id.slice(-6)}`}
                        {isHid ? " · hidden" : ""}
                      </span>
                    </span>
                    {isActive && <Check size={12} className="shrink-0 text-indigo-500" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function WebsiteFeaturesSection({ node, doc, patchNode }) {
  const isFrame = node?.type === "frame";
  const anim = node?.animation && typeof node.animation === "object" ? node.animation : null;
  const interactions = Array.isArray(node?.interactions) ? node.interactions : [];
  const responsive = node?.responsive && typeof node.responsive === "object" ? node.responsive : {};
  const formConfig = node?.formConfig && typeof node.formConfig === "object" ? node.formConfig : {};

  const [openAnim, setOpenAnim] = useState(Boolean(anim?.enabled));
  const [openInter, setOpenInter] = useState(interactions.length > 0);
  const [openResp, setOpenResp] = useState(Boolean(responsive.stackOnMobile || responsive.hideOnMobile || responsive.hideOnDesktop || node?.tag));

  useEffect(() => {
    setOpenAnim(Boolean(node?.animation?.enabled));
    setOpenInter(Array.isArray(node?.interactions) && node.interactions.length > 0);
    setOpenResp(Boolean(node?.responsive?.stackOnMobile || node?.responsive?.hideOnMobile || node?.responsive?.hideOnDesktop || (node?.tag && node.tag !== "div")));
  }, [node?.id]);

  const activePageId = useEditorStore((s) => s.activePageId);
  const activeComponentId = useEditorStore((s) => s.activeComponentId);
  const pageNodes = useMemo(() => {
    if (!doc?.nodes) return [];
    let roots = [];
    if (activeComponentId) {
      const comp = (doc.components || []).find((c) => c.id === activeComponentId);
      if (comp) {
        if (comp.rootNodeId) roots = [comp.rootNodeId];
        else if (Array.isArray(comp.rootNodeIds)) roots = comp.rootNodeIds;
        else if (comp.masterNodeId) roots = [comp.masterNodeId];
      }
    } else {
      const page = doc.pages?.find((p) => p.id === activePageId) || doc.pages?.[0];
      roots = Array.isArray(page?.rootNodeIds) ? page.rootNodeIds : [];
    }
    if (!roots.length) return [];
    const seen = new Set();
    const out = [];
    const walk = (id) => {
      if (!id || seen.has(id)) return;
      seen.add(id);
      const n = doc.nodes[id];
      if (!n) return;
      if (n.id !== node?.id) out.push(n);
      if (Array.isArray(n.childIds)) {
        for (const cid of n.childIds) walk(cid);
      }
    };
    for (const rid of roots) walk(rid);
    return out;
  }, [doc?.nodes, doc?.pages, doc?.components, activePageId, activeComponentId, node?.id]);
  const setSelection = useEditorStore((s) => s.setSelection);

  const updateAnim = (patch) => {
    const base = normalizeAnimation({ ...(anim || {}), ...patch });
    patchNode(node.id, { animation: base });
  };

  const addInteraction = () => {
    const next = [
      ...interactions,
      {
        id: `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        trigger: "click",
        action: "toggle_visibility",
        targetId: pageNodes[0]?.id || "",
      },
    ];
    patchNode(node.id, { interactions: next });
    setOpenInter(true);
  };

  const updateInteraction = (idx, patch) => {
    const next = interactions.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    patchNode(node.id, { interactions: next });
  };

  const removeInteraction = (idx) => {
    patchNode(node.id, { interactions: interactions.filter((_, i) => i !== idx) });
  };

  const updateResponsive = (patch) => {
    patchNode(node.id, { responsive: { ...responsive, ...patch } });
  };

  return (
    <>
      {/* ------------------------------------------------ Element / Section Anchor ID */}
      <div className="border-b border-[var(--line)] pb-2.5 select-none">
        <div className="flex h-8 items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-1)]">ID</span>
          {node?.anchorId && (
            <button
              type="button"
              onClick={() => {
                try {
                  navigator.clipboard?.writeText(`#${node.anchorId}`);
                } catch {}
              }}
              className="text-[10.5px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
              title="Copy #anchor link"
            >
              #{node.anchorId}
            </button>
          )}
        </div>
        <input
          type="text"
          placeholder="e.g. features, faq, contact"
          value={node?.anchorId || ""}
          onChange={(e) => {
            const clean = e.target.value
              .replace(/^#+/, "")
              .replace(/\s+/g, "-")
              .replace(/[^a-zA-Z0-9_-]/g, "");
            patchNode(node.id, { anchorId: clean || undefined });
          }}
          className="h-7 w-full rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-mono text-[var(--text-1)] placeholder-[var(--text-2)] focus:outline-none focus:border-[var(--accent)]"
        />
        <div className="flex items-center justify-between gap-2 mt-1.5">
          <span className="text-[11px] font-medium text-[var(--text-2)]">Z-Index</span>
          <input
            type="number"
            step={1}
            value={node.zIndex ?? ""}
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchNode(node.id, { zIndex: raw === "" ? null : Math.round(Number(raw) || 0) });
            }}
            placeholder="auto"
            className="h-7 w-24 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-mono text-[var(--text-1)] placeholder-[var(--text-2)] text-right focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      {/* ------------------------------------------------ Animation (CSS / Scroll Reveal) */}
      <div className="border-b border-[var(--line)] pb-2.5 select-none">
        <div className="flex h-9 items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setOpenAnim((v) => !v)}
            className="flex items-center gap-1.5 font-medium text-[var(--text-1)] cursor-pointer"
          >
            <span>Animation</span>
            {anim?.enabled && (
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            )}
          </button>
          <div className="flex items-center gap-1">
            {anim?.enabled && (
              <button
                type="button"
                onClick={() => {
                  patchNode(node.id, { animation: null });
                  setOpenAnim(false);
                }}
                className="rounded px-1.5 py-0.5 text-[10.5px] text-[var(--text-2)] hover:text-red-500 hover:bg-[var(--surface-hover)] cursor-pointer"
                title="Remove animation"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!anim?.enabled) {
                  updateAnim({ enabled: true, trigger: "scroll", preset: "fade-up", duration: 650, delay: 0, once: true });
                  setOpenAnim(true);
                } else {
                  setOpenAnim((v) => !v);
                }
              }}
              className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
              title={anim?.enabled ? "Toggle animation controls" : "Add animation"}
            >
              {openAnim ? <Minus size={13} /> : <Plus size={13} />}
            </button>
          </div>
        </div>

        {openAnim && (
          <div className="flex flex-col gap-2 mt-1">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                Trigger
                <select
                  value={anim?.trigger || "scroll"}
                  onChange={(e) => updateAnim({ enabled: true, trigger: e.target.value })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                >
                  {ANIMATION_TRIGGERS.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                Preset
                <select
                  value={anim?.preset || "fade-up"}
                  onChange={(e) => updateAnim({ enabled: true, preset: e.target.value })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                >
                  {ANIMATION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {anim?.trigger === "parallax" && !(anim?.preset === "scroll-scrub" || anim?.useGsap) ? (
              <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                Parallax Speed (-2.5 to 2.5)
                <input
                  type="number"
                  min={-2.5}
                  max={2.5}
                  step={0.05}
                  value={anim?.speed ?? 0.35}
                  onChange={(e) => updateAnim({ enabled: true, speed: Math.max(-2.5, Math.min(2.5, Number(e.target.value) || 0)) })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                />
              </label>
            ) : (anim?.preset === "scroll-scrub" || anim?.preset === "gsap-reveal" || anim?.useGsap) ? (
              <div className="flex flex-col gap-2 pt-0.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    From X (px)
                    <input type="number" step={10} value={anim?.fromX ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, fromX: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    To X (px)
                    <input type="number" step={10} value={anim?.toX ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, toX: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    From Y (px)
                    <input type="number" step={10} value={anim?.fromY ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, fromY: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    To Y (px)
                    <input type="number" step={10} value={anim?.toY ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, toY: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    From Scale
                    <input type="number" step={0.05} value={anim?.fromScale ?? 1} onChange={(e) => updateAnim({ enabled: true, useGsap: true, fromScale: Number(e.target.value) || 1 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    To Scale
                    <input type="number" step={0.05} value={anim?.toScale ?? 1} onChange={(e) => updateAnim({ enabled: true, useGsap: true, toScale: Number(e.target.value) || 1 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    From Rotate (°)
                    <input type="number" step={2} value={anim?.fromRotate ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, fromRotate: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    To Rotate (°)
                    <input type="number" step={2} value={anim?.toRotate ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, toRotate: Number(e.target.value) || 0 })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    From Opacity
                    <input type="number" min={0} max={1} step={0.05} value={anim?.fromOpacity ?? 1} onChange={(e) => updateAnim({ enabled: true, useGsap: true, fromOpacity: Math.max(0, Math.min(1, Number(e.target.value))) })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    To Opacity
                    <input type="number" min={0} max={1} step={0.05} value={anim?.toOpacity ?? 1} onChange={(e) => updateAnim({ enabled: true, useGsap: true, toOpacity: Math.max(0, Math.min(1, Number(e.target.value))) })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    Trigger Start
                    <input type="text" value={anim?.start || "top 85%"} onChange={(e) => updateAnim({ enabled: true, useGsap: true, start: e.target.value })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    Trigger End
                    <input type="text" value={anim?.end || "bottom 15%"} onChange={(e) => updateAnim({ enabled: true, useGsap: true, end: e.target.value })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    Scrub (s)
                    <input type="number" min={0} max={5} step={0.1} value={anim?.scrub === false ? 0 : (anim?.scrub ?? 0.6)} onChange={(e) => updateAnim({ enabled: true, useGsap: true, scrub: Number(e.target.value) })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                    Stagger (ms)
                    <input type="number" min={0} max={1000} step={20} value={anim?.stagger ?? 0} onChange={(e) => updateAnim({ enabled: true, useGsap: true, stagger: Math.max(0, Number(e.target.value) || 0) })} className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none" />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-[10px] text-[var(--text-2)]">
                  GSAP Ease
                  <select
                    value={anim?.gsapEase || "none"}
                    onChange={(e) => updateAnim({ enabled: true, useGsap: true, gsapEase: e.target.value })}
                    className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                  >
                    {GSAP_EASINGS.map((ge) => (
                      <option key={ge.id} value={ge.id}>{ge.label}</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-[11px] text-[var(--text-2)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(anim?.pin)}
                    onChange={(e) => updateAnim({ enabled: true, useGsap: true, pin: e.target.checked })}
                    className="accent-indigo-500"
                  />
                  <span>Pin element during ScrollTrigger</span>
                </label>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                    Duration (ms)
                    <input
                      type="number"
                      min={80}
                      max={300000}
                      step={50}
                      value={anim?.duration ?? 650}
                      onChange={(e) => updateAnim({ enabled: true, duration: Number(e.target.value) || 650 })}
                      className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                    Delay (ms)
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      step={50}
                      value={anim?.delay ?? 0}
                      onChange={(e) => updateAnim({ enabled: true, delay: Math.max(0, Number(e.target.value) || 0) })}
                      className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none"
                    />
                  </label>
                </div>

                {anim?.preset === "marquee" && (
                  <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                    Direction
                    <select
                      value={anim?.direction || "rtl"}
                      onChange={(e) => updateAnim({ enabled: true, direction: e.target.value })}
                      className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                    >
                      <option value="rtl">Right to Left (←)</option>
                      <option value="ltr">Left to Right (→)</option>
                    </select>
                  </label>
                )}

                <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                  Easing
                  <select
                    value={anim?.easing || ANIMATION_EASINGS[0].id}
                    onChange={(e) => updateAnim({ enabled: true, easing: e.target.value })}
                    className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                  >
                    {ANIMATION_EASINGS.map((es) => (
                      <option key={es.id} value={es.id}>{es.label}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {anim?.trigger !== "loop" && anim?.trigger !== "parallax" && (
              <label className="flex items-center gap-2 text-[11px] text-[var(--text-2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={anim?.once !== false}
                  onChange={(e) => updateAnim({ enabled: true, once: e.target.checked })}
                  className="accent-indigo-500"
                />
                <span>Play once when scrolled into view</span>
              </label>
            )}
          </div>
        )}
      </div>

      {/* ------------------------------------------------ Interactions (On Click) */}
      <div className="border-b border-[var(--line)] pb-2.5 select-none">
        <div className="flex h-9 items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setOpenInter((v) => !v)}
            className="flex items-center gap-1.5 font-medium text-[var(--text-1)] cursor-pointer"
          >
            <span>Interactions</span>
            {interactions.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/15 text-indigo-500 text-[10px] font-semibold">
                {interactions.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={addInteraction}
            className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="Add click interaction"
          >
            <Plus size={13} />
          </button>
        </div>

        {openInter && interactions.length > 0 && (
          <div className="flex flex-col gap-2 mt-1">
            {interactions.map((it, idx) => (
              <div key={it.id || idx} className="rounded-lg border border-[var(--line)] bg-[var(--surface-content)] p-2 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-medium text-[var(--text-2)]">On Click</span>
                  <button
                    type="button"
                    onClick={() => removeInteraction(idx)}
                    className="text-[var(--text-2)] hover:text-red-500 cursor-pointer"
                    title="Remove interaction"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <select
                  value={it.action || "toggle_visibility"}
                  onChange={(e) => updateInteraction(idx, { action: e.target.value })}
                  className="h-7 rounded border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                >
                  {INTERACTION_ACTIONS.map((ac) => (
                    <option key={ac.id} value={ac.id}>{ac.label}</option>
                  ))}
                </select>
                <TargetLayerPicker
                  value={it.targetId || ""}
                  onChange={(nextId) => updateInteraction(idx, { targetId: nextId })}
                  nodes={pageNodes}
                  onJump={(targetId) => setSelection?.([targetId])}
                />
                {it.action === "switch_variation" && (
                  <input
                    type="text"
                    placeholder="Variation name (e.g. V2)"
                    value={it.variation || ""}
                    onChange={(e) => updateInteraction(idx, { variation: e.target.value })}
                    className="h-7 rounded border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-xs text-[var(--text-1)] outline-none"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ------------------------------------------------ HTML Tag, Form & Mobile Export */}
      {isFrame && (
        <div className="border-b border-[var(--line)] pb-2.5 select-none">
          <div className="flex h-9 items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setOpenResp((v) => !v)}
              className="flex items-center gap-1.5 font-medium text-[var(--text-1)] cursor-pointer"
            >
              <span>Web & Mobile</span>
              {((node.tag && node.tag !== "div") || responsive.stackOnMobile || responsive.hideOnMobile || responsive.hideOnDesktop) && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpenResp((v) => !v)}
              className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              {openResp ? <Minus size={13} /> : <Plus size={13} />}
            </button>
          </div>

          {openResp && (
            <div className="flex flex-col gap-2 mt-1">
              <label className="flex flex-col gap-1 text-[10.5px] text-[var(--text-2)]">
                HTML Tag
                <select
                  value={node.tag || "div"}
                  onChange={(e) => patchNode(node.id, { tag: e.target.value === "div" ? undefined : e.target.value })}
                  className="h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] outline-none cursor-pointer"
                >
                  {SEMANTIC_TAGS.map((t) => (
                    <option key={t} value={t}>&lt;{t}&gt;</option>
                  ))}
                </select>
              </label>

              {node.tag === "form" && (
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface-content)] p-2 flex flex-col gap-1.5">
                  <input
                    type="text"
                    placeholder="Formspree / Webhook URL (optional)"
                    value={formConfig.actionUrl || ""}
                    onChange={(e) => patchNode(node.id, { formConfig: { ...formConfig, actionUrl: e.target.value } })}
                    className="h-7 rounded border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-xs text-[var(--text-1)] outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Success message"
                    value={formConfig.successMessage || ""}
                    onChange={(e) => patchNode(node.id, { formConfig: { ...formConfig, successMessage: e.target.value } })}
                    className="h-7 rounded border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-xs text-[var(--text-1)] outline-none"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-[11px] text-[var(--text-2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(responsive.stackOnMobile)}
                  onChange={(e) => updateResponsive({ stackOnMobile: e.target.checked })}
                  className="accent-indigo-500"
                />
                <span>Stack row on mobile (&le;768px)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[var(--text-2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(responsive.hideOnMobile)}
                  onChange={(e) => updateResponsive({ hideOnMobile: e.target.checked })}
                  className="accent-indigo-500"
                />
                <span>Hide on mobile (&le;768px)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[var(--text-2)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(responsive.hideOnDesktop)}
                  onChange={(e) => updateResponsive({ hideOnDesktop: e.target.checked })}
                  className="accent-indigo-500"
                />
                <span>Hide on desktop (&gt;768px)</span>
              </label>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function LinkSection({ node, patchNode, pages = [] }) {
  const link = node?.link && typeof node.link === "object" ? node.link : null;
  const hasUrl = Boolean(link?.url && String(link.url).trim());
  const [expanded, setExpanded] = useState(hasUrl);
  const [urlInput, setUrlInput] = useState(link?.url || "");

  useEffect(() => {
    setUrlInput(link?.url || "");
    if (link?.url) setExpanded(true);
  }, [node?.id, link?.url]);

  const commitUrl = (rawUrl, nextTarget) => {
    const trimmed = String(rawUrl ?? "").trim();
    if (!trimmed) {
      patchNode(node.id, { link: null });
      return;
    }
    patchNode(node.id, {
      link: {
        url: trimmed,
        target: nextTarget || link?.target || "_blank",
      },
    });
  };

  if (!expanded && !hasUrl) {
    return (
      <div className="border-b border-[var(--line)] pb-1">
        <div
          onClick={() => setExpanded(true)}
          className="group flex h-9 items-center justify-between text-xs cursor-pointer select-none"
        >
          <span className="font-normal text-[var(--text-1)] group-hover:text-black dark:group-hover:text-white">
            Link
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
            }}
            className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)] transition-colors cursor-pointer"
            title="Add clickable link"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
    );
  }

  const targetVal = link?.target === "_self" ? "_self" : "_blank";
  const realPages = (pages || []).filter((p) => !p.isDivider);

  return (
    <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
      <div className="flex h-9 items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-1)]">
          <Link2 size={13} className="text-[#146EE6]" />
          <span>Link</span>
        </span>
        <button
          type="button"
          title="Remove link"
          onClick={() => {
            setUrlInput("");
            setExpanded(false);
            patchNode(node.id, { link: null });
          }}
          className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-2)] hover:text-[#DC2626] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <input
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onBlur={() => commitUrl(urlInput)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitUrl(urlInput);
              e.currentTarget.blur();
            }
          }}
          placeholder="https://example.com or /pricing"
          className="h-7 w-full rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] placeholder:text-[var(--text-3)] outline-none focus:border-[#146EE6]"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => commitUrl(urlInput || "https://", "_blank")}
              className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
                targetVal === "_blank"
                  ? "bg-[#146EE6] text-white"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              New tab
            </button>
            <button
              type="button"
              onClick={() => commitUrl(urlInput || "https://", "_self")}
              className={`px-2 py-0.5 rounded-[4px] font-medium transition-colors cursor-pointer ${
                targetVal === "_self"
                  ? "bg-[#146EE6] text-white"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              Same tab
            </button>
          </div>

          {realPages.length > 1 && (
            <select
              value={urlInput.startsWith("#page:") ? urlInput : ""}
              onChange={(e) => {
                const v = e.target.value;
                if (v) {
                  setUrlInput(v);
                  commitUrl(v, "_self");
                }
              }}
              className="h-6 max-w-[110px] rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 text-[10px] text-[var(--text-2)] outline-none focus:border-[#146EE6]"
              title="Jump to page"
            >
              <option value="">Page jump…</option>
              {realPages.map((p) => (
                <option key={p.id} value={`#page:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </div>
  );
}

// Other Styles Section — shows custom CSS name with value + active checkbox + add row
// Matches Reference Screenshot media_1793923212535_88a7f8ef.png
// ---------------------------------------------------------------------------
const IGNORED_OTHER_STYLE_PROPS = new Set([
  "display", "position", "top", "right", "bottom", "left", "inset",
  "inset-block", "inset-block-start", "inset-block-end",
  "inset-inline", "inset-inline-start", "inset-inline-end",
  "width", "height", "inline-size", "block-size", "box-sizing",
  "background-color", "background-image", "background",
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
  "border-radius",
  "box-shadow", "opacity", "mix-blend-mode", "overflow",
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "margin-block", "margin-block-start", "margin-block-end",
  "margin-inline", "margin-inline-start", "margin-inline-end",
  "flex", "flex-grow", "flex-shrink", "flex-basis",
  "flex-direction", "flex-wrap", "flex-flow",
  "gap", "row-gap", "column-gap", "justify-content", "align-items", "align-content",
  "justify-items", "place-content", "place-items",
  "grid", "grid-area", "grid-auto-columns", "grid-auto-flow", "grid-auto-rows",
  "grid-column", "grid-column-end", "grid-column-gap", "grid-column-start",
  "grid-gap", "grid-row", "grid-row-end", "grid-row-gap", "grid-row-start",
  "grid-template", "grid-template-areas", "grid-template-columns", "grid-template-rows",
  "justify-self", "align-self", "place-self",
  "font-family", "font-size", "font-weight", "font-style", "line-height",
  "color", "text-align", "z-index",
  "unicode-bidi", "appearance", "-webkit-appearance", "-moz-appearance",
  "scrollbar-width", "scrollbar-color",
  "outline", "outline-color", "outline-style", "outline-width", "outline-offset",
  "caret-color",
  "column-rule", "column-rule-color", "column-rule-style", "column-rule-width",
  "row-rule", "row-rule-color", "row-rule-style", "row-rule-width",
  "-webkit-text-fill-color", "-webkit-text-stroke-color",
]);

function OtherStylesSection({ node, patchStyle, patchNode }) {
  const style = node?.style ?? {};
  // Merge style.customCss with any existing node.rawStyle entries so only genuine unhandled styles are shown
  const rawCustom = useMemo(() => {
    const out = {};
    if (node?.rawStyle && typeof node.rawStyle === "object") {
      for (const [k, v] of Object.entries(node.rawStyle)) {
        if (!isIgnoredOtherStyle(k, v)) {
          out[k] = { value: String(v), enabled: true };
        }
      }
    }
    if (style.customCss && typeof style.customCss === "object") {
      for (const [k, raw] of Object.entries(style.customCss)) {
        const val = typeof raw === "object" && raw !== null ? raw.value : raw;
        if (!isIgnoredOtherStyle(k, val)) {
          out[k] = raw;
        }
      }
    }
    return out;
  }, [style.customCss, node?.rawStyle]);

  const [addingRow, setAddingRow] = useState(false);
  const [newProp, setNewProp] = useState("");
  const [newVal, setNewVal] = useState("");
  const propInputRef = useRef(null);

  useEffect(() => {
    if (addingRow && propInputRef.current) propInputRef.current.focus();
  }, [addingRow]);

  const commitAdd = () => {
    const p = newProp.trim();
    const v = newVal.trim();
    if (!p || !v) {
      setAddingRow(false);
      setNewProp("");
      setNewVal("");
      return;
    }
    const nextCustom = {
      ...(node.style?.customCss || {}),
      ...rawCustom,
      [p]: { value: v, enabled: true },
    };
    if (patchNode) {
      patchNode(node.id, {
        style: {
          ...(node.style || {}),
          customCss: nextCustom,
        },
      });
    } else {
      patchStyle({ customCss: nextCustom });
    }
    setNewProp("");
    setNewVal("");
    setAddingRow(false);
  };

  const toggleEntry = (key) => {
    const curr = rawCustom[key];
    const val = typeof curr === "object" && curr !== null ? curr.value : curr;
    const isEnabled = typeof curr === "object" && curr !== null ? curr.enabled !== false : true;
    const nextCustom = {
      ...(node.style?.customCss || {}),
      ...rawCustom,
      [key]: { value: val, enabled: !isEnabled },
    };
    if (patchNode) {
      patchNode(node.id, {
        style: {
          ...(node.style || {}),
          customCss: nextCustom,
        },
      });
    } else {
      patchStyle({ customCss: nextCustom });
    }
  };

  const removeEntry = (key) => {
    const nextRaw = { ...(node.rawStyle || {}) };
    delete nextRaw[key];
    const nextCustom = { ...(node.style?.customCss || {}) };
    delete nextCustom[key];

    const patch = {
      rawStyle: Object.keys(nextRaw).length ? nextRaw : undefined,
      style: {
        ...(node.style || {}),
        customCss: Object.keys(nextCustom).length ? nextCustom : undefined,
      },
    };
    if (patchNode) {
      patchNode(node.id, patch);
    } else {
      patchStyle({ customCss: Object.keys(nextCustom).length ? nextCustom : undefined });
    }
  };

  const entries = Object.entries(rawCustom);

  return (
    <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
      {/* Header matching Screenshot media_1793923212535_88a7f8ef.png */}
      <div className="flex h-9 items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text-1)]">Other styles</span>
        <button
          type="button"
          title="Add style property"
          onClick={() => setAddingRow(true)}
          className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)] transition-colors cursor-pointer"
        >
          <Plus size={14} />
        </button>
      </div>

      {/* Existing entries with Checkboxes (matching screenshot) */}
      {entries.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          {entries.map(([key, raw]) => {
            const val = typeof raw === "object" && raw !== null ? raw.value : raw;
            const isEnabled = typeof raw === "object" && raw !== null ? raw.enabled !== false : true;

            return (
              <div
                key={key}
                className="group flex items-center justify-between gap-2 px-1 py-0.5 rounded-md hover:bg-[var(--surface-hover)] transition-colors"
              >
                <div
                  onClick={() => toggleEntry(key)}
                  className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
                >
                  {/* Rounded square checkbox with checkmark matching screenshot */}
                  <div
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      isEnabled
                        ? "border-[#A1A1AA] dark:border-[#52525B] bg-white dark:bg-[#2C2C2E] text-[#18181B] dark:text-white"
                        : "border-[#D4D4D8] dark:border-[#3F3F46] bg-transparent"
                    }`}
                  >
                    {isEnabled && <Check size={11} strokeWidth={2.5} />}
                  </div>

                  <span
                    className={`font-mono text-xs truncate ${
                      isEnabled
                        ? "text-[#18181B] dark:text-[#EDEDED]"
                        : "text-[#A1A1AA] line-through opacity-60"
                    }`}
                  >
                    <span>{key}</span>
                    <span className="text-[#71717A]">: </span>
                    <span>{val}</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeEntry(key);
                  }}
                  className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex h-5 w-5 items-center justify-center rounded text-[var(--text-3)] hover:text-red-400 hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                  title={`Remove ${key}`}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add row with 2 inputs: property name and value */}
      {addingRow && (
        <div className="flex items-center gap-1.5 mt-2">
          <input
            ref={propInputRef}
            type="text"
            value={newProp}
            onChange={(e) => setNewProp(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitAdd();
              if (e.key === "Escape") {
                setAddingRow(false);
                setNewProp("");
                setNewVal("");
              }
            }}
            placeholder="margin-left"
            className="flex-1 h-7 min-w-0 rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-mono text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--text-2)]"
          />
          <input
            type="text"
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitAdd();
              if (e.key === "Escape") {
                setAddingRow(false);
                setNewProp("");
                setNewVal("");
              }
            }}
            placeholder="auto"
            className="flex-1 h-7 min-w-0 rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-mono text-[var(--text-1)] placeholder:text-[var(--text-3)] focus:outline-none focus:border-[var(--text-2)]"
          />
          <button
            type="button"
            onClick={commitAdd}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
            title="Add"
          >
            <Check size={12} />
          </button>
          <button
            type="button"
            onClick={() => {
              setAddingRow(false);
              setNewProp("");
              setNewVal("");
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-transparent text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors cursor-pointer"
            title="Cancel"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Empty state hint */}
      {entries.length === 0 && !addingRow && (
        <p className="text-[11px] text-[var(--text-3)] pt-1 px-1">
          No other styles. Click + to add custom CSS.
        </p>
      )}
    </div>
  );
}

function ExportSection({ node, doc }) {
  const showToast = useEditorStore((s) => s.showToast);
  const containerRef = useRef(null);

  // States
  const [scaleOption, setScaleOption] = useState("2x");
  const [format, setFormat] = useState("PNG");
  const [suffix, setSuffix] = useState("@2x");
  const [colorSpace, setColorSpace] = useState("sRGB");
  const [componentUseClient, setComponentUseClient] = useState(true);
  const [busy, setBusy] = useState(false);

  // Menu open states
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [scaleMenuOpen, setScaleMenuOpen] = useState(false);
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Trigger button refs (for getBoundingClientRect)
  const scaleTriggerRef = useRef(null);
  const formatTriggerRef = useRef(null);
  const copyTriggerRef = useRef(null);
  const settingsTriggerRef = useRef(null);

  // Fixed-position coords for each floating panel
  const [scaleCoords, setScaleCoords] = useState(null);
  const [formatCoords, setFormatCoords] = useState(null);
  const [copyCoords, setCopyCoords] = useState(null);
  const [settingsCoords, setSettingsCoords] = useState(null);

  // Compute coords when a menu opens — place above button if not enough room below
  useLayoutEffect(() => {
    if (scaleMenuOpen && scaleTriggerRef.current) {
      const r = scaleTriggerRef.current.getBoundingClientRect();
      const menuH = 280;
      const y = (r.top - menuH - 4) > 12 ? r.top - menuH - 4 : r.bottom + 4;
      setScaleCoords({ x: r.left, y, width: Math.max(r.width, 112) });
    }
  }, [scaleMenuOpen]);

  useLayoutEffect(() => {
    if (formatMenuOpen && formatTriggerRef.current) {
      const r = formatTriggerRef.current.getBoundingClientRect();
      const menuH = 340;
      const y = (r.top - menuH - 4) > 12 ? r.top - menuH - 4 : r.bottom + 4;
      setFormatCoords({ x: r.left, y, width: Math.max(r.width, 180) });
    }
  }, [formatMenuOpen]);

  useLayoutEffect(() => {
    if (copyMenuOpen && copyTriggerRef.current) {
      const r = copyTriggerRef.current.getBoundingClientRect();
      const menuH = 240;
      let y = r.bottom + 4;
      if (y + menuH > window.innerHeight - 12) y = Math.max(12, r.top - menuH - 4);
      // right-align the menu
      setCopyCoords({ right: window.innerWidth - r.right, y });
    }
  }, [copyMenuOpen]);

  useLayoutEffect(() => {
    if (settingsOpen && settingsTriggerRef.current) {
      const r = settingsTriggerRef.current.getBoundingClientRect();
      const menuH = 240;
      const menuW = 270;
      let y = r.bottom + 4;
      if (y + menuH > window.innerHeight - 12) y = Math.max(12, r.top - menuH - 4);
      setSettingsCoords({ right: window.innerWidth - r.right, y, width: menuW });
    }
  }, [settingsOpen]);

  // Close menus on click outside
  useEffect(() => {
    if (!copyMenuOpen && !scaleMenuOpen && !formatMenuOpen && !settingsOpen) return;
    const handleClickOutside = (e) => {
      // Allow clicks inside portal menus (they're outside containerRef in the DOM)
      if (e.target.closest("[data-export-menu]")) return;
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setCopyMenuOpen(false);
        setScaleMenuOpen(false);
        setFormatMenuOpen(false);
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [copyMenuOpen, scaleMenuOpen, formatMenuOpen, settingsOpen]);

  const exportImage = async (overrideFormat) => {
    if (!node) return;
    setBusy(true);
    const activeFmt = (overrideFormat || format).toUpperCase();
    const effectiveSuffix = suffix ?? "";
    try {
      if (activeFmt === "JSX") {
        const code = nodeToReactJsx(node, doc, { useClient: componentUseClient });
        const blob = new Blob([code], { type: "text/javascript;charset=utf-8" });
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.jsx`;
        downloadUrl(blob, name);
        showToast({ message: `Exported ${name}` });
        return;
      }

      if (activeFmt === "TSX") {
        const code = nodeToReactTsx(node, doc, { useClient: componentUseClient });
        const blob = new Blob([code], { type: "text/typescript;charset=utf-8" });
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.tsx`;
        downloadUrl(blob, name);
        showToast({ message: `Exported ${name}` });
        return;
      }

      if (activeFmt === "ASTRO") {
        const code = nodeToAstro(node, doc);
        const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.astro`;
        downloadUrl(blob, name);
        showToast({ message: `Exported ${name}` });
        return;
      }

      if (activeFmt === "HTML") {
        const htmlDoc = nodeToHtmlDocument(node, doc);
        const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.html`;
        downloadUrl(blob, name);
        showToast({ message: `Exported ${name}` });
        return;
      }

      if (activeFmt === "SVG") {
        const svgData = await rasteriseSvg(node, doc);
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.svg`;
        downloadUrl(svgData, name);
        showToast({ message: `Exported ${name}` });
        return;
      }

      // Resolve background color if node or frame has one
      let bg = undefined;
      const fills = node.style?.fills?.length ? node.style.fills : (node.style?.fill ? [node.style.fill] : []);
      const visibleFills = fills.filter((f) => f && f.visible !== false && !f.hidden);
      const solidFill = visibleFills.find((f) => f.kind === "solid" || (!f.kind && f.color) || f.kind === "token");
      if (solidFill) {
        bg = resolvePaintColor(solidFill, doc?.tokens) || solidFill.color;
      } else if (node.type === "frame" && visibleFills.length === 0) {
        bg = "#FFFFFF";
      }

      const scaleRatio = computeScaleRatio(scaleOption, node);
      const canvas = await rasteriseNode(node, scaleRatio, doc);
      let out = canvas;

      if (activeFmt === "JPG" || activeFmt === "JPEG") {
        out = document.createElement("canvas");
        out.width = canvas.width;
        out.height = canvas.height;
        const ctx = out.getContext("2d", colorSpace === "Display P3" ? { colorSpace: "display-p3" } : undefined);
        ctx.fillStyle = bg || "#FFFFFF";
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(canvas, 0, 0);
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.jpg`;
        downloadUrl(out.toDataURL("image/jpeg", 0.95), name);
        showToast({ message: `Exported ${name}` });
      } else if (activeFmt === "AVIF") {
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.avif`;
        const avifUrl = canvas.toDataURL("image/avif", 0.95);
        if (avifUrl.startsWith("data:image/avif")) {
          downloadUrl(avifUrl, name);
        } else {
          downloadUrl(canvas.toDataURL("image/webp", 0.95), `${slugify(node.name || "frame")}${effectiveSuffix}.webp`);
        }
        showToast({ message: `Exported ${name}` });
      } else if (activeFmt === "WEBP") {
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.webp`;
        downloadUrl(canvas.toDataURL("image/webp", 0.95), name);
        showToast({ message: `Exported ${name}` });
      } else if (activeFmt === "PDF") {
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.pdf`;
        const pdfBlob = canvasToPdfBlob(canvas);
        downloadUrl(pdfBlob, name);
        showToast({ message: `Exported ${name}` });
      } else {
        const name = `${slugify(node.name || "frame")}${effectiveSuffix}.png`;
        let outCanvas = canvas;
        if (node.type === "frame" && bg) {
          outCanvas = document.createElement("canvas");
          outCanvas.width = canvas.width;
          outCanvas.height = canvas.height;
          const octx = outCanvas.getContext("2d");
          octx.fillStyle = bg;
          octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
          octx.drawImage(canvas, 0, 0);
        }
        downloadUrl(outCanvas.toDataURL("image/png"), name);
        showToast({ message: `Exported ${name}` });
      }
    } catch (err) {
      showToast({ message: `Export failed: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async (kind, generate, label) => {
    try {
      await navigator.clipboard.writeText(generate(node, doc));
      showToast({ message: `${label} copied to clipboard` });
    } catch {
      showToast({
        message: "Clipboard access denied. Allow clipboard permissions and try again.",
      });
    }
  };

  const copyPng = async () => {
    setBusy(true);
    try {
      const canvas = await rasteriseNode(node, 1, doc);
      const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("rasterise failed");
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
        showToast({ message: "PNG copied to clipboard" });
      } catch {
        const name = `${slugify(node.name || "frame")}@1x.png`;
        downloadUrl(canvas.toDataURL("image/png"), name);
        showToast({
          message: `Clipboard blocked — ${name} downloaded instead`,
        });
      }
    } catch (err) {
      showToast({ message: `Copy PNG failed: ${err.message}` });
    } finally {
      setBusy(false);
    }
  };

  // Keyboard shortcut listener
  useEffect(() => {
    if (!node) return;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "e" || e.key === "E")) {
        e.preventDefault();
        exportImage();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "c" || e.key === "C")) {
        e.preventDefault();
        copyPng();
      } else if (e.altKey && (e.key === "t" || e.key === "T")) {
        e.preventDefault();
        copyCode("tailwind", nodeToTailwind, "Tailwind");
      } else if (e.altKey && (e.key === "r" || e.key === "R")) {
        e.preventDefault();
        copyCode("react", nodeToReact, "React CSS");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [node, doc, scaleOption, format, suffix, colorSpace]);

  if (!node) {
    return (
      <Section title="Export">
        <p className="text-[var(--type-micro)] text-[var(--text-2)]">
          Select a frame or element to export it, or copy it as CSS /
          Tailwind / React.
        </p>
      </Section>
    );
  }

  const handleSelectScale = (val) => {
    setScaleOption(val);
    setSuffix(`@${val}`);
    setScaleMenuOpen(false);
  };

  const handleSelectFormat = (fmt) => {
    setFormat(fmt);
    setFormatMenuOpen(false);
  };

  return (
    <div ref={containerRef} className="relative border-b border-[var(--line)] pb-3 select-none">
      {/* Header */}
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Export</span>
        <div className="relative flex items-center gap-1">
          {/* Copy Dropdown Button */}
          <button
            type="button"
            ref={copyTriggerRef}
            onClick={() => setCopyMenuOpen(!copyMenuOpen)}
            className="flex h-6 items-center gap-0.5 rounded-[var(--radius-md)] border border-transparent px-1.5 text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)] transition-colors cursor-pointer"
            title="Copy options"
          >
            <Copy size={12} />
            <ChevronDown size={11} />
          </button>

          {/* Plus Button */}
          <button
            type="button"
            onClick={() => exportImage()}
            className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)] transition-colors cursor-pointer"
            title="Export"
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {/* Row 1: Controls */}
      <div className="flex flex-col gap-2">
        <div className="relative flex items-center gap-1.5">
          {/* Scale Dropdown */}
          <div className="relative flex-1">
            <button
              type="button"
              ref={scaleTriggerRef}
              onClick={() => { setScaleMenuOpen(!scaleMenuOpen); setFormatMenuOpen(false); }}
              className="w-full flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1.5">
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" className="text-[var(--text-2)] shrink-0">
                  <path d="M10 2h4v4M14 2L9 7M6 14H2v-4M2 14l5-5" />
                </svg>
                <span className="font-medium">{scaleOption}</span>
              </div>
              <ChevronDown size={11} className="text-[var(--text-2)] shrink-0" />
            </button>
          </div>

          {/* Format Dropdown */}
          <div className="relative flex-1">
            <button
              type="button"
              ref={formatTriggerRef}
              onClick={() => { setFormatMenuOpen(!formatMenuOpen); setScaleMenuOpen(false); }}
              className="w-full flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2.5 text-xs text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer"
            >
              <span className="font-medium uppercase">{format}</span>
              <ChevronDown size={11} className="text-[var(--text-2)] shrink-0" />
            </button>
          </div>

          {/* Settings icon */}
          <button
            type="button"
            ref={settingsTriggerRef}
            onClick={() => setSettingsOpen(!settingsOpen)}
            className={`flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] border transition-colors cursor-pointer shrink-0 ${
              settingsOpen
                ? "border-[var(--line)] bg-[var(--surface-hover)] text-[var(--text-1)]"
                : "border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)]"
            }`}
            title="Export settings"
          >
            <svg width="13" height="13" viewBox="0 0 12 12" fill="currentColor">
              <path d="M3 9.5H2V12H3V9.5Z" />
              <path d="M10 6.5H9V12H10V6.5Z" />
              <path d="M10 0H9V2.5H10V0Z" />
              <path d="M3 0H2V5.5H3V0Z" />
              <path fill="none" stroke="currentColor" d="M2.5 9.5C3.6 9.5 4.5 8.6 4.5 7.5C4.5 6.4 3.6 5.5 2.5 5.5C1.4 5.5 0.5 6.4 0.5 7.5C0.5 8.6 1.4 9.5 2.5 9.5Z" />
              <path fill="none" stroke="currentColor" d="M9.5 6.5C10.6 6.5 11.5 5.6 11.5 4.5C11.5 3.4 10.6 2.5 9.5 2.5C8.4 2.5 7.5 3.4 7.5 4.5C7.5 5.6 8.4 6.5 9.5 6.5Z" />
            </svg>
          </button>

          {/* Minus / reset */}
          <button
            type="button"
            onClick={() => { setScaleOption("1x"); setFormat("PNG"); setSuffix("@1x"); showToast({ message: "Export settings reset" }); }}
            className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] border border-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--line)] transition-colors cursor-pointer shrink-0"
            title="Reset export settings"
          >
            <Minus size={13} />
          </button>
        </div>

        {/* Full width Export button */}
        <button
          type="button"
          onClick={() => exportImage()}
          disabled={busy}
          className="w-full flex h-[var(--row-field-h)] items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-xs font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors shadow-2xs cursor-pointer gap-2 disabled:opacity-50"
        >
          <span>{busy ? "Exporting..." : "Export"}</span>
          <span className="text-[11px] text-[var(--text-2)] font-normal">Ctrl + Shift + E</span>
        </button>
      </div>

      {/* ── Portals: all floating menus rendered at document.body to escape overflow:hidden ── */}
      {typeof window !== "undefined" && (
        <>
          {/* Scale menu */}
          {scaleMenuOpen && scaleCoords && createPortal(
            <div
              data-export-menu="true"
              style={{ position: "fixed", top: scaleCoords.y, left: scaleCoords.x, width: scaleCoords.width, zIndex: 10010 }}
              className="rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] text-[#18181B] dark:text-[#EDEDED] p-1 shadow-2xl max-h-72 overflow-y-auto animate-in fade-in zoom-in-95 duration-100 select-none"
            >
              {["0.5x", "1x", "2x", "3x", "4x"].map((val) => (
                <button key={val} type="button" onClick={() => handleSelectScale(val)}
                  className="flex w-full items-center px-2 py-1 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{scaleOption === val && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{val}</span>
                </button>
              ))}
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              {["720p", "1080p", "1440p", "2160p"].map((val) => (
                <button key={val} type="button" onClick={() => handleSelectScale(val)}
                  className="flex w-full items-center px-2 py-1 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{scaleOption === val && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{val}</span>
                </button>
              ))}
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              {["512w", "512h"].map((val) => (
                <button key={val} type="button" onClick={() => handleSelectScale(val)}
                  className="flex w-full items-center px-2 py-1 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{scaleOption === val && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{val}</span>
                </button>
              ))}
            </div>,
            document.body
          )}

          {/* Format menu */}
          {formatMenuOpen && formatCoords && createPortal(
            <div
              data-export-menu="true"
              style={{ position: "fixed", top: formatCoords.y, left: formatCoords.x, width: Math.max(formatCoords.width, 180), zIndex: 10010 }}
              className="rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] text-[#18181B] dark:text-[#EDEDED] p-1 shadow-2xl animate-in fade-in zoom-in-95 duration-100 select-none max-h-80 overflow-y-auto"
            >
              <div className="px-2 py-1 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Raster Images</div>
              {["PNG", "JPG", "AVIF", "WebP"].map((fmt) => (
                <button key={fmt} type="button" onClick={() => handleSelectFormat(fmt)}
                  className="flex w-full items-center px-2.5 py-1.5 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{format === fmt && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{fmt}</span>
                </button>
              ))}
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              <div className="px-2 py-1 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Vectors & Documents</div>
              {["SVG", "PDF", "HTML"].map((fmt) => (
                <button key={fmt} type="button" onClick={() => handleSelectFormat(fmt)}
                  className="flex w-full items-center px-2.5 py-1.5 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{format === fmt && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{fmt}</span>
                </button>
              ))}
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              <div className="px-2 py-1 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Components</div>
              {[
                { id: "JSX", label: "React / Next.js (JSX)", ext: ".jsx" },
                { id: "TSX", label: "React / Next.js (TSX)", ext: ".tsx" },
                { id: "ASTRO", label: "Astro (.astro)", ext: ".astro" },
              ].map(({ id, label }) => (
                <button key={id} type="button" onClick={() => handleSelectFormat(id)}
                  className="flex w-full items-center px-2.5 py-1.5 text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] rounded-md cursor-pointer transition-colors text-left font-medium">
                  <span className="w-4 flex items-center justify-center shrink-0 mr-1.5">{format === id && <Check size={12} className="text-[#0D99FF]" />}</span>
                  <span>{label}</span>
                </button>
              ))}
            </div>,
            document.body
          )}

          {/* Copy menu */}
          {copyMenuOpen && copyCoords && createPortal(
            <div
              data-export-menu="true"
              style={{ position: "fixed", top: copyCoords.y, right: copyCoords.right, zIndex: 10010 }}
              className="w-56 rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] text-[#18181B] dark:text-[#EDEDED] p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-100 select-none"
            >
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyPng(); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as PNG</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">Ctrl + Shift + C</span>
              </button>
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              <div className="px-2 py-0.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Components</div>
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyCode("jsx", (n, d) => nodeToReactJsx(n, d, { useClient: componentUseClient }), "React / Next.js JSX"); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as Next.js JSX</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">.jsx</span>
              </button>
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyCode("tsx", (n, d) => nodeToReactTsx(n, d, { useClient: componentUseClient }), "React / Next.js TSX"); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as Next.js TSX</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">.tsx</span>
              </button>
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyCode("astro", nodeToAstro, "Astro Component"); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as Astro</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">.astro</span>
              </button>
              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
              <div className="px-2 py-0.5 text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Snippets</div>
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyCode("tailwind", nodeToTailwind, "Tailwind"); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as Tailwind</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">Alt + T</span>
              </button>
              <button type="button" onClick={() => { setCopyMenuOpen(false); copyCode("react", nodeToReact, "React CSS"); }}
                className="flex w-full items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-[#18181B] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-left">
                <span className="font-medium">Copy as React CSS</span>
                <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA] font-mono">Alt + R</span>
              </button>
            </div>,
            document.body
          )}

          {/* Settings popover */}
          {settingsOpen && settingsCoords && createPortal(
            <div
              data-export-menu="true"
              style={{ position: "fixed", top: settingsCoords.y, right: settingsCoords.right, width: settingsCoords.width, zIndex: 10010 }}
              className="rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] text-[#18181B] dark:text-[#EDEDED] p-3 shadow-2xl animate-in fade-in zoom-in-95 duration-100 select-none"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#E4E4E7] dark:border-[#2E2E32]">
                <span className="text-xs font-semibold text-[#18181B] dark:text-white">Export Settings</span>
                <button type="button" onClick={() => setSettingsOpen(false)}
                  className="flex h-5 w-5 items-center justify-center rounded text-[#71717A] hover:text-[#18181B] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer">
                  <X size={13} />
                </button>
              </div>
              <div className="flex flex-col gap-2.5 pt-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#71717A] dark:text-[#A1A1AA]">File suffix</span>
                  <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="@2x"
                    className="h-7 w-28 rounded-md border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#141414] px-2 text-xs text-[#18181B] dark:text-[#EDEDED] focus:outline-none focus:border-[#0D99FF] font-mono" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#71717A] dark:text-[#A1A1AA]">Color space</span>
                  <div className="relative">
                    <select value={colorSpace} onChange={(e) => setColorSpace(e.target.value)}
                      className="h-7 w-28 rounded-md border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#141414] pl-2 pr-6 text-xs text-[#18181B] dark:text-[#EDEDED] focus:outline-none focus:border-[#0D99FF] cursor-pointer appearance-none">
                      <option value="sRGB">sRGB</option>
                      <option value="Display P3">Display P3</option>
                    </select>
                    <ChevronDown size={11} className="absolute right-2 top-2 text-[#71717A] pointer-events-none" />
                  </div>
                </div>

                <div className="my-0.5 border-t border-[#E4E4E7] dark:border-[#2E2E32]" />
                <div className="text-[10px] font-semibold text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-wider">Component Options</div>

                <div className="flex items-center justify-between">
                  <span className="text-[#71717A] dark:text-[#A1A1AA]">Component</span>
                  <div className="flex items-center gap-1 bg-[#F4F4F5] dark:bg-[#141414] p-0.5 rounded-lg border border-[#E4E4E7] dark:border-[#2E2E32]">
                    {[
                      { id: "JSX", label: "JSX" },
                      { id: "TSX", label: "TSX" },
                      { id: "ASTRO", label: "Astro" },
                    ].map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => { setFormat(id); }}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                          format === id
                            ? "bg-[#0D99FF] text-white shadow-2xs"
                            : "text-[#71717A] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={componentUseClient}
                    onChange={(e) => setComponentUseClient(e.target.checked)}
                    className="rounded border-[#E4E4E7] text-[#0D99FF] focus:ring-0 cursor-pointer"
                  />
                  <span className="text-[11px] text-[#18181B] dark:text-[#EDEDED]">
                    Include <code className="font-mono text-[#0D99FF]">&quot;use client&quot;</code> directive
                  </span>
                </label>
              </div>
            </div>,
            document.body
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Flex panel (frame with flex layout selected)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Path section (M4): the bézier stroke + open/closed state. The Fill
// section above covers the fill (only visible when the path is closed).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Stroke Position Dropdown (Above fill / Below fill matching exact design)
// ---------------------------------------------------------------------------

function StrokePositionDropdown({ value = "above", onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onMouseDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) {
      window.addEventListener("mousedown", onMouseDown);
      return () => window.removeEventListener("mousedown", onMouseDown);
    }
  }, [open]);

  const isAbove = value === "above";

  return (
    <div className="relative flex-1" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-[var(--row-field-h)] w-full items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-xs font-normal text-[var(--text-1)] hover:border-[var(--text-2)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[var(--text-2)] shrink-0 flex items-center">
            {/* 2 stacked diamond layers icon matching Image 1 & 2 */}
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M8 2L14 5.5L8 9L2 5.5L8 2Z" />
              <path d="M2 9.5L8 13L14 9.5" />
            </svg>
          </span>
          <span className="truncate text-xs">{isAbove ? "Above fill" : "Below fill"}</span>
        </div>
        <ChevronDown size={11} className="text-[var(--text-2)] shrink-0 ml-1" />
      </button>

      {open && (() => {
        const r = ref.current?.getBoundingClientRect();
        const openUp = typeof window !== "undefined" && r && (window.innerHeight - r.bottom < 120) && (r.top > 120);
        return (
          <div className={`absolute left-0 z-50 flex w-36 flex-col rounded-xl border border-[#E4E4E7] dark:border-[var(--line)] bg-white dark:bg-[#1E1E1E] p-1 text-xs shadow-xl animate-in fade-in zoom-in-95 duration-100 ${
            openUp ? "bottom-full mb-1" : "top-full mt-1"
          }`}>
            <button
              type="button"
              onClick={() => {
                onChange("above");
                setOpen(false);
              }}
              className={`flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                isAbove
                  ? "bg-[#388BFD] font-medium text-white"
                  : "text-[#1F1F1F] dark:text-zinc-200 hover:bg-[#F4F4F5] dark:hover:bg-zinc-800"
              }`}
            >
              {isAbove ? <Check size={12} strokeWidth={2.5} className="shrink-0 text-white" /> : <span className="w-3 shrink-0" />}
              <span>Above fill</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChange("below");
                setOpen(false);
              }}
              className={`flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                !isAbove
                  ? "bg-[#388BFD] font-medium text-white"
                  : "text-[#1F1F1F] dark:text-zinc-200 hover:bg-[#F4F4F5] dark:hover:bg-zinc-800"
              }`}
            >
              {!isAbove ? <Check size={12} strokeWidth={2.5} className="shrink-0 text-white" /> : <span className="w-3 shrink-0" />}
              <span>Below fill</span>
            </button>
          </div>
        );
      })()}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Path section (M4): Stroke (Width + Above/Below fill + Eye + Minus + Paint)
// ---------------------------------------------------------------------------

function PathSection({ node, tokens, patchStyle, patchNode }) {
  const stroke = node.style?.stroke;
  const closed = !!node.path?.closed;

  const handleAddStroke = () => {
    patchStyle({
      stroke: {
        width: 1.2,
        position: "above",
        paint: { kind: "solid", color: "#3F3F47", alpha: 1 },
        hidden: false,
      },
    });
  };

  const handleRemoveStroke = () => {
    patchStyle({ stroke: undefined });
  };

  const patchStroke = (p) => {
    const updated = { ...(stroke || {}), ...p };
    patchStyle({ stroke: updated });
  };

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      {!stroke ? (
        <div
          onClick={handleAddStroke}
          className="flex h-9 shrink-0 items-center justify-between text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
        >
          <span className="font-normal group-hover:text-black dark:group-hover:text-white">Stroke</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleAddStroke();
            }}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
            title="Add stroke"
          >
            <Plus size={13} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex h-9 items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-1)]">Stroke</span>
          </div>

          <div className="flex flex-col gap-1.5">
            {/* Row 1: Width scrubbable + Position dropdown + Eye + Minus */}
            <div className="flex items-center gap-1.5">
              {/* Width scrubbable input */}
              <div className="w-24 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
                <span
                  className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
                  title="Scrub width"
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    startScrubbing(
                      e,
                      stroke.width ?? 1.2,
                      (v) => patchStroke({ width: Math.max(0, Math.round(v * 10) / 10) }),
                      { min: 0, step: 0.1 }
                    );
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                    <line x1="1" y1="2.5" x2="11" y2="2.5" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="1" y1="6" x2="11" y2="6" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="1" y1="9.5" x2="11" y2="9.5" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </span>
                <input
                  type="text"
                  value={stroke.width ?? 1.2}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    patchStroke({ width: isNaN(val) ? 0 : val });
                  }}
                  className="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text font-mono"
                />
              </div>

              {/* Position dropdown: Above fill / Below fill */}
              <StrokePositionDropdown
                value={stroke.position ?? "above"}
                onChange={(position) => patchStroke({ position })}
              />

              {/* Eye visibility */}
              <button
                type="button"
                onClick={() => patchStroke({ hidden: !stroke.hidden })}
                className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                title={stroke.hidden ? "Show stroke" : "Hide stroke"}
              >
                {stroke.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>

              {/* Minus remove */}
              <button
                type="button"
                onClick={handleRemoveStroke}
                className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                title="Remove stroke"
              >
                <Minus size={13} />
              </button>
            </div>

            {/* Row 2: StrokePaintRow */}
            <StrokePaintRow
              paint={stroke.paint ?? { kind: "solid", color: "#3F3F47", alpha: 1 }}
              tokens={tokens}
              unified={true}
              onChange={(paint) => patchStroke({ paint })}
            />
          </div>
        </>
      )}

      {/* Path open/close toggle */}
      <div className="pt-2 flex items-center justify-between text-xs text-[var(--text-2)]">
        <button
          type="button"
          onClick={() => patchNode(node.id, { path: { ...node.path, closed: !closed } })}
          className="hover:text-[var(--text-1)] transition-colors cursor-pointer text-[11px]"
        >
          {closed ? "Open path" : "Close path"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shader section (M5): our WebGL mesh gradient — preset, four colours,
// five parameters. Picking a preset replaces colours + params wholesale;
// ANY manual edit after that flips the preset name to "custom" (spec
// pattern). Everything commits through patchNode, so a slider drag is
// one coalesced history entry like every other Inspector control.
// ---------------------------------------------------------------------------

function ShaderParamRow({ def, value, onCommit }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[52px] shrink-0 text-[var(--text-2)]">
        {def.label}
      </span>
      <input
        type="range"
        min={def.min}
        max={def.max}
        step={def.step}
        value={value}
        onChange={(e) => onCommit(Number(e.target.value))}
        className="min-w-0 flex-1"
      />
      <div className="w-[62px] shrink-0">
        <NumInput
          value={value}
          min={def.min}
          max={def.max}
          onCommit={onCommit}
        />
      </div>
    </div>
  );
}

function ShaderSection({ node, tokens = [], patchNode }) {
  const shader = node.shader ?? defaultShader();
  const params = { ...defaultShader().params, ...(shader.params ?? {}) };
  const colors = [0, 1, 2, 3].map((i) => shader.colors?.[i] ?? "#000000");
  const setShader = (next) => patchNode(node.id, { shader: next });
  const setParam = (key, value) =>
    setShader({
      ...shader,
      colors,
      preset: "custom",
      params: { ...params, [key]: value },
    });
  const setColor = (i, color) => {
    const next = [...colors];
    next[i] = color;
    setShader({ ...shader, preset: "custom", colors: next, params });
  };

  return (
    <Section title="Shader">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <select
            value={shader.preset ?? "custom"}
            onChange={(e) => {
              if (e.target.value !== "custom") {
                setShader(applyShaderPreset(e.target.value));
              }
            }}
            className={`${selectCls} min-w-0 flex-1`}
            title="Preset"
          >
            {SHADER_PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("canvastool:open-shader-modal"))}
            className="h-7 shrink-0 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-panel)] px-2 text-[var(--type-micro)] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            title="Open shader presets & gallery"
          >
            Gallery
          </button>
        </div>
        {colors.map((color, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-[52px] shrink-0 text-[var(--text-2)]">
              Colour {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <ColorRow
                color={color}
                alpha={1}
                showAlpha={false}
                onChange={(c) => setColor(i, c)}
                tokens={tokens}
                onBindToken={(tok) => setColor(i, tok.value)}
              />
            </div>
          </div>
        ))}
        {SHADER_PARAM_DEFS.map((def) => (
          <ShaderParamRow
            key={def.key}
            def={def}
            value={params[def.key]}
            onCommit={(v) => setParam(def.key, v)}
          />
        ))}
        <p className="text-[var(--type-micro)] text-[var(--text-2)]">
          Rendered with WebGL — a static mesh gradient (no animation).
          Copy-as and image export approximate it with CSS gradients.
        </p>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Guides section (M4, frames only): grid guides + vertical/horizontal
// lines, edited by field here — line guides can ALSO be dragged on
// the canvas and double-click-deleted there (depth-gap batch, see
// components/Viewport.jsx); both paths commit through patchNode.
// ---------------------------------------------------------------------------

const DEFAULT_GUIDE_COLOR = "#003880";

function GuideItem({ g, node, update, remove, tokens }) {
  const [kindMenuOpen, setKindMenuOpen] = useState(false);
  const [alignMenuOpen, setAlignMenuOpen] = useState(false);

  const kind = g.kind || "grid";
  const isGrid = kind === "grid";
  const isColumn = kind === "column";
  const isRow = kind === "row";
  const isVert = kind === "v";
  const isHoriz = kind === "h";
  const isHidden = !!g.hidden;

  const kindLabel = isColumn
    ? "Column"
    : isRow
    ? "Row"
    : isVert
    ? "Vertical"
    : isHoriz
    ? "Horizontal"
    : "Grid";

  const align = g.align || "stretch";
  const alignLabel =
    align === "stretch"
      ? "Stretch"
      : align === "start"
      ? "Start"
      : align === "center"
      ? "Center"
      : align === "end"
      ? "End"
      : "Stretch";

  return (
    <div className={`flex flex-col gap-1.5 ${isHidden ? "opacity-50" : ""}`}>
      {/* Row 1: Dropdown(s) + Eye + Minus */}
      <div className="flex items-center gap-1.5 w-full">
        {/* Type Dropdown [ G Grid ∨ ] / [ G Column ∨ ] / [ G Row ∨ ] */}
        <div className="relative flex-1 min-w-0">
          <button
            type="button"
            onClick={() => {
              setKindMenuOpen((prev) => !prev);
              setAlignMenuOpen(false);
            }}
            className="flex h-[var(--row-field-h)] w-full items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-1 shadow-2xs hover:border-[var(--text-2)] transition-colors cursor-pointer select-none"
          >
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="text-[var(--text-2)] text-xs font-semibold shrink-0">
                G
              </span>
              <span className="text-xs font-medium text-[var(--text-1)] truncate">
                {kindLabel}
              </span>
            </div>
            <ChevronDown size={11} className="text-[var(--text-2)] ml-1 shrink-0" />
          </button>

          {/* Type Dropdown Popover */}
          {kindMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setKindMenuOpen(false)} />
              <div className="absolute left-0 top-full z-40 mt-1 w-32 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface-content)] p-1 shadow-xl">
                {[
                  { key: "grid", label: "Grid" },
                  { key: "column", label: "Column" },
                  { key: "row", label: "Row" },
                ].map((item) => {
                  const isSelected = kind === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        if (item.key === "column") {
                          update(g.id, {
                            kind: "column",
                            align: g.align || "stretch",
                            size: g.size || 40,
                            count: g.count || 12,
                            margin: g.margin ?? 0,
                            gutter: g.gutter ?? 8,
                          });
                        } else if (item.key === "row") {
                          update(g.id, {
                            kind: "row",
                            align: g.align || "stretch",
                            size: g.size || 40,
                            count: g.count || 12,
                            margin: g.margin ?? 0,
                            gutter: g.gutter ?? 8,
                          });
                        } else {
                          update(g.id, {
                            kind: "grid",
                            size: g.size || 8,
                            count: g.count || 8,
                          });
                        }
                        setKindMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#3B82F6] text-white font-medium"
                          : "text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isSelected && <Check size={12} className="stroke-[2.5]" />}
                        <span className={!isSelected ? "pl-5" : ""}>{item.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Second Field in Row 1 */}
        {isGrid ? (
          /* For Grid: Size Input [ □ 8 ] */
          <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
            <ScrubbableNumberInput
              label={
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" className="text-[var(--text-2)]">
                  <rect x="2.5" y="2.5" width="11" height="11" rx="1" />
                </svg>
              }
              labelClassName="shrink-0 mr-1.5 flex items-center"
              value={g.size ?? g.count ?? 8}
              min={1}
              max={128}
              onCommit={(v) => {
                const rounded = Math.max(1, Math.round(v));
                update(g.id, { size: rounded, count: rounded });
              }}
              className="w-full flex items-center"
              inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
            />
          </div>
        ) : isColumn || isRow ? (
          /* For Column / Row: Alignment Dropdown [ A Stretch ∨ ] */
          <div className="relative flex-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                setAlignMenuOpen((prev) => !prev);
                setKindMenuOpen(false);
              }}
              className="flex h-[var(--row-field-h)] w-full items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-1 shadow-2xs hover:border-[var(--text-2)] transition-colors cursor-pointer select-none"
            >
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="text-[var(--text-2)] text-xs font-semibold shrink-0">
                  A
                </span>
                <span className="text-xs font-medium text-[var(--text-1)] truncate">
                  {alignLabel}
                </span>
              </div>
              <ChevronDown size={11} className="text-[var(--text-2)] ml-1 shrink-0" />
            </button>

            {/* Alignment Dropdown Popover */}
            {alignMenuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAlignMenuOpen(false)} />
                <div className="absolute left-0 top-full z-40 mt-1 w-32 rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface-content)] p-1 shadow-xl">
                  {[
                    { key: "stretch", label: "Stretch" },
                    { key: "start", label: "Start" },
                    { key: "center", label: "Center" },
                    { key: "end", label: "End" },
                  ].map((item) => {
                    const isSelected = align === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          update(g.id, { align: item.key });
                          setAlignMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#3B82F6] text-white font-medium"
                            : "text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isSelected && <Check size={12} className="stroke-[2.5]" />}
                          <span className={!isSelected ? "pl-5" : ""}>{item.label}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : (
          /* For legacy v/h: Position input */
          <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
            <ScrubbableNumberInput
              label={<span className="text-[11px] font-mono text-[var(--text-2)] font-medium select-none">pos</span>}
              labelClassName="shrink-0 mr-1.5 flex items-center"
              value={g.pos ?? 0}
              min={0}
              onCommit={(v) => update(g.id, { pos: Math.round(v) })}
              className="w-full flex items-center"
              inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
            />
          </div>
        )}

        {/* Eye Button */}
        <button
          type="button"
          onClick={() => update(g.id, { hidden: !g.hidden })}
          className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
          title={isHidden ? "Show guide" : "Hide guide"}
        >
          {isHidden ? <EyeOff size={14} strokeWidth={1.5} /> : <Eye size={14} strokeWidth={1.5} />}
        </button>

        {/* Minus Button */}
        <button
          type="button"
          onClick={() => remove(g.id)}
          className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-2)] hover:text-red-500 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
          title="Remove guide"
        >
          <Minus size={14} strokeWidth={1.75} />
        </button>
      </div>

      {/* Rows 2 & 3: For Column / Row */}
      {(isColumn || isRow) && (
        <>
          {/* Row 2: [ sz 40 ]   [ # 12 ] */}
          <div className="flex items-center gap-1.5 w-full">
            {/* Size Input [ sz 40 ] */}
            <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <ScrubbableNumberInput
                label={<span className="text-[11px] font-mono text-[var(--text-2)] font-medium select-none">sz</span>}
                labelClassName="shrink-0 mr-1.5 flex items-center"
                value={g.size ?? 40}
                min={1}
                onCommit={(v) => update(g.id, { size: Math.max(1, Math.round(v)) })}
                className="w-full flex items-center"
                inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
              />
            </div>

            {/* Count Input [ # 12 ] */}
            <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <ScrubbableNumberInput
                label={<span className="text-[11px] font-mono text-[var(--text-2)] font-medium select-none">#</span>}
                labelClassName="shrink-0 mr-1.5 flex items-center"
                value={g.count ?? 12}
                min={1}
                max={64}
                onCommit={(v) => update(g.id, { count: Math.max(1, Math.round(v)) })}
                className="w-full flex items-center"
                inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
              />
            </div>
          </div>

          {/* Row 3: [ ⫿ 0 ]   [ ⫿⫿ 8 ] */}
          <div className="flex items-center gap-1.5 w-full">
            {/* Margin Input */}
            <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <ScrubbableNumberInput
                label={
                  isRow ? (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--text-2)]">
                      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" strokeOpacity="0.4" />
                      <line x1="2.5" y1="5.5" x2="13.5" y2="5.5" />
                      <line x1="2.5" y1="10.5" x2="13.5" y2="10.5" />
                    </svg>
                  ) : (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--text-2)]">
                      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" strokeOpacity="0.4" />
                      <line x1="5.5" y1="2.5" x2="5.5" y2="13.5" />
                      <line x1="10.5" y1="2.5" x2="10.5" y2="13.5" />
                    </svg>
                  )
                }
                labelClassName="shrink-0 mr-1.5 flex items-center"
                value={g.margin ?? 0}
                min={0}
                onCommit={(v) => update(g.id, { margin: Math.max(0, Math.round(v)) })}
                className="w-full flex items-center"
                inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
              />
            </div>

            {/* Gutter Input [ ⫿⫿ 8 ] */}
            <div className="flex-1 relative flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 shadow-2xs hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
              <ScrubbableNumberInput
                label={
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--text-2)]">
                    <line x1="6" y1="2.5" x2="6" y2="13.5" />
                    <line x1="10" y1="2.5" x2="10" y2="13.5" />
                  </svg>
                }
                labelClassName="shrink-0 mr-1.5 flex items-center"
                value={g.gutter ?? 8}
                min={0}
                onCommit={(v) => update(g.id, { gutter: Math.max(0, Math.round(v)) })}
                className="w-full flex items-center"
                inputClassName="w-full text-xs font-medium text-[var(--text-1)] bg-transparent outline-none"
              />
            </div>
          </div>
        </>
      )}

      {/* Color Row: Unified Color Row Pill */}
      <ColorRow
        color={g.color || DEFAULT_GUIDE_COLOR}
        alpha={g.opacity ?? 0.1}
        tokenName={g.tokenName || (g.tokenId ? tokens.find((t) => t.id === g.tokenId)?.name : null)}
        tokenId={g.tokenId}
        onChange={(color, alpha) => update(g.id, { color, opacity: alpha, tokenName: undefined, tokenId: undefined })}
        tokens={tokens}
        onBindToken={(tok) => update(g.id, { color: tok.value, opacity: g.opacity ?? 0.1, tokenName: tok.name, tokenId: tok.id })}
        unified={true}
      />
    </div>
  );
}

function GuidesSection({ node, patchNode, tokens = [] }) {
  const guides = node.guides ?? [];
  const setGuides = (next) => patchNode(node.id, { guides: next });
  const update = (id, patch) =>
    setGuides(guides.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const remove = (id) => setGuides(guides.filter((g) => g.id !== id));
  const add = (guide) =>
    setGuides([
      ...guides,
      { id: `guide-${Math.random().toString(36).slice(2, 9)}`, ...guide },
    ]);

  const handleAddGuide = () => {
    add({
      kind: "grid",
      size: 8,
      count: 8,
      color: DEFAULT_GUIDE_COLOR,
      opacity: 0.1,
      hidden: false,
    });
  };

  if (!guides.length) {
    return (
      <div
        onClick={handleAddGuide}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Guides</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddGuide();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add guide"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      {/* Header Row: "Guides" and [+] button */}
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Guides</span>
        <button
          type="button"
          onClick={handleAddGuide}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
          title="Add guide"
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="flex flex-col gap-3">
        {guides.map((g) => (
          <GuideItem
            key={g.id}
            g={g}
            node={node}
            update={update}
            remove={remove}
            tokens={tokens}
          />
        ))}
      </div>
    </div>
  );
}

function FlexPanel({ node, tokens, patchLayout }) {
  const layout = node.layout;
  const gapBound = isTokenRef(layout.gap);
  const gridMain = ["start", "center", "end"];
  const gridCross = ["start", "center", "end"];

  const padField = (axis, label) => {
    const v = layout.padding?.[axis] ?? 0;
    const bound = isTokenRef(v);
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5">
          {bound ? (
            <div className="flex flex-1 items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-0.5 text-xs">
              <span className="text-[var(--text-2)]">{label}</span>
              <span className="text-[var(--text-1)]">
                {resolveNumeric(v, tokens)}px (token)
              </span>
            </div>
          ) : (
            <ScrubbableNumberInput
              label={label}
              value={typeof v === "number" ? v : 0}
              min={0}
              onCommit={(n) =>
                patchLayout({ padding: { ...layout.padding, [axis]: Math.round(n) } })
              }
              className="flex-1"
            />
          )}
          {bound && (
            <button
              className={miniBtnCls}
              title="Detach token"
              onClick={() =>
                patchLayout({
                  padding: {
                    ...layout.padding,
                    [axis]: resolveNumeric(v, tokens),
                  },
                })
              }
            >
              <X size={12} />
            </button>
          )}
        </div>
        {!bound && (
          <TokenBindSelect
            tokens={tokens}
            types={["spacing"]}
            label="Bind spacing…"
            onBind={(tokenId) =>
              patchLayout({
                padding: { ...layout.padding, [axis]: { tokenId } },
              })
            }
          />
        )}
      </div>
    );
  };

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--line)] p-2">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 rounded-[var(--radius-md)] bg-[var(--surface-hover)] p-0.5">
          {[
            ["column", <><ArrowDown size={12} className="inline mr-1" /> Column</>],
            ["row", <><ArrowRight size={12} className="inline mr-1" /> Row</>],
          ].map(([dir, label]) => (
            <button
              key={dir}
              onClick={() => patchLayout({ direction: dir })}
              className="flex-1 flex items-center justify-center rounded-[var(--radius-sm)] py-0.5 text-xs transition-colors"
              style={
                layout.direction === dir
                  ? { background: "var(--surface-content)", fontWeight: 600, color: "var(--text-1)" }
                  : { color: "var(--text-2)" }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => patchLayout({ reverse: !layout.reverse })}
          className="flex items-center gap-1.5 text-xs text-[var(--text-1)] cursor-pointer select-none"
        >
          <div
            className={`flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors ${layout.reverse
              ? "bg-[var(--accent)] border-[var(--accent)] text-white"
              : "border-[var(--line)] bg-[var(--surface-content)]"
              }`}
          >
            {layout.reverse && <Check size={10} strokeWidth={3} />}
          </div>
          <span>Reverse</span>
        </button>
        <button
          type="button"
          onClick={() => patchLayout({ wrap: !layout.wrap })}
          className="flex items-center gap-1.5 text-xs text-[var(--text-1)] cursor-pointer select-none"
        >
          <div
            className={`flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors ${layout.wrap
              ? "bg-[var(--accent)] border-[var(--accent)] text-white"
              : "border-[var(--line)] bg-[var(--surface-content)]"
              }`}
          >
            {layout.wrap && <Check size={10} strokeWidth={3} />}
          </div>
          <span>Wrap</span>
        </button>
      </div>

      {/* Gap — ONE field, optionally token-bound (spec) */}
      <div className="flex items-center gap-2">
        {gapBound ? (
          <>
            <div className="flex flex-1 items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 py-0.5 text-xs">
              <span className="text-[var(--text-2)]">Gap</span>
              <span className="text-[var(--text-1)]">
                {resolveNumeric(layout.gap, tokens)}px (token)
              </span>
            </div>
            <button
              className={miniBtnCls}
              title="Detach token"
              onClick={() =>
                patchLayout({ gap: resolveNumeric(layout.gap, tokens) })
              }
            >
              <X size={12} />
            </button>
          </>
        ) : (
          <ScrubbableNumberInput
            label="Gap"
            value={typeof layout.gap === "number" ? layout.gap : 0}
            min={0}
            onCommit={(v) => patchLayout({ gap: v })}
            className="flex-1"
          />
        )}
      </div>
      {!gapBound && (
        <TokenBindSelect
          tokens={tokens}
          types={["spacing"]}
          label="Bind gap to spacing token…"
          onBind={(tokenId) => patchLayout({ gap: { tokenId } })}
        />
      )}

      <div className="grid grid-cols-2 gap-2">
        {padField("h", "H")}
        {padField("v", "V")}
      </div>

      {/* 3×3 alignment grid: columns = main axis, rows = cross axis */}
      <div>
        <div className="mb-1 text-[var(--type-micro)] text-[var(--text-2)]">
          Alignment
        </div>
        <div className="grid w-[84px] grid-cols-3 gap-1">
          {gridCross.map((cross) =>
            gridMain.map((main) => {
              const active =
                layout.alignMain === main && layout.alignCross === cross;
              return (
                <button
                  key={`${cross}-${main}`}
                  title={`Main ${main} · Cross ${cross}`}
                  onClick={() =>
                    patchLayout({ alignMain: main, alignCross: cross })
                  }
                  className="flex h-6 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--line)]"
                  style={
                    active
                      ? { background: "var(--accent)", color: "#fff" }
                      : { background: "var(--surface-content)" }
                  }
                >
                  ●
                </button>
              );
            }),
          )}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[var(--type-micro)] text-[var(--text-2)]">
            Cross
          </span>
          <select
            value={layout.alignCross}
            onChange={(e) => patchLayout({ alignCross: e.target.value })}
            className={selectCls}
          >
            <option value="start">Start</option>
            <option value="center">Center</option>
            <option value="end">End</option>
            <option value="stretch">Stretch</option>
          </select>
          <span className="text-[var(--type-micro)] text-[var(--text-2)]">
            Main
          </span>
          <select
            value={layout.alignMain}
            onChange={(e) => patchLayout({ alignMain: e.target.value })}
            className={selectCls}
          >
            <option value="start">Start</option>
            <option value="center">Center</option>
            <option value="end">End</option>
            <option value="space-between">Space between</option>
          </select>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main inspector
// ---------------------------------------------------------------------------

function formatLineHeightDisplay(lh) {
  if (lh == null) return "100%";
  if (typeof lh === "number") {
    return `${Math.round(lh * 100)}%`;
  }
  const str = String(lh).trim();
  if (str.toLowerCase() === "auto") return "125%";
  if (str.endsWith("%")) return str;
  const parsed = parseFloat(str);
  if (!isNaN(parsed)) {
    return parsed > 5 ? `${Math.round(parsed)}%` : `${Math.round(parsed * 100)}%`;
  }
  return str;
}

function formatLetterSpacingDisplay(ls) {
  if (ls == null || ls === 0 || ls === "0" || ls === "0%") return "0%";
  const str = String(ls).trim();
  if (str.endsWith("%")) return str;
  if (str.endsWith("px")) return str;
  const parsed = parseFloat(str);
  if (!isNaN(parsed)) return `${parsed}%`;
  return str;
}

function TextSection({ node, tokens = [], patchNodeText }) {
  const [showFormatting, setShowFormatting] = useState(false);
  const settingsBtnRef = useRef(null);

  const [showThemeFont, setShowThemeFont] = useState(false);
  const themeFontHeaderBtnRef = useRef(null);
  const themeFontRowBtnRef = useRef(null);
  const [activeFontTriggerRef, setActiveFontTriggerRef] = useState(null);

  const docTokens = useEditorStore((s) => s.doc.tokens ?? []);
  const allTokens = tokens && tokens.length > 0 ? tokens : docTokens;

  const [showFontWeightMenu, setShowFontWeightMenu] = useState(false);
  const fontWeightTriggerRef = useRef(null);
  const fontWeightMenuRef = useRef(null);
  const [fontWeightCoords, setFontWeightCoords] = useState({ x: 0, y: 0, width: 180 });

  const [showFontSizeMenu, setShowFontSizeMenu] = useState(false);
  const fontSizeBoxRef = useRef(null);
  const fontSizeMenuRef = useRef(null);
  const [fontSizeCoords, setFontSizeCoords] = useState({ x: 0, y: 0 });

  const [showLineHeightMenu, setShowLineHeightMenu] = useState(false);
  const lineHeightBoxRef = useRef(null);
  const lineHeightMenuRef = useRef(null);
  const [lineHeightCoords, setLineHeightCoords] = useState({ x: 0, y: 0 });

  const [showLetterSpacingMenu, setShowLetterSpacingMenu] = useState(false);
  const letterSpacingBoxRef = useRef(null);
  const letterSpacingMenuRef = useRef(null);
  const [letterSpacingCoords, setLetterSpacingCoords] = useState({ x: 0, y: 0 });

  const t = node.text ?? {};

  const [sizeText, setSizeText] = useState(String(t.fontSize ?? 16));
  const [lineHeightText, setLineHeightText] = useState(formatLineHeightDisplay(t.lineHeight));
  const [letterSpacingText, setLetterSpacingText] = useState(formatLetterSpacingDisplay(t.letterSpacing));

  useEffect(() => {
    setSizeText(String(t.fontSize ?? 16));
  }, [t.fontSize]);

  useEffect(() => {
    setLineHeightText(formatLineHeightDisplay(t.lineHeight));
  }, [t.lineHeight]);

  useEffect(() => {
    setLetterSpacingText(formatLetterSpacingDisplay(t.letterSpacing));
  }, [t.letterSpacing]);

  const FONT_WEIGHTS = [
    { value: 100, label: "Thin (100)", name: "Thin" },
    { value: 200, label: "Extra Light (200)", name: "Extra Light" },
    { value: 300, label: "Light (300)", name: "Light" },
    { value: 400, label: "Regular (400)", name: "Regular" },
    { value: 500, label: "Medium (500)", name: "Medium" },
    { value: 600, label: "Semibold (600)", name: "Semibold" },
    { value: 700, label: "Bold (700)", name: "Bold" },
    { value: 800, label: "Extra Bold (800)", name: "Extra Bold" },
    { value: 900, label: "Black (900)", name: "Black" },
  ];

  const currentWeightObj = FONT_WEIGHTS.find((w) => w.value === (t.fontWeight ?? 400)) || {
    value: 400,
    label: "Regular (400)",
    name: "Regular",
  };

  // Compute position for dropdown popovers
  useLayoutEffect(() => {
    if (showFontWeightMenu && fontWeightTriggerRef.current) {
      const rect = fontWeightTriggerRef.current.getBoundingClientRect();
      const popoverHeight = 280;
      let y = rect.bottom + 4;
      if (y + popoverHeight > window.innerHeight - 12) {
        y = Math.max(12, rect.top - popoverHeight - 4);
      }
      setFontWeightCoords({ x: rect.left, y, width: rect.width });
    }
  }, [showFontWeightMenu]);

  useLayoutEffect(() => {
    if (showFontSizeMenu && fontSizeBoxRef.current) {
      const rect = fontSizeBoxRef.current.getBoundingClientRect();
      const popoverHeight = 220;
      let y = rect.bottom + 4;
      if (y + popoverHeight > window.innerHeight - 12) {
        y = Math.max(12, rect.top - popoverHeight - 4);
      }
      setFontSizeCoords({ x: rect.left, y });
    }
  }, [showFontSizeMenu]);

  useLayoutEffect(() => {
    if (showLineHeightMenu && lineHeightBoxRef.current) {
      const rect = lineHeightBoxRef.current.getBoundingClientRect();
      const popoverHeight = 200;
      let y = rect.bottom + 4;
      if (y + popoverHeight > window.innerHeight - 12) {
        y = Math.max(12, rect.top - popoverHeight - 4);
      }
      setLineHeightCoords({ x: rect.left, y });
    }
  }, [showLineHeightMenu]);

  useLayoutEffect(() => {
    if (showLetterSpacingMenu && letterSpacingBoxRef.current) {
      const rect = letterSpacingBoxRef.current.getBoundingClientRect();
      const popoverHeight = 200;
      let y = rect.bottom + 4;
      if (y + popoverHeight > window.innerHeight - 12) {
        y = Math.max(12, rect.top - popoverHeight - 4);
      }
      setLetterSpacingCoords({ x: Math.max(12, rect.right - 120), y });
    }
  }, [showLetterSpacingMenu]);

  // Click outside to close any open dropdown menu
  useEffect(() => {
    if (!showFontWeightMenu && !showFontSizeMenu && !showLineHeightMenu && !showLetterSpacingMenu) return;

    const handlePointerDown = (e) => {
      if (
        showFontWeightMenu &&
        fontWeightMenuRef.current &&
        !fontWeightMenuRef.current.contains(e.target) &&
        !fontWeightTriggerRef.current?.contains(e.target)
      ) {
        setShowFontWeightMenu(false);
      }
      if (
        showFontSizeMenu &&
        fontSizeMenuRef.current &&
        !fontSizeMenuRef.current.contains(e.target) &&
        !fontSizeBoxRef.current?.contains(e.target)
      ) {
        setShowFontSizeMenu(false);
      }
      if (
        showLineHeightMenu &&
        lineHeightMenuRef.current &&
        !lineHeightMenuRef.current.contains(e.target) &&
        !lineHeightBoxRef.current?.contains(e.target)
      ) {
        setShowLineHeightMenu(false);
      }
      if (
        showLetterSpacingMenu &&
        letterSpacingMenuRef.current &&
        !letterSpacingMenuRef.current.contains(e.target) &&
        !letterSpacingBoxRef.current?.contains(e.target)
      ) {
        setShowLetterSpacingMenu(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowFontWeightMenu(false);
        setShowFontSizeMenu(false);
        setShowLineHeightMenu(false);
        setShowLetterSpacingMenu(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showFontWeightMenu, showFontSizeMenu, showLineHeightMenu, showLetterSpacingMenu]);

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      {/* Header: Text with Settings Sliders icon */}
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Text</span>
        <div className="flex items-center gap-1">
          <button
            ref={settingsBtnRef}
            type="button"
            onClick={() => setShowFormatting(!showFormatting)}
            className={`flex h-6 w-6 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer ${
              showFormatting ? "bg-[var(--surface-hover)] text-[var(--text-1)]" : ""
            }`}
            title="Text formatting"
          >
            {/* Vertical sliders icon matching Paper */}
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M4 2v3M4 9v5M2 5h4M12 2v6M12 12v2M10 8h4" />
            </svg>
          </button>
        </div>
      </div>

      {/* Theme Font Popover */}
      {showThemeFont && (
        <ThemeFontPopover
          triggerRef={activeFontTriggerRef || themeFontRowBtnRef || themeFontHeaderBtnRef}
          tokens={allTokens}
          currentFont={t.fontFamily ?? "Manrope"}
          selectedTokenId={t.fontTokenId}
          selectedTokenName={t.fontTokenName}
          onSelectToken={(token) => {
            patchNodeText(node.id, {
              fontFamily: token.value,
              fontTokenId: token.id,
              fontTokenName: token.name,
            });
          }}
          onDetachToken={() => {
            patchNodeText(node.id, {
              fontTokenId: undefined,
              fontTokenName: undefined,
            });
          }}
          onClose={() => setShowThemeFont(false)}
        />
      )}

      {/* Formatting Popover */}
      {showFormatting && (
        <TextFormattingPopover
          anchorRef={settingsBtnRef}
          isOpen={showFormatting}
          onClose={() => setShowFormatting(false)}
          node={node}
          patchNodeText={patchNodeText}
        />
      )}

      <div className="flex flex-col gap-2">
        {/* Row 1: Google Font Family Picker */}
        <FontPicker
          value={t.fontFamily ?? "Manrope"}
          tokenName={t.fontTokenName}
          isThemeActive={showThemeFont || Boolean(t.fontTokenName || t.fontTokenId)}
          themeButtonRef={themeFontRowBtnRef}
          onOpenTheme={() => {
            setActiveFontTriggerRef(themeFontRowBtnRef);
            setShowThemeFont((prev) => !prev);
          }}
          onChange={(font) =>
            patchNodeText(node.id, {
              fontFamily: font,
              fontTokenId: undefined,
              fontTokenName: undefined,
            })
          }
        />

        {/* Row 2: Custom Font Weight Dropdown (Paper Style) */}
        <div
          ref={fontWeightTriggerRef}
          onClick={() => {
            setShowFontWeightMenu(!showFontWeightMenu);
            setShowFontSizeMenu(false);
            setShowLineHeightMenu(false);
            setShowLetterSpacingMenu(false);
          }}
          className="relative flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] transition-colors cursor-pointer select-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* Paper Font Weight Icon: A with horizontal double arrow */}
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-[var(--text-2)] shrink-0"
            >
              <path d="M5 10.5L8 3.5L11 10.5M6 8.5h4" />
              <path d="M2.5 13.5h11M4 12l-1.5 1.5 1.5 1.5M12 12l1.5 1.5-1.5 1.5" />
            </svg>
            <span className="truncate text-xs font-medium text-[var(--text-1)]">
              {currentWeightObj.name}
            </span>
          </div>
          <ChevronDown
            size={11}
            className={`text-[var(--text-2)] shrink-0 transition-transform duration-150 ${
              showFontWeightMenu ? "rotate-180" : ""
            }`}
          />
        </div>

        {/* Font Weight Popover Portal */}
        {showFontWeightMenu &&
          createPortal(
            <div
              ref={fontWeightMenuRef}
              className="fixed z-[10002] flex flex-col rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] p-1 text-xs text-[#18181B] dark:text-[#EDEDED] shadow-2xl animate-in fade-in zoom-in-95 duration-100 overflow-y-auto max-h-[280px]"
              style={{
                left: `${fontWeightCoords.x}px`,
                top: `${fontWeightCoords.y}px`,
                width: `${fontWeightCoords.width}px`,
              }}
            >
              {FONT_WEIGHTS.map((w) => {
                const isActive = (t.fontWeight ?? 400) === w.value;
                return (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => {
                      patchNodeText(node.id, { fontWeight: w.value });
                      setShowFontWeightMenu(false);
                    }}
                    className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#0D99FF]/10 text-[#0D99FF] dark:text-[#38BDF8] font-medium"
                        : "hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] text-[var(--text-1)]"
                    }`}
                  >
                    <span>{w.label}</span>
                    {isActive && (
                      <Check size={12} strokeWidth={2.5} className="shrink-0 ml-1.5" />
                    )}
                  </button>
                );
              })}
            </div>,
            document.body
          )}

        {/* Row 3: 3 Single-Border Inputs (Size, Line Height, Letter Spacing) matching Paper */}
        <div className="grid grid-cols-3 gap-1.5">
          {/* Size */}
          <div
            ref={fontSizeBoxRef}
            className="relative flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 hover:border-[var(--text-2)] focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors"
          >
            <span
              onMouseDown={(e) =>
                startScrubbing(
                  e,
                  t.fontSize ?? 16,
                  (val) => patchNodeText(node.id, { fontSize: Math.round(val) }),
                  { step: 1, min: 1, max: 200 }
                )
              }
              className="text-[11px] font-mono text-[var(--text-2)] select-none shrink-0 cursor-ew-resize hover:text-[var(--text-1)] mr-0.5"
              title="Drag horizontally to adjust size"
            >
              ↕A
            </span>
            <input
              type="text"
              value={sizeText}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setSizeText(e.target.value)}
              onBlur={() => {
                const val = parseFloat(sizeText);
                if (!isNaN(val) && val > 0) {
                  patchNodeText(node.id, { fontSize: Math.round(val) });
                } else {
                  setSizeText(String(t.fontSize ?? 16));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  const next = (t.fontSize ?? 16) + (e.shiftKey ? 10 : 1);
                  patchNodeText(node.id, { fontSize: next });
                  setSizeText(String(next));
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  const next = Math.max(1, (t.fontSize ?? 16) - (e.shiftKey ? 10 : 1));
                  patchNodeText(node.id, { fontSize: next });
                  setSizeText(String(next));
                }
              }}
              className="w-full min-w-0 bg-transparent text-center text-xs font-normal text-[var(--text-1)] outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setShowFontSizeMenu(!showFontSizeMenu);
                setShowLineHeightMenu(false);
                setShowLetterSpacingMenu(false);
                setShowFontWeightMenu(false);
              }}
              className="text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer shrink-0 ml-0.5"
            >
              <ChevronDown
                size={11}
                className={`transition-transform duration-150 ${
                  showFontSizeMenu ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Line Height */}
          <div
            ref={lineHeightBoxRef}
            className="relative flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 hover:border-[var(--text-2)] focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors"
          >
            <span
              onMouseDown={(e) => {
                const curMultiplier = typeof t.lineHeight === "number" ? t.lineHeight : 1.25;
                startScrubbing(
                  e,
                  curMultiplier * 100,
                  (val) => {
                    const next = Math.max(20, Math.min(500, Math.round(val)));
                    patchNodeText(node.id, { lineHeight: next / 100 });
                  },
                  { step: 5, min: 20, max: 500 }
                );
              }}
              className="text-[11px] font-mono text-[var(--text-2)] select-none shrink-0 cursor-ew-resize hover:text-[var(--text-1)] mr-0.5"
              title="Drag horizontally to adjust line height"
            >
              ¯A
            </span>
            <input
              type="text"
              value={lineHeightText}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setLineHeightText(e.target.value)}
              onBlur={() => {
                const trimmed = lineHeightText.trim().toLowerCase();
                if (trimmed === "auto") {
                  patchNodeText(node.id, { lineHeight: 1.25 });
                  setLineHeightText("125%");
                } else {
                  const num = parseFloat(trimmed);
                  if (!isNaN(num) && num > 0) {
                    const mult = num > 5 ? num / 100 : num;
                    patchNodeText(node.id, { lineHeight: mult });
                    setLineHeightText(`${Math.round(mult * 100)}%`);
                  } else {
                    setLineHeightText(formatLineHeightDisplay(t.lineHeight));
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  const cur = typeof t.lineHeight === "number" ? t.lineHeight : 1.25;
                  const next = Math.round((cur + 0.05) * 100) / 100;
                  patchNodeText(node.id, { lineHeight: next });
                  setLineHeightText(`${Math.round(next * 100)}%`);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  const cur = typeof t.lineHeight === "number" ? t.lineHeight : 1.25;
                  const next = Math.max(0.5, Math.round((cur - 0.05) * 100) / 100);
                  patchNodeText(node.id, { lineHeight: next });
                  setLineHeightText(`${Math.round(next * 100)}%`);
                }
              }}
              className="w-full min-w-0 bg-transparent text-center text-xs font-normal text-[var(--text-1)] outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setShowLineHeightMenu(!showLineHeightMenu);
                setShowFontSizeMenu(false);
                setShowLetterSpacingMenu(false);
                setShowFontWeightMenu(false);
              }}
              className="text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer shrink-0 ml-0.5"
            >
              <ChevronDown
                size={11}
                className={`transition-transform duration-150 ${
                  showLineHeightMenu ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Letter Spacing */}
          <div
            ref={letterSpacingBoxRef}
            className="relative flex h-[var(--row-field-h)] items-center justify-between rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 hover:border-[var(--text-2)] focus-within:border-[var(--accent)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors"
          >
            <span
              onMouseDown={(e) => {
                const cur =
                  typeof t.letterSpacing === "number"
                    ? t.letterSpacing
                    : parseFloat(t.letterSpacing) || 0;
                startScrubbing(
                  e,
                  cur,
                  (val) => {
                    const next = Math.round(val * 10) / 10;
                    patchNodeText(node.id, { letterSpacing: next });
                  },
                  { step: 0.5, min: -20, max: 100 }
                );
              }}
              className="text-[11px] font-mono text-[var(--text-2)] select-none shrink-0 cursor-ew-resize hover:text-[var(--text-1)] mr-0.5"
              title="Drag horizontally to adjust letter spacing"
            >
              |A|
            </span>
            <input
              type="text"
              value={letterSpacingText}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setLetterSpacingText(e.target.value)}
              onBlur={() => {
                const trimmed = letterSpacingText.trim();
                if (trimmed.endsWith("px")) {
                  const num = parseFloat(trimmed);
                  if (!isNaN(num)) {
                    patchNodeText(node.id, { letterSpacing: `${num}px` });
                    setLetterSpacingText(`${num}px`);
                  } else {
                    setLetterSpacingText(formatLetterSpacingDisplay(t.letterSpacing));
                  }
                } else {
                  const num = parseFloat(trimmed);
                  if (!isNaN(num)) {
                    patchNodeText(node.id, { letterSpacing: num });
                    setLetterSpacingText(`${num}%`);
                  } else {
                    setLetterSpacingText(formatLetterSpacingDisplay(t.letterSpacing));
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  const cur =
                    typeof t.letterSpacing === "number"
                      ? t.letterSpacing
                      : parseFloat(t.letterSpacing) || 0;
                  const next = Math.round((cur + 1) * 10) / 10;
                  patchNodeText(node.id, { letterSpacing: next });
                  setLetterSpacingText(`${next}%`);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  const cur =
                    typeof t.letterSpacing === "number"
                      ? t.letterSpacing
                      : parseFloat(t.letterSpacing) || 0;
                  const next = Math.max(-50, Math.round((cur - 1) * 10) / 10);
                  patchNodeText(node.id, { letterSpacing: next });
                  setLetterSpacingText(`${next}%`);
                }
              }}
              className="w-full min-w-0 bg-transparent text-center text-xs font-normal text-[var(--text-1)] outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setShowLetterSpacingMenu(!showLetterSpacingMenu);
                setShowFontSizeMenu(false);
                setShowLineHeightMenu(false);
                setShowFontWeightMenu(false);
              }}
              className="text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer shrink-0 ml-0.5"
            >
              <ChevronDown
                size={11}
                className={`transition-transform duration-150 ${
                  showLetterSpacingMenu ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {/* Font Size Presets Popover */}
        {showFontSizeMenu &&
          createPortal(
            <div
              ref={fontSizeMenuRef}
              className="fixed z-[10002] w-28 max-h-56 overflow-y-auto rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] p-1 shadow-2xl animate-in fade-in zoom-in-95 duration-100 text-xs"
              style={{
                left: `${fontSizeCoords.x}px`,
                top: `${fontSizeCoords.y}px`,
              }}
            >
              {[10, 11, 12, 14, 16, 18, 20, 24, 32, 40, 48, 64].map((sz) => {
                const isActive = (t.fontSize ?? 16) === sz;
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      patchNodeText(node.id, { fontSize: sz });
                      setSizeText(String(sz));
                      setShowFontSizeMenu(false);
                    }}
                    className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#0D99FF]/10 text-[#0D99FF] dark:text-[#38BDF8] font-medium"
                        : "hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] text-[var(--text-1)]"
                    }`}
                  >
                    <span>{sz}</span>
                    {isActive && (
                      <Check size={11} strokeWidth={2.5} className="shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>,
            document.body
          )}

        {/* Line Height Presets Popover */}
        {showLineHeightMenu &&
          createPortal(
            <div
              ref={lineHeightMenuRef}
              className="fixed z-[10002] w-32 max-h-56 overflow-y-auto rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] p-1 shadow-2xl animate-in fade-in zoom-in-95 duration-100 text-xs"
              style={{
                left: `${lineHeightCoords.x}px`,
                top: `${lineHeightCoords.y}px`,
              }}
            >
              {[
                { label: "Auto", val: 1.25, display: "Auto" },
                { label: "100%", val: 1.0, display: "100%" },
                { label: "115%", val: 1.15, display: "115%" },
                { label: "120%", val: 1.2, display: "120%" },
                { label: "130%", val: 1.3, display: "130%" },
                { label: "140%", val: 1.4, display: "140%" },
                { label: "150%", val: 1.5, display: "150%" },
                { label: "160%", val: 1.6, display: "160%" },
                { label: "200%", val: 2.0, display: "200%" },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    patchNodeText(node.id, { lineHeight: item.val });
                    setLineHeightText(item.display);
                    setShowLineHeightMenu(false);
                  }}
                  className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-[var(--text-1)]"
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>,
            document.body
          )}

        {/* Letter Spacing Presets Popover */}
        {showLetterSpacingMenu &&
          createPortal(
            <div
              ref={letterSpacingMenuRef}
              className="fixed z-[10002] w-32 max-h-56 overflow-y-auto rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#1E1E1E] p-1 shadow-2xl animate-in fade-in zoom-in-95 duration-100 text-xs"
              style={{
                left: `${letterSpacingCoords.x}px`,
                top: `${letterSpacingCoords.y}px`,
              }}
            >
              {[
                { label: "-5%", val: -5 },
                { label: "-2.5%", val: -2.5 },
                { label: "-1%", val: -1 },
                { label: "0%", val: 0 },
                { label: "1%", val: 1 },
                { label: "2.5%", val: 2.5 },
                { label: "5%", val: 5 },
                { label: "10%", val: 10 },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    patchNodeText(node.id, { letterSpacing: item.val });
                    setLetterSpacingText(item.label);
                    setShowLetterSpacingMenu(false);
                  }}
                  className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#F4F4F5] dark:hover:bg-[#2C2C2E] transition-colors cursor-pointer text-[var(--text-1)]"
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>,
            document.body
          )}

        {/* Row 4: Horizontal & Vertical Alignment (6 buttons) matching Paper reference */}
        <div className="flex items-center gap-1.5">
          {/* Horizontal Alignments */}
          <div className="flex-1 flex rounded-[var(--radius-md)] bg-[var(--surface-hover)] p-0.5">
            {[
              ["left", <AlignLeft size={13} key="left" />],
              ["center", <AlignCenter size={13} key="center" />],
              ["right", <AlignRight size={13} key="right" />],
            ].map(([align, icon]) => (
              <button
                key={align}
                type="button"
                onClick={() => patchNodeText(node.id, { align })}
                className={`flex-1 flex items-center justify-center py-1 rounded-[var(--radius-sm)] transition-colors ${
                  (t.align ?? "left") === align
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] font-semibold shadow-2xs"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
                title={`Align ${align}`}
              >
                {icon}
              </button>
            ))}
          </div>

          {/* Vertical Alignments */}
          <div className="flex-1 flex rounded-[var(--radius-md)] bg-[var(--surface-hover)] p-0.5">
            {[
              [
                "top",
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  key="top"
                >
                  <line x1="2" y1="2" x2="14" y2="2" />
                  <path d="M8 14V6M5 9l3-3 3 3" />
                </svg>,
              ],
              [
                "middle",
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  key="middle"
                >
                  <line x1="2" y1="8" x2="14" y2="8" strokeDasharray="2 2" />
                  <path d="M8 2v3M8 11v3M5 4l3-2 3 2M5 12l3 2 3-2" />
                </svg>,
              ],
              [
                "bottom",
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  key="bottom"
                >
                  <line x1="2" y1="14" x2="14" y2="14" />
                  <path d="M8 2v8M5 7l3 3 3-3" />
                </svg>,
              ],
            ].map(([valign, icon]) => (
              <button
                key={valign}
                type="button"
                onClick={() => patchNodeText(node.id, { verticalAlign: valign })}
                className={`flex-1 flex items-center justify-center py-1 rounded-[var(--radius-sm)] transition-colors ${
                  (t.verticalAlign ?? "top") === valign
                    ? "bg-[var(--surface-content)] text-[var(--text-1)] font-semibold shadow-2xs"
                    : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                }`}
                title={`Vertical align ${valign}`}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function UnderlineSection({ node, tokens, patchStyle, patchNodeText }) {
  const style = node.style ?? {};
  const t = node.text ?? {};
  const underline = style.underline ?? (t.underline ? { width: 1, offset: "Auto", paint: { kind: "solid", color: "#000000", alpha: 1 }, hidden: false } : null);

  const handleAddUnderline = () => {
    const next = {
      width: 1,
      offset: "Auto",
      paint: { kind: "solid", color: "#000000", alpha: 1 },
      hidden: false,
    };
    patchStyle({ underline: next });
    patchNodeText(node.id, { underline: true });
  };

  const handleRemoveUnderline = () => {
    patchStyle({ underline: undefined });
    patchNodeText(node.id, { underline: false });
  };

  const patchUnderline = (p) => {
    const updated = { ...(underline || {}), ...p };
    patchStyle({ underline: updated });
    patchNodeText(node.id, { underline: !updated.hidden });
  };

  if (!underline) {
    return (
      <div
        onClick={handleAddUnderline}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Underline</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddUnderline();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add underline"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Underline</span>
        <button
          type="button"
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          title="Underline settings"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <path d="M3 9.5H2V12H3V9.5Z" />
            <path d="M10 6.5H9V12H10V6.5Z" />
            <path d="M10 0H9V2.5H10V0Z" />
            <path d="M3 0H2V5.5H3V0Z" />
            <path fill="none" stroke="currentColor" d="M2.5 9.5C3.6 9.5 4.5 8.6 4.5 7.5C4.5 6.4 3.6 5.5 2.5 5.5C1.4 5.5 0.5 6.4 0.5 7.5C0.5 8.6 1.4 9.5 2.5 9.5Z" />
            <path fill="none" stroke="currentColor" d="M9.5 6.5C10.6 6.5 11.5 5.6 11.5 4.5C11.5 3.4 10.6 2.5 9.5 2.5C8.4 2.5 7.5 3.4 7.5 4.5C7.5 5.6 8.4 6.5 9.5 6.5Z" />
          </svg>
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          {/* Thickness scrubbable */}
          <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
            <span
              className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
              title="Scrub thickness"
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                startScrubbing(
                  e,
                  underline.width ?? 1,
                  (v) => patchUnderline({ width: Math.max(1, v) }),
                  { min: 1, step: 1 }
                );
              }}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                <line x1="1" y1="2.5" x2="11" y2="2.5" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="1" y1="6" x2="11" y2="6" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="1" y1="9.5" x2="11" y2="9.5" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
            <ScrubbableNumberInput
              value={underline.width ?? 1}
              min={1}
              onCommit={(v) => patchUnderline({ width: Math.max(1, v) })}
              inputClassName="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
            />
          </div>

          {/* Offset Auto input */}
          <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
            <span className="text-[var(--text-2)] shrink-0 mr-1.5 flex items-center select-none">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M6 2v7M3.5 6.5L6 9l2.5-2.5M2 10.5h8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <input
              type="text"
              value={underline.offset ?? "Auto"}
              onChange={(e) => patchUnderline({ offset: e.target.value })}
              className="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
            />
          </div>

          {/* Eye visibility */}
          <button
            type="button"
            onClick={() => patchUnderline({ hidden: !underline.hidden })}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            title={underline.hidden ? "Show underline" : "Hide underline"}
          >
            {underline.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>

          {/* Minus remove */}
          <button
            type="button"
            onClick={handleRemoveUnderline}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            title="Remove underline"
          >
            <Minus size={13} />
          </button>
        </div>

        {/* Row 2: StrokePaintRow */}
        <StrokePaintRow
          paint={underline.paint ?? { kind: "solid", color: "#000000", alpha: 1 }}
          tokens={tokens}
          unified={true}
          onChange={(paint) => patchUnderline({ paint })}
        />
      </div>
    </div>
  );
}

function TextStrokeSection({ node, tokens, patchStyle, patchNodeText }) {
  const style = node.style ?? {};
  const t = node.text ?? {};
  const stroke = style.textStroke ?? style.stroke ?? (t.stroke ? { width: t.strokeWidth ?? 1, position: t.strokePosition ?? "below", paint: { kind: "solid", color: t.strokeColor ?? "#000000", alpha: 1 }, hidden: false } : null);

  const handleAddStroke = () => {
    const next = {
      width: 1,
      position: "below",
      paint: { kind: "solid", color: "#000000", alpha: 1 },
      hidden: false,
    };
    patchStyle({ textStroke: next, stroke: next });
    patchNodeText(node.id, { stroke: true, strokeWidth: 1, strokeColor: "#000000", strokePosition: "below" });
  };

  const handleRemoveStroke = () => {
    patchStyle({ textStroke: undefined, stroke: undefined });
    patchNodeText(node.id, { stroke: false, strokeWidth: 0, strokeColor: undefined });
  };

  const patchStroke = (p) => {
    const updated = { ...(stroke || {}), ...p };
    patchStyle({ textStroke: updated, stroke: updated });
    patchNodeText(node.id, {
      stroke: !updated.hidden,
      strokeWidth: updated.width ?? 1,
      strokeColor: resolvePaintColor(updated.paint, tokens) || "#000000",
      strokePosition: updated.position ?? "below",
    });
  };

  if (!stroke) {
    return (
      <div
        onClick={handleAddStroke}
        className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--line)] text-xs font-normal text-[var(--text-2)] hover:text-black dark:hover:text-white cursor-pointer transition-colors group select-none"
      >
        <span className="font-normal group-hover:text-black dark:group-hover:text-white">Stroke</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleAddStroke();
          }}
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] group-hover:text-black dark:group-hover:text-white transition-colors cursor-pointer"
          title="Add stroke"
        >
          <Plus size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="border-b border-[var(--line)] pb-3 select-none">
      <div className="flex h-9 items-center justify-between text-xs">
        <span className="font-medium text-[var(--text-1)]">Stroke</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          {/* Width scrubbable */}
          <div className="flex-1 flex h-[var(--row-field-h)] items-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 hover:border-[var(--text-2)] focus-within:ring-1 focus-within:ring-[var(--accent)] transition-colors">
            <span
              className="cursor-ew-resize text-[var(--text-2)] hover:text-[var(--text-1)] shrink-0 mr-1.5 flex items-center select-none"
              title="Scrub width"
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                startScrubbing(
                  e,
                  stroke.width ?? 1,
                  (v) => patchStroke({ width: Math.max(1, v) }),
                  { min: 1, step: 1 }
                );
              }}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                <line x1="1" y1="2.5" x2="11" y2="2.5" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="1" y1="6" x2="11" y2="6" strokeWidth="1.5" strokeLinecap="round" />
                <line x1="1" y1="9.5" x2="11" y2="9.5" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
            <ScrubbableNumberInput
              value={stroke.width ?? 1}
              min={1}
              onCommit={(v) => patchStroke({ width: Math.max(1, v) })}
              inputClassName="w-full text-left text-xs font-medium text-[var(--text-1)] bg-transparent outline-none cursor-text"
            />
          </div>

          {/* Position dropdown: Above fill / Below fill */}
          <StrokePositionDropdown
            value={stroke.position ?? "below"}
            onChange={(position) => patchStroke({ position })}
          />

          {/* Eye visibility */}
          <button
            type="button"
            onClick={() => patchStroke({ hidden: !stroke.hidden })}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            title={stroke.hidden ? "Show stroke" : "Hide stroke"}
          >
            {stroke.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>

          {/* Minus remove */}
          <button
            type="button"
            onClick={handleRemoveStroke}
            className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            title="Remove stroke"
          >
            <Minus size={13} />
          </button>
        </div>

        {/* Row 2: StrokePaintRow */}
        <StrokePaintRow
          paint={stroke.paint ?? { kind: "solid", color: "#000000", alpha: 1 }}
          tokens={tokens}
          unified={true}
          onChange={(paint) => patchStroke({ paint })}
        />
      </div>
    </div>
  );
}

function McpConnectModal({ onClose }) {
  return <ConnectAgentModal onClose={onClose} />;
}

// ---------------------------------------------------------------------------
// Selection Colors Section (Figma-style: selection + child layers)
// ---------------------------------------------------------------------------

function toCleanHex(colorStr) {
  if (!colorStr || typeof colorStr !== "string") return null;
  const norm = normalizeCssColor(colorStr);
  return norm?.hex ? norm.hex.replace("#", "").toUpperCase() : null;
}

function extractColorsFromNode(node, tokens) {
  const colors = [];
  if (!node) return colors;

  // 1. Single fill
  const fill = node.style?.fill;
  if (fill) {
    if (fill.kind === "solid" && fill.color) {
      colors.push({
        hex: fill.color,
        alpha:
          typeof fill.alpha === "number"
            ? fill.alpha
            : typeof fill.opacity === "number"
            ? fill.opacity
            : 1,
        tokenName: fill.tokenName,
        tokenId: fill.tokenId,
      });
    } else if (fill.kind === "gradient" && Array.isArray(fill.stops)) {
      fill.stops.forEach((stop) => {
        if (stop.color) {
          colors.push({
            hex: stop.color,
            alpha: typeof stop.alpha === "number" ? stop.alpha : 1,
            tokenName: stop.tokenName,
            tokenId: stop.tokenId,
          });
        }
      });
    } else if (fill.tokenId) {
      const resolved = resolvePaintColor(fill, tokens);
      if (resolved) {
        colors.push({
          hex: resolved,
          alpha: 1,
          tokenName: fill.tokenName || tokens?.find((t) => t.id === fill.tokenId)?.name,
          tokenId: fill.tokenId,
        });
      }
    }
  }

  // 2. Multiple fills
  if (Array.isArray(node.style?.fills)) {
    node.style.fills.forEach((f) => {
      if (f.kind === "solid" && f.color) {
        colors.push({
          hex: f.color,
          alpha: typeof f.alpha === "number" ? f.alpha : 1,
          tokenName: f.tokenName,
          tokenId: f.tokenId,
        });
      } else if (f.kind === "gradient" && Array.isArray(f.stops)) {
        f.stops.forEach((stop) => {
          if (stop.color) {
            colors.push({
              hex: stop.color,
              alpha: typeof stop.alpha === "number" ? stop.alpha : 1,
              tokenName: stop.tokenName,
              tokenId: stop.tokenId,
            });
          }
        });
      } else if (f.tokenId) {
        const resolved = resolvePaintColor(f, tokens);
        if (resolved) {
          colors.push({
            hex: resolved,
            alpha: 1,
            tokenName: f.tokenName || tokens?.find((t) => t.id === f.tokenId)?.name,
            tokenId: f.tokenId,
          });
        }
      }
    });
  }

  // 3. Stroke
  const stroke = node.style?.stroke;
  if (stroke) {
    const strokeColor = stroke.paint?.color || stroke.color;
    if (strokeColor) {
      colors.push({
        hex: strokeColor,
        alpha: typeof stroke.paint?.alpha === "number" ? stroke.paint.alpha : 1,
        tokenName: stroke.paint?.tokenName || stroke.tokenName,
        tokenId: stroke.paint?.tokenId || stroke.tokenId,
      });
    }
  }

  // 4. Borders
  const borders = node.style?.borders;
  if (borders) {
    ["t", "r", "b", "l"].forEach((side) => {
      if (borders[side]?.color) {
        colors.push({
          hex: borders[side].color,
          alpha: 1,
          tokenName: borders[side].tokenName,
          tokenId: borders[side].tokenId,
        });
      }
    });
  }

  // 5. Shadows
  [node.style?.shadow, node.style?.innerShadow].forEach((shadows) => {
    if (Array.isArray(shadows)) {
      shadows.forEach((sh) => {
        if (sh.color && sh.color !== "none") {
          colors.push({
            hex: sh.color,
            alpha: 1,
            tokenName: sh.tokenName,
            tokenId: sh.tokenId,
          });
        }
      });
    }
  });

  // 6. Text
  if (node.type === "text" && node.text?.strokeColor) {
    colors.push({
      hex: node.text.strokeColor,
      alpha: 1,
      tokenName: node.text.tokenName,
      tokenId: node.text.tokenId,
    });
  }

  return colors;
}

function SelectionColorsSection({ selection, doc, tokens }) {
  const setSelection = useEditorStore((s) => s.setSelection);
  const patchNodes = useEditorStore((s) => s.patchNodes);
  const [activePickerHex, setActivePickerHex] = useState(null);
  const [activeThemeHex, setActiveThemeHex] = useState(null);
  const [boundTokensMap, setBoundTokensMap] = useState({});

  if (!selection || selection.length === 0) return null;

  const allSubtreeNodeIds = Array.from(
    new Set(selection.flatMap((id) => subtreeIds(doc.nodes, id)))
  );

  const colorMap = new Map();

  for (const id of allSubtreeNodeIds) {
    const n = doc.nodes[id];
    if (!n) continue;
    const items = extractColorsFromNode(n, tokens);
    for (const item of items) {
      const cleanHex = toCleanHex(item.hex);
      if (!cleanHex || cleanHex.length < 6) continue;
      if (!colorMap.has(cleanHex)) {
        colorMap.set(cleanHex, {
          hex: cleanHex,
          alpha: item.alpha ?? 1,
          tokenName: item.tokenName || null,
          tokenId: item.tokenId || null,
          nodeIds: new Set(),
        });
      } else {
        const entry = colorMap.get(cleanHex);
        if (!entry.tokenName && item.tokenName) {
          entry.tokenName = item.tokenName;
        }
        if (!entry.tokenId && item.tokenId) {
          entry.tokenId = item.tokenId;
        }
      }
      const entry = colorMap.get(cleanHex);
      entry.nodeIds.add(id);
    }
  }

  const colorEntries = Array.from(colorMap.values());
  if (colorEntries.length === 0) return null;

  const replaceColor = (oldCleanHex, newHex, newAlpha) => {
    const updates = {};
    const oldHexClean = oldCleanHex.toUpperCase();
    const nextHex = newHex.startsWith("#") ? newHex : `#${newHex}`;

    for (const id of allSubtreeNodeIds) {
      const node = doc.nodes[id];
      if (!node) continue;
      let nodeChanged = false;
      const styleCopy = structuredClone(node.style || {});

      // Single fill
      if (styleCopy.fill?.color && toCleanHex(styleCopy.fill.color) === oldHexClean) {
        styleCopy.fill.color = nextHex;
        if (typeof newAlpha === "number") styleCopy.fill.alpha = newAlpha;
        nodeChanged = true;
      }
      if (styleCopy.fill?.kind === "gradient" && Array.isArray(styleCopy.fill.stops)) {
        styleCopy.fill.stops.forEach((s) => {
          if (s.color && toCleanHex(s.color) === oldHexClean) {
            s.color = nextHex;
            if (typeof newAlpha === "number") s.alpha = newAlpha;
            nodeChanged = true;
          }
        });
      }

      // Multiple fills
      if (Array.isArray(styleCopy.fills)) {
        styleCopy.fills.forEach((f) => {
          if (f.color && toCleanHex(f.color) === oldHexClean) {
            f.color = nextHex;
            if (typeof newAlpha === "number") f.alpha = newAlpha;
            nodeChanged = true;
          }
          if (f.kind === "gradient" && Array.isArray(f.stops)) {
            f.stops.forEach((s) => {
              if (s.color && toCleanHex(s.color) === oldHexClean) {
                s.color = nextHex;
                if (typeof newAlpha === "number") s.alpha = newAlpha;
                nodeChanged = true;
              }
            });
          }
        });
      }

      // Stroke
      if (styleCopy.stroke?.paint?.color && toCleanHex(styleCopy.stroke.paint.color) === oldHexClean) {
        styleCopy.stroke.paint.color = nextHex;
        nodeChanged = true;
      }
      if (styleCopy.stroke?.color && toCleanHex(styleCopy.stroke.color) === oldHexClean) {
        styleCopy.stroke.color = nextHex;
        nodeChanged = true;
      }

      // Borders
      if (styleCopy.borders) {
        ["t", "r", "b", "l"].forEach((side) => {
          if (styleCopy.borders[side]?.color && toCleanHex(styleCopy.borders[side].color) === oldHexClean) {
            styleCopy.borders[side].color = nextHex;
            nodeChanged = true;
          }
        });
      }

      // Shadows
      [styleCopy.shadow, styleCopy.innerShadow].forEach((shadows) => {
        if (Array.isArray(shadows)) {
          shadows.forEach((sh) => {
            if (sh.color && toCleanHex(sh.color) === oldHexClean) {
              sh.color = nextHex;
              nodeChanged = true;
            }
          });
        }
      });

      // Text
      let textCopy = null;
      if (node.type === "text" && node.text?.strokeColor && toCleanHex(node.text.strokeColor) === oldHexClean) {
        textCopy = { ...node.text, strokeColor: nextHex };
      }

      if (nodeChanged || textCopy) {
        updates[id] = {
          style: styleCopy,
          ...(textCopy ? { text: textCopy } : {}),
        };
      }
    }

    if (Object.keys(updates).length > 0) {
      patchNodes(updates);
    }
  };

  const bindToken = (oldCleanHex, token) => {
    const updates = {};
    const oldHexClean = oldCleanHex.toUpperCase();
    setBoundTokensMap((prev) => ({ ...prev, [oldHexClean]: token.name }));

    for (const id of allSubtreeNodeIds) {
      const node = doc.nodes[id];
      if (!node) continue;
      let nodeChanged = false;
      const styleCopy = structuredClone(node.style || {});

      // Single fill
      if (styleCopy.fill?.color && toCleanHex(styleCopy.fill.color) === oldHexClean) {
        styleCopy.fill = {
          ...styleCopy.fill,
          kind: "solid",
          color: token.value,
          tokenId: token.id,
          tokenName: token.name,
        };
        nodeChanged = true;
      }
      // Multiple fills
      if (Array.isArray(styleCopy.fills)) {
        styleCopy.fills.forEach((f, idx) => {
          if (f.color && toCleanHex(f.color) === oldHexClean) {
            styleCopy.fills[idx] = {
              ...f,
              kind: "solid",
              color: token.value,
              tokenId: token.id,
              tokenName: token.name,
            };
            nodeChanged = true;
          }
        });
      }

      // Stroke
      if (styleCopy.stroke?.paint?.color && toCleanHex(styleCopy.stroke.paint.color) === oldHexClean) {
        styleCopy.stroke.paint = {
          ...styleCopy.stroke.paint,
          kind: "token",
          color: token.value,
          tokenId: token.id,
          tokenName: token.name,
        };
        nodeChanged = true;
      }
      if (styleCopy.stroke?.color && toCleanHex(styleCopy.stroke.color) === oldHexClean) {
        styleCopy.stroke.color = token.value;
        styleCopy.stroke.tokenId = token.id;
        styleCopy.stroke.tokenName = token.name;
        nodeChanged = true;
      }

      // Borders
      if (styleCopy.borders) {
        ["t", "r", "b", "l"].forEach((side) => {
          if (styleCopy.borders[side]?.color && toCleanHex(styleCopy.borders[side].color) === oldHexClean) {
            styleCopy.borders[side].color = token.value;
            styleCopy.borders[side].tokenId = token.id;
            styleCopy.borders[side].tokenName = token.name;
            nodeChanged = true;
          }
        });
      }

      // Shadows
      [styleCopy.shadow, styleCopy.innerShadow].forEach((shadows) => {
        if (Array.isArray(shadows)) {
          shadows.forEach((sh) => {
            if (sh.color && toCleanHex(sh.color) === oldHexClean) {
              sh.color = token.value;
              sh.tokenId = token.id;
              sh.tokenName = token.name;
              nodeChanged = true;
            }
          });
        }
      });

      // Text
      let textCopy = null;
      if (node.type === "text" && node.text?.strokeColor && toCleanHex(node.text.strokeColor) === oldHexClean) {
        textCopy = { ...node.text, strokeColor: token.value, tokenId: token.id, tokenName: token.name };
      }

      if (nodeChanged || textCopy) {
        updates[id] = {
          style: styleCopy,
          ...(textCopy ? { text: textCopy } : {}),
        };
      }
    }

    if (Object.keys(updates).length > 0) {
      patchNodes(updates);
    }
  };

  return (
    <Section title="Selection colors">
      <div className="flex flex-col gap-2">
        {colorEntries.map(({ hex, alpha, tokenName, tokenId, nodeIds }) => {
          const isPickerOpen = activePickerHex === hex;
          const isThemeOpen = activeThemeHex === hex;
          const count = (nodeIds instanceof Set ? nodeIds.size : Array.isArray(nodeIds) ? nodeIds.length : (nodeIds?.size ?? 1)) || 1;
          const displayTokenName =
            boundTokensMap[hex] ||
            tokenName ||
            (tokenId ? tokens?.find((t) => t.id === tokenId)?.name : null);

          return (
            <div key={hex} className="flex items-center gap-2 w-full">
              {/* Main Pill: Swatch + Hex/TokenName + Opacity */}
              <div
                className={`relative flex items-center justify-between flex-1 h-[32px] px-2.5 rounded-lg border bg-[var(--surface-content)] text-xs text-[var(--text-1)] hover:border-[var(--line-strong)] transition-all cursor-pointer ${
                  isPickerOpen
                    ? "border-blue-500 ring-2 ring-blue-500/20"
                    : "border-[var(--line)]"
                }`}
                onClick={() => {
                  setActivePickerHex(isPickerOpen ? null : hex);
                  setActiveThemeHex(null);
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-4 h-4 rounded-[3px] shrink-0 border border-black/10 dark:border-white/10 shadow-2xs"
                    style={{ backgroundColor: `#${hex}` }}
                  />
                  {displayTokenName ? (
                    <span
                      className="font-medium text-xs tracking-normal truncate text-[var(--text-1)] select-all"
                      title={`Variable: ${displayTokenName}`}
                    >
                      {displayTokenName}
                    </span>
                  ) : (
                    <span className="font-medium text-xs tracking-wider uppercase select-all">
                      {hex}
                    </span>
                  )}
                </div>
                <span className="text-[var(--text-2)] text-xs font-normal shrink-0">
                  {Math.round(alpha * 100)}%
                </span>

                {/* Color Picker Dialog */}
                {isPickerOpen && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <ColorPickerModal
                      color={`#${hex}`}
                      alpha={alpha}
                      onChange={(newHex, newAlpha) => {
                        replaceColor(hex, newHex, newAlpha);
                      }}
                      onClose={() => setActivePickerHex(null)}
                    />
                  </div>
                )}
              </div>

              {/* Theme Variable Button (Selection colors 4-circle outline icon) */}
              <div className="relative">
                <button
                  type="button"
                  title="Theme color variables"
                  onClick={() => {
                    setActiveThemeHex(isThemeOpen ? null : hex);
                    setActivePickerHex(null);
                  }}
                  className={`p-1 rounded transition-colors cursor-pointer ${
                    isThemeOpen || Boolean(displayTokenName)
                      ? "text-[var(--accent)] bg-[var(--surface-hover)]"
                      : "text-[var(--text-3)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  >
                    <circle cx="4" cy="4" r="1.8" />
                    <circle cx="10" cy="4" r="1.8" />
                    <circle cx="4" cy="10" r="1.8" />
                    <circle cx="10" cy="10" r="1.8" />
                  </svg>
                </button>

                {isThemeOpen && (
                  <ThemeColorPopover
                    tokens={tokens}
                    onSelectToken={(token) => {
                      bindToken(hex, token);
                      setActiveThemeHex(null);
                    }}
                    onClose={() => setActiveThemeHex(null)}
                  />
                )}
              </div>

              {/* Target / Select Layer Button with Count */}
              <button
                type="button"
                title={`Select ${count} layer${count > 1 ? "s" : ""} with this color`}
                onClick={() => {
                  if (nodeIds && (nodeIds instanceof Set || Array.isArray(nodeIds))) {
                    setSelection(Array.from(nodeIds));
                  }
                }}
                className="flex items-center gap-1 p-1 rounded text-[var(--text-3)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                >
                  <circle cx="7" cy="7" r="5" />
                  <circle cx="7" cy="7" r="1.5" fill="currentColor" />
                </svg>
                <span className="text-xs font-normal text-[var(--text-2)]">
                  {count}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function EmptyInspector({ doc, tokens }) {
  const activePageId = useEditorStore((s) => s.activePageId);
  const setPageBackground = useEditorStore((s) => s.setPageBackground);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);

  const activePage =
    doc.pages?.find((p) => p.id === activePageId) || doc.pages?.[0] || {};
  const currentBg = activePage.background || "#F2F2F2";

  return (
    <div className="flex flex-col gap-5 p-3.5 text-[var(--text-1)] select-none">
      {/* Page Section */}
      <div className="flex flex-col gap-2">
        <div className="text-[12px] font-medium text-[var(--text-1)] tracking-tight">
          Page
        </div>
        <ColorRow
          color={currentBg}
          alpha={1}
          unified={true}
          tokenName={activePage?.bgTokenName || (activePage?.bgTokenId ? tokens.find((t) => t.id === activePage.bgTokenId)?.name : null)}
          tokenId={activePage?.bgTokenId}
          onChange={(newColor) => {
            if (activePage?.id) {
              setPageBackground(activePage.id, newColor);
            }
          }}
          showAlpha={true}
          tokens={tokens}
          onBindToken={(tok) => {
            const val = tok.value || tok.color;
            if (val && activePage?.id) {
              setPageBackground(activePage.id, val, { bgTokenId: tok.id, bgTokenName: tok.name });
            }
          }}
        />
      </div>

      {/* MCP Section */}
      <div className="flex flex-col gap-2">
        <div className="text-[12px] font-medium text-[var(--text-1)] tracking-tight">
          MCP
        </div>
        <button
          type="button"
          onClick={() => setMcpModalOpen(true)}
          className="w-full h-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] text-xs font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] hover:border-[var(--text-2)] transition-colors shadow-2xs flex items-center justify-center cursor-pointer"
        >
          Connect your agent
        </button>
      </div>

      {/* MCP Connect Dialog */}
      {mcpModalOpen && (
        <McpConnectModal onClose={() => setMcpModalOpen(false)} />
      )}
    </div>
  );
}

function TransitionEffectSection({
  title,
  stateKey,
  transition,
  onChangeTransition,
  curTransform,
  onChangeTransform,
  onReset,
  showGroupTrigger = false,
  groupTrigger = false,
  onToggleGroupTrigger = null,
  groupId = "",
  groupAncestors = [],
  onChangeGroupId = null,
}) {
  const tr = transition || {
    duration: stateKey === "pressed" ? 140 : 220,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    delay: 0,
  };

  const parseTransformEffect = (tStr) => {
    const s = String(tStr || "").trim();
    if (!s) return { effect: "none", value: 0 };
    let m = s.match(/^translateY\((-?\d+(?:\.\d+)?)px\)\s+scale\((-?\d+(?:\.\d+)?)\)$/i);
    if (m) return { effect: "liftScale", value: Number(m[1]) };
    m = s.match(/^translateY\((-?\d+(?:\.\d+)?)px\)$/i);
    if (m) return { effect: "translateY", value: Number(m[1]) };
    m = s.match(/^translateX\((-?\d+(?:\.\d+)?)px\)$/i);
    if (m) return { effect: "translateX", value: Number(m[1]) };
    m = s.match(/^scale\((-?\d+(?:\.\d+)?)\)$/i);
    if (m) return { effect: "scale", value: Number(m[1]) };
    m = s.match(/^scaleX\((-?\d+(?:\.\d+)?)\)$/i);
    if (m) return { effect: "scaleX", value: Number(m[1]) };
    m = s.match(/^scaleY\((-?\d+(?:\.\d+)?)\)$/i);
    if (m) return { effect: "scaleY", value: Number(m[1]) };
    m = s.match(/^rotate\((-?\d+(?:\.\d+)?)deg\)$/i);
    if (m) return { effect: "rotate", value: Number(m[1]) };
    m = s.match(/^skewX\((-?\d+(?:\.\d+)?)deg\)$/i);
    if (m) return { effect: "skewX", value: Number(m[1]) };
    m = s.match(/^skewY\((-?\d+(?:\.\d+)?)deg\)$/i);
    if (m) return { effect: "skewY", value: Number(m[1]) };
    return { effect: "custom", value: s };
  };

  const EFFECT_META = {
    none: { label: "None", unit: "", defaultVal: 0 },
    translateY: { label: "Lift / Move Y", unit: "px", defaultVal: -2, min: -40, max: 40, step: 1 },
    translateX: { label: "Slide / Move X", unit: "px", defaultVal: 4, min: -40, max: 40, step: 1 },
    scale: { label: "Scale", unit: "×", defaultVal: stateKey === "pressed" ? 0.97 : 1.03, min: 0.5, max: 1.5, step: 0.01 },
    scaleX: { label: "Stretch X", unit: "×", defaultVal: 1.05, min: 0.5, max: 1.5, step: 0.01 },
    scaleY: { label: "Stretch Y", unit: "×", defaultVal: 1.05, min: 0.5, max: 1.5, step: 0.01 },
    liftScale: { label: "Lift + Scale", unit: "px", defaultVal: -4, min: -30, max: 30, step: 1 },
    rotate: { label: "Rotate", unit: "deg", defaultVal: 3, min: -45, max: 45, step: 1 },
    skewX: { label: "Skew X", unit: "deg", defaultVal: -3, min: -25, max: 25, step: 1 },
    skewY: { label: "Skew Y", unit: "deg", defaultVal: 2, min: -25, max: 25, step: 1 },
  };

  const parsed = parseTransformEffect(curTransform);
  const activeEffect = parsed.effect;
  const meta = EFFECT_META[activeEffect] || EFFECT_META.none;

  const applyEffect = (eff, val) => {
    if (eff === "none") onChangeTransform("");
    else if (eff === "translateY") onChangeTransform(`translateY(${val}px)`);
    else if (eff === "translateX") onChangeTransform(`translateX(${val}px)`);
    else if (eff === "scale") onChangeTransform(`scale(${val})`);
    else if (eff === "scaleX") onChangeTransform(`scaleX(${val})`);
    else if (eff === "scaleY") onChangeTransform(`scaleY(${val})`);
    else if (eff === "liftScale") onChangeTransform(`translateY(${val}px) scale(1.03)`);
    else if (eff === "rotate") onChangeTransform(`rotate(${val}deg)`);
    else if (eff === "skewX") onChangeTransform(`skewX(${val}deg)`);
    else if (eff === "skewY") onChangeTransform(`skewY(${val}deg)`);
  };

  return (
    <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
      <div className="flex h-8 items-center justify-between">
        <span className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
          {title}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-[var(--text-3)]">
            {tr.duration ?? 220}ms
          </span>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="text-[10px] font-medium text-[var(--text-3)] hover:text-rose-500 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Duration</span>
          <div className="col-span-8 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={800}
              step={20}
              value={tr.duration ?? 220}
              onChange={(e) => onChangeTransition({ duration: Number(e.target.value) })}
              className="flex-1 accent-[#7C3AED]"
            />
            <span className="w-10 text-right text-[10px] font-mono text-[var(--text-2)]">
              {tr.duration ?? 220}ms
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Easing</span>
          <select
            value={tr.easing || "cubic-bezier(0.22, 1, 0.36, 1)"}
            onChange={(e) => onChangeTransition({ easing: e.target.value })}
            className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#7C3AED]"
          >
            <option value="cubic-bezier(0.22, 1, 0.36, 1)">Smooth (Expo)</option>
            <option value="cubic-bezier(0.34, 1.56, 0.64, 1)">Spring Pop</option>
            <option value="ease-out">Ease Out</option>
            <option value="ease-in-out">Ease In-Out</option>
            <option value="linear">Linear</option>
          </select>
        </div>

        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Delay</span>
          <div className="col-span-8 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={400}
              step={20}
              value={tr.delay ?? 0}
              onChange={(e) => onChangeTransition({ delay: Number(e.target.value) })}
              className="flex-1 accent-[#7C3AED]"
            />
            <span className="w-10 text-right text-[10px] font-mono text-[var(--text-2)]">
              {tr.delay ?? 0}ms
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 items-center gap-2">
          <span className="col-span-4 text-[11px] text-[var(--text-2)]">Effect</span>
          <select
            value={activeEffect === "custom" ? "none" : activeEffect}
            onChange={(e) => {
              const nextEff = e.target.value;
              const defVal = EFFECT_META[nextEff]?.defaultVal ?? 0;
              applyEffect(nextEff, defVal);
            }}
            className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#7C3AED]"
          >
            <option value="none">None</option>
            <option value="translateY">Lift / Move Y (px)</option>
            <option value="translateX">Slide / Move X (px)</option>
            <option value="scale">Scale (×)</option>
            <option value="scaleX">Stretch X (×)</option>
            <option value="scaleY">Stretch Y (×)</option>
            <option value="liftScale">Lift + Scale (px)</option>
            <option value="rotate">Rotate (deg)</option>
            <option value="skewX">Skew X (deg)</option>
            <option value="skewY">Skew Y (deg)</option>
          </select>
        </div>

        {activeEffect !== "none" && activeEffect !== "custom" && (
          <div className="grid grid-cols-12 items-center gap-2">
            <span className="col-span-4 text-[11px] text-[var(--text-2)]">Amount</span>
            <div className="col-span-8 flex items-center gap-2">
              <input
                type="range"
                min={meta.min}
                max={meta.max}
                step={meta.step}
                value={Number.isFinite(parsed.value) ? parsed.value : meta.defaultVal}
                onChange={(e) => applyEffect(activeEffect, Number(e.target.value))}
                className="flex-1 accent-[#7C3AED]"
              />
              <div className="flex items-center gap-0.5 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-1.5 h-7">
                <input
                  type="number"
                  step={meta.step}
                  value={Number.isFinite(parsed.value) ? parsed.value : meta.defaultVal}
                  onChange={(e) => applyEffect(activeEffect, Number(e.target.value))}
                  className="w-11 bg-transparent text-right text-[11px] font-mono text-[var(--text-1)] outline-none"
                />
                <span className="text-[10px] text-[var(--text-3)]">{meta.unit}</span>
              </div>
            </div>
          </div>
        )}

        {showGroupTrigger && onToggleGroupTrigger && (
          <div className="flex flex-col gap-1.5 pt-1">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-[11px] text-[var(--text-2)]">
                Trigger on parent hover (Group)
              </span>
              <input
                type="checkbox"
                checked={Boolean(groupTrigger)}
                onChange={(e) => onToggleGroupTrigger(e.target.checked)}
                className="accent-[#7C3AED]"
              />
            </label>
            {groupTrigger && groupAncestors.length > 0 && onChangeGroupId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-[var(--text-2)] shrink-0">Group parent</span>
                <select
                  value={groupId || ""}
                  onChange={(e) => onChangeGroupId(e.target.value)}
                  className="h-7 flex-1 min-w-0 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#7C3AED] cursor-pointer"
                >
                  <option value="">Auto (Component / Direct)</option>
                  {groupAncestors.map((anc) => (
                    <option key={anc.id} value={anc.id}>
                      {anc.name || anc.type}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Inspector() {
  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const activeComponentId = useEditorStore((s) => s.activeComponentId);
  const activeVariationId = useEditorStore((s) => s.activeVariationId);
  const activeStateKey = useEditorStore((s) => s.activeStateKey);
  const inspectorStateKey = useEditorStore((s) => s.inspectorStateKey);
  const activeBreakpoint = useEditorStore((s) => s.activeBreakpoint);
  const activePhoneWidth = useEditorStore((s) => s.activePhoneWidth);
  const resetNodeBreakpoint = useEditorStore((s) => s.resetNodeBreakpoint);
  const statePreviewEnabled = useEditorStore((s) => s.statePreviewEnabled);
  const toggleStatePreview = useEditorStore((s) => s.toggleStatePreview);
  const setNodePosition = useEditorStore((s) => s.setNodePosition);
  const setNodeSizing = useEditorStore((s) => s.setNodeSizing);
  const setNodeRotation = useEditorStore((s) => s.setNodeRotation);
  const patchNodeStyle = useEditorStore((s) => s.patchNodeStyle);
  const patchNodeLayout = useEditorStore((s) => s.patchNodeLayout);
  const patchNodeText = useEditorStore((s) => s.patchNodeText);
  const patchNode = useEditorStore((s) => s.patchNode);
  const addFlex = useEditorStore((s) => s.addFlex);
  const removeFlex = useEditorStore((s) => s.removeFlex);
  const addGrid = useEditorStore((s) => s.addGrid);
  const removeGrid = useEditorStore((s) => s.removeGrid);
  const alignNodes = useEditorStore((s) => s.alignNodes);
  const distributeNodes = useEditorStore((s) => s.distributeNodes);

  const tokens = doc.tokens;
  const activeComp = activeComponentId
    ? (doc.components || []).find((c) => c.id === activeComponentId) || null
    : null;
  const selectedNodes = selection.map((id) => doc.nodes[id]).filter(Boolean);
  const rawSingleNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  let instRootNode = rawSingleNode;
  while (instRootNode && !instRootNode.componentRef?.componentId && instRootNode.parentId) {
    instRootNode = doc.nodes[instRootNode.parentId];
  }
  const instComp =
    !activeComp && instRootNode?.componentRef?.componentId
      ? (doc.components || []).find((c) => c.id === instRootNode.componentRef.componentId) || null
      : null;
  const instVariations = instComp ? getComponentVariations(instComp) : [];
  const instVariation = instComp
    ? instVariations.find((v) => v.id === instRootNode.componentRef?.variationId) || instVariations[0]
    : null;
  const instStateCfg =
    instVariation && inspectorStateKey !== "initial"
      ? instVariation.states?.[inspectorStateKey]
      : null;
  const instBaseCfg = instVariation ? instVariation.states?.initial : null;
  const findMatchingCompNode = (stateRootId) => {
    if (!stateRootId || !doc.nodes[stateRootId] || !rawSingleNode) return null;
    if (rawSingleNode.id === instRootNode?.id) return doc.nodes[stateRootId];
    const targetMaster = rawSingleNode.masterNodeId || rawSingleNode.id;
    for (const sid of subtreeIds(doc.nodes, stateRootId)) {
      const sn = doc.nodes[sid];
      if (sn && (sn.masterNodeId === targetMaster || sn.id === targetMaster)) return sn;
    }
    return null;
  };
  const instStateNode =
    instStateCfg?.enabled && instStateCfg?.rootNodeId
      ? findMatchingCompNode(instStateCfg.rootNodeId)
      : null;
  const instVariationBaseNode =
    !instStateNode && instBaseCfg?.rootNodeId && instVariation?.id !== instVariations[0]?.id
      ? findMatchingCompNode(instBaseCfg.rootNodeId)
      : null;

  let node = rawSingleNode;
  if (rawSingleNode) {
    if (rawSingleNode.states?.[inspectorStateKey]?.enabled) {
      node = resolveNodeWithInspectorState(rawSingleNode, inspectorStateKey);
    } else if (!activeComp && instStateNode && inspectorStateKey !== "initial") {
      node = {
        ...rawSingleNode,
        ...(instStateNode.style ? { style: { ...(rawSingleNode.style || {}), ...instStateNode.style } } : {}),
        ...(instStateNode.text ? { text: { ...(rawSingleNode.text || {}), ...instStateNode.text } } : {}),
        ...(instStateNode.rawStyle ? { rawStyle: instStateNode.rawStyle } : {}),
      };
    } else if (!activeComp && instVariationBaseNode && inspectorStateKey === "initial") {
      node = {
        ...rawSingleNode,
        ...(instVariationBaseNode.style ? { style: { ...(rawSingleNode.style || {}), ...instVariationBaseNode.style } } : {}),
        ...(instVariationBaseNode.text ? { text: { ...(rawSingleNode.text || {}), ...instVariationBaseNode.text } } : {}),
        ...(instVariationBaseNode.rawStyle ? { rawStyle: instVariationBaseNode.rawStyle } : {}),
      };
    } else {
      node = resolveNodeWithInspectorState(rawSingleNode, inspectorStateKey);
    }
    if (!activeComp && activeBreakpoint && activeBreakpoint !== "desktop" && (!inspectorStateKey || inspectorStateKey === "initial")) {
      node = applyBreakpointOverrides(node, activeBreakpoint);
    }
  }

  if (selectedNodes.length === 0) {
    return <EmptyInspector doc={doc} tokens={tokens} />;
  }

  if (!node) {
    return (
      <div className="p-4" data-inspector="true">
        <div className="mb-4 flex items-center gap-2">
          <span className="rounded-[var(--radius-sm)] bg-[var(--surface-hover)] px-1.5 py-0.5 text-[var(--type-micro)] uppercase">
            {selectedNodes.length} elements
          </span>
        </div>
        <Section title="Position">
          <div className="grid grid-cols-2 gap-2">
            <NumField label="X" value={null} />
            <NumField label="Y" value={null} />
          </div>
        </Section>
        <Section title="Size">
          <div className="grid grid-cols-2 gap-2">
            <NumField label="W" value={null} />
            <NumField label="H" value={null} />
          </div>
        </Section>
        <Section title="Align">
          <div className="flex flex-wrap gap-1">
            {[
              ["left", <AlignLeft size={12} />, "Align left"],
              ["center", <AlignCenter size={12} />, "Align center"],
              ["right", <AlignRight size={12} />, "Align right"],
            ].map(([align, icon, title]) => (
              <button
                key={align}
                type="button"
                onClick={() => alignNodes(align)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] transition-colors cursor-pointer"
                title={title}
              >
                {icon}
              </button>
            ))}
            {[
              ["top", <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><line x1="2" y1="2" x2="14" y2="2" /><path d="M8 14V6M5 9l3-3 3 3" /></svg>, "Align top"],
              ["middle", <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><line x1="2" y1="8" x2="14" y2="8" strokeDasharray="2 2" /><path d="M8 2v3M8 11v3M5 4l3-2 3 2M5 12l3 2 3-2" /></svg>, "Align middle"],
              ["bottom", <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><line x1="2" y1="14" x2="14" y2="14" /><path d="M8 2v8M5 7l3 3 3-3" /></svg>, "Align bottom"],
            ].map(([align, icon, title]) => (
              <button
                key={align}
                type="button"
                onClick={() => alignNodes(align)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] transition-colors cursor-pointer"
                title={title}
              >
                {icon}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Distribute">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => distributeNodes("horizontal")}
              className="flex h-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] px-2 transition-colors cursor-pointer"
              title="Distribute horizontally"
            >
              <span className="text-[10px] font-mono">↔</span>
            </button>
            <button
              type="button"
              onClick={() => distributeNodes("vertical")}
              className="flex h-7 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] text-[var(--text-1)] px-2 transition-colors cursor-pointer"
              title="Distribute vertically"
            >
              <span className="text-[10px] font-mono">↕</span>
            </button>
          </div>
        </Section>
        <SelectionColorsSection
          selection={selection}
          doc={doc}
          tokens={tokens}
        />
        <p className="text-[var(--type-micro)] text-[var(--text-2)]">
          Style editing applies to a single selection in M2.
        </p>
      </div>
    );
  }

  const parent = node.parentId ? doc.nodes[node.parentId] : null;
  const parentIsFlex = parent?.layout?.mode === "flex";
  const inFlowFlexChild = parentIsFlex && !node?.position?.absolute;
  const style = node.style ?? {};
  const patchStyle = (p) => patchNodeStyle(node.id, p);

  return (
    <div className="p-4" data-inspector="true">
      {/* ------------------------------------------------ Layout & Flex */}
      <LayoutSection
        node={node}
        tokens={tokens}
        doc={doc}
        setNodePosition={setNodePosition}
        setNodeRotation={setNodeRotation}
        setNodeSizing={setNodeSizing}
        patchNode={patchNode}
        patchNodeLayout={patchNodeLayout}
        patchStyle={patchStyle}
        addFlex={addFlex}
        removeFlex={removeFlex}
        addGrid={addGrid}
        removeGrid={removeGrid}
      />

      {/* ------------------------------------------------ Node Interaction State Switcher (Initial / Hover / Pressed) */}
      {rawSingleNode && (
        <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold text-[var(--text-1)]">State</span>
            <button
              type="button"
              onClick={toggleStatePreview}
              title={statePreviewEnabled ? "Interactive canvas preview ON (click to disable)" : "Preview hover & pressed effects on canvas"}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                statePreviewEnabled
                  ? "bg-[#7C3AED] text-white border-[#7C3AED] shadow-xs"
                  : "bg-[var(--surface-content)] text-[var(--text-2)] border-[var(--line)] hover:text-[var(--text-1)] hover:border-[#7C3AED]/50"
              }`}
            >
              <Play size={11} className={statePreviewEnabled ? "fill-current" : ""} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface-content)] p-1 border border-[var(--line)]">
            {[
              { key: "initial", label: "Initial" },
              { key: "hover", label: "Hover" },
              { key: "pressed", label: "Pressed" },
            ].map((tab) => {
              const isActive = (inspectorStateKey || "initial") === tab.key;
              const hasOverrides =
                tab.key !== "initial" &&
                Boolean(
                  rawSingleNode.states?.[tab.key]?.enabled ||
                    instVariation?.states?.[tab.key]?.enabled,
                );
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() =>
                    useEditorStore.getState().setInspectorStateKey(tab.key)
                  }
                  className={`relative h-7 rounded-md text-[11px] font-medium transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                    isActive
                      ? "bg-[#7C3AED] text-white shadow-2xs"
                      : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {hasOverrides && !isActive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#7C3AED]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {rawSingleNode && (inspectorStateKey === "hover" || inspectorStateKey === "pressed") && (
        <TransitionEffectSection
          title={inspectorStateKey === "hover" ? "Hover Transition" : "Pressed Transition"}
          stateKey={inspectorStateKey}
          transition={
            rawSingleNode.states?.[inspectorStateKey]?.enabled
              ? rawSingleNode.states[inspectorStateKey].transition
              : instStateCfg?.enabled
                ? instStateCfg.transition
                : undefined
          }
          onChangeTransition={(patch) =>
            useEditorStore
              .getState()
              .updateNodeStateTransition(rawSingleNode.id, inspectorStateKey, patch)
          }
          curTransform={node?.rawStyle?.transform || ""}
          onChangeTransform={(tVal) => {
            const nextRaw = { ...(node?.rawStyle || {}) };
            if (tVal) nextRaw.transform = tVal;
            else delete nextRaw.transform;
            patchNode(rawSingleNode.id, { rawStyle: nextRaw });
          }}
          onReset={
            rawSingleNode.states?.[inspectorStateKey]?.enabled
              ? () =>
                  useEditorStore
                    .getState()
                    .resetNodeState(rawSingleNode.id, inspectorStateKey)
              : undefined
          }
          showGroupTrigger={Boolean(rawSingleNode?.parentId)}
          groupTrigger={rawSingleNode?.states?.[inspectorStateKey]?.trigger === "parent"}
          groupId={rawSingleNode?.states?.[inspectorStateKey]?.groupId || ""}
          groupAncestors={(() => {
            const out = [];
            let cur = rawSingleNode?.parentId ? doc?.nodes?.[rawSingleNode.parentId] : null;
            let guard = 0;
            while (cur && guard < 12) {
              guard++;
              out.push(cur);
              cur = cur.parentId ? doc?.nodes?.[cur.parentId] : null;
            }
            return out;
          })()}
          onChangeGroupId={(nextGroupId) =>
            useEditorStore
              .getState()
              .updateNodeStateTransition(rawSingleNode.id, inspectorStateKey, {
                trigger: "parent",
                groupId: nextGroupId,
              })
          }
          onToggleGroupTrigger={(checked) =>
            useEditorStore
              .getState()
              .updateNodeStateTransition(rawSingleNode.id, inspectorStateKey, {
                trigger: checked ? "parent" : "self",
              })
          }
        />
      )}

      {/* ------------------------------------------------ Hover / Pressed Transition Controls (Component Canvas) */}
      {activeComp && (activeStateKey === "hover" || activeStateKey === "pressed") && (() => {
        const vars = getComponentVariations(activeComp);
        const curVr = vars.find((v) => v.id === activeVariationId) || vars[0];
        const stCfg = curVr?.states?.[activeStateKey];
        if (!curVr || !stCfg?.enabled) return null;
        const rootId = stCfg.rootNodeId;
        const rootNode = rootId ? doc.nodes[rootId] : null;
        return (
          <TransitionEffectSection
            title={activeStateKey === "hover" ? "Hover Transition" : "Pressed Transition"}
            stateKey={activeStateKey}
            transition={stCfg.transition}
            onChangeTransition={(patch) =>
              useEditorStore
                .getState()
                .updateVariationStateTransition(activeComp.id, curVr.id, activeStateKey, patch)
            }
            curTransform={rootNode?.rawStyle?.transform || ""}
            onChangeTransform={(tVal) => {
              if (!rootNode) return;
              const nextRaw = { ...(rootNode.rawStyle || {}) };
              if (tVal) nextRaw.transform = tVal;
              else delete nextRaw.transform;
              patchNode(rootNode.id, { rawStyle: nextRaw });
            }}
          />
        );
      })()}

      {/* ------------------------------------------------ Component Variation Picker (on Page Instance) */}
      {!activeComp && (() => {
        let instNode = node;
        while (instNode && !instNode.componentRef?.componentId && instNode.parentId) {
          instNode = doc.nodes[instNode.parentId];
        }
        if (!instNode?.componentRef?.componentId) return null;
        const refComp = (doc.components || []).find((c) => c.id === instNode.componentRef.componentId);
        if (!refComp) return null;
        const variations = getComponentVariations(refComp);
        const curVarId = instNode.componentRef.variationId || variations[0]?.id || "v1";
        const hasInstanceOverrides = (() => {
          const stack = [instNode.id];
          const seen = new Set();
          while (stack.length) {
            const cid = stack.pop();
            if (!cid || seen.has(cid)) continue;
            seen.add(cid);
            const cn = doc.nodes[cid];
            if (!cn) continue;
            if (cn.instanceOverrides && Object.keys(cn.instanceOverrides).length > 0) return true;
            if (Array.isArray(cn.childIds)) stack.push(...cn.childIds);
          }
          return false;
        })();
        return (
          <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
            <div className="flex h-8 items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD] truncate">
                ◇ {refComp.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {hasInstanceOverrides && (
                  <button
                    type="button"
                    onClick={() => useEditorStore.getState().resetInstanceToComponent(instNode.id)}
                    className="text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    title="Reset custom page overrides back to component variation"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => useEditorStore.getState().detachInstanceToLayers(instNode.id)}
                  className="text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--text-1)] hover:underline cursor-pointer"
                  title="Detach from component into normal editable layers"
                >
                  Detach
                </button>
                <button
                  type="button"
                  onClick={() => useEditorStore.getState().openComponentCanvas(refComp.id)}
                  className="text-[11px] font-medium text-[#146EE6] hover:underline cursor-pointer"
                >
                  Edit component
                </button>
              </div>
            </div>
            <div className="grid grid-cols-12 items-center gap-2 pt-1">
              <span className="col-span-4 text-[11px] text-[var(--text-2)]">Variation</span>
              <select
                value={curVarId}
                onChange={(e) =>
                  patchNode(instNode.id, {
                    componentRef: {
                      ...instNode.componentRef,
                      variationId: e.target.value,
                    },
                  })
                }
                className="col-span-8 h-7 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[11px] text-[var(--text-1)] outline-none focus:border-[#146EE6]"
              >
                {variations.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        );
      })()}

      {/* ------------------------------------------------ SVG Replace */}
      {(node.type === "svg" || node.type === "path") && (
        <div className="border-b border-[var(--line)] pb-3 mb-3 select-none">
          <div className="flex h-8 items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-1)]">SVG</span>
          </div>
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("canvastool:open-add-svg-modal", {
                  detail: {
                    onSelect: (svgMarkup) => {
                      patchNode(node.id, {
                        type: "svg",
                        svgMarkup,
                        rawSvg: svgMarkup,
                        svgOuterHtml: svgMarkup,
                        childIds: [],
                      });
                    },
                  },
                }),
              );
            }}
            title="Click to replace SVG from Vector Library"
            className="w-full flex items-center gap-2.5 rounded-lg border border-[var(--line)] hover:border-[var(--accent)] bg-[var(--surface-content)] p-2 text-left cursor-pointer transition-colors"
          >
            <div className="w-9 h-9 shrink-0 rounded-md border border-[var(--line)] bg-[var(--surface-panel)] flex items-center justify-center overflow-hidden p-1.5">
              {(node.svgMarkup || node.rawSvg || node.svgOuterHtml) ? (
                <span
                  className="w-full h-full flex items-center justify-center text-[var(--text-1)] [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                  dangerouslySetInnerHTML={{ __html: node.svgMarkup || node.rawSvg || node.svgOuterHtml }}
                />
              ) : (
                <span className="text-[9px] font-mono text-[var(--text-3)]">SVG</span>
              )}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-[11.5px] font-medium text-[var(--text-1)] truncate">
                {node.name || "Vector"}
              </span>
              <span className="text-[10px] font-mono text-[var(--text-3)]">
                {Math.round(node.size?.w?.px ?? node.w ?? 24)}×{Math.round(node.size?.h?.px ?? node.h ?? 24)} · Click to change
              </span>
            </div>
          </button>
          <div className="mt-2">
            <InputColorRow
              label="Color"
              value={node.color || node.style?.color || ""}
              defaultValue="#18181B"
              tokens={tokens}
              onChange={(nextColor) => {
                // When editing Hover/Pressed state, save only state.style.color so the
                // base Initial SVG markup stays intact and CSS recolors it on hover/active.
                if (inspectorStateKey && inspectorStateKey !== "initial") {
                  patchNode(node.id, {
                    color: nextColor,
                    style: { ...(node.style || {}), color: nextColor },
                  });
                  return;
                }
                const recolorMarkup = (raw) => {
                  if (!raw || typeof raw !== "string") return raw;
                  return raw
                    .replace(/\b(stroke|fill)=["'](?!none\b|transparent\b|url\()[^"']+["']/gi, `$1="${nextColor}"`)
                    .replace(/\b(stroke|fill):\s*(?!none\b|transparent\b|url\()[^;}"']+/gi, `$1:${nextColor}`);
                };
                const patch = {
                  color: nextColor,
                  style: { ...(node.style || {}), color: nextColor },
                };
                if (node.svgMarkup) patch.svgMarkup = recolorMarkup(node.svgMarkup);
                if (node.rawSvg) patch.rawSvg = recolorMarkup(node.rawSvg);
                if (node.svgOuterHtml) patch.svgOuterHtml = recolorMarkup(node.svgOuterHtml);
                if (node.pathData || node.fill) patch.fill = nextColor;
                if (node.stroke) patch.stroke = nextColor;
                // Also recolor child vector path nodes if this SVG was parsed into children
                if (Array.isArray(node.childIds) && node.childIds.length > 0 && doc?.nodes) {
                  for (const cid of node.childIds) {
                    const ch = doc.nodes[cid];
                    if (!ch) continue;
                    const cp = { color: nextColor, style: { ...(ch.style || {}), color: nextColor } };
                    if (ch.fill && ch.fill !== "none") cp.fill = nextColor;
                    if (ch.stroke && ch.stroke !== "none") cp.stroke = nextColor;
                    if (ch.style?.stroke?.paint) {
                      cp.style.stroke = { ...ch.style.stroke, paint: { ...ch.style.stroke.paint, kind: "solid", color: nextColor } };
                    }
                    if (ch.style?.fill && ch.style.fill.kind === "solid") {
                      cp.style.fill = { ...ch.style.fill, color: nextColor };
                    }
                    patchNode(cid, cp);
                  }
                }
                patchNode(node.id, patch);
              }}
              onClear={() =>
                patchNode(node.id, {
                  color: "",
                  style: { ...(node.style || {}), color: undefined },
                })
              }
            />
          </div>
        </div>
      )}

      {/* ------------------------------------------------ Input Settings */}
      {node.type === "input" && (
        <InputSection node={node} tokens={tokens} patchNode={patchNode} patchNodeText={patchNodeText} />
      )}

      {/* ------------------------------------------------ Text (M2) */}
      {(node.type === "text" || node.type === "input") && (
        <TextSection
          node={
            node.text
              ? node
              : {
                  ...node,
                  text: {
                    fontFamily: "Inter",
                    fontSize: 14,
                    fontWeight: node.input?.kind === "submit" ? 600 : 400,
                    color: node.input?.kind === "submit" ? "#FFFFFF" : "#18181B",
                    align: node.input?.kind === "submit" ? "center" : "left",
                  },
                }
          }
          tokens={tokens}
          patchNodeText={patchNodeText}
        />
      )}

      {/* ------------------------------------------------ Underline (for Text) */}
      {node.type === "text" && (
        <UnderlineSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
          patchNodeText={patchNodeText}
        />
      )}

      {/* ------------------------------------------------ Stroke (for Text) */}
      {node.type === "text" && (
        <TextStrokeSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
          patchNodeText={patchNodeText}
        />
      )}

      {/* ------------------------------------------------ Radius */}
      {node.type !== "text" && node.type !== "path" && (
        <RadiusSection node={node} tokens={tokens} patchStyle={patchStyle} />
      )}

      {/* ------------------------------------------------ Blending */}
      {node.type !== "text" && (
        <BlendingSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
        />
      )}

      {/* ------------------------------------------------ Image */}
      {node.type === "image" && (
        <ImageSection
          node={node}
          tokens={tokens}
          assets={doc.assets ?? {}}
          addAsset={useEditorStore.getState().addAsset}
          patchNode={patchNode}
          patchStyle={patchStyle}
        />
      )}

      {/* ------------------------------------------------ Video */}
      {node.type === "video" && (
        <VideoSection
          node={node}
          tokens={tokens}
          assets={doc.assets ?? {}}
          addAsset={useEditorStore.getState().addAsset}
          patchNode={patchNode}
        />
      )}

      {/* ------------------------------------------------ Fill */}
      {/* Shader nodes paint themselves (M5) — a CSS fill would be
          invisible underneath the WebGL canvas, so the section hides. */}
      {node.type !== "shader" && (
        <FillSection node={node} tokens={tokens} patchStyle={patchStyle} patchNode={patchNode} />
      )}

      {/* ------------------------------------------------ Path (M4) */}
      {node.type === "path" && (
        <PathSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
          patchNode={patchNode}
        />
      )}

      {/* ------------------------------------------------ Shader (M5) */}
      {node.type === "shader" && (
        <ShaderSection node={node} tokens={tokens} patchNode={patchNode} />
      )}

      {/* ------------------------------------------------ Outline */}
      {node.type !== "text" && node.type !== "path" && (
        <OutlineSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
        />
      )}

      {/* ------------------------------------------------ Border */}
      {node.type !== "text" && node.type !== "path" && (
        <BorderSection
          node={node}
          tokens={tokens}
          patchStyle={patchStyle}
        />
      )}

      {/* ------------------------------------------------ Shadows */}
      <ShadowList
        title="Shadow"
        shadows={style.shadow}
        shadowType={style.shadowType ?? "box"}
        onShadowTypeChange={(shadowType) => patchStyle({ shadowType })}
        tokens={tokens}
        onChange={(shadow) => patchStyle({ shadow })}
      />
      {node.type !== "text" && (
        <ShadowList
          title="Inner shadow"
          shadows={style.innerShadow}
          tokens={tokens}
          onChange={(innerShadow) => patchStyle({ innerShadow })}
        />
      )}

      {/* ------------------------------------------------ Filters */}
      <FiltersSection node={node} patchStyle={patchStyle} />

      {/* ------------------------------------------------ Guides (M4) */}
      {(node.type === "frame" || node.type === "artboard") && (
        <GuidesSection node={node} patchNode={patchNode} tokens={tokens} />
      )}

      {/* ------------------------------------------------ Link / Click Action */}
      <LinkSection node={node} patchNode={patchNode} pages={doc?.pages ?? []} />

      {/* ------------------------------------------------ Website Animations, Interactions & Mobile */}
      <WebsiteFeaturesSection node={node} doc={doc} patchNode={patchNode} />

      {/* ------------------------------------------------ Other styles */}
      <OtherStylesSection node={node} patchStyle={patchStyle} patchNode={patchNode} />

      {/* ------------------------------------------------ Selection colors */}
      <SelectionColorsSection
        selection={selection}
        doc={doc}
        tokens={tokens}
      />

      {/* ------------------------------------------------ Export */}
      <ExportSection node={node} doc={doc} />
    </div>
  );
}
