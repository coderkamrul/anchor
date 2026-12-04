"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  deleteFile,
  duplicateFile,
  loadFile,
  updateFileMeta,
} from "@/lib/persistence";
import { resolvePaint, resolvePaintColor } from "@/lib/model";
import { shaderFallbackCss } from "@/components/ShaderNode";
import {
  computeAccurateNodeRect,
  computePageUnionBounds,
  isUsableCapturedThumbnail,
} from "@/lib/thumbnail";
import { cleanAndNormalizeHtml } from "@/lib/richtext";
import { useDashboard } from "./DashboardShell";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function formatEditedTime(iso) {
  if (!iso) return "Edited recently";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "Edited recently";
  const diffMins = Math.floor((Date.now() - ts) / 60000);
  if (diffMins < 1) return "Edited just now";
  if (diffMins < 60) return `Edited ${diffMins}m ago`;
  const hours = Math.floor(diffMins / 60);
  if (hours < 24) return `Edited ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Edited ${days}d ago`;
  return `Edited ${new Date(iso).toLocaleDateString()}`;
}

function isPermanentScratchpad(file) {
  if (!file) return false;
  const title = (file.title || "").trim().toLowerCase();
  return Boolean(
    file.isScratchpad ||
      String(file.id || "").startsWith("file-scratchpad") ||
      title === "scratchpad" ||
      title.includes("scratchpad"),
  );
}

function fitCss(fit) {
  if (fit === "fill") return "100% 100%";
  if (fit === "contain") return "contain";
  if (fit === "tile") return "auto";
  return "cover";
}

