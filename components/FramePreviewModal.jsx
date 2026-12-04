"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditorStore } from "@/lib/store";
import CanvasNode, { PreviewModeProvider } from "./CanvasNode";

export default function FramePreviewModal() {
  const previewFrameId = useEditorStore((s) => s.previewFrameId);
  const setPreviewFrameId = useEditorStore((s) => s.setPreviewFrameId);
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

  if (!previewFrameId || !activeNode || !doc) return null;

  const frameW = Math.max(
    120,
    Math.round(Number(activeNode.size?.w?.px ?? activeNode.w ?? 1440)),
  );
  const naturalH = Math.max(
    120,
    Math.round(Number(activeNode.size?.h?.px ?? activeNode.h ?? 900)),
  );
  const frameH = Math.max(naturalH, measuredContentH || 0);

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

        {/* Center: Scale Controls */}
        <div className="flex items-center gap-1.5">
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

      {/* Scrollable Live Frame Stage */}
      <div
        ref={stageRef}
        style={{ background: page?.background || "#18181B" }}
        className={`flex-1 overflow-auto ${isActual100 ? "p-0" : "p-6"}`}
      >
        <div
          style={{
            width: Math.round(frameW * scale),
            height: Math.round(frameH * scale),
            margin: "0 auto",
            position: "relative",
            boxShadow: isActual100 ? "none" : "0 24px 64px rgba(0,0,0,0.45)",
            borderRadius:
              !isActual100 && typeof activeNode.style?.radius === "number"
                ? `${activeNode.style.radius * scale}px`
                : undefined,
          }}
        >
          <div
            ref={innerRef}
            key={`${activeNode.id}-${reloadNonce}`}
            style={{
              width: frameW,
              minHeight: naturalH,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              position: "relative",
              userSelect: "text",
            }}
          >
            <PreviewModeProvider value={true}>
              <CanvasNode
                node={previewRoot}
                nodes={previewNodes}
                tokens={doc.tokens ?? []}
                assets={doc.assets ?? {}}
                zIndexOverride={1}
              />
            </PreviewModeProvider>
          </div>
        </div>
      </div>
    </div>
  );
}
