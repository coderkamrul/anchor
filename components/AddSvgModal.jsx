"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { PRESET_SVGS, parseSvgToNodes } from "@/lib/svg";
import { useEditorStore } from "@/lib/store";
import * as G from "@/lib/geometry";
import {
  Upload,
  Code2,
  Shapes,
  Search,
  Check,
  X,
  Plus,
  Copy,
  FileCode2,
  Sun,
  Moon,
  Grid2x2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Trash2,
} from "lucide-react";

const QUICK_SIZES = [16, 24, 32, 48, 64, 96];

const QUICK_SWATCHES = [
  "#18181B",
  "#FFFFFF",
  "#635BFF",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#F43F5E",
];

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 2L15 8.5L22 9.3L17 14L18.5 21L12 17.5L5.5 21L7 14L2 9.3L9 8.5L12 2Z" />
</svg>`;

export default function AddSvgModal({ isOpen, onClose }) {
  const [tab, setTab] = useState("presets"); // "presets" | "upload" | "code"
  const [selectedPresetId, setSelectedPresetId] = useState(
    PRESET_SVGS[0]?.id || "arrow-right",
  );
  const [customSvgText, setCustomSvgText] = useState("");
  const [uploadedFile, setUploadedFile] = useState(null); // { name, size, svgText }
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [size, setSize] = useState(32);
  const [sizeMode, setSizeMode] = useState("scaled"); // "original" | "scaled"
  const [colorMode, setColorMode] = useState("custom"); // "custom" | "original"
  const [color, setColor] = useState("#18181B");
  const [previewBg, setPreviewBg] = useState("checker"); // "checker" | "light" | "dark"
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef(null);

  const doc = useEditorStore((s) => s.doc);
  const selection = useEditorStore((s) => s.selection);
  const viewport = useEditorStore((s) => s.viewport);
  const canvasSize = useEditorStore((s) => s.canvasSize);
  const addSvgTree = useEditorStore((s) => s.addSvgTree);
  const showToast = useEditorStore((s) => s.showToast);

  const handleSelectTab = (newTab) => {
    setTab(newTab);
    if (newTab === "upload" || newTab === "code") {
      setColorMode("original");
      setSizeMode("original");
    } else {
      setColorMode("custom");
      setSizeMode("scaled");
    }
  };

  // Categories for preset icons
  const categories = useMemo(() => {
    const set = new Set(["all"]);
    PRESET_SVGS.forEach((p) => {
      if (p.category) set.add(p.category.toLowerCase());
    });
    return Array.from(set);
  }, []);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PRESET_SVGS.filter((p) => {
      const matchCat =
        activeCategory === "all" ||
        (p.category && p.category.toLowerCase() === activeCategory);
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q));
      return matchCat && matchQuery;
    });
  }, [activeCategory, searchQuery]);

  // Active raw SVG string based on tab
  const activePreset =
    PRESET_SVGS.find((p) => p.id === selectedPresetId) || PRESET_SVGS[0];

  let rawSvgString = "";
  if (tab === "presets") {
    rawSvgString = activePreset?.svg || "";
  } else if (tab === "upload") {
    rawSvgString = uploadedFile?.svgText || "";
  } else {
    rawSvgString = customSvgText;
  }

  // Prepared SVG string with optional color override
  const applyColorOverride = (svgMarkup) => {
    if (colorMode !== "custom" || !color || !svgMarkup) return svgMarkup;
    if (svgMarkup.includes("currentColor")) {
      return svgMarkup.replace(/currentColor/g, color);
    }
    return svgMarkup
      .replace(/stroke="(?!(?:none|transparent|url))[^"]+"/g, `stroke="${color}"`)
      .replace(/fill="(?!(?:none|transparent|url))[^"]+"/g, `fill="${color}"`);
  };

  const preparedSvgString = applyColorOverride(rawSvgString);

  // Validate SVG XML & detect intrinsic viewBox / aspect ratio
  const validationStatus = useMemo(() => {
    if (!rawSvgString.trim()) {
      return { valid: false, message: "Waiting for SVG input" };
    }
    try {
      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(rawSvgString, "image/svg+xml");
      const parserError = parsedDoc.querySelector("parsererror");
      if (parserError) {
        return { valid: false, message: "Invalid SVG XML syntax" };
      }
      const svgEl = parsedDoc.querySelector("svg");
      if (!svgEl) {
        return { valid: false, message: "Missing <svg> root tag" };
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
      nw = Math.max(1, Math.round(nw || 24));
      nh = Math.max(1, Math.round(nh || 24));
      const ratio = nw / nh;

      return {
        valid: true,
        message: `${paths.length} vector ${paths.length === 1 ? "path" : "paths"}`,
        pathCount: paths.length,
        viewBox: vb || `0 0 ${nw} ${nh}`,
        naturalW: nw,
        naturalH: nh,
        aspectRatio: ratio,
      };
    } catch {
      return { valid: false, message: "Parse error" };
    }
  }, [rawSvgString]);

  // Destination frame check
  const selectedNode = selection?.[0] ? doc?.nodes?.[selection[0]] : null;
  const targetParent =
    selectedNode?.kind === "frame" || selectedNode?.type === "frame"
      ? selectedNode
      : selectedNode?.parentId &&
        (doc?.nodes?.[selectedNode.parentId]?.kind === "frame" ||
          doc?.nodes?.[selectedNode.parentId]?.type === "frame")
      ? doc.nodes[selectedNode.parentId]
      : null;

  const computeOutputDimensions = () => {
    const safeSize = Math.max(4, Number(size) || 24);
    if (tab === "upload" || tab === "code") {
      const nw = validationStatus.naturalW || 24;
      const nh = validationStatus.naturalH || 24;
      const ratio = validationStatus.aspectRatio || nw / nh || 1;
      if (sizeMode === "original") {
        return { w: nw, h: nh };
      }
      if (ratio >= 1) {
        return { w: safeSize, h: Math.max(4, Math.round(safeSize / ratio)) };
      }
      return { w: Math.max(4, Math.round(safeSize * ratio)), h: safeSize };
    }
    return { w: safeSize, h: safeSize };
  };

  const outDims = computeOutputDimensions();

  const handleFileUpload = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
      showToast?.({ message: "Please choose a valid .svg file" });
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text === "string") {
        setUploadedFile({
          name: file.name.replace(/\.svg$/i, ""),
          size: `${Math.max(0.1, Math.round((file.size / 1024) * 10) / 10)} KB`,
          svgText: text,
        });
        setColorMode("original");
        setSizeMode("original");
        setTab("upload");
        showToast?.({ message: `Loaded ${file.name}` });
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

  const handleInsert = (overrideSvg = null, overrideName = null) => {
    const svgToUse = overrideSvg ?? preparedSvgString;
    if (!svgToUse?.trim() || (!overrideSvg && !validationStatus.valid)) {
      showToast?.({ message: "Please select or provide a valid SVG graphic" });
      return;
    }

    const targetParentId = targetParent ? targetParent.id : null;
    const dims = overrideSvg ? { w: size, h: size } : computeOutputDimensions();

    let targetPos = { x: 16, y: 16 };
    if (!targetParent) {
      const center = G.screenToCanvas(viewport, {
        x: (canvasSize?.w ?? 800) / 2,
        y: (canvasSize?.h ?? 600) / 2,
      });
      targetPos = {
        x: Math.round(center.x - dims.w / 2),
        y: Math.round(center.y - dims.h / 2),
      };
    }

    const parsed = parseSvgToNodes(doc, svgToUse, targetParentId, targetPos, dims);
    if (!parsed) {
      showToast?.({ message: "Could not parse SVG into vector nodes" });
      return;
    }

    if (overrideName) {
      parsed.svgNode.name = overrideName;
    } else if (tab === "upload" && uploadedFile?.name) {
      parsed.svgNode.name = uploadedFile.name;
    } else if (tab === "presets" && activePreset?.name) {
      parsed.svgNode.name = activePreset.name;
    }

    addSvgTree(parsed.svgNode, parsed.pathNodes);
    showToast?.({
      message: targetParent
        ? `Added vector to "${targetParent.name || "Frame"}"`
        : "Added vector graphic to canvas",
    });
    onClose();
  };

  const handleOpenPresetInCode = () => {
    if (!activePreset?.svg) return;
    setCustomSvgText(activePreset.svg);
    setTab("code");
  };

  const handleCopySvg = async () => {
    if (!preparedSvgString) return;
    try {
      await navigator.clipboard.writeText(preparedSvgString);
      showToast?.({ message: "Copied SVG markup to clipboard" });
    } catch {
      showToast?.({ message: "Clipboard copy unavailable" });
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleInsert();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  if (!isOpen) return null;

  // Stage background CSS
  const stageStyle =
    previewBg === "dark"
      ? { backgroundColor: "#0D0F14" }
      : previewBg === "light"
      ? { backgroundColor: "#FFFFFF" }
      : {
          backgroundColor: "#F4F5F7",
          backgroundImage:
            "linear-gradient(45deg, #E4E6EB 25%, transparent 25%), linear-gradient(-45deg, #E4E6EB 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E4E6EB 75%), linear-gradient(-45deg, transparent 75%, #E4E6EB 75%)",
          backgroundSize: "16px 16px",
          backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
        };

  return (
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/55 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Vector & SVG Studio"
        className="w-full max-w-[940px] h-[min(86vh,640px)] rounded-2xl border border-[var(--line)] bg-[var(--surface-panel)] shadow-[0_28px_90px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden select-none animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Studio Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--line)] bg-[var(--surface-content)]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent)]/12 border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center shrink-0">
              <Shapes size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-semibold tracking-tight text-[var(--text-1)]">
                  Vector & SVG Studio
                </h2>
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-2)]">
                  {PRESET_SVGS.length} Icons
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-2)] leading-tight mt-0.5">
                Browse editable icons, drop `.svg` artwork, or paste inline markup as native canvas paths
              </p>
            </div>
          </div>

          {/* Segmented Mode Tabs */}
          <div className="flex items-center rounded-xl border border-[var(--line)] bg-[var(--surface-hover)] p-1 gap-1">
            {[
              { id: "presets", label: "Icons", icon: Shapes },
              { id: "upload", label: "Upload", icon: Upload },
              { id: "code", label: "Code", icon: Code2 },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                      : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                  }`}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                </button>
              );
            })}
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

        {/* Main Split Workspace */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Stage: Presets / Upload / Code */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--surface-panel)]">
            {tab === "presets" && (
              <>
                {/* Search + Category Pills */}
                <div className="flex flex-col gap-2.5 px-5 py-3 border-b border-[var(--line)] bg-[var(--surface-panel)]">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-2)] pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search icons by name or category..."
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-content)] pl-9 pr-8 py-2 text-[12px] text-[var(--text-1)] placeholder:text-[var(--text-2)]/70 outline-none focus:border-[var(--accent)] transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-2)] hover:text-[var(--text-1)] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {categories.map((cat) => {
                      const active = activeCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setActiveCategory(cat)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize whitespace-nowrap transition-all cursor-pointer ${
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
                </div>

                {/* Preset Icon Grid */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
                  {filteredPresets.length === 0 ? (
                    <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6">
                      <Shapes size={28} className="text-[var(--text-2)]/40 mb-2" />
                      <p className="text-[13px] font-medium text-[var(--text-1)]">
                        No icons match “{searchQuery}”
                      </p>
                      <p className="text-[11px] text-[var(--text-2)] mt-1">
                        Try another keyword or clear your category filter.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                      {filteredPresets.map((preset) => {
                        const isSelected = selectedPresetId === preset.id;
                        return (
                          <div
                            key={preset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedPresetId(preset.id)}
                            onDoubleClick={() =>
                              handleInsert(
                                applyColorOverride(preset.svg),
                                preset.name,
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedPresetId(preset.id);
                              }
                            }}
                            className={`group relative flex flex-col items-center justify-between rounded-xl border p-3 transition-all cursor-pointer ${
                              isSelected
                                ? "border-[var(--accent)] bg-[var(--accent)]/8 ring-2 ring-[var(--accent)]/20 shadow-sm"
                                : "border-[var(--line)] bg-[var(--surface-content)] hover:border-[var(--text-2)]/40 hover:bg-[var(--surface-hover)]/50"
                            }`}
                          >
                            {/* Quick add button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInsert(
                                  applyColorOverride(preset.svg),
                                  preset.name,
                                );
                              }}
                              className="absolute top-1.5 right-1.5 w-5 h-5 rounded-md bg-[var(--surface-panel)] border border-[var(--line)] text-[var(--text-1)] flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-[var(--btn-primary-bg)] hover:text-[var(--btn-primary-text)] transition-all cursor-pointer"
                              title={`Insert ${preset.name}`}
                            >
                              <Plus size={11} strokeWidth={2.5} />
                            </button>

                            <div
                              className="w-9 h-9 flex items-center justify-center my-1.5 text-[var(--text-1)] transition-transform group-hover:scale-110 [&>svg]:w-6 [&>svg]:h-6"
                              dangerouslySetInnerHTML={{ __html: preset.svg }}
                            />
                            <span className="w-full text-center text-[10px] font-medium text-[var(--text-2)] group-hover:text-[var(--text-1)] truncate">
                              {preset.name}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === "upload" && (
              <div className="flex-1 min-h-0 flex flex-col justify-center p-6 overflow-y-auto">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".svg,image/svg+xml"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`relative rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3 ${
                    isDraggingFile
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 scale-[0.99]"
                      : "border-[var(--line)] bg-[var(--surface-content)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-hover)]/40"
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-[var(--accent)]/12 border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center">
                    <Upload size={20} />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--text-1)]">
                      Drop your `.svg` file here, or click to browse
                    </p>
                    <p className="text-[11px] text-[var(--text-2)] mt-1">
                      Imported as native editable vector paths & groups — crisp at any zoom
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-1)]">
                    Choose SVG File
                  </span>
                </div>

                {uploadedFile && (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-content)] px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                        <FileCode2 size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[var(--text-1)] truncate">
                          {uploadedFile.name}.svg
                        </div>
                        <div className="text-[10px] text-[var(--text-2)]">
                          {uploadedFile.size} · {validationStatus.valid ? validationStatus.message : validationStatus.message}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadedFile(null)}
                      className="p-1.5 rounded-lg text-[var(--text-2)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title="Remove uploaded file"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === "code" && (
              <div className="flex-1 min-h-0 flex flex-col p-5 gap-3 overflow-hidden">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-1)]">
                      SVG XML Source
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        validationStatus.valid
                          ? "bg-emerald-500/12 text-emerald-500"
                          : "bg-amber-500/12 text-amber-500"
                      }`}
                    >
                      {validationStatus.valid ? (
                        <CheckCircle2 size={11} />
                      ) : (
                        <AlertCircle size={11} />
                      )}
                      <span>{validationStatus.message}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCustomSvgText(SAMPLE_SVG)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <Sparkles size={11} />
                      <span>Sample Star</span>
                    </button>
                    {customSvgText && (
                      <button
                        type="button"
                        onClick={() => setCustomSvgText("")}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-content)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-2)] hover:text-red-500 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  value={customSvgText}
                  onChange={(e) => setCustomSvgText(e.target.value)}
                  spellCheck={false}
                  placeholder='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">...</svg>'
                  className="flex-1 min-h-0 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-content)] p-3.5 font-mono text-[11.5px] leading-relaxed text-[var(--text-1)] placeholder:text-[var(--text-2)]/50 outline-none focus:border-[var(--accent)] transition-colors select-text"
                />
              </div>
            )}
          </div>

          {/* Right Live Preview & Settings Column */}
          <div className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-[var(--line)] bg-[var(--surface-content)] flex flex-col overflow-y-auto p-4 gap-4">
            {/* Stage header + background switcher */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-2)]">
                  Vector Stage
                </span>
                <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-0.5">
                  {[
                    { id: "checker", icon: Grid2x2, title: "Transparent grid" },
                    { id: "light", icon: Sun, title: "Light backdrop" },
                    { id: "dark", icon: Moon, title: "Dark backdrop" },
                  ].map((bg) => {
                    const Icon = bg.icon;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setPreviewBg(bg.id)}
                        title={bg.title}
                        className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                          previewBg === bg.id
                            ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                            : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                        }`}
                      >
                        <Icon size={12} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preview Box */}
              <div
                style={stageStyle}
                className="relative w-full h-[175px] rounded-xl border border-[var(--line)] flex items-center justify-center overflow-hidden p-4 shadow-inner"
              >
                {validationStatus.valid && preparedSvgString ? (
                  <div
                    className="flex items-center justify-center max-w-full max-h-full [&>svg]:max-w-[120px] [&>svg]:max-h-[120px] [&>svg]:w-auto [&>svg]:h-auto transition-all"
                    dangerouslySetInnerHTML={{ __html: preparedSvgString }}
                  />
                ) : (
                  <div className="text-center px-4">
                    <Shapes size={24} className="mx-auto text-zinc-400/70 mb-1.5" />
                    <p className="text-[11px] text-zinc-500 font-medium">
                      {validationStatus.message}
                    </p>
                  </div>
                )}

                {validationStatus.valid && (
                  <span className="absolute bottom-2.5 left-2.5 rounded-md bg-black/60 backdrop-blur-md px-2 py-0.5 text-[10px] font-mono text-white">
                    {outDims.w} × {outDims.h}px · {validationStatus.message}
                  </span>
                )}

                {validationStatus.valid && (
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    {tab === "presets" && (
                      <button
                        type="button"
                        onClick={handleOpenPresetInCode}
                        className="px-2 py-1 rounded-md bg-black/60 backdrop-blur-md text-[10px] font-medium text-white hover:bg-black/80 transition-colors cursor-pointer"
                        title="Customize raw SVG XML"
                      >
                        Edit XML
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopySvg}
                      className="w-6 h-6 rounded-md bg-black/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer"
                      title="Copy SVG markup"
                    >
                      <Copy size={11} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Sizing Controls */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--text-1)]">
                  Dimensions
                </span>
                {(tab === "upload" || tab === "code") && (
                  <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-0.5 text-[10px]">
                    {[
                      { id: "original", label: "Original" },
                      { id: "scaled", label: "Scale" },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSizeMode(m.id)}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                          sizeMode === m.id
                            ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                            : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(tab === "presets" || sizeMode === "scaled") && (
                <>
                  <div className="grid grid-cols-6 gap-1">
                    {QUICK_SIZES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSize(s)}
                        className={`py-1.5 rounded-lg text-[11px] font-mono transition-all cursor-pointer ${
                          size === s
                            ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold shadow-xs"
                            : "border border-[var(--line)] bg-[var(--surface-panel)] text-[var(--text-2)] hover:text-[var(--text-1)]"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-2.5 py-1.5">
                    <span className="text-[11px] text-[var(--text-2)]">Custom size (px)</span>
                    <input
                      type="number"
                      min={8}
                      max={1024}
                      value={size}
                      onChange={(e) => setSize(Math.max(4, Number(e.target.value) || 24))}
                      className="w-16 bg-transparent text-right font-mono text-[11.5px] font-medium text-[var(--text-1)] outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Color Tint Controls */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--line)]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--text-1)]">
                  Vector Color
                </span>
                <div className="flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] p-0.5 text-[10px]">
                  {[
                    { id: "custom", label: "Tint" },
                    { id: "original", label: "Original" },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorMode(c.id)}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                        colorMode === c.id
                          ? "bg-[var(--surface-content)] text-[var(--text-1)] shadow-xs"
                          : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {colorMode === "custom" && (
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    {QUICK_SWATCHES.map((sw) => {
                      const active = color.toUpperCase() === sw.toUpperCase();
                      return (
                        <button
                          key={sw}
                          type="button"
                          onClick={() => setColor(sw)}
                          className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                            active
                              ? "scale-110 ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface-content)] border-black/20"
                              : "border-black/20 hover:scale-105"
                          }`}
                          style={{ backgroundColor: sw }}
                          title={sw}
                        />
                      );
                    })}
                  </div>
                  <label
                    className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-panel)] px-2 py-1 text-[10px] font-mono text-[var(--text-1)] cursor-pointer hover:border-[var(--text-2)]/50"
                    title="Pick custom color"
                  >
                    <span
                      className="w-3 h-3 rounded-sm ring-1 ring-black/20"
                      style={{ backgroundColor: color }}
                    />
                    <span>{color.toUpperCase()}</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-[var(--line)] bg-[var(--surface-content)]">
          <div className="flex items-center gap-2 text-[11px] text-[var(--text-2)]">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                validationStatus.valid ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span>
              {targetParent
                ? `Placing inside frame "${targetParent.name || "Frame"}"`
                : `Placing at canvas center · ${outDims.w} × ${outDims.h}px`}
            </span>
            <span className="hidden sm:inline text-[var(--text-2)]/50">
              · ⌘/Ctrl + Enter
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface-panel)] text-[12px] font-medium text-[var(--text-1)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!validationStatus.valid}
              onClick={() => handleInsert()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[12px] font-semibold shadow-sm hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
            >
              <Check size={13} />
              <span>Insert SVG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
