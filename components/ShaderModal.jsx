"use client";

import { useState, useEffect, useMemo } from "react";
import {
  PRESETS,
  GRADIENT_PRESETS,
  PARAM_DEFS,
  gradientPresetCss,
} from "@/lib/shader";
import ShaderNode, { shaderFallbackCss } from "@/components/ShaderNode";
import { useEditorStore } from "@/lib/store";
import * as G from "@/lib/geometry";
import {
  Sparkles,
  Search,
  X,
  Plus,
  Shuffle,
  RotateCcw,
  Layers,
  Check,
  Wand2,
  Sliders,
} from "lucide-react";

const SIZE_OPTIONS = [
  { id: "card", label: "480 × 360", sub: "Card", w: 480, h: 360 },
  { id: "square", label: "400 × 400", sub: "Square", w: 400, h: 400 },
  { id: "hero", label: "960 × 540", sub: "Hero", w: 960, h: 540 },
  { id: "mobile", label: "390 × 680", sub: "Portrait", w: 390, h: 680 },
];

const RADIUS_OPTIONS = [0, 16, 28, 40];

const SHADER_CATEGORIES = ["All", "Mesh", "Dark", "Iridescent", "Warm", "Atmosphere"];
const GRADIENT_CATEGORIES = ["All", "Vibrant", "Dark", "Warm", "Iridescent", "Pastel", "Neutral"];

const FILLABLE_KINDS = new Set(["frame", "rect", "ellipse", "polygon", "star", "path", "text"]);

function cloneShaderPreset(p) {
  return {
    preset: p.name,
    colors: [...p.colors],
    params: { ...p.params },
  };
}

function cloneGradientPreset(p) {
  return {
    name: p.name,
    gradientType: p.gradientType || "linear",
    angle: Number.isFinite(p.angle) ? p.angle : 135,
    stops: (p.stops || []).map((s) => ({ ...s, alpha: s.alpha ?? 1 })),
  };
}

