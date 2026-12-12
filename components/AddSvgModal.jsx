"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { PRESET_SVGS, parseSvgToNodes } from "@/lib/svg";
import { useEditorStore } from "@/lib/store";
import * as G from "@/lib/geometry";
import {
  Shapes,
  Upload,
  Code2,
  Search,
  X,
  Trash2,
  FileCode2,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 2L15 8.5L22 9.3L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9.3L9 8.5L12 2Z" />
</svg>`;

const CUSTOM_SVG_STORAGE_KEY = "anchor_custom_svg_library_v1";

function loadCustomSvgs() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SVG_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((s) => s && s.id && s.svg) : [];
  } catch {
    return [];
  }
}

function saveCustomSvgs(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_SVG_STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

export default function AddSvgModal({ isOpen, onClose, onSelectSvg = null }) {
  const [tab, setTab] = useState("presets"); // "presets" | "upload" | "code"
  const [customSvgText, setCustomSvgText] = useState("");
  const [uploadedFile, setUploadedFile] = useState(null); // { name, size, svgText }
  const [customSvgs, setCustomSvgs] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [previewDarkBg, setPreviewDarkBg] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setCustomSvgs(loadCustomSvgs());
    }
  }, [isOpen]);

  const persistCustomSvg = (svgMarkup, name = "Custom SVG") => {
    const clean = (svgMarkup || "").trim();
    if (!clean) return;
    setCustomSvgs((prev) => {
      if (prev.some((s) => s.svg.trim() === clean)) return prev;
      const next = [
        {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: (name || "Custom SVG").trim() || "Custom SVG",
          category: "uploaded",
          svg: clean,
          isCustom: true,
        },
        ...prev,
      ].slice(0, 120);
      saveCustomSvgs(next);
      return next;
    });
  };

  const removeCustomSvg = (id, e) => {
    e.stopPropagation();
    setCustomSvgs((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveCustomSvgs(next);
      return next;
    });
  };

  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const viewport = useEditorStore((s) => s.viewport);
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const addSvgTree = useEditorStore((s) => s.addSvgTree);
  const showToast = useEditorStore((s) => s.showToast);

  const allLibrarySvgs = useMemo(
    () => [...customSvgs, ...PRESET_SVGS],
    [customSvgs],
  );

  // Category list with counts
  const categoryStats = useMemo(() => {
    const counts = { all: allLibrarySvgs.length };
    if (customSvgs.length > 0) counts.uploaded = customSvgs.length;
    PRESET_SVGS.forEach((p) => {
      const cat = (p.category || "other").toLowerCase();
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts).map(([id, count]) => ({
      id,
      label: id === "all" ? "All icons" : id.charAt(0).toUpperCase() + id.slice(1),
      count,
    }));
  }, [allLibrarySvgs.length, customSvgs.length]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allLibrarySvgs.filter((p) => {
      const cat = (p.category || "other").toLowerCase();
      const matchCat = activeCategory === "all" || cat === activeCategory;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        cat.includes(q);
      return matchCat && matchQuery;
    });
  }, [allLibrarySvgs, activeCategory, searchQuery]);

  const validateMarkup = (markup) => {
    if (!markup || !markup.trim()) {
      return {
        valid: false,
        message: "Waiting for SVG input",
        nw: 32,
        nh: 32,
        pathCount: 0,
        viewBox: "—",
      };
    }
    try {
      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(markup, "image/svg+xml");
      if (parsedDoc.querySelector("parsererror")) {
        return {
          valid: false,
          message: "Invalid SVG XML syntax",
          nw: 32,
          nh: 32,
          pathCount: 0,
          viewBox: "—",
        };
      }
      const svgEl = parsedDoc.querySelector("svg");
      if (!svgEl) {
        return {
          valid: false,
          message: "Missing <svg> root tag",
          nw: 32,
          nh: 32,
          pathCount: 0,
          viewBox: "—",
        };
      }
      const paths = parsedDoc.querySelectorAll(
        "path, polygon, polyline, circle, rect, ellipse, line",
      );
      const vb = svgEl.getAttribute("viewBox");
      let nw = parseFloat(svgEl.getAttribute("width")) || 0;
      let nh = parseFloat(svgEl.getAttribute("height")) || 0;
      if (vb) {
        const parts = vb.trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
          if (!nw) nw = parts[2];
          if (!nh) nh = parts[3];
        }
      }
      nw = Math.max(8, Math.round(nw || 32));
      nh = Math.max(8, Math.round(nh || 32));
      const ratio = nw / nh || 1;
      const thumbEdge = 36;
      const thumbW = ratio >= 1 ? thumbEdge : Math.max(12, Math.round(thumbEdge * ratio));
      const thumbH = ratio >= 1 ? Math.max(12, Math.round(thumbEdge / ratio)) : thumbEdge;
      return {
        valid: true,
        message: `${paths.length} vector ${paths.length === 1 ? "path" : "paths"} detected`,
        nw,
        nh,
        thumbW,
        thumbH,
        pathCount: paths.length,
        viewBox: vb || `0 0 ${nw} ${nh}`,
      };
    } catch {
      return {
        valid: false,
        message: "Parse error",
        nw: 32,
        nh: 32,
        thumbW: 36,
        thumbH: 36,
        pathCount: 0,
        viewBox: "—",
      };
    }
  };

  const activeRawMarkup =
    tab === "upload" ? uploadedFile?.svgText || "" : tab === "code" ? customSvgText : "";
  const activeValidation = useMemo(
    () => validateMarkup(activeRawMarkup),
    [activeRawMarkup],
  );

  const selectedNode = selection?.[0] ? doc?.nodes?.[selection[0]] : null;
  const targetParent =
    selectedNode?.type === "frame" || selectedNode?.kind === "frame"
      ? selectedNode
      : selectedNode?.parentId &&
        (doc?.nodes?.[selectedNode.parentId]?.type === "frame" ||
          doc?.nodes?.[selectedNode.parentId]?.kind === "frame")
      ? doc.nodes[selectedNode.parentId]
      : null;

  const insertSvgMarkup = (svgMarkup, name = "Vector", dims = null) => {
    const check = validateMarkup(svgMarkup);
    if (!check.valid) {
      showToast?.({ message: check.message });
      return;
    }

    if (tab === "upload" || tab === "code") {
      persistCustomSvg(svgMarkup, name);
    }

    if (typeof onSelectSvg === "function") {
      onSelectSvg(svgMarkup, name);
      onClose();
      return;
    }

    const prepared = svgMarkup.includes("currentColor")
      ? svgMarkup.replace(/currentColor/g, "#18181B")
      : svgMarkup;

    const finalDims = dims || { w: check.nw, h: check.nh };
    const targetParentId = targetParent ? targetParent.id : null;

    let targetPos = { x: 16, y: 16 };
    if (!targetParent) {
      const center = G.screenToCanvas(viewport, {
        x: (canvasSize?.w ?? 800) / 2,
        y: (canvasSize?.h ?? 600) / 2,
      });
      targetPos = {
        x: Math.round(center.x - finalDims.w / 2),
        y: Math.round(center.y - finalDims.h / 2),
      };
    }

    const hasComplexSvgElements =
      /<(defs|linearGradient|radialGradient|clipPath|mask|filter|text|use|pattern)\b/i.test(
        prepared,
      );

    const parsed = parseSvgToNodes(
      doc,
      prepared,
      targetParentId,
      targetPos,
      finalDims,
    );
    if (!parsed) {
      showToast?.({ message: "Could not convert SVG markup to vector nodes" });
      return;
    }

    if (hasComplexSvgElements || !parsed.pathNodes || parsed.pathNodes.length === 0) {
      parsed.svgNode.childIds = [];
      parsed.svgNode.svgMarkup = prepared;
      parsed.pathNodes = [];
    }

    if (name) parsed.svgNode.name = name;
    addSvgTree(parsed.svgNode, parsed.pathNodes);
    showToast?.({
      message: targetParent
        ? `Added "${name}" to ${targetParent.name || "Frame"}`
        : `Added "${name}" to canvas`,
    });
    onClose();
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
      showToast?.({ message: "Please select a valid .svg file" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text === "string") {
        const svgName = file.name.replace(/\.svg$/i, "");
        setUploadedFile({
          name: svgName,
          size: `${Math.max(0.1, Math.round((file.size / 1024) * 10) / 10)} KB`,
          svgText: text,
        });
        const check = validateMarkup(text);
        if (check.valid) persistCustomSvg(text, svgName);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFileUpload(files[0]);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        e.key === "Enter" &&
        (e.ctrlKey || e.metaKey) &&
        (tab === "code" || (tab === "upload" && uploadedFile))
      ) {
        e.preventDefault();
        insertSvgMarkup(
          activeRawMarkup,
          tab === "upload" ? uploadedFile?.name || "Uploaded SVG" : "Custom SVG",
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Vector & SVG Library"
        className="w-[min(94vw,1020px)] h-[min(84vh,640px)] rounded-2xl border border-[var(--line)] bg-[var(--surface-content)] shadow-2xl flex overflow-hidden select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Sidebar */}
        <aside className="w-[228px] shrink-0 border-r border-[var(--line)] bg-[var(--surface-panel)] flex flex-col justify-between p-3 overflow-y-auto">
          <div className="flex flex-col gap-5">
            {/* Dialog Brand Title */}
            <div className="px-2 pt-1">
              <h2 className="text-[14px] font-semibold text-[var(--text-1)] tracking-tight">
                Vector Assets
              </h2>
              <p className="text-[11px] text-[var(--text-2)] mt-0.5">
                Editable canvas paths
              </p>
            </div>

            {/* Source Mode Navigation */}
            <div className="flex flex-col gap-1">
              <span className="px-2 pb-1 text-[11px] font-medium text-[var(--text-2)]">
                Source
              </span>
              {[
                { id: "presets", label: "Icon Library", icon: Shapes, count: PRESET_SVGS.length },
                { id: "upload", label: "Upload SVG", icon: Upload },
                { id: "code", label: "Paste Markup", icon: Code2 },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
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
                    {typeof item.count === "number" && (
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-2)]">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Category Filters (Icons Mode) */}
            {tab === "presets" && (
              <div className="flex flex-col gap-1">
                <span className="px-2 pb-1 text-[11px] font-medium text-[var(--text-2)]">
                  Categories
                </span>
                {categoryStats.map((cat) => {
                  const active = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`h-8 px-2.5 rounded-lg flex items-center justify-between text-[12px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        active
                          ? "bg-[var(--surface-hover)] text-[var(--text-1)] font-medium"
                          : "text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)]/60"
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-2)]">
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Target Placement Context */}
          <div className="px-2.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface-content)]">
            <div className="text-[10px] font-medium text-[var(--text-2)]">
              Destination
            </div>
            <div className="text-[11px] font-medium text-[var(--text-1)] truncate mt-0.5">
              {targetParent ? targetParent.name || "Selected Frame" : "Canvas center"}
            </div>
          </div>
        </aside>

        {/* Right Main Content Workspace */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[var(--surface-content)]">
          {/* Top Bar */}
          <header className="h-14 shrink-0 px-5 border-b border-[var(--line)] flex items-center justify-between gap-4">
            {tab === "presets" ? (
              <div className="relative flex-1 max-w-md flex items-center h-9 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-3 focus-within:border-[var(--accent)] transition-colors">
                <Search size={15} strokeWidth={1.6} className="text-[var(--text-2)] shrink-0 mr-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search icons by name or category"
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
            ) : (
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--text-1)]">
                  {tab === "upload" ? "Import SVG File" : "Paste Inline SVG Markup"}
                </h3>
                <p className="text-[11px] text-[var(--text-2)]">
                  {tab === "upload"
                    ? "Upload vector artwork to convert directly into native editable layers"
                    : "Paste clean <svg> XML to spawn vector paths on your canvas"}
                </p>
              </div>
            )}

            <div className="flex items-center gap-3">
              {tab === "presets" && (
                <span className="hidden sm:inline text-[12px] text-[var(--text-2)] font-mono tabular-nums">
                  {filteredPresets.length} results
                </span>
              )}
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

          {/* Main Tab Content */}
          {tab === "presets" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              {filteredPresets.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center">
                  <p className="text-[14px] font-medium text-[var(--text-1)]">
                    No icons found for “{searchQuery}”
                  </p>
                  <p className="text-[12px] text-[var(--text-2)] mt-1">
                    Try searching another keyword or switching to All icons.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2.5">
                  {filteredPresets.map((preset) => (
                    <div key={preset.id} className="group relative">
                      <button
                        type="button"
                        onClick={() =>
                          insertSvgMarkup(preset.svg, preset.name, { w: 32, h: 32 })
                        }
                        className="w-full h-22 rounded-xl border border-[var(--line)] bg-[var(--surface-panel)]/50 hover:bg-[var(--surface-hover)] hover:border-[var(--text-2)]/40 px-2.5 py-3 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <div
                          className="w-6 h-6 flex items-center justify-center text-[var(--text-1)] [&>svg]:w-5 [&>svg]:h-5"
                          dangerouslySetInnerHTML={{ __html: preset.svg }}
                        />
                        <span className="w-full text-center text-[11px] text-[var(--text-2)] group-hover:text-[var(--text-1)] truncate">
                          {preset.name}
                        </span>
                      </button>
                      {preset.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => removeCustomSvg(preset.id, e)}
                          title="Remove from SVG library"
                          aria-label="Remove from SVG library"
                          className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-md bg-[var(--surface-content)]/90 border border-[var(--line)] text-[var(--text-2)] opacity-0 group-hover:opacity-100 hover:text-red-500 transition-all cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "upload" && (
            <div className="flex-1 min-h-0 flex flex-col justify-between p-6 overflow-y-auto gap-5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".svg,image/svg+xml"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />

              <div className="flex-1 min-h-[240px] flex flex-col gap-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex-1 rounded-xl border-2 border-dashed p-8 flex flex-col items-center justify-center text-center gap-3 transition-colors cursor-pointer ${
                    isDraggingFile
                      ? "border-[var(--accent)] bg-[var(--surface-hover)]"
                      : "border-[var(--line)] bg-[var(--surface-panel)]/60 hover:bg-[var(--surface-hover)]/50"
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] flex items-center justify-center text-[var(--text-1)]">
                    <Upload size={20} strokeWidth={1.6} />
                  </div>
                  <div>
                    <p className="text-[14px] font-medium text-[var(--text-1)]">
                      Drop your SVG file here, or click to browse
                    </p>
                    <p className="text-[12px] text-[var(--text-2)] mt-1">
                      Supports standard `.svg` artwork with viewBox, paths, shapes, and strokes
                    </p>
                  </div>
                  <span className="mt-1 px-3 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] text-[12px] font-medium text-[var(--text-1)]">
                    Select .svg file
                  </span>
                </div>

                {/* Structured Metadata Row + Compact Live Thumbnail */}
                {uploadedFile && (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] p-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setPreviewDarkBg((v) => !v)}
                        title="Toggle light/dark preview backdrop"
                        className={`w-12 h-12 rounded-lg border border-[var(--line)] flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          previewDarkBg
                            ? "bg-zinc-900 text-zinc-100"
                            : "bg-white text-zinc-900"
                        }`}
                      >
                        {activeValidation.valid ? (
                          <div
                            style={{
                              width: `${activeValidation.thumbW}px`,
                              height: `${activeValidation.thumbH}px`,
                            }}
                            className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                            dangerouslySetInnerHTML={{ __html: uploadedFile.svgText }}
                          />
                        ) : (
                          <FileCode2 size={17} strokeWidth={1.6} />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--text-1)] truncate">
                          {uploadedFile.name}.svg
                        </div>
                        <div className="text-[12px] text-[var(--text-2)] font-mono tabular-nums mt-0.5">
                          {uploadedFile.size} · {activeValidation.nw}×{activeValidation.nh}px · {activeValidation.message}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadedFile(null)}
                      aria-label="Remove uploaded file"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-red-500 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} strokeWidth={1.6} />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--line)]">
                <span className="text-[12px] text-[var(--text-2)]">
                  {uploadedFile
                    ? `Ready to import as ${activeValidation.nw}×${activeValidation.nh}px vector`
                    : "Select an SVG file to continue"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 h-9 rounded-lg border border-[var(--line)] text-[12px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!uploadedFile || !activeValidation.valid}
                    onClick={() =>
                      insertSvgMarkup(
                        uploadedFile?.svgText || "",
                        uploadedFile?.name || "Uploaded SVG",
                      )
                    }
                    className="flex items-center gap-1.5 px-4 h-9 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <span>Insert SVG</span>
                    <ArrowUpRight size={14} strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === "code" && (
            <div className="flex-1 min-h-0 flex flex-col justify-between p-6 gap-4 overflow-hidden">
              {/* Editor Action Strip */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[12px]">
                  {activeValidation.valid ? (
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle size={14} className="text-[var(--text-2)] shrink-0" />
                  )}
                  <span className="font-medium text-[var(--text-1)]">
                    {activeValidation.message}
                  </span>
                  {activeValidation.valid && (
                    <span className="text-[var(--text-2)] font-mono tabular-nums">
                      · {activeValidation.nw}×{activeValidation.nh}px
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomSvgText(SAMPLE_SVG)}
                    className="px-3 h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    Load sample
                  </button>
                  {customSvgText && (
                    <button
                      type="button"
                      onClick={() => setCustomSvgText("")}
                      className="px-3 h-8 rounded-lg text-[12px] text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Full-Width Code Textarea */}
              <textarea
                value={customSvgText}
                onChange={(e) => setCustomSvgText(e.target.value)}
                spellCheck={false}
                placeholder='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">...</svg>'
                className="flex-1 min-h-0 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] p-4 font-mono text-[12.5px] leading-6 text-[var(--text-1)] placeholder:text-[var(--text-2)]/60 outline-none focus:border-[var(--accent)] transition-colors select-text"
              />

              {/* Footer with Compact Inline SVG Preview */}
              <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--line)]">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDarkBg((v) => !v)}
                    title="Click to toggle light/dark backdrop"
                    className={`w-11 h-11 rounded-lg border border-[var(--line)] flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      previewDarkBg
                        ? "bg-zinc-900 text-zinc-100"
                        : "bg-white text-zinc-900"
                    }`}
                  >
                    {activeValidation.valid ? (
                      <div
                        style={{
                          width: `${Math.min(28, activeValidation.thumbW || 28)}px`,
                          height: `${Math.min(28, activeValidation.thumbH || 28)}px`,
                        }}
                        className="flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                        dangerouslySetInnerHTML={{ __html: customSvgText }}
                      />
                    ) : (
                      <Code2 size={15} strokeWidth={1.6} className="opacity-35" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[var(--text-1)] truncate">
                      {activeValidation.valid
                        ? `Live preview · ${activeValidation.nw}×${activeValidation.nh}px`
                        : "No preview yet"}
                    </div>
                    <div className="text-[11px] text-[var(--text-2)] truncate">
                      {activeValidation.valid
                        ? "Click thumbnail to check light/dark contrast"
                        : "Paste SVG markup above to preview"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 h-9 rounded-lg border border-[var(--line)] text-[12px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!activeValidation.valid}
                    onClick={() => insertSvgMarkup(customSvgText, "Custom SVG")}
                    className="flex items-center gap-2 px-4 h-9 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <span>Insert SVG</span>
                    <kbd className="text-[10px] font-mono opacity-75">⌘↵</kbd>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
