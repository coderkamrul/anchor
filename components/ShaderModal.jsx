"use client";

import { useState, useEffect, useMemo } from "react";
import { PRESETS, GRADIENT_PRESETS, gradientPresetCss } from "@/lib/shader";
import { shaderFallbackCss } from "@/components/ShaderNode";
import { useEditorStore } from "@/lib/store";
import { Sparkles, Layers, Search, X, ArrowUpRight, Check } from "lucide-react";

const SHADER_CATEGORIES = ["All", "Mesh", "Dark", "Iridescent", "Warm", "Atmosphere"];
const GRADIENT_CATEGORIES = ["All", "Vibrant", "Dark", "Warm", "Iridescent", "Pastel", "Neutral"];
const FILLABLE_TYPES = new Set(["frame", "rect", "ellipse", "polygon", "star", "path", "text"]);

export default function ShaderModal({ isOpen, onClose }) {
  const [tab, setTab] = useState("shaders"); // "shaders" | "gradients"
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [applyToSelected, setApplyToSelected] = useState(true);

  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);

  const selectedNode = useMemo(() => {
    if (!doc || !selection || selection.length !== 1) return null;
    return doc.nodes[selection[0]] || null;
  }, [doc, selection]);

  const canApplyToSelected = useMemo(() => {
    if (!selectedNode) return false;
    if (tab === "shaders") return selectedNode.type === "shader";
    return FILLABLE_TYPES.has(selectedNode.type);
  }, [selectedNode, tab]);

  const activeCategories = useMemo(() => {
    const baseList = tab === "shaders" ? PRESETS : GRADIENT_PRESETS;
    const names = tab === "shaders" ? SHADER_CATEGORIES : GRADIENT_CATEGORIES;
    return names.map((cat) => ({
      name: cat,
      count:
        cat === "All"
          ? baseList.length
          : baseList.filter((item) => item.category === cat).length,
    }));
  }, [tab]);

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

  const handleSelectShader = (preset) => {
    const shaderPayload = {
      preset: preset.name,
      colors: [...preset.colors],
      params: { ...preset.params },
    };

    if (canApplyToSelected && applyToSelected && selectedNode) {
      const st = useEditorStore.getState();
      st.patchNode?.(selectedNode.id, {
        shader: shaderPayload,
        name: selectedNode.name === "Shader" ? preset.name : selectedNode.name,
      });
      st.showToast?.({ message: `Updated "${selectedNode.name}" with ${preset.name}` });
      onClose();
      return;
    }

    window.dispatchEvent(
      new CustomEvent("canvastool:add-shader", {
        detail: {
          kind: "shader",
          name: preset.name,
          width: 480,
          height: 360,
          radius: 16,
          shader: shaderPayload,
        },
      }),
    );
    onClose();
  };

  const handleSelectGradient = (preset) => {
    const gradFill = {
      kind: "gradient",
      gradientType: preset.gradientType || "linear",
      angle: Number.isFinite(preset.angle) ? preset.angle : 135,
      stops: (preset.stops || []).map((s) => ({ ...s, alpha: s.alpha ?? 1 })),
    };

    if (canApplyToSelected && applyToSelected && selectedNode) {
      const st = useEditorStore.getState();
      st.patchNodeStyle?.(selectedNode.id, {
        fill: gradFill,
        fills: [gradFill],
      });
      st.showToast?.({ message: `Applied "${preset.name}" to "${selectedNode.name}"` });
      onClose();
      return;
    }

    window.dispatchEvent(
      new CustomEvent("canvastool:add-shader", {
        detail: {
          kind: "gradient",
          name: preset.name,
          width: 480,
          height: 360,
          radius: 16,
          fill: gradFill,
        },
      }),
    );
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const visibleCount =
    tab === "shaders" ? filteredShaders.length : filteredGradients.length;

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shaders & Gradients"
        className="w-[min(94vw,1040px)] h-[min(84vh,640px)] rounded-2xl border border-[var(--line)] bg-[var(--surface-content)] shadow-2xl flex overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Sidebar Rail */}
        <aside className="w-[228px] shrink-0 border-r border-[var(--line)] bg-[var(--surface-panel)] flex flex-col justify-between p-3 overflow-y-auto">
          <div className="flex flex-col gap-5">
            {/* Title */}
            <div className="px-2 pt-1">
              <h2 className="text-[14px] font-semibold text-[var(--text-1)] tracking-tight">
                Surface Library
              </h2>
              <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                Shaders & CSS gradients
              </p>
            </div>

            {/* Library Type Switch */}
            <div className="flex flex-col gap-1">
              <span className="px-2 pb-1 text-[11px] font-medium text-[var(--text-2)]">
                Library
              </span>
              {[
                { id: "shaders", label: "Mesh Shaders", icon: Sparkles, count: PRESETS.length },
                { id: "gradients", label: "Gradients", icon: Layers, count: GRADIENT_PRESETS.length },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setCategory("All");
                    }}
                    className={`h-9 px-2.5 rounded-lg flex items-center justify-between text-[12px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "bg-[var(--surface-content)] text-[var(--text-1)] font-medium border border-[var(--line)] shadow-2xs"
                        : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon size={15} strokeWidth={1.6} />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-2)]">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Category Filters */}
            <div className="flex flex-col gap-1">
              <span className="px-2 pb-1 text-[11px] font-medium text-[var(--text-2)]">
                Style
              </span>
              {activeCategories.map((cat) => {
                const active = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`h-8 px-2.5 rounded-lg flex items-center justify-between text-[12px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "bg-[var(--surface-hover)] text-[var(--text-1)] font-medium"
                        : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]/60"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-2)]">
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selection Action Mode Toggle */}
          <div className="px-2.5 py-2.5 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] flex flex-col gap-1.5">
            <div className="text-[10px] font-medium text-[var(--text-2)]">
              Click action
            </div>
            {canApplyToSelected ? (
              <button
                type="button"
                onClick={() => setApplyToSelected((v) => !v)}
                className="w-full text-left text-[11px] font-medium text-[var(--text-1)] hover:text-[var(--accent)] transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {applyToSelected ? `Update "${selectedNode.name}"` : "Insert new layer"}
                </span>
                <span className="text-[10px] text-[var(--accent)] shrink-0">Switch</span>
              </button>
            ) : (
              <div className="text-[11px] text-[var(--text-1)]">
                Place new layer · edit in Inspector
              </div>
            )}
          </div>
        </aside>

        {/* Right Full-Width Gallery Grid */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[var(--surface-content)]">
          {/* Header Bar */}
          <header className="h-14 shrink-0 px-5 border-b border-[var(--line)] flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md flex items-center h-9 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-3 focus-within:border-[var(--accent)] transition-colors">
              <Search size={15} strokeWidth={1.6} className="text-[var(--text-2)] shrink-0 mr-2.5" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search presets, palettes, or hex color"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--text-1)] placeholder:text-[var(--text-2)]/70 outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-[12px] text-[var(--text-2)] font-mono tabular-nums">
                {visibleCount} presets
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <X size={16} strokeWidth={1.6} />
              </button>
            </div>
          </header>

          {/* Wide Card Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            {tab === "shaders" ? (
              filteredShaders.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <p className="text-[14px] font-medium text-[var(--text-1)]">
                    No matching shaders
                  </p>
                  <p className="text-[12px] text-[var(--text-2)] mt-1">
                    Try another keyword or switch style filter.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredShaders.map((preset) => {
                    const isActive =
                      canApplyToSelected && selectedNode?.shader?.preset === preset.name;
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => handleSelectShader(preset)}
                        className={`group rounded-xl border bg-[var(--surface-panel)]/40 overflow-hidden text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                          isActive
                            ? "border-[var(--accent)] ring-1 ring-[var(--accent)]"
                            : "border-[var(--line)] hover:border-[var(--text-2)]/50 hover:bg-[var(--surface-panel)]"
                        }`}
                      >
                        <div
                          className="relative w-full aspect-[16/10]"
                          style={{ background: shaderFallbackCss(preset.colors) }}
                        >
                          <div className="absolute inset-0 ring-1 ring-inset ring-black/10 pointer-events-none" />
                          {isActive ? (
                            <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-xs">
                              <Check size={12} strokeWidth={2.5} />
                            </span>
                          ) : (
                            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/65 backdrop-blur-xs px-2.5 py-1 text-[11px] font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity">
                              <span>
                                {canApplyToSelected && applyToSelected ? "Apply" : "Insert"}
                              </span>
                              <ArrowUpRight size={12} />
                            </span>
                          )}
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--surface-content)]">
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-[var(--text-1)] truncate">
                              {preset.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-2)] truncate">
                              {preset.subtitle || preset.category || "WebGL Mesh"}
                            </div>
                          </div>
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
                      </button>
                    );
                  })}
                </div>
              )
            ) : filteredGradients.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <p className="text-[14px] font-medium text-[var(--text-1)]">
                  No matching gradients
                </p>
                <p className="text-[12px] text-[var(--text-2)] mt-1">
                  Try another keyword or switch style filter.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredGradients.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleSelectGradient(preset)}
                    className="group rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/40 hover:border-[var(--text-2)]/50 hover:bg-[var(--surface-panel)] overflow-hidden text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <div
                      className="relative w-full aspect-[16/10]"
                      style={{ background: gradientPresetCss(preset) }}
                    >
                      <div className="absolute inset-0 ring-1 ring-inset ring-black/10 pointer-events-none" />
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/65 backdrop-blur-xs px-2.5 py-1 text-[11px] font-medium text-white opacity-0 group-hover:opacity-100 transition-opacity">
                        <span>
                          {canApplyToSelected && applyToSelected ? "Apply" : "Insert"}
                        </span>
                        <ArrowUpRight size={12} />
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-[var(--surface-content)]">
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--text-1)] truncate">
                          {preset.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-2)] capitalize truncate">
                          {preset.gradientType} · {preset.subtitle || preset.category}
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
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