export default function ShaderModal({ isOpen, onClose }) {
  const [tab, setTab] = useState("shaders"); // "shaders" | "gradients"
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("All");

  // Active shader draft state
  const [selectedShaderName, setSelectedShaderName] = useState(PRESETS[0].name);
  const [draftShader, setDraftShader] = useState(() => cloneShaderPreset(PRESETS[0]));

  // Active gradient draft state
  const [selectedGradientName, setSelectedGradientName] = useState(GRADIENT_PRESETS[0].name);
  const [draftGradient, setDraftGradient] = useState(() => cloneGradientPreset(GRADIENT_PRESETS[0]));

  // Output dimensions & corner radius
  const [sizeId, setSizeId] = useState("card");
  const [radius, setRadius] = useState(16);

  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const viewport = useEditorStore((s) => s.viewport);
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const activePageId = useEditorStore((s) => s.activePageId);

  // Determine target frame at viewport center
  const targetParent = useMemo(() => {
    if (!doc || !canvasSize) return null;
    try {
      const centre = G.screenToCanvas(viewport, {
        x: canvasSize.w / 2,
        y: canvasSize.h / 2,
      });
      const pg = doc.pages.find((p) => p.id === activePageId);
      const pid = G.findFrameAtPoint(doc.nodes, pg, centre);
      if (!pid) return null;
      const parent = doc.nodes[pid];
      if (!parent || parent.layout?.mode === "flex" || parent.layout?.mode === "grid") return null;
      return parent;
    } catch {
      return null;
    }
  }, [doc, viewport, canvasSize, activePageId]);

  // Compatible selected node for "Apply to Selected"
  const selectedNode = useMemo(() => {
    if (!doc || !selection || selection.length !== 1) return null;
    return doc.nodes[selection[0]] || null;
  }, [doc, selection]);

  const canApplyToSelected = useMemo(() => {
    if (!selectedNode) return false;
    if (tab === "shaders") return selectedNode.kind === "shader";
    return FILLABLE_KINDS.has(selectedNode.kind);
  }, [selectedNode, tab]);

  // Reset category filter when switching tabs
  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    setCategory("All");
  };

  // Select a shader preset
  const handlePickShader = (preset) => {
    setSelectedShaderName(preset.name);
    setDraftShader(cloneShaderPreset(preset));
  };

  // Select a gradient preset
  const handlePickGradient = (preset) => {
    setSelectedGradientName(preset.name);
    setDraftGradient(cloneGradientPreset(preset));
  };

  // Filtered items for the active tab
  const filteredShaders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PRESETS.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.subtitle || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        p.colors.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, category]);

  const filteredGradients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GRADIENT_PRESETS.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.subtitle || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        p.stops.some((s) => s.color.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, category]);

  // Is current draft modified relative to its source preset?
  const isModified = useMemo(() => {
    if (tab === "shaders") {
      const base = PRESETS.find((p) => p.name === selectedShaderName) || PRESETS[0];
      if (!base) return false;
      if (draftShader.colors.some((c, i) => c.toUpperCase() !== base.colors[i].toUpperCase())) return true;
      return Object.keys(PARAM_DEFS).some(
        (k) => Number(draftShader.params?.[k]) !== Number(base.params?.[k]),
      );
    }
    const base = GRADIENT_PRESETS.find((p) => p.name === selectedGradientName) || GRADIENT_PRESETS[0];
    if (!base) return false;
    if (draftGradient.gradientType !== base.gradientType) return true;
    if (Number(draftGradient.angle) !== Number(base.angle)) return true;
    return draftGradient.stops.some(
      (s, i) => s.color.toUpperCase() !== (base.stops[i]?.color || "").toUpperCase(),
    );
  }, [tab, selectedShaderName, draftShader, selectedGradientName, draftGradient]);

  const handleResetDraft = () => {
    if (tab === "shaders") {
      const base = PRESETS.find((p) => p.name === selectedShaderName) || PRESETS[0];
      setDraftShader(cloneShaderPreset(base));
    } else {
      const base = GRADIENT_PRESETS.find((p) => p.name === selectedGradientName) || GRADIENT_PRESETS[0];
      setDraftGradient(cloneGradientPreset(base));
    }
  };

  const handleShuffle = () => {
    if (tab === "shaders") {
      const pool = filteredShaders.length > 0 ? filteredShaders : PRESETS;
      const other = pool.filter((p) => p.name !== selectedShaderName);
      const picked = (other.length > 0 ? other : pool)[Math.floor(Math.random() * (other.length || pool.length))];
      setSelectedShaderName(picked.name);
      setDraftShader({
        preset: picked.name,
        colors: [...picked.colors],
        params: {
          ...picked.params,
          rotation: Math.round((picked.params.rotation + 45 + Math.random() * 90) % 360),
          distortion: Math.min(100, Math.max(15, Math.round(picked.params.distortion + (Math.random() * 24 - 12)))),
        },
      });
    } else {
      const pool = filteredGradients.length > 0 ? filteredGradients : GRADIENT_PRESETS;
      const other = pool.filter((p) => p.name !== selectedGradientName);
      const picked = (other.length > 0 ? other : pool)[Math.floor(Math.random() * (other.length || pool.length))];
      setSelectedGradientName(picked.name);
      setDraftGradient({
        ...cloneGradientPreset(picked),
        angle: picked.gradientType === "radial" ? 0 : Math.round((picked.angle + 45) % 360),
      });
    }
  };

  const currentSize = SIZE_OPTIONS.find((s) => s.id === sizeId) || SIZE_OPTIONS[0];

  const handleInsert = (overrideDetail = null) => {
    const detail =
      overrideDetail ||
      (tab === "shaders"
        ? {
            kind: "shader",
            name: draftShader.preset || "Shader",
            width: currentSize.w,
            height: currentSize.h,
            radius,
            shader: {
              preset: draftShader.preset,
              colors: [...draftShader.colors],
              params: { ...draftShader.params },
            },
          }
        : {
            kind: "gradient",
            name: draftGradient.name || "Gradient",
            width: currentSize.w,
            height: currentSize.h,
            radius,
            fill: {
              kind: "gradient",
              gradientType: draftGradient.gradientType,
              angle: draftGradient.angle,
              stops: draftGradient.stops.map((s) => ({ ...s })),
            },
          });

    window.dispatchEvent(new CustomEvent("canvastool:add-shader", { detail }));
    onClose();
  };

  const handleApplyToSelected = () => {
    if (!selectedNode || !canApplyToSelected) return;
    const st = useEditorStore.getState();
    if (tab === "shaders" && selectedNode.kind === "shader") {
      st.patchNode?.(selectedNode.id, {
        shader: {
          preset: draftShader.preset,
          colors: [...draftShader.colors],
          params: { ...draftShader.params },
        },
        name: selectedNode.name === "Shader" ? draftShader.preset : selectedNode.name,
      });
      st.showToast?.({ message: `Updated "${selectedNode.name}" with ${draftShader.preset}` });
      onClose();
      return;
    }
    if (tab === "gradients") {
      const gradFill = {
        kind: "gradient",
        gradientType: draftGradient.gradientType,
        angle: draftGradient.angle,
        stops: draftGradient.stops.map((s) => ({ ...s })),
      };
      st.patchNodeStyle?.(selectedNode.id, {
        fill: gradFill,
        fills: [gradFill],
      });
      st.showToast?.({ message: `Applied "${draftGradient.name}" gradient to "${selectedNode.name}"` });
      onClose();
    }
  };

  // Keyboard shortcuts inside modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleInsert();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!isOpen) return null;

  // Pseudo node for live WebGL preview stage
  const previewNode = {
    id: "__shader-modal-preview__",
    kind: "shader",
    rect: { x: 0, y: 0, w: 400, h: 260 },
    shader: draftShader,
  };

  const categories = tab === "shaders" ? SHADER_CATEGORIES : GRADIENT_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shaders and Gradients Studio"
        className="w-full max-w-[980px] h-[min(88vh,680px)] rounded-2xl border border-[var(--line)] bg-[var(--surface-panel)] shadow-[0_28px_90px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden select-none animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Studio Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--line)] bg-[var(--surface-content)]">
          {/* Brand Emblem + Title */}
          <div className="flex items-center gap-3">
            <div
              className="relative w-8 h-8 rounded-xl flex items-center justify-center shadow-sm ring-1 ring-white/20 shrink-0 overflow-hidden"
              style={{
                background:
                  "linear-gradient(135deg, #635BFF 0%, #00D4FF 52%, #FF7AE5 100%)",
              }}
            >
              <Sparkles size={15} className="text-white drop-shadow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-1)]">
                  Shaders & Gradients
                </h2>
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-2)]">
                  {tab === "shaders" ? "WebGL Mesh" : "CSS Stops"}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-2)] leading-tight mt-0.5">
                Pick a studio surface, customize palette & motion, and place directly on canvas
              </p>
            </div>
          </div>

          {/* Center Segmented Tab Switcher */}
          <div className="flex items-center rounded-xl border border-[var(--line)] bg-[var(--surface-hover)] p-1 gap-1">
            <button
              type="button"
              onClick={() => handleTabChange("shaders")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all cursor-pointer ${
                tab === "shaders"
                  ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              <Wand2 size={13} />
              <span>Shaders</span>
              <span className="text-[10px] opacity-65 tabular-nums">({PRESETS.length})</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("gradients")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all cursor-pointer ${
                tab === "gradients"
                  ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
            >
              <Layers size={13} />
              <span>Gradients</span>
              <span className="text-[10px] opacity-65 tabular-nums">({GRADIENT_PRESETS.length})</span>
            </button>
          </div>

          {/* Search + Close */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vibe or #hex..."
                className="w-44 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] pl-8 pr-7 py-1.5 text-[12px] text-[var(--text-1)] placeholder:text-[var(--text-2)]/70 outline-none focus:border-[var(--accent)] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Category Filter Sub-bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-2.5 border-b border-[var(--line)] bg-[var(--surface-panel)]">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs"
                      : "bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleShuffle}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] text-[11px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors shrink-0 cursor-pointer"
            title="Remix a random preset"
          >
            <Shuffle size={12} />
            <span>Remix</span>
          </button>
        </div>

        {/* Main Split Body: Left Card Grid + Right Live Studio Inspector */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Preset Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
            {tab === "shaders" ? (
              filteredShaders.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-6">
                  <Sparkles size={28} className="text-[var(--text-2)]/40 mb-2" />
                  <p className="text-[13px] font-medium text-[var(--text-1)]">No matching shaders</p>
                  <p className="text-[11px] text-[var(--text-2)] mt-1">
                    Try clearing your search or switching category chips.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredShaders.map((preset) => {
                    const isSelected = selectedShaderName === preset.name;
                    return (
                      <div
                        key={preset.name}
                        role="button"
                        tabIndex={0}
                        onClick={() => handlePickShader(preset)}
                        onDoubleClick={() =>
                          handleInsert({
                            kind: "shader",
                            name: preset.name,
                            width: currentSize.w,
                            height: currentSize.h,
                            radius,
                            shader: cloneShaderPreset(preset),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handlePickShader(preset);
                          }
                        }}
                        className={`group relative rounded-xl border bg-[var(--surface-content)] overflow-hidden text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25 shadow-md"
                            : "border-[var(--line)] hover:border-[var(--text-2)]/40 hover:shadow-sm"
                        }`}
                      >
                        {/* Swatch Artboard */}
                        <div
                          className="relative w-full aspect-[16/10] overflow-hidden"
                          style={{ background: shaderFallbackCss(preset.colors) }}
                        >
                          {/* Subtle editorial sheen & inner bezel */}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-white/10 pointer-events-none" />
                          <div className="absolute inset-0 ring-1 ring-inset ring-white/15 pointer-events-none" />

                          {/* Category badge */}
                          <span className="absolute top-2 left-2 rounded-md bg-black/45 backdrop-blur-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">
                            {preset.category || "Mesh"}
                          </span>

                          {/* Quick Add Trigger on Hover */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsert({
                                kind: "shader",
                                name: preset.name,
                                width: currentSize.w,
                                height: currentSize.h,
                                radius,
                                shader: cloneShaderPreset(preset),
                              });
                            }}
                            className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/90 text-zinc-900 shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 hover:scale-105 transition-all cursor-pointer"
                            title={`Insert ${preset.name} right away`}
                          >
                            <Plus size={13} strokeWidth={2.5} />
                          </button>

                          {isSelected && (
                            <span className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow">
                              <Check size={11} strokeWidth={3} />
                            </span>
                          )}
                        </div>

                        {/* Metadata Strip */}
                        <div className="p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold text-[var(--text-1)] truncate">
                              {preset.name}
                            </div>
                            <div className="text-[10px] text-[var(--text-2)] truncate">
                              {preset.subtitle}
                            </div>
                          </div>
                          {/* 4 color dots */}
                          <div className="flex items-center -space-x-1 shrink-0">
                            {preset.colors.map((c, idx) => (
                              <span
                                key={idx}
                                className="w-3 h-3 rounded-full ring-1 ring-[var(--surface-content)]"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : filteredGradients.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-6">
                <Layers size={28} className="text-[var(--text-2)]/40 mb-2" />
                <p className="text-[13px] font-medium text-[var(--text-1)]">No matching gradients</p>
                <p className="text-[11px] text-[var(--text-2)] mt-1">
                  Try clearing your search or switching category chips.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredGradients.map((preset) => {
                  const isSelected = selectedGradientName === preset.name;
                  return (
                    <div
                      key={preset.name}
                      role="button"
                      tabIndex={0}
                      onClick={() => handlePickGradient(preset)}
                      onDoubleClick={() => {
                        const cloned = cloneGradientPreset(preset);
                        handleInsert({
                          kind: "gradient",
                          name: cloned.name,
                          width: currentSize.w,
                          height: currentSize.h,
                          radius,
                          fill: {
                            kind: "gradient",
                            gradientType: cloned.gradientType,
                            angle: cloned.angle,
                            stops: cloned.stops,
                          },
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handlePickGradient(preset);
                        }
                      }}
                      className={`group relative rounded-xl border bg-[var(--surface-content)] overflow-hidden text-left transition-all cursor-pointer ${
                        isSelected
                          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/25 shadow-md"
                          : "border-[var(--line)] hover:border-[var(--text-2)]/40 hover:shadow-sm"
                      }`}
                    >
                      <div
                        className="relative w-full aspect-[16/10] overflow-hidden"
                        style={{ background: gradientPresetCss(preset) }}
                      >
                        <div className="absolute inset-0 ring-1 ring-inset ring-white/15 pointer-events-none" />
                        <span className="absolute top-2 left-2 rounded-md bg-black/45 backdrop-blur-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-white/90">
                          {preset.gradientType} · {preset.category}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const cloned = cloneGradientPreset(preset);
                            handleInsert({
                              kind: "gradient",
                              name: cloned.name,
                              width: currentSize.w,
                              height: currentSize.h,
                              radius,
                              fill: {
                                kind: "gradient",
                                gradientType: cloned.gradientType,
                                angle: cloned.angle,
                                stops: cloned.stops,
                              },
                            });
                          }}
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/90 text-zinc-900 shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 hover:scale-105 transition-all cursor-pointer"
                          title={`Insert ${preset.name} right away`}
                        >
                          <Plus size={13} strokeWidth={2.5} />
                        </button>
                        {isSelected && (
                          <span className="absolute bottom-2 right-2 w-5 h-5 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow">
                            <Check size={11} strokeWidth={3} />
                          </span>
                        )}
                      </div>

                      <div className="p-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[var(--text-1)] truncate">
                            {preset.name}
                          </div>
                          <div className="text-[10px] text-[var(--text-2)] truncate">
                            {preset.subtitle}
                          </div>
                        </div>
                        <div className="flex items-center -space-x-1 shrink-0">
                          {preset.stops.slice(0, 4).map((s, idx) => (
                            <span
                              key={idx}
                              className="w-3 h-3 rounded-full ring-1 ring-[var(--surface-content)]"
                              style={{ backgroundColor: s.color }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Live Studio Preview & Tweak Panel */}
          <div className="w-full md:w-[340px] shrink-0 border-t md:border-t-0 md:border-l border-[var(--line)] bg-[var(--surface-content)] flex flex-col overflow-y-auto p-4 gap-4">
            {/* Live Preview Stage */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-2)] flex items-center gap-1.5">
                  <Sliders size={11} />
                  Live Studio Preview
                </span>
                {isModified && (
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="relative w-full h-[185px] rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] p-2 flex items-center justify-center overflow-hidden">
                <div
                  className="w-full h-full overflow-hidden shadow-inner ring-1 ring-black/10 transition-all"
                  style={{ borderRadius: `${Math.min(radius, 28)}px` }}
                >
                  {tab === "shaders" ? (
                    <ShaderNode node={previewNode} zoomOverride={1.5} />
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{ background: gradientPresetCss(draftGradient) }}
                    />
                  )}
                </div>
                <span className="absolute bottom-3.5 left-4 rounded-md bg-black/55 backdrop-blur-md px-2 py-0.5 text-[10px] font-medium text-white">
                  {tab === "shaders" ? draftShader.preset : draftGradient.name}
                </span>
              </div>
            </div>

            {/* Editable Color Stops */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--text-1)]">
                  {tab === "shaders" ? "Mesh Colors" : "Color Stops"}
                </span>
                <span className="text-[10px] text-[var(--text-2)]">Click swatch to edit</span>
              </div>

              {tab === "shaders" ? (
                <div className="grid grid-cols-4 gap-2">
                  {draftShader.colors.map((hex, idx) => (
                    <label
                      key={idx}
                      className="group relative flex flex-col items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-1.5 cursor-pointer hover:border-[var(--text-2)]/50 transition-colors"
                    >
                      <span
                        className="w-full h-6 rounded-md ring-1 ring-black/10"
                        style={{ backgroundColor: hex }}
                      />
                      <span className="text-[10px] font-mono text-[var(--text-2)] uppercase">
                        {hex.replace("#", "")}
                      </span>
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) => {
                          const next = [...draftShader.colors];
                          next[idx] = e.target.value.toUpperCase();
                          setDraftShader((prev) => ({ ...prev, colors: next }));
                        }}
                        className="sr-only"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {draftGradient.stops.slice(0, 4).map((stop, idx) => (
                    <label
                      key={idx}
                      className="group relative flex flex-col items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-1.5 cursor-pointer hover:border-[var(--text-2)]/50 transition-colors"
                    >
                      <span
                        className="w-full h-6 rounded-md ring-1 ring-black/10"
                        style={{ backgroundColor: stop.color }}
                      />
                      <span className="text-[10px] font-mono text-[var(--text-2)] uppercase">
                        {stop.color.replace("#", "")}
                      </span>
                      <input
                        type="color"
                        value={stop.color}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setDraftGradient((prev) => ({
                            ...prev,
                            stops: prev.stops.map((s, sIdx) =>
                              sIdx === idx ? { ...s, color: val } : s,
                            ),
                          }));
                        }}
                        className="sr-only"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Shader Params OR Gradient Type + Angle */}
            {tab === "shaders" ? (
              <div className="flex flex-col gap-2.5">
                {["distortion", "softness", "grain", "scale"].map((key) => {
                  const def = PARAM_DEFS[key];
                  const val = draftShader.params[key] ?? def.default;
                  return (
                    <div key={key} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[var(--text-2)]">{def.label}</span>
                        <span className="font-mono text-[var(--text-1)] tabular-nums">
                          {key === "scale" ? Number(val).toFixed(2) : Math.round(val)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={def.min}
                        max={def.max}
                        step={def.step}
                        value={val}
                        onChange={(e) => {
                          const num = parseFloat(e.target.value);
                          setDraftShader((prev) => ({
                            ...prev,
                            params: { ...prev.params, [key]: num },
                          }));
                        }}
                        className="w-full accent-[var(--accent)] h-1.5 rounded-lg cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-1)] mb-1.5">
                    Gradient Type
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--surface-panel)] p-1 border border-[var(--line)]">
                    {["linear", "radial", "conic"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setDraftGradient((prev) => ({ ...prev, gradientType: t }))
                        }
                        className={`py-1 rounded-md text-[11px] font-medium capitalize transition-all cursor-pointer ${
                          draftGradient.gradientType === t
                            ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                            : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                {draftGradient.gradientType !== "radial" && (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[var(--text-2)]">Angle</span>
                      <span className="font-mono text-[var(--text-1)] tabular-nums">
                        {Math.round(draftGradient.angle)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={draftGradient.angle}
                      onChange={(e) =>
                        setDraftGradient((prev) => ({
                          ...prev,
                          angle: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full accent-[var(--accent)] h-1.5 rounded-lg cursor-pointer"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Output Size & Radius */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--line)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--text-1)]">Canvas Size</span>
                <span className="text-[10px] font-mono text-[var(--text-2)]">
                  {currentSize.w} × {currentSize.h}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSizeId(opt.id)}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] transition-all cursor-pointer ${
                      sizeId === opt.id
                        ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-1)] font-medium"
                        : "border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                    }`}
                  >
                    <span>{opt.sub}</span>
                    <span className="text-[10px] font-mono opacity-75">{opt.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between mt-1">
                <span className="text-[11px] font-semibold text-[var(--text-1)]">Corner Radius</span>
                <div className="flex items-center gap-1">
                  {RADIUS_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRadius(r)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition-all cursor-pointer ${
                        radius === r
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold"
                          : "bg-[var(--surface-panel)] border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Studio Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[var(--line)] bg-[var(--surface-content)]">
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-2)]">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              {targetParent
                ? `Placing inside frame "${targetParent.name}"`
                : `Placing at canvas center · ${currentSize.w} × ${currentSize.h}px`}
            </span>
            <span className="hidden sm:inline text-[var(--text-2)]/50">· ⌘/Ctrl + Enter</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            {canApplyToSelected && (
              <button
                type="button"
                onClick={handleApplyToSelected}
                className="px-3.5 py-2 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/15 transition-colors cursor-pointer"
              >
                Apply to “{selectedNode.name}”
              </button>
            )}
            <button
              type="button"
              onClick={() => handleInsert()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[12px] font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Sparkles size={13} />
              <span>{tab === "shaders" ? "Insert Shader" : "Insert Gradient"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