function fillProps(node, tokens, assets) {
  const fills = node.style?.fills?.length
    ? node.style.fills
    : node.style?.fill
      ? [node.style.fill]
      : [];
  if (!fills.length) return {};

  const visibleFills = fills.filter((f) => f && f.visible !== false && !f.hidden);
  if (!visibleFills.length) return {};

  if (visibleFills.length === 1) {
    const fill = visibleFills[0];
    if (fill.kind === "gradient") {
      return { backgroundImage: resolvePaint(fill, tokens) };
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

  const bgImages = [];
  const bgSizes = [];
  const bgPositions = [];
  const bgRepeats = [];

  for (const fill of visibleFills) {
    if (fill.kind === "gradient") {
      bgImages.push(resolvePaint(fill, tokens) || "none");
      bgSizes.push("100% 100%");
      bgPositions.push("center");
      bgRepeats.push("no-repeat");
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
  };
}

const JUSTIFY_MAP = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  "space-between": "space-between",
};
const ALIGN_MAP = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
};

function MiniNode({
  id,
  nodes,
  tokens,
  assets,
  isRootPreview = false,
  parentIsFlow = false,
  parentDirection = "column",
}) {
  const node = nodes[id];
  if (!node || node.hidden || node.visible === false || node.style?.opacity === 0) {
    return null;
  }

  const bgStyle =
    node.type === "shader"
      ? { background: shaderFallbackCss(node.shader?.colors) }
      : fillProps(node, tokens, assets);
  const isFlex = node.layout?.mode === "flex";
  const isGrid = node.layout?.mode === "grid";
  const isAbs = Boolean(node.position?.absolute);

  const posStyle = isRootPreview
    ? { position: "relative", width: "100%", height: "100%" }
    : parentIsFlow && !isAbs
      ? { position: "relative" }
      : isAbs || (!isFlex && !isGrid)
        ? {
            position: isAbs ? "absolute" : node.parentId ? "absolute" : "relative",
            left: `${node.position?.x ?? node.x ?? 0}px`,
            top: `${node.position?.y ?? node.y ?? 0}px`,
          }
        : { position: "relative" };

  const sizeStyle = {};
  if (!isRootPreview) {
    if (node.size?.w?.kind === "fixed" && node.size.w.px != null) {
      sizeStyle.width = `${node.size.w.px}px`;
    } else if (node.size?.w?.kind === "fill") {
      if (parentIsFlow && parentDirection === "row") {
        sizeStyle.flex = "1 1 0%";
        sizeStyle.minWidth = 0;
      } else {
        sizeStyle.width = "100%";
      }
    } else if (node.w) {
      sizeStyle.width = `${node.w}px`;
    }

    if (node.size?.h?.kind === "fixed" && node.size.h.px != null) {
      sizeStyle.height = `${node.size.h.px}px`;
    } else if (node.size?.h?.kind === "fill") {
      sizeStyle.height = "100%";
    } else if (node.h) {
      sizeStyle.height = `${node.h}px`;
    }
  }

  const mar = node.layout?.margin || node.margin;
  const marginStyle = mar
    ? {
        marginTop: `${mar.t ?? mar.v ?? 0}px`,
        marginRight: `${mar.r ?? mar.h ?? 0}px`,
        marginBottom: `${mar.b ?? mar.v ?? 0}px`,
        marginLeft: `${mar.l ?? mar.h ?? 0}px`,
      }
    : {};

  const gridCols = Array.isArray(node.layout?.grid?.columns)
    ? node.layout.grid.columns.map((c) => c?.size || "1fr").join(" ")
    : node.layout?.columns
      ? `repeat(${node.layout.columns}, minmax(0, 1fr))`
      : "repeat(2, minmax(0, 1fr))";
  const gridRows = Array.isArray(node.layout?.grid?.rows)
    ? node.layout.grid.rows.map((r) => r?.size || "auto").join(" ")
    : undefined;

  const flexStyle = isFlex
    ? {
        display: "flex",
        flexDirection: node.layout.direction || "column",
        gap: `${node.layout.gap ?? 0}px`,
        justifyContent: JUSTIFY_MAP[node.layout.alignMain] || "flex-start",
        alignItems: ALIGN_MAP[node.layout.alignCross] || "flex-start",
        flexWrap: node.layout.wrap ? "wrap" : "nowrap",
        paddingTop: `${node.layout.padding?.t ?? node.layout.padding?.v ?? 0}px`,
        paddingRight: `${node.layout.padding?.r ?? node.layout.padding?.h ?? 0}px`,
        paddingBottom: `${node.layout.padding?.b ?? node.layout.padding?.v ?? 0}px`,
        paddingLeft: `${node.layout.padding?.l ?? node.layout.padding?.h ?? 0}px`,
      }
    : isGrid
      ? {
          display: "grid",
          gridTemplateColumns: gridCols,
          ...(gridRows ? { gridTemplateRows: gridRows } : {}),
          columnGap: `${node.layout.grid?.colGap ?? node.layout.gap ?? 0}px`,
          rowGap: `${node.layout.grid?.rowGap ?? node.layout.gap ?? 0}px`,
          paddingTop: `${node.layout.padding?.t ?? node.layout.padding?.v ?? 0}px`,
          paddingRight: `${node.layout.padding?.r ?? node.layout.padding?.h ?? 0}px`,
          paddingBottom: `${node.layout.padding?.b ?? node.layout.padding?.v ?? 0}px`,
          paddingLeft: `${node.layout.padding?.l ?? node.layout.padding?.h ?? 0}px`,
        }
      : {};

  const radii = node.style?.radii;
  const radius = radii
    ? `${radii.tl ?? 0}px ${radii.tr ?? 0}px ${radii.br ?? 0}px ${radii.bl ?? 0}px`
    : node.style?.radius
      ? `${node.style.radius}px`
      : undefined;

  const rawShadows = Array.isArray(node.style?.shadows)
    ? node.style.shadows
    : node.style?.shadow
      ? [node.style.shadow]
      : [];
  const visibleShadows = rawShadows.filter((s) => s && !s.hidden && s.visible !== false);
  const boxShadow =
    visibleShadows.length > 0
      ? visibleShadows
          .map(
            (s) =>
              `${s.inset ? "inset " : ""}${s.x ?? 0}px ${s.y ?? 2}px ${s.blur ?? 8}px ${s.spread ?? 0}px ${s.color || "rgba(0,0,0,0.12)"}`
          )
          .join(", ")
      : undefined;

  const border =
    node.style?.border?.width && !node.style.border.hidden
      ? `${node.style.border.width}px ${node.style.border.style || "solid"} ${
          resolvePaintColor(node.style.border.paint, tokens) ||
          node.style.border.color ||
          "#000"
        }`
      : undefined;
  const overflow =
    node.clipContent || node.style?.overflow === "hidden" ? "hidden" : "visible";

  if (node.type === "text") {
    const textColor =
      resolvePaintColor(node.style?.fill || node.text?.fill, tokens) ||
      node.text?.color ||
      "#18181B";
    if (node.text?.html) {
      const isTrunc = Boolean(node.text.truncation);
      return (
        <div
          style={{
            ...posStyle,
            ...sizeStyle,
            ...marginStyle,
            color: textColor,
            lineHeight: node.text.lineHeight || 1.25,
            whiteSpace: isTrunc ? "nowrap" : "pre-wrap",
            overflow: isTrunc ? "hidden" : undefined,
            textOverflow: isTrunc ? "ellipsis" : undefined,
          }}
          dangerouslySetInnerHTML={{ __html: cleanAndNormalizeHtml(node.text.html) }}
        />
      );
    }
    const isTrunc = Boolean(node.text?.truncation);
    return (
      <div
        style={{
          ...posStyle,
          ...sizeStyle,
          ...marginStyle,
          fontSize: `${node.text?.fontSize || 14}px`,
          fontWeight: node.text?.fontWeight || 400,
          color: textColor,
          fontFamily: node.text?.fontFamily || "Inter, sans-serif",
          lineHeight: node.text?.lineHeight || 1.25,
          textAlign: node.text?.align || "left",
          whiteSpace: isTrunc ? "nowrap" : "pre-wrap",
          overflow: isTrunc ? "hidden" : undefined,
          textOverflow: isTrunc ? "ellipsis" : undefined,
        }}
      >
        {node.text?.content || ""}
      </div>
    );
  }

  if (node.type === "image" && (node.image?.src || node.src)) {
    return (
      <img
        src={node.image?.src || node.src}
        alt=""
        style={{
          ...posStyle,
          ...sizeStyle,
          ...marginStyle,
          borderRadius: radius,
          objectFit: "cover",
          display: "block",
        }}
      />
    );
  }

  if (node.type === "svg") {
    const w = node.size?.w?.px || node.w || 24;
    const h = node.size?.h?.px || node.h || 24;
    const vb = node.viewBox || `0 0 ${w} ${h}`;
    const fill = resolvePaintColor(node.style?.fill, tokens) || "#000";
    return (
      <svg
        viewBox={vb}
        style={{
          ...posStyle,
          ...sizeStyle,
          ...marginStyle,
          display: "block",
          fill,
        }}
      >
        {(node.childIds || []).map((cid) => {
          const c = nodes[cid];
          if (!c) return null;
          return (
            <path
              key={cid}
              d={c.d || c.path?.d}
              fill={resolvePaintColor(c.style?.fill, tokens) || fill}
              stroke={resolvePaintColor(
                c.style?.stroke?.paint || c.style?.stroke,
                tokens
              )}
              strokeWidth={c.style?.stroke?.width}
            />
          );
        })}
      </svg>
    );
  }

  if (node.type === "path") {
    const d = node.d || node.path?.d;
    if (!d) return null;
    return (
      <svg
        style={{
          ...posStyle,
          ...sizeStyle,
          ...marginStyle,
          overflow: "visible",
        }}
      >
        <path
          d={d}
          fill={resolvePaintColor(node.style?.fill, tokens) || "none"}
          stroke={
            resolvePaintColor(
              node.style?.stroke?.paint || node.style?.stroke,
              tokens
            ) || "#000"
          }
          strokeWidth={node.style?.stroke?.width ?? 1.5}
        />
      </svg>
    );
  }

  if (node.type === "ellipse") {
    return (
      <div
        style={{
          ...posStyle,
          ...sizeStyle,
          ...marginStyle,
          borderRadius: "50%",
          backgroundColor:
            resolvePaintColor(node.style?.fill, tokens) ||
            node.style?.fill?.color ||
            "#D9DEE8",
          opacity: node.style?.opacity ?? 1,
          display: "block",
        }}
      />
    );
  }

  return (
    <div
      style={{
        ...posStyle,
        ...sizeStyle,
        ...marginStyle,
        ...flexStyle,
        ...bgStyle,
        borderRadius: radius,
        border,
        boxShadow,
        overflow,
        opacity: node.style?.opacity ?? 1,
      }}
    >
      {node.childIds?.map((cid) => (
        <MiniNode
          key={cid}
          id={cid}
          nodes={nodes}
          tokens={tokens}
          assets={assets}
          parentIsFlow={isFlex || isGrid}
          parentDirection={isFlex ? node.layout?.direction || "column" : "row"}
        />
      ))}
    </div>
  );
}

function DocumentThumbnailPreview({ page, nodes, tokens, assets }) {
  const hostRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ w: 248, h: 148 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setBoxSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rootIds = useMemo(() => {
    return (page?.rootNodeIds || []).filter((id) => {
      const n = nodes?.[id];
      return n && !n.hidden && n.visible !== false;
    });
  }, [page?.rootNodeIds, nodes]);

  const bounds = useMemo(() => {
    if (!rootIds.length) return null;
    return computePageUnionBounds(nodes, rootIds);
  }, [rootIds, nodes]);

  if (!bounds || !rootIds.length) {
    return (
      <div className="relative h-full w-full flex items-center justify-center p-3">
        <div className="w-[82%] h-[78%] rounded-lg bg-white dark:bg-[#19191B] border border-[#E4E4E7] dark:border-[#27272A] flex flex-col items-center justify-center gap-1.5 text-[#737373] dark:text-[#85858B]">
          <LayoutGrid size={16} strokeWidth={1.5} aria-hidden="true" />
          <span className="text-xs font-medium">Empty canvas</span>
        </div>
      </div>
    );
  }

  const pad = boxSize.w < 100 ? 6 : 16;
  const availW = Math.max(24, boxSize.w - pad);
  const availH = Math.max(20, boxSize.h - pad);
  const scale = Math.min(availW / bounds.w, availH / bounds.h);
  const pageBg = page?.background && page.background !== "#EEEEEE" ? page.background : null;

  return (
    <div
      ref={hostRef}
      style={pageBg ? { backgroundColor: pageBg } : undefined}
      className="relative h-full w-full overflow-hidden flex items-center justify-center bg-[#EBEBED] dark:bg-[#2C2C30] pointer-events-none select-none"
    >
      <div
        style={{
          width: `${bounds.w}px`,
          height: `${bounds.h}px`,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
          position: "relative",
        }}
        className="shrink-0"
      >
        {rootIds.map((id) => {
          const n = nodes[id];
          const r = computeAccurateNodeRect(nodes, id);
          const left = r.x - bounds.x;
          const top = r.y - bounds.y;
          return (
            <div
              key={id}
              style={{
                position: "absolute",
                left: `${left}px`,
                top: `${top}px`,
                width: `${r.w}px`,
                height: `${r.h}px`,
                boxShadow:
                  "0 10px 28px -6px rgba(0, 0, 0, 0.22), 0 2px 8px -2px rgba(0, 0, 0, 0.1)",
                borderRadius: n.style?.radius ? `${n.style.radius}px` : "4px",
                overflow: "hidden",
              }}
            >
              <MiniNode
                id={id}
                nodes={nodes}
                tokens={tokens}
                assets={assets}
                isRootPreview
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RealCanvasThumbnail({ file, doc }) {
  const title = (file?.title || "").toLowerCase();
  const hasDocNodes = Boolean(
    doc && doc.pages && doc.pages[0] && (doc.pages[0].rootNodeIds?.length || 0) > 0,
  );

  const thumbnail = file?.thumbnail || doc?.thumbnail;
  const thumbValid = isUsableCapturedThumbnail(thumbnail, doc?.thumbnailVersion || file?.thumbnailVersion || 0);
  if (thumbnail && thumbValid) {
    return (
      <img
        src={thumbnail}
        alt={file?.title || "Document preview"}
        className="h-full w-full object-cover object-top pointer-events-none select-none"
        loading="lazy"
      />
    );
  }

  if (hasDocNodes) {
    const page = doc.pages[0];
    const nodes = doc.nodes || {};
    return (
      <DocumentThumbnailPreview
        page={page}
        nodes={nodes}
        tokens={doc.tokens || []}
        assets={doc.assets || {}}
      />
    );
  }

  if (title.includes("liquid metal") || file?.id === "file-liquid-metal") {
    return (
      <div className="relative h-full w-full overflow-hidden pointer-events-none">
        <div
          className="w-full h-full"
          style={{
            background:
              "linear-gradient(135deg, #fce043 0%, #fb7ba2 30%, #4facfe 70%, #00f2fe 100%)",
            filter: "contrast(1.2) saturate(1.25)",
          }}
        >
          <div
            className="w-full h-full opacity-60 mix-blend-overlay"
            style={{
              backgroundImage:
                "radial-gradient(circle at 35% 35%, rgba(255,255,255,0.95), transparent 45%), radial-gradient(circle at 65% 65%, rgba(0,0,0,0.85), transparent 55%)",
            }}
          />
        </div>
      </div>
    );
  }

  // Clean drafting-paper wireframe placeholder when document has no layers yet
  return (
    <div className="relative h-full w-full flex items-center justify-center p-3 bg-[#EBEBED] dark:bg-[#2C2C30] pointer-events-none">
      <div className="w-[82%] h-[78%] rounded-md bg-white dark:bg-[#1B1B1E] border border-black/10 dark:border-white/10 p-3 flex flex-col justify-between shadow-sm">
        <div className="space-y-2">
          <div className="h-2 w-1/2 rounded-full bg-[#E4E4E7] dark:bg-[#2E2E32]" />
          <div className="h-1.5 w-4/5 rounded-full bg-[#F4F4F5] dark:bg-[#232325]" />
          <div className="h-1.5 w-3/5 rounded-full bg-[#F4F4F5] dark:bg-[#232325]" />
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <div className="h-5 rounded bg-[#F4F4F5] dark:bg-[#232325]" />
          <div className="h-5 rounded bg-[#F4F4F5] dark:bg-[#232325]" />
          <div className="h-5 rounded bg-[#F4F4F5] dark:bg-[#232325]" />
        </div>
      </div>
    </div>
  );
}

export function FileTitleEditor({ file, onDone }) {
  const [val, setVal] = useState(file.title);
  return (
    <input
      type="text"
      value={val}
      autoFocus
      aria-label="File title"
      onChange={(e) => setVal(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onBlur={async () => {
        const next = val.trim();
        if (next && next !== file.title) {
          await updateFileMeta(file.id, { title: next });
        }
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setVal(file.title);
          onDone();
        }
      }}
      className="h-7 w-full rounded-md border border-[#0D99FF] bg-white dark:bg-[#232325] px-2 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] outline-none"
    />
  );
}

export function FileMenu({
  file,
  onOpen,
  onRename,
  onChanged,
  onExport,
  onDelete,
  onToast,
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const [coords, setCoords] = useState(null);

  useLayoutEffect(() => {
    if (open && buttonRef.current) {
      const r = buttonRef.current.getBoundingClientRect();
      const menuH = 268;
      let y = r.bottom + 4;
      if (y + menuH > window.innerHeight - 12) {
        y = Math.max(12, r.top - menuH - 4);
      }
      setCoords({ right: window.innerWidth - r.right, y });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (e.target.closest("[data-file-menu]")) return;
      if (buttonRef.current && !buttonRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const act = (fn) => (e) => {
    e.stopPropagation();
    setOpen(false);
    fn();
  };

  const isScratch = isPermanentScratchpad(file);
  const currentAccess = file.share?.access === "team" ? "team" : "anyone";
  const nextAccess = currentAccess === "team" ? "anyone" : "team";

  const itemCls = `flex w-full items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS} text-left`;

  return (
    <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        ref={buttonRef}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Actions for ${file.title}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex h-7 w-7 items-center justify-center rounded-lg text-[#737373] dark:text-[#85858B] hover:text-[#171717] dark:hover:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
      >
        <MoreHorizontal size={16} strokeWidth={1.5} />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-file-menu="true"
            role="menu"
            style={{
              position: "fixed",
              top: coords.y,
              right: coords.right,
              zIndex: 10020,
            }}
            className="w-48 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-1 text-[#171717] dark:text-[#EDEDED] shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-none select-none"
          >
            {onOpen && (
              <button type="button" role="menuitem" onClick={act(onOpen)} className={itemCls}>
                <ExternalLink
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-[#737373] dark:text-[#85858B]"
                />
                <span>Open</span>
              </button>
            )}
            <button type="button" role="menuitem" onClick={act(onRename)} className={itemCls}>
              <Pencil
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-[#737373] dark:text-[#85858B]"
              />
              <span>Rename</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={act(async () => {
                await duplicateFile(file.id);
                await onChanged?.();
                onToast?.(`Duplicated ${file.title}`);
              })}
              className={itemCls}
            >
              <Copy
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-[#737373] dark:text-[#85858B]"
              />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={act(async () => {
                await updateFileMeta(file.id, {
                  share: {
                    permission: file.share?.permission || "edit",
                    ...(file.share || {}),
                    access: nextAccess,
                  },
                });
                await onChanged?.();
                onToast?.(
                  nextAccess === "team"
                    ? "Access set to Team only"
                    : "Access set to Anyone with link"
                );
              })}
              className={itemCls}
            >
              {nextAccess === "team" ? (
                <Users
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-[#737373] dark:text-[#85858B]"
                />
              ) : (
                <Globe
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="text-[#737373] dark:text-[#85858B]"
                />
              )}
              <span>{nextAccess === "team" ? "Restrict to Team" : "Share with Anyone"}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={act(() => onExport?.(file))}
              className={itemCls}
            >
              <Download
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-[#737373] dark:text-[#85858B]"
              />
              <span>Export JSON</span>
            </button>
            {!isScratch && (
              <>
                <div className="my-1 border-t border-[#E4E4E7] dark:border-[#27272A]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={act(async () => {
                    await updateFileMeta(file.id, { archived: !file.archived });
                    await onChanged?.();
                    onToast?.(
                      file.archived
                        ? `Restored ${file.title}`
                        : `Archived ${file.title}`
                    );
                  })}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS} text-left ${
                    file.archived
                      ? "text-[#0070C9] dark:text-[#38A8FF]"
                      : "text-[#525252] dark:text-[#A1A1A6]"
                  }`}
                >
                  {file.archived ? (
                    <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Archive size={16} strokeWidth={1.5} aria-hidden="true" />
                  )}
                  <span>{file.archived ? "Restore" : "Archive"}</span>
                </button>
                {onDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={act(() => onDelete(file))}
                    className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] text-[#DC2626] dark:text-[#E5484D] hover:bg-[#DC2626]/10 ${TRANSITION_CLS} text-left`}
                  >
                    <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export function FileCard({
  file,
  doc,
  isRenaming,
  onOpen,
  onStartRename,
  onFinishRename,
  onChanged,
  onExport,
  onDelete,
  onToast,
  showRestoreButton = false,
}) {
  const isScratch = isPermanentScratchpad(file);

  return (
    <div
      onClick={() => {
        if (!isRenaming) onOpen?.(file);
      }}
      className={`group relative flex flex-col rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#222225] p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none hover:border-[#0D99FF]/75 dark:hover:border-[#424248] dark:hover:bg-[#27272B] ${TRANSITION_CLS} cursor-pointer`}
    >
      {/* Top Meta Header (Paper.design layout: title + edited timestamp on left, 3-dot menu top-right) */}
      <div className="flex items-start justify-between gap-2 mb-2.5 min-h-[38px]">
        <div className="min-w-0 flex-1">
          {isRenaming ? (
            <FileTitleEditor file={file} onDone={onFinishRename} />
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`truncate text-[13px] font-medium leading-[1.3] text-[#171717] dark:text-[#F4F4F5] group-hover:text-[#0070C9] dark:group-hover:text-white ${TRANSITION_CLS}`}
              >
                {file.title}
              </span>
              {isScratch && (
                <Pencil
                  size={12}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  className="shrink-0 text-[#737373] dark:text-[#A1A1AA]"
                />
              )}
            </div>
          )}
          <div className="mt-0.5 text-[12px] leading-[1.3] text-[#737373] dark:text-[#9A9AA0] tabular-nums truncate">
            {isScratch ? "Your permanent draft" : formatEditedTime(file.updatedAt)}
          </div>
        </div>

        {!isRenaming && (
          <div className="flex items-center gap-1 shrink-0 -mr-1 -mt-0.5" onClick={(e) => e.stopPropagation()}>
            {showRestoreButton && (
              <button
                type="button"
                onClick={async () => {
                  await updateFileMeta(file.id, { archived: false });
                  await onChanged?.();
                  onToast?.(`Restored ${file.title}`);
                }}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#34343A] bg-[#FAFAFA] dark:bg-[#2A2A2E] px-2 text-xs font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#0D99FF] hover:text-[#0070C9] dark:hover:text-[#38A8FF] ${TRANSITION_CLS}`}
              >
                <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Restore</span>
              </button>
            )}
            <FileMenu
              file={file}
              onOpen={() => onOpen?.(file)}
              onRename={() => onStartRename?.(file.id)}
              onChanged={onChanged}
              onExport={onExport}
              onDelete={onDelete}
              onToast={onToast}
            />
          </div>
        )}
      </div>

      {/* Rounded Canvas Thumbnail Preview */}
      <div className="relative h-[146px] w-full rounded-[8px] overflow-hidden bg-[#EBEBED] dark:bg-[#18181A] border border-black/[0.06] dark:border-white/[0.06] select-none">
        <RealCanvasThumbnail file={file} doc={doc} />

        <div
          className={`pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md border border-black/10 dark:border-white/15 bg-white/90 dark:bg-[#19191B]/90 px-2 py-0.5 text-[11px] font-medium text-[#171717] dark:text-[#F4F4F5] backdrop-blur-xs opacity-0 group-hover:opacity-100 ${TRANSITION_CLS}`}
        >
          <span>Open</span>
          <ArrowUpRight size={12} strokeWidth={1.75} aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default function FilesBrowser({
  files,
  docCache: externalDocCache,
  mode = "all",
  search: controlledSearch,
  onSearchChange,
  defaultView = "grid",
  showToolbar = true,
  showSearchInput = false,
  showAccessFilter = true,
  onNewFile,
  onImportJson,
  onRefresh,
  onExport,
  onToast,
  emptyState,
  limit,
}) {
  const router = useRouter();
  const dashboard = useDashboard();
  const notifyToast = onToast || dashboard.showToast;

  const [internalSearch, setInternalSearch] = useState("");
  const isSearchControlled = typeof controlledSearch === "string";
  const activeSearch = isSearchControlled ? controlledSearch : internalSearch;
  const setActiveSearch = onSearchChange || setInternalSearch;

  const [view, setView] = useState(defaultView);
  const [accessFilter, setAccessFilter] = useState("all"); // "all" | "anyone" | "team"
  const [sortBy, setSortBy] = useState("updatedAt"); // "updatedAt" | "title"
  const [sortDir, setSortDir] = useState("desc"); // "desc" | "asc"
  const [renamingId, setRenamingId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [internalDocCache, setInternalDocCache] = useState({});
  const importInputRef = useRef(null);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !deleting) setPendingDelete(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pendingDelete, deleting]);

  const confirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    if (isPermanentScratchpad(pendingDelete)) {
      notifyToast("Scratchpad is permanent and cannot be deleted");
      setPendingDelete(null);
      return;
    }
    setDeleting(true);
    try {
      const ok = await deleteFile(pendingDelete.id);
      if (ok) {
        notifyToast(`Deleted ${pendingDelete.title}`);
        setPendingDelete(null);
        await onRefresh?.();
      } else {
        notifyToast(`Could not delete ${pendingDelete.title}`);
      }
    } finally {
      setDeleting(false);
    }
  };

  const docCache = externalDocCache || internalDocCache;

  // Load doc previews internally when caller did not pass docCache
  useEffect(() => {
    if (externalDocCache || !files) return;
    let cancelled = false;
    files.forEach(async (f) => {
      try {
        const d = await loadFile(f.id);
        if (!cancelled && d) {
          setInternalDocCache((prev) => (prev[f.id] ? prev : { ...prev, [f.id]: d }));
        }
      } catch {
        // ignore broken local records
      }
    });
    return () => {
      cancelled = true;
    };
  }, [files, externalDocCache]);

  const handleOpenFile = useCallback(
    (file) => {
      router.push(`/file/${file.id}`);
    },
    [router]
  );

  const handleExport = useCallback(
    async (file) => {
      if (onExport) {
        onExport(file);
        return;
      }
      const doc = docCache[file.id] || (await loadFile(file.id));
      if (!doc) {
        notifyToast("Could not load that file to export");
        return;
      }
      const blob = new Blob([JSON.stringify(doc, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${file.title || "paper-design"}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notifyToast(`Exported ${file.title}.json`);
    },
    [onExport, docCache, notifyToast]
  );

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(field);
      setSortDir(field === "title" ? "asc" : "desc");
    }
  };

  const processedFiles = useMemo(() => {
    if (!files) return [];
    const query = activeSearch.trim().toLowerCase();

    const filtered = files.filter((f) => {
      if (mode === "archive") {
        if (!f.archived) return false;
      } else {
        if (f.archived) return false;
      }
      if (accessFilter !== "all") {
        const fileAccess = f.share?.access === "team" ? "team" : "anyone";
        if (fileAccess !== accessFilter) return false;
      }
      if (query) {
        return (f.title || "").toLowerCase().includes(query);
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === "title") {
        const cmp = (a.title || "").localeCompare(b.title || "", undefined, {
          sensitivity: "base",
        });
        return sortDir === "asc" ? cmp : -cmp;
      }
      const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return sortDir === "asc" ? ta - tb : tb - ta;
    });

    if (typeof limit === "number" && limit > 0) {
      return sorted.slice(0, limit);
    }
    return sorted;
  }, [files, mode, accessFilter, activeSearch, sortBy, sortDir, limit]);

  const isArchiveMode = mode === "archive";

  const SortIcon =
    sortDir === "asc" ? ArrowUp : ArrowDown;

  return (
    <div className="space-y-4">
      {showToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: optional inline search + access filter */}
          <div className="flex flex-wrap items-center gap-2">
            {showSearchInput && (
              <div
                className={`relative flex h-9 w-56 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 ${TRANSITION_CLS} focus-within:border-[#0D99FF] focus-within:ring-1 focus-within:ring-[#0D99FF]`}
              >
                <Search
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className="shrink-0 text-[#737373] dark:text-[#85858B]"
                />
                <input
                  type="text"
                  value={activeSearch}
                  onChange={(e) => setActiveSearch(e.target.value)}
                  placeholder="Filter files"
                  aria-label="Filter files"
                  className="w-full min-w-0 bg-transparent text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none"
                />
                {activeSearch && (
                  <button
                    type="button"
                    onClick={() => setActiveSearch("")}
                    aria-label="Clear filter"
                    className="text-[#737373] hover:text-[#171717] dark:text-[#85858B] dark:hover:text-[#EDEDED]"
                  >
                    <X size={16} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            )}

            {showAccessFilter && !isArchiveMode && (
              <div
                role="group"
                aria-label="Filter by access"
                className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#19191B] p-0.5"
              >
                {[
                  { id: "all", label: "All" },
                  { id: "anyone", label: "Anyone" },
                  { id: "team", label: "Team" },
                ].map((opt) => {
                  const active = accessFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAccessFilter(opt.id)}
                      aria-pressed={active}
                      className={`h-7 rounded-[6px] px-3 text-xs font-medium ${TRANSITION_CLS} ${
                        active
                          ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <span className="text-xs text-[#737373] dark:text-[#85858B] tabular-nums px-1">
              {files === null
                ? "Loading"
                : `${processedFiles.length} ${
                    processedFiles.length === 1 ? "file" : "files"
                  }`}
            </span>
          </div>

          {/* Right: Sort, View Toggle, Import, New File */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-0.5">
              <button
                type="button"
                onClick={() => toggleSort("updatedAt")}
                aria-pressed={sortBy === "updatedAt"}
                className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium ${TRANSITION_CLS} ${
                  sortBy === "updatedAt"
                    ? "bg-[#F4F4F5] dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED]"
                    : "text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                }`}
              >
                <span>Last edited</span>
                {sortBy === "updatedAt" ? (
                  <SortIcon size={16} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ArrowUpDown size={16} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => toggleSort("title")}
                aria-pressed={sortBy === "title"}
                className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium ${TRANSITION_CLS} ${
                  sortBy === "title"
                    ? "bg-[#F4F4F5] dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED]"
                    : "text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                }`}
              >
                <span>Name</span>
                {sortBy === "title" ? (
                  <SortIcon size={16} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ArrowUpDown size={16} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Grid / List View Switch */}
            <div
              role="group"
              aria-label="View mode"
              className="inline-flex h-9 items-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#19191B] p-0.5"
            >
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-pressed={view === "grid"}
                aria-label="Grid view"
                title="Grid view"
                className={`flex h-7 w-8 items-center justify-center rounded-[6px] ${TRANSITION_CLS} ${
                  view === "grid"
                    ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                }`}
              >
                <LayoutGrid size={16} strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                aria-pressed={view === "list"}
                aria-label="List view"
                title="List view"
                className={`flex h-7 w-8 items-center justify-center rounded-[6px] ${TRANSITION_CLS} ${
                  view === "list"
                    ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] shadow-[0_1px_2px_rgba(0,0,0,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    : "text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED]"
                }`}
              >
                <List size={16} strokeWidth={1.5} />
              </button>
            </div>

            {onImportJson && (
              <>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    e.target.value = "";
                    if (picked) onImportJson(picked);
                  }}
                />
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                >
                  <Upload size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Import JSON</span>
                </button>
              </>
            )}

            {onNewFile && (
              <button
                type="button"
                onClick={onNewFile}
                className={`inline-flex h-9 items-center gap-2 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-3.5 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS}`}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>New file</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Body: Loading / Empty / Grid / List */}
      {files === null ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-[#E4E4E7] dark:border-[#2E2E32] bg-white dark:bg-[#222225] p-3"
            >
              <div className="mb-2.5 space-y-1.5">
                <div className="h-3.5 w-2/3 rounded bg-[#F4F4F5] dark:bg-[#2E2E32]" />
                <div className="h-3 w-1/3 rounded bg-[#F4F4F5] dark:bg-[#2A2A2E]" />
              </div>
              <div className="h-[146px] rounded-[8px] bg-[#EBEBED] dark:bg-[#18181A]" />
            </div>
          ))}
        </div>
      ) : processedFiles.length === 0 ? (
        emptyState && !activeSearch && accessFilter === "all" ? (
          emptyState
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B]/50 px-6 py-16 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] text-[#737373] dark:text-[#85858B]">
              {isArchiveMode ? (
                <Archive size={16} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <FileText size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
            </div>
            <div className="text-sm font-medium text-[#171717] dark:text-[#EDEDED]">
              {activeSearch
                ? `No files matching "${activeSearch}"`
                : accessFilter !== "all"
                  ? `No ${accessFilter === "team" ? "Team" : "Anyone"} files`
                  : isArchiveMode
                    ? "No archived files"
                    : "No files yet"}
            </div>
            <p className="mt-1 max-w-sm text-[13px] text-[#525252] dark:text-[#A1A1A6]">
              {activeSearch
                ? "Check your query or clear the filter to view all documents."
                : accessFilter !== "all"
                  ? "Switch the access filter back to All to see other documents."
                  : isArchiveMode
                    ? "Files you archive from your workspace will appear here."
                    : "Create a blank canvas or import an existing JSON document to begin."}
            </p>
            {onNewFile && !isArchiveMode && !activeSearch && accessFilter === "all" && (
              <button
                type="button"
                onClick={onNewFile}
                className={`mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS}`}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>Create new file</span>
              </button>
            )}
          </div>
        )
      ) : view === "grid" ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-4">
          {processedFiles.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              doc={docCache[file.id]}
              isRenaming={renamingId === file.id}
              onOpen={handleOpenFile}
              onStartRename={(id) => setRenamingId(id)}
              onFinishRename={async () => {
                setRenamingId(null);
                await onRefresh?.();
              }}
              onChanged={onRefresh}
              onExport={handleExport}
              onDelete={(f) => setPendingDelete(f)}
              onToast={notifyToast}
              showRestoreButton={isArchiveMode}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="bg-[#FAFAFA] dark:bg-[#141415] border-b border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-[#525252] dark:text-[#A1A1A6]">
              <tr className="h-9">
                <th className="px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("title")}
                    className={`inline-flex items-center gap-1.5 hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
                  >
                    <span>Name</span>
                    {sortBy === "title" && (
                      <SortIcon size={16} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                </th>
                <th className="px-4 font-medium">
                  <button
                    type="button"
                    onClick={() => toggleSort("updatedAt")}
                    className={`inline-flex items-center gap-1.5 hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
                  >
                    <span>Last edited</span>
                    {sortBy === "updatedAt" && (
                      <SortIcon size={16} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                </th>
                <th className="px-4 font-medium">Access</th>
                <th className="px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {processedFiles.map((file) => {
                const isRenaming = renamingId === file.id;
                const isScratch = isPermanentScratchpad(file);
                const access = file.share?.access === "team" ? "team" : "anyone";

                return (
                  <tr
                    key={file.id}
                    onClick={() => {
                      if (!isRenaming) handleOpenFile(file);
                    }}
                    className={`group h-12 hover:bg-[#FAFAFA] dark:hover:bg-[#232325]/60 ${TRANSITION_CLS} cursor-pointer`}
                  >
                    <td className="px-4 py-2 font-medium text-[#171717] dark:text-[#EDEDED]">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-8 w-12 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415] overflow-hidden shrink-0">
                          <RealCanvasThumbnail file={file} doc={docCache[file.id]} />
                        </div>
                        {isRenaming ? (
                          <div
                            className="flex-1 max-w-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <FileTitleEditor
                              file={file}
                              onDone={async () => {
                                setRenamingId(null);
                                await onRefresh?.();
                              }}
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`truncate group-hover:text-[#0070C9] dark:group-hover:text-[#38A8FF] ${TRANSITION_CLS}`}
                            >
                              {file.title}
                            </span>
                            {isScratch && (
                              <span className="shrink-0 rounded-[4px] bg-[#F4F4F5] dark:bg-[#232325] border border-[#E4E4E7] dark:border-[#27272A] px-1.5 py-0.5 text-xs font-medium text-[#525252] dark:text-[#A1A1A6]">
                                Draft
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs text-[#737373] dark:text-[#85858B] tabular-nums whitespace-nowrap">
                      {isScratch
                        ? "Permanent draft"
                        : formatEditedTime(file.updatedAt)}
                    </td>
                    <td
                      className="px-4 py-2 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          const next = access === "team" ? "anyone" : "team";
                          await updateFileMeta(file.id, {
                            share: {
                              permission: file.share?.permission || "edit",
                              ...(file.share || {}),
                              access: next,
                            },
                          });
                          await onRefresh?.();
                          notifyToast(
                            next === "team"
                              ? "Access set to Team only"
                              : "Access set to Anyone with link"
                          );
                        }}
                        title="Toggle link access"
                        className={`inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#232325] px-2 py-1 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:border-[#0D99FF] hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
                      >
                        {access === "team" ? (
                          <Users size={16} strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Globe size={16} strokeWidth={1.5} aria-hidden="true" />
                        )}
                        <span>{access === "team" ? "Team" : "Anyone"}</span>
                      </button>
                    </td>
                    <td
                      className="px-4 py-2 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        {isArchiveMode && (
                          <button
                            type="button"
                            onClick={async () => {
                              await updateFileMeta(file.id, { archived: false });
                              await onRefresh?.();
                              notifyToast(`Restored ${file.title}`);
                            }}
                            className={`inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#232325] px-2.5 text-xs font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#0D99FF] hover:text-[#0070C9] dark:hover:text-[#38A8FF] ${TRANSITION_CLS}`}
                          >
                            <RotateCcw size={16} strokeWidth={1.5} aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                        )}
                        <FileMenu
                          file={file}
                          onOpen={() => handleOpenFile(file)}
                          onRename={() => setRenamingId(file.id)}
                          onChanged={onRefresh}
                          onExport={handleExport}
                          onDelete={(f) => setPendingDelete(f)}
                          onToast={notifyToast}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete file confirmation"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-6 shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-none">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/20 bg-[#DC2626]/10 text-[#DC2626] dark:text-[#E5484D]">
                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-medium text-[#171717] dark:text-[#EDEDED]">
                  Delete &ldquo;{pendingDelete.title}&rdquo;?
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                  This permanently deletes the file and its version history. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className={`h-9 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] disabled:opacity-50 ${TRANSITION_CLS}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DC2626] dark:bg-[#E5484D] px-3.5 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-50 ${TRANSITION_CLS}`}
              >
                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{deleting ? "Deleting…" : "Delete file"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
