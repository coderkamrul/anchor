"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Laptop,
  Maximize2,
  Minimize2,
  Monitor,
  RotateCcw,
  Smartphone,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditorStore } from "@/lib/store";
import { nodeToHtmlDocument } from "@/lib/codegen";
import { PHONE_PRESET_GROUPS } from "@/lib/breakpoints";

export default function FramePreviewModal() {
  const previewFrameId = useEditorStore((s) => s.previewFrameId);
  const setPreviewFrameId = useEditorStore((s) => s.setPreviewFrameId);
  const activeBreakpoint = useEditorStore((s) => s.activeBreakpoint);
  const setActiveBreakpoint = useEditorStore((s) => s.setActiveBreakpoint);
  const activePhoneWidth = useEditorStore((s) => s.activePhoneWidth);
  const setActivePhoneWidth = useEditorStore((s) => s.setActivePhoneWidth);
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [phoneGroupId, setPhoneGroupId] = useState("iphone");
  const [customPreviewW, setCustomPreviewW] = useState(null);
  const [isDraggingResize, setIsDraggingResize] = useState(false);
  const doc = useEditorStore((s) => s.doc);
  const activePageId = useEditorStore((s) => s.activePageId);

  const stageRef = useRef(null);
  const innerRef = useRef(null);
  const modalRef = useRef(null);

  const [fitMode, setFitMode] = useState("fit"); // "fit" | "100" | "custom"
  const [customZoom, setCustomZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [stageBox, setStageBox] = useState({ w: 1200, h: 800 });
  const [measuredContentH, setMeasuredContentH] = useState(null);

  const page = useMemo(() => {
    if (!doc?.pages?.length) return null;
    return doc.pages.find((p) => p.id === activePageId) || doc.pages[0];
  }, [doc, activePageId]);

  const topFrames = useMemo(() => {
    if (!page || !doc?.nodes) return [];
    return (page.rootNodeIds || [])
      .map((id) => doc.nodes[id])
      .filter(
        (n) =>
          n &&
          (n.type === "frame" || n.type === "rect") &&
          !n.hidden &&
          n.visible !== false,
      );
  }, [page, doc]);

  const activeNode = useMemo(() => {
    if (!previewFrameId || !doc?.nodes) return null;
    return doc.nodes[previewFrameId] || null;
  }, [previewFrameId, doc]);

  const activeIdx = useMemo(
    () => topFrames.findIndex((f) => f.id === previewFrameId),
    [topFrames, previewFrameId],
  );

  useEffect(() => {
    if (!previewFrameId) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPreviewFrameId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewFrameId, setPreviewFrameId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!previewFrameId || !stageRef.current) return;
    const el = stageRef.current;
    const update = () => {
      const pad = fitMode === "100" ? 0 : 48;
      setStageBox({
        w: Math.max(320, el.clientWidth - pad),
        h: Math.max(240, el.clientHeight - pad),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [previewFrameId, fitMode]);

  useEffect(() => {
    if (!previewFrameId || !innerRef.current) {
      setMeasuredContentH(null);
      return;
    }
    const el = innerRef.current;
    const measure = () => {
      const child = el.firstElementChild;
      if (!child) return;
      const h = Math.max(child.offsetHeight || 0, child.scrollHeight || 0);
      if (h > 0) setMeasuredContentH(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [previewFrameId, reloadNonce, doc]);

  useEffect(() => {
    if (stageRef.current) {
      stageRef.current.scrollTo({ top: 0, left: 0 });
    }
  }, [previewFrameId, reloadNonce]);

  const previewHtml = useMemo(() => {
    if (!previewFrameId || !activeNode || !doc) return "";
    try {
      return nodeToHtmlDocument(activeNode, doc);
    } catch (err) {
      console.error("Preview HTML generation error:", err);
      return "";
    }
  }, [previewFrameId, activeNode, doc]);

  if (!previewFrameId || !activeNode || !doc) return null;

  const baseFrameW = Math.max(
    120,
    Math.round(Number(activeNode.size?.w?.px ?? activeNode.w ?? 1440)),
  );
  const frameW =
    activeBreakpoint === "phone"
      ? activePhoneWidth
      : activeBreakpoint === "laptop"
        ? Math.min(baseFrameW, 1280)
        : baseFrameW;
  const naturalH = Math.max(
    120,
    Math.round(Number(activeNode.size?.h?.px ?? activeNode.h ?? 900)),
  );
  const frameH = measuredContentH || naturalH;

  let scale = 1;
  if (fitMode === "fit") {
    const fitW = stageBox.w / frameW;
    const fitBoth = frameH <= stageBox.h ? Math.min(fitW, stageBox.h / frameH) : fitW;
    scale = Math.min(1, Math.max(0.15, fitBoth));
  } else if (fitMode === "100") {
    scale = 1;
  } else {
    scale = customZoom;
  }

  const zoomPct = Math.round(scale * 100);
  const isActual100 = fitMode === "100";

  const previewRoot = {
    ...activeNode,
    position: { ...(activeNode.position || {}), x: 0, y: 0 },
    x: 0,
    y: 0,
    w: frameW,
    rotation: 0,
    size: {
      ...(activeNode.size || {}),
      w: { kind: "fixed", px: frameW },
      ...(activeNode.size?.h ? { h: activeNode.size.h } : { h: { kind: "fixed", px: naturalH } }),
    },
    ...(activeNode.layout?.margin ? { layout: { ...activeNode.layout, margin: undefined } } : {}),
  };
  const previewNodes = {
    ...(doc.nodes || {}),
    [activeNode.id]: previewRoot,
  };

  const iframeTargetW =
    activeBreakpoint === "desktop"
      ? fitMode === "100"
        ? `${baseFrameW}px`
        : "100%"
      : `${customPreviewW ?? (activeBreakpoint === "phone" ? activePhoneWidth : 1280)}px`;

  const startPreviewResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = customPreviewW ?? (activeBreakpoint === "phone" ? activePhoneWidth : 1280);
    setIsDraggingResize(true);
    const onMove = (ev) => {
      // Centered iframe grows symmetrically: dragging right edge by dx changes total width by 2*dx.
      const next = Math.max(320, Math.min(1920, Math.round(startW + (ev.clientX - startX) * 2)));
      setCustomPreviewW(next);
    };
    const onUp = () => {
      setIsDraggingResize(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (modalRef.current?.requestFullscreen) {
        await modalRef.current.requestFullscreen();
      }
    } catch {
      // ignore fullscreen restrictions
    }
  };

  const stepZoom = (dir) => {
    const next = Math.min(2, Math.max(0.25, Math.round((scale + dir * 0.1) * 100) / 100));
    setFitMode("custom");
    setCustomZoom(next);
  };

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Live preview: ${activeNode.name || "Frame"}`}
      className="fixed inset-0 z-[100001] flex flex-col bg-[#0E0F12] text-[var(--text-1)]"
    >
      {/* Top Preview Control Bar */}
      <header className="h-12 shrink-0 border-b border-[var(--line)] bg-[var(--surface-panel)] px-3 sm:px-4 flex items-center justify-between gap-2 select-none">
        {/* Left: Frame Selector + Dimensions */}
        <div className="flex items-center gap-2 min-w-0">
          {topFrames.length > 1 ? (
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => {
                  const prevIdx = (activeIdx - 1 + topFrames.length) % topFrames.length;
                  setPreviewFrameId(topFrames[prevIdx].id);
                }}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                title="Previous frame"
              >
                <ChevronLeft size={14} />
              </button>
              <select
                value={activeNode.id}
                onChange={(e) => setPreviewFrameId(e.target.value)}
                className="h-7 max-w-[180px] sm:max-w-[240px] rounded-md border border-[var(--line)] bg-[var(--surface-content)] px-2 text-[12px] font-medium text-[var(--text-1)] outline-none cursor-pointer truncate"
                title="Switch previewed frame"
              >
                {topFrames.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name || "Frame"}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = (activeIdx + 1) % topFrames.length;
                  setPreviewFrameId(topFrames[nextIdx].id);
                }}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                title="Next frame"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          ) : (
            <span className="text-[12.5px] font-semibold text-[var(--text-1)] truncate max-w-[200px]">
              {activeNode.name || "Frame"}
            </span>
          )}

          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded bg-[var(--surface-content)] border border-[var(--line)] text-[11px] font-mono text-[var(--text-2)] shrink-0">
            {frameW} × {frameH}
          </span>
        </div>

        {/* Center: Breakpoint Switcher + Scale Controls */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center p-0.5 rounded-lg bg-[var(--surface-content)] border border-[var(--line)]">
            {[
              { id: "desktop", label: "Desktop", Icon: Monitor },
              { id: "laptop", label: "Laptop (1280px)", Icon: Laptop },
              { id: "phone", label: `Phone (${activePhoneWidth}px) — click again for models`, Icon: Smartphone },
            ].map(({ id, label, Icon }) => {
              const active = activeBreakpoint === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === "phone" && activeBreakpoint === "phone") {
                      setPhoneMenuOpen((v) => !v);
                    } else {
                      setPhoneMenuOpen(false);
                      setCustomPreviewW(null);
                      setActiveBreakpoint(id);
                    }
                  }}
                  className={`h-6 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-white"
                      : "text-[var(--text-2)] hover:text-[var(--text-1)]"
                  }`}
                  title={label}
                  aria-label={label}
                >
                  <Icon size={13} />
                </button>
              );
            })}
            {phoneMenuOpen && activeBreakpoint === "phone" && (
              <div className="absolute top-[calc(100%+6px)] left-0 z-50 flex items-start gap-1">
                <div className="min-w-[156px] p-1 rounded-lg bg-[var(--surface-panel)] border border-[var(--line)] shadow-xl flex flex-col gap-0.5">
                  {PHONE_PRESET_GROUPS.map((group) => {
                    const isOpen = phoneGroupId === group.id;
                    const hasActive = group.items.some((it) => it.width === activePhoneWidth);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onMouseEnter={() => setPhoneGroupId(group.id)}
                        onClick={() => setPhoneGroupId(group.id)}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer text-left whitespace-nowrap ${
                          isOpen ? "bg-[var(--surface-hover)]" : ""
                        } ${hasActive ? "text-[var(--accent)] font-semibold" : "text-[var(--text-1)]"}`}
                      >
                        <span>{group.label}</span>
                        <span className="opacity-55 text-[10px]">▸</span>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const activeGroup = PHONE_PRESET_GROUPS.find((g) => g.id === phoneGroupId) || PHONE_PRESET_GROUPS[0];
                  return (
                    <div className="min-w-[190px] p-1 rounded-lg bg-[var(--surface-panel)] border border-[var(--line)] shadow-xl flex flex-col gap-0.5">
                      {activeGroup.items.map((preset) => {
                        const selected = activePhoneWidth === preset.width;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setActivePhoneWidth(preset.width);
                              setCustomPreviewW(null);
                              setPhoneMenuOpen(false);
                            }}
                            className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer text-left whitespace-nowrap ${
                              selected
                                ? "bg-[var(--accent)] text-white"
                                : "text-[var(--text-1)] hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            <span>{preset.label}</span>
                            <span className={`font-mono text-[10.5px] ${selected ? "opacity-90" : "opacity-60"}`}>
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

          <div className="flex items-center p-0.5 rounded-lg bg-[var(--surface-content)] border border-[var(--line)]">
            <button
              type="button"
              onClick={() => setFitMode("fit")}
              className={`h-6 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                fitMode === "fit"
                  ? "bg-[var(--surface-panel)] text-[var(--text-1)] shadow-xs border border-[var(--line)]"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
              title="Fit to screen width"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={() => setFitMode("100")}
              className={`h-6 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                fitMode === "100"
                  ? "bg-[var(--surface-panel)] text-[var(--text-1)] shadow-xs border border-[var(--line)]"
                  : "text-[var(--text-2)] hover:text-[var(--text-1)]"
              }`}
              title="100% actual size"
            >
              100%
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-0.5 rounded-lg bg-[var(--surface-content)] border border-[var(--line)] px-1 h-7">
            <button
              type="button"
              onClick={() => stepZoom(-1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut size={12} />
            </button>
            <span className="w-10 text-center text-[11px] font-mono tabular-nums text-[var(--text-1)]">
              {zoomPct}%
            </span>
            <button
              type="button"
              onClick={() => stepZoom(1)}
              className="w-5 h-5 rounded flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn size={12} />
            </button>
          </div>
        </div>

        {/* Right: Restart, Browser Fullscreen & Close */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title="Restart preview"
          >
            <RotateCcw size={14} />
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--surface-hover)] cursor-pointer"
            title={isFullscreen ? "Exit fullscreen" : "Enter browser fullscreen"}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>

          <div className="w-px h-5 bg-[var(--line)] mx-1" />

          <button
            type="button"
            onClick={() => setPreviewFrameId(null)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--surface-content)] hover:bg-[var(--surface-hover)] border border-[var(--line)] text-[12px] font-medium text-[var(--text-1)] cursor-pointer"
            title="Close preview (Esc)"
            aria-label="Close preview"
          >
            <X size={14} />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </header>

      {/* Live Browser HTML Preview Stage */}
      <div
        ref={stageRef}
        style={{
          background: activeBreakpoint === "desktop" ? (page?.background || "#18181B") : "#18181B",
        }}
        className="relative flex-1 overflow-auto flex justify-center p-0"
      >
        <div
          className="relative h-full flex"
          style={{
            width: iframeTargetW,
            maxWidth: "100%",
            transition: isDraggingResize ? "none" : "width 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <iframe
            key={`${activeNode.id}-${reloadNonce}`}
            title={activeNode.name || "Live Preview"}
            srcDoc={previewHtml}
            sandbox="allow-scripts allow-forms allow-popups allow-same-origin"
            style={{
              width: "100%",
              height: "100%",
              border: "none",
              background: page?.background || "#FFFFFF",
              display: "block",
              pointerEvents: isDraggingResize ? "none" : "auto",
            }}
          />
          {activeBreakpoint !== "desktop" && (
            <div
              onMouseDown={startPreviewResize}
              title="Drag to resize viewport width"
              className="w-3 shrink-0 h-full cursor-ew-resize flex items-center justify-center bg-[#18181B] hover:bg-[#27272A] border-l border-white/10 select-none group"
            >
              <div className="w-1 h-12 rounded-full bg-white/30 group-hover:bg-[#3B82F6] transition-colors" />
            </div>
          )}
          {isDraggingResize && (
            <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[10002] px-2.5 py-1 rounded-full bg-[#111114] border border-white/15 text-white text-[11px] font-mono shadow-lg pointer-events-none">
              {iframeTargetW}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
