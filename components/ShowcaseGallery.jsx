"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Laptop,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  Search,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useSession } from "@/lib/auth";
import { nodeToHtmlDocument } from "@/lib/codegen";
import { PHONE_PRESET_GROUPS } from "@/lib/breakpoints";
import CanvasNode, { ExternalDocProvider, PreviewModeProvider } from "./CanvasNode";

const COVER_TEMPLATES = [
  {
    id: "violet-arches",
    bg: "radial-gradient(circle at 18% 25%, rgba(139,92,246,0.45), transparent 52%), radial-gradient(circle at 82% 75%, rgba(236,72,153,0.35), transparent 55%), linear-gradient(125deg, #090617 0%, #1F1147 48%, #0E0B1E 100%)",
    renderSvg: (uid) => (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`va-arch-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#C4B5FD" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#7C3AED" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#2E1065" stopOpacity="0.95" />
          </linearGradient>
          <radialGradient id={`va-sphere-${uid}`} cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#C4B5FD" />
            <stop offset="78%" stopColor="#5B21B6" />
            <stop offset="100%" stopColor="#1E0B4B" />
          </radialGradient>
          <linearGradient id={`va-ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F472B6" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <circle cx="1120" cy="140" r="145" fill="none" stroke={`url(#va-ring-${uid})`} strokeWidth="18" opacity="0.55" />
        <path d="M880 280 V140 A110 110 0 0 1 1100 140 V280 Z" fill={`url(#va-arch-${uid})`} opacity="0.82" />
        <path d="M1140 280 V185 A72 72 0 0 1 1284 185 V280 Z" fill={`url(#va-arch-${uid})`} opacity="0.58" />
        <circle cx="965" cy="86" r="38" fill={`url(#va-sphere-${uid})`} />
        <circle cx="1295" cy="82" r="24" fill={`url(#va-sphere-${uid})`} opacity="0.9" />
        <circle cx="770" cy="210" r="18" fill={`url(#va-sphere-${uid})`} opacity="0.7" />
      </svg>
    ),
  },
  {
    id: "cobalt-prisms",
    bg: "radial-gradient(circle at 22% 80%, rgba(6,182,212,0.38), transparent 50%), radial-gradient(circle at 78% 20%, rgba(59,130,246,0.48), transparent 55%), linear-gradient(125deg, #050E1E 0%, #0C2D59 50%, #07192E 100%)",
    renderSvg: (uid) => (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={`cp-top-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id={`cp-left-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id={`cp-right-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.92" />
          </linearGradient>
          <radialGradient id={`cp-orb-${uid}`} cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#ECFEFF" />
            <stop offset="40%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#0369A1" />
          </radialGradient>
        </defs>
        <g transform="translate(960, 48)">
          <polygon points="110,0 210,56 110,112 10,56" fill={`url(#cp-top-${uid})`} />
          <polygon points="10,56 110,112 110,224 10,168" fill={`url(#cp-left-${uid})`} />
          <polygon points="210,56 110,112 110,224 210,168" fill={`url(#cp-right-${uid})`} />
        </g>
        <g transform="translate(1165, 118) scale(0.72)">
          <polygon points="110,0 210,56 110,112 10,56" fill={`url(#cp-top-${uid})`} />
          <polygon points="10,56 110,112 110,224 10,168" fill={`url(#cp-left-${uid})`} />
          <polygon points="210,56 110,112 110,224 210,168" fill={`url(#cp-right-${uid})`} />
        </g>
        <circle cx="875" cy="185" r="28" fill={`url(#cp-orb-${uid})`} opacity="0.92" />
        <circle cx="1335" cy="76" r="18" fill={`url(#cp-orb-${uid})`} opacity="0.78" />
      </svg>
    ),
  },
  {
    id: "coral-torus",
    bg: "radial-gradient(circle at 75% 30%, rgba(251,146,60,0.42), transparent 52%), radial-gradient(circle at 25% 75%, rgba(244,63,94,0.38), transparent 55%), linear-gradient(130deg, #16070D 0%, #4C1023 48%, #1C0D14 100%)",
    renderSvg: (uid) => (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={`ct-sphere-${uid}`} cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFF7ED" />
            <stop offset="35%" stopColor="#FDBA74" />
            <stop offset="72%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#4C0519" />
          </radialGradient>
          <linearGradient id={`ct-ribbon-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FB7185" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#881337" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path d="M740 280 C840 120, 1020 260, 1140 120 C1230 15, 1340 140, 1440 80 L1440 280 Z" fill={`url(#ct-ribbon-${uid})`} opacity="0.55" />
        <circle cx="1160" cy="142" r="92" fill="none" stroke={`url(#ct-ribbon-${uid})`} strokeWidth="26" opacity="0.8" />
        <circle cx="1015" cy="112" r="46" fill={`url(#ct-sphere-${uid})`} />
        <circle cx="1295" cy="192" r="30" fill={`url(#ct-sphere-${uid})`} opacity="0.9" />
        <circle cx="855" cy="82" r="16" fill={`url(#ct-sphere-${uid})`} opacity="0.72" />
      </svg>
    ),
  },
  {
    id: "emerald-aurora",
    bg: "radial-gradient(circle at 20% 35%, rgba(16,185,129,0.4), transparent 52%), radial-gradient(circle at 80% 65%, rgba(45,212,191,0.34), transparent 55%), linear-gradient(125deg, #041310 0%, #064E3B 50%, #071E1A 100%)",
    renderSvg: (uid) => (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={`ea-orb-${uid}`} cx="34%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#ECFDF5" />
            <stop offset="38%" stopColor="#6EE7B7" />
            <stop offset="78%" stopColor="#059669" />
            <stop offset="100%" stopColor="#022C22" />
          </radialGradient>
          <linearGradient id={`ea-wave-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#0F766E" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        <path d="M680 280 Q890 95 1100 185 T1440 95 L1440 280 Z" fill={`url(#ea-wave-${uid})`} />
        <rect x="930" y="54" width="136" height="136" rx="34" transform="rotate(18 998 122)" fill={`url(#ea-wave-${uid})`} stroke="rgba(167,243,208,0.35)" strokeWidth="1.5" />
        <circle cx="1165" cy="128" r="54" fill={`url(#ea-orb-${uid})`} />
        <circle cx="875" cy="185" r="24" fill={`url(#ea-orb-${uid})`} opacity="0.85" />
        <circle cx="1320" cy="72" r="19" fill={`url(#ea-orb-${uid})`} opacity="0.75" />
      </svg>
    ),
  },
  {
    id: "obsidian-chrome",
    bg: "radial-gradient(circle at 72% 28%, rgba(255,255,255,0.18), transparent 48%), radial-gradient(circle at 25% 75%, rgba(161,161,170,0.2), transparent 55%), linear-gradient(125deg, #09090B 0%, #1F1F26 52%, #0D0D11 100%)",
    renderSvg: (uid) => (
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id={`oc-chrome-${uid}`} cx="32%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="30%" stopColor="#E4E4E7" />
            <stop offset="68%" stopColor="#52525B" />
            <stop offset="100%" stopColor="#18181B" />
          </radialGradient>
          <linearGradient id={`oc-arc-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F4F4F5" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#3F3F46" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <circle cx="1120" cy="145" r="118" fill="none" stroke={`url(#oc-arc-${uid})`} strokeWidth="2" />
        <circle cx="1120" cy="145" r="82" fill="none" stroke={`url(#oc-arc-${uid})`} strokeWidth="1.5" strokeDasharray="6 6" />
        <circle cx="1120" cy="145" r="48" fill={`url(#oc-chrome-${uid})`} />
        <circle cx="930" cy="96" r="28" fill={`url(#oc-chrome-${uid})`} opacity="0.92" />
        <circle cx="1295" cy="186" r="22" fill={`url(#oc-chrome-${uid})`} opacity="0.85" />
      </svg>
    ),
  },
];

function hashStringIndex(str, mod) {
  const s = String(str || "anchor");
  let hash = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % mod;
}

function ProfileCoverBanner({ userId }) {
  const templateIndex = hashStringIndex(userId, COVER_TEMPLATES.length);
  const template = COVER_TEMPLATES[templateIndex];
  const uid = String(userId || "u").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12) || "u";

  return (
    <div
      className="relative w-full h-48 sm:h-60 overflow-hidden border-b border-[#E5E5DC] dark:border-[#1E1E24]"
      style={{ background: template.bg }}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.42) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />
      {template.renderSvg(uid)}
      <div className="relative max-w-[1320px] mx-auto px-6 sm:px-8 pt-6">
        <Link
          href="/showcase"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium bg-black/40 text-white backdrop-blur-md border border-white/15 hover:bg-black/60 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Showcase
        </Link>
      </div>
    </div>
  );
}

function UserAvatar({ name, avatarUrl, size = "md", ring = false }) {
  const [imgError, setImgError] = useState(false);
  const initials = useMemo(() => {
    const clean = String(name || "A").trim();
    if (!clean) return "A";
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }, [name]);

  const sizeClass =
    size === "xl"
      ? "w-24 h-24 sm:w-28 sm:h-28 text-2xl sm:text-3xl"
      : size === "lg"
        ? "w-14 h-14 text-lg"
        : size === "sm"
          ? "w-5 h-5 text-[10px]"
          : "w-7 h-7 text-[11px]";

  const ringClass = ring
    ? "ring-4 ring-[#FCFCF9] dark:ring-[#000000] shadow-xl"
    : "border border-black/10 dark:border-white/15";

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={name || "Creator"}
        onError={() => setImgError(true)}
        className={`${sizeClass} ${ringClass} rounded-full object-cover shrink-0 bg-[#EFEFE4] dark:bg-[#181818]`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} ${ringClass} rounded-full inline-flex items-center justify-center font-semibold shrink-0 bg-gradient-to-br from-[#146EE6] to-[#0B4EB0] text-white`}
    >
      {initials}
    </span>
  );
}

function LiveCardThumbnail({ item }) {
  const boxRef = useRef(null);
  const innerRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ w: 380, h: 285 });
  const [measuredSize, setMeasuredSize] = useState(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measureInner = () => {
      const w = Math.round(el.offsetWidth || 0);
      const h = Math.round(el.offsetHeight || 0);
      if (w > 0 && h > 0) {
        setMeasuredSize((prev) =>
          prev && prev.w === w && prev.h === h ? prev : { w, h },
        );
      }
    };
    measureInner();
    const ro = new ResizeObserver(measureInner);
    ro.observe(el);
    return () => ro.disconnect();
  }, [item?.id]);

  const payload = item?.payload || null;
  const rootId = payload?.rootIds?.[0] || item?.nodeId;
  const previewNodes = payload?.nodes || null;
  const previewRoot = rootId && previewNodes ? previewNodes[rootId] : null;
  const hasLive = Boolean(previewRoot && previewNodes);

  const isFitW = previewRoot?.size?.w?.kind === "fit";
  const isFitH = previewRoot?.size?.h?.kind === "fit";
  const baseW = Math.max(
    1,
    (!isFitW ? Number(previewRoot?.size?.w?.px) : 0) ||
      Number(item?.width) ||
      Number(previewRoot?.size?.w?.px) ||
      400,
  );
  const baseH = Math.max(
    1,
    (!isFitH ? Number(previewRoot?.size?.h?.px) : 0) ||
      Number(item?.height) ||
      Number(previewRoot?.size?.h?.px) ||
      300,
  );
  const frameW = measuredSize?.w && isFitW ? measuredSize.w : baseW;
  const frameH = measuredSize?.h && (isFitH || measuredSize.h > baseH) ? measuredSize.h : baseH;

  const isTall = frameH / frameW > 1.15;
  const padX = isTall ? 14 : 36;
  const padY = isTall ? 12 : 36;
  const availW = Math.max(40, boxSize.w - padX);
  const availH = Math.max(40, boxSize.h - (isTall ? padY : padY));
  const scale = isTall
    ? Math.min(1, availW / frameW)
    : Math.min(1, availW / frameW, availH / frameH);
  const scaledW = Math.round(frameW * scale);
  const scaledH = Math.round(frameH * scale);
  const viewportH = Math.max(40, boxSize.h - padY);
  const scrollDist = isTall ? Math.max(0, scaledH - viewportH) : 0;
  const scrollDurSec = Math.max(12, Math.min(38, Math.round(scrollDist / 26)));

  return (
    <div
      ref={boxRef}
      className={`relative isolate [transform:translateZ(0)] aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F2F2EE] dark:bg-[#141418] ring-1 ring-black/8 dark:ring-white/10 flex ${
        isTall ? "items-start justify-center pt-3" : "items-center justify-center"
      } transition-all duration-300 group-hover:ring-[#146EE6]/60 dark:group-hover:ring-[#60A5FA]/50 group-hover:shadow-[0_14px_34px_-12px_rgba(0,0,0,0.28)]`}
      style={{
        backgroundImage:
          "radial-gradient(rgba(120,120,120,0.14) 1px, transparent 1px)",
        backgroundSize: "16px 16px",
      }}
    >
      {hasLive ? (
        <div
          className={`relative overflow-hidden pointer-events-none select-none ${
            isTall
              ? "rounded-t-md shadow-[0_8px_24px_rgba(0,0,0,0.14)]"
              : "rounded-md shadow-[0_10px_28px_rgba(0,0,0,0.16)] group-hover:scale-[1.02] transition-transform duration-300 ease-out"
          }`}
          style={{
            width: scaledW,
            height: isTall ? viewportH : scaledH,
          }}
        >
          <div
            className={isTall && scrollDist > 8 ? "anchor-showcase-scroll-track" : undefined}
            style={
              isTall && scrollDist > 8
                ? {
                    "--anchor-scroll-dist": `-${scrollDist}px`,
                    animationDuration: `${scrollDurSec}s`,
                  }
                : undefined
            }
          >
            <div
              ref={innerRef}
              style={{
                width: frameW,
                minHeight: baseH,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                position: "relative",
              }}
            >
              <ExternalDocProvider
                value={{
                  components: payload?.components ?? [],
                  nodes: payload?.nodes ?? {},
                }}
              >
                <PreviewModeProvider value={false}>
                  <CanvasNode
                    node={previewRoot}
                    nodes={previewNodes}
                    tokens={payload?.tokens ?? []}
                    assets={payload?.assets ?? {}}
                    zIndexOverride={1}
                  />
                </PreviewModeProvider>
              </ExternalDocProvider>
            </div>
          </div>
          {isTall && scrollDist > 8 && (
            <style>{`
              @keyframes anchorShowcaseScroll {
                0%, 8% { transform: translateY(0px); }
                58%, 68% { transform: translateY(var(--anchor-scroll-dist, 0px)); }
                94%, 100% { transform: translateY(0px); }
              }
              .anchor-showcase-scroll-track {
                animation-name: anchorShowcaseScroll;
                animation-timing-function: ease-in-out;
                animation-iteration-count: infinite;
                will-change: transform;
              }
              .group:hover .anchor-showcase-scroll-track {
                animation-play-state: paused;
              }
            `}</style>
          )}
        </div>
      ) : item?.thumbnailUrl ? (
        <img
          src={item.thumbnailUrl}
          alt={item.name || "Showcase component"}
          className="max-w-[90%] max-h-[90%] object-contain rounded-md shadow-md group-hover:scale-[1.03] transition-transform duration-300"
        />
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-[#888880]">
          <Layers className="w-6 h-6 opacity-50" />
          <span className="text-[11px] font-mono">
            {item?.width || 0} × {item?.height || 0}
          </span>
        </div>
      )}

      {/* Behance-style hover scrim + inspect bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-between p-3.5">
        <div className="min-w-0 pr-2">
          <p className="text-[13px] font-semibold text-white truncate drop-shadow-sm">
            {item.name || "Untitled Frame"}
          </p>
          {item?.width > 0 && item?.height > 0 && (
            <p className="text-[10px] font-mono text-white/75">
              {item.width} × {item.height}
            </p>
          )}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/95 text-[#111111] shadow-sm shrink-0">
          <Maximize2 className="w-3 h-3" />
          Preview
        </span>
      </div>
    </div>
  );
}

function ShowcasePreviewModal({ item, onClose, onDeleted }) {
  const { user } = useSession();
  const [detail, setDetail] = useState(() => (item?.payload ? item : null));
  const [loading, setLoading] = useState(!item?.payload);
  const [stageBg] = useState("light");
  const [bp, setBp] = useState("desktop");
  const [phoneW, setPhoneW] = useState(390);
  const [phoneMenuOpen, setPhoneMenuOpen] = useState(false);
  const [phoneGroupId, setPhoneGroupId] = useState("iphone");
  const [customW, setCustomW] = useState(null);
  const [isDraggingResize, setIsDraggingResize] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    const prevDocOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevDocOverflow;
    };
  }, []);

  const startResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = customW ?? (bp === "phone" ? phoneW : 1280);
    setIsDraggingResize(true);
    const onMove = (ev) => {
      const next = Math.max(320, Math.min(1920, Math.round(startW + (ev.clientX - startX) * 2)));
      setCustomW(next);
    };
    const onUp = () => {
      setIsDraggingResize(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const stageRef = useRef(null);
  const innerRef = useRef(null);
  const [stageBox, setStageBox] = useState({ w: 860, h: 520 });
  const [measuredSize, setMeasuredSize] = useState(null);

  const ownerId = detail?.userId || detail?.author?.id || item?.userId || item?.author?.id || null;
  const isOwner = Boolean(user?.id && ownerId && user.id === ownerId);

  const handleDelete = async () => {
    if (!item?.id || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/showcase?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data?.error || "Failed to remove from Showcase");
        setDeleting(false);
        return;
      }
      onDeleted?.(item.id);
      onClose();
    } catch {
      setDeleteError("Network error while removing");
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (item?.payload) {
      setDetail(item);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setDetail(null);
    fetch(`/api/showcase/${encodeURIComponent(item.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.item) {
          setDetail(data.item);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBox({ w: rect.width, h: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measureInner = () => {
      const w = Math.round(el.offsetWidth || 0);
      const h = Math.round(el.offsetHeight || 0);
      if (w > 0 && h > 0) {
        setMeasuredSize((prev) =>
          prev && prev.w === w && prev.h === h ? prev : { w, h },
        );
      }
    };
    measureInner();
    const ro = new ResizeObserver(measureInner);
    ro.observe(el);
    return () => ro.disconnect();
  }, [detail?.id]);

  const payload = detail?.payload || null;
  const rootId = payload?.rootIds?.[0] || detail?.nodeId || item.nodeId;
  const previewNodes = payload?.nodes || null;
  const previewRoot = rootId && previewNodes ? previewNodes[rootId] : null;
  const hasLive = Boolean(previewRoot && previewNodes);

  const previewHtml = useMemo(() => {
    if (!hasLive || !previewRoot || !previewNodes) return "";
    try {
      return nodeToHtmlDocument(previewRoot, {
        nodes: previewNodes,
        tokens: payload?.tokens ?? [],
        assets: payload?.assets ?? {},
        components: payload?.components ?? [],
        pages: [{ id: "showcase-page", background: stageBg === "dark" ? "#0F0F12" : "#FFFFFF" }],
      });
    } catch (err) {
      console.error("Showcase HTML preview error:", err);
      return "";
    }
  }, [hasLive, previewRoot, previewNodes, payload?.tokens, payload?.assets, payload?.components, stageBg]);

  const isFitW = previewRoot?.size?.w?.kind === "fit";
  const isFitH = previewRoot?.size?.h?.kind === "fit";
  const baseW = Math.max(
    1,
    (!isFitW ? Number(previewRoot?.size?.w?.px) : 0) ||
      Number(detail?.width) ||
      Number(item.width) ||
      Number(previewRoot?.size?.w?.px) ||
      480,
  );
  const baseH = Math.max(
    1,
    (!isFitH ? Number(previewRoot?.size?.h?.px) : 0) ||
      Number(detail?.height) ||
      Number(item.height) ||
      Number(previewRoot?.size?.h?.px) ||
      320,
  );
  const frameW = measuredSize?.w && isFitW ? measuredSize.w : baseW;
  const frameH = measuredSize?.h && (isFitH || measuredSize.h > baseH) ? measuredSize.h : baseH;

  const pad = 44;
  const availW = Math.max(120, stageBox.w - pad * 2);
  const availH = Math.max(120, stageBox.h - pad * 2);
  const scale = Math.min(1, availW / frameW, availH / frameH);
  const scaledW = Math.round(frameW * scale);
  const scaledH = Math.round(frameH * scale);

  const author = detail?.author || item.author || {};

  const handleCopyCreatorLink = async () => {
    if (!author?.id || typeof window === "undefined") return;
    const url = `${window.location.origin}/showcase/${encodeURIComponent(author.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {}
  };

  const showcaseModalContent = (
    <div
      className="fixed inset-0 z-[9999] flex flex-col bg-[#FCFCF9] dark:bg-[#111114]"
      role="dialog"
      aria-modal="true"
      aria-label={item.name || "Component preview"}
    >
      <header className="h-12 shrink-0 border-b border-[#E5E5DC] dark:border-[#222228] bg-[#FCFCF9] dark:bg-[#151519] px-3 sm:px-4 flex items-center justify-between gap-2 select-none">
        {/* Left: Avatar + Title + Dimensions + Author */}
        <div className="flex items-center gap-2.5 min-w-0">
          {author?.id && (
            <Link
              href={`/showcase/${encodeURIComponent(author.id)}`}
              onClick={onClose}
              className="shrink-0"
            >
              <UserAvatar name={author.name} avatarUrl={author.avatarUrl} size="sm" />
            </Link>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[12.5px] font-semibold text-[#181818] dark:text-[#F4F4F5] truncate max-w-[180px] sm:max-w-[260px]">
              {item.name || "Untitled Frame"}
            </h2>
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded bg-[#EFEFE4] dark:bg-[#24242A] border border-[#E5E5DC] dark:border-[#2C2C32] text-[11px] font-mono text-[#555550] dark:text-[#A1A1AA] shrink-0">
              {frameW} × {frameH}
            </span>
            {author?.id && (
              <Link
                href={`/showcase/${encodeURIComponent(author.id)}`}
                onClick={onClose}
                className="hidden sm:inline-flex items-center gap-1 text-[11.5px] text-[#666660] dark:text-[#A1A1AA] hover:text-[#146EE6] dark:hover:text-[#60A5FA] transition-colors shrink-0"
              >
                <span className="text-[#BBBBBA] dark:text-[#44444A]">·</span>
                <span className="truncate max-w-[140px]">{author.name || "Creator"}</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </Link>
            )}
          </div>
        </div>

        {/* Right: Responsive Pill + Delete (owner) + Share + Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative flex items-center p-0.5 rounded-lg bg-[#EFEFE8] dark:bg-[#1C1C21] border border-[#D7D7D6] dark:border-[#2C2C32]">
            {[
              { id: "desktop", label: "Desktop", Icon: Monitor },
              { id: "laptop", label: "Laptop (1280px)", Icon: Laptop },
              { id: "phone", label: `Phone (${phoneW}px) — click again for models`, Icon: Smartphone },
            ].map(({ id, label, Icon }) => {
              const active = bp === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === "phone" && bp === "phone") {
                      setPhoneMenuOpen((v) => !v);
                    } else {
                      setPhoneMenuOpen(false);
                      setCustomW(null);
                      setBp(id);
                    }
                  }}
                  className={`h-6 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                    active
                      ? "bg-[#146EE6] text-white"
                      : "text-[#555550] dark:text-[#A1A1AA] hover:text-[#181818] dark:hover:text-white"
                  }`}
                  title={label}
                  aria-label={label}
                >
                  <Icon size={13} />
                </button>
              );
            })}
            {phoneMenuOpen && bp === "phone" && (
              <div className="absolute top-[calc(100%+6px)] left-0 z-50 flex items-start gap-1">
                <div className="min-w-[156px] p-1 rounded-lg bg-[#FCFCF9] dark:bg-[#151519] border border-[#D7D7D6] dark:border-[#2C2C32] shadow-xl flex flex-col gap-0.5">
                  {PHONE_PRESET_GROUPS.map((group) => {
                    const isOpen = phoneGroupId === group.id;
                    const hasActive = group.items.some((it) => it.width === phoneW);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        onMouseEnter={() => setPhoneGroupId(group.id)}
                        onClick={() => setPhoneGroupId(group.id)}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer text-left whitespace-nowrap ${
                          isOpen ? "bg-[#EFEFE4] dark:bg-[#26262C]" : ""
                        } ${hasActive ? "text-[#146EE6] font-semibold" : "text-[#181818] dark:text-[#E4E4E7]"}`}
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
                    <div className="min-w-[190px] p-1 rounded-lg bg-[#FCFCF9] dark:bg-[#151519] border border-[#D7D7D6] dark:border-[#2C2C32] shadow-xl flex flex-col gap-0.5">
                      {activeGroup.items.map((preset) => {
                        const selected = phoneW === preset.width;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setPhoneW(preset.width);
                              setCustomW(null);
                              setPhoneMenuOpen(false);
                            }}
                            className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-[11.5px] cursor-pointer text-left whitespace-nowrap ${
                              selected
                                ? "bg-[#146EE6] text-white"
                                : "text-[#181818] dark:text-[#E4E4E7] hover:bg-[#EFEFE4] dark:hover:bg-[#26262C]"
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

          {isOwner && !confirmDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
              title="Remove from Showcase"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11.5px] font-medium border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/70 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}

          {isOwner && confirmDelete && (
            <div className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60">
              <span className="text-[11px] font-medium text-red-700 dark:text-red-300">
                Remove from Showcase?
              </span>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1 h-5 px-2 rounded text-[10.5px] font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-60 cursor-pointer"
              >
                {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                <span>{deleting ? "Removing..." : "Remove"}</span>
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmDelete(false);
                  setDeleteError(null);
                }}
                className="px-1.5 h-5 rounded text-[10.5px] font-medium text-[#555550] dark:text-[#A1A1AA] hover:text-[#181818] dark:hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {deleteError && (
            <span className="text-[11px] font-medium text-red-600 dark:text-red-400 max-w-[180px] truncate" title={deleteError}>
              {deleteError}
            </span>
          )}

          {author?.id && (
            <button
              type="button"
              onClick={handleCopyCreatorLink}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11.5px] font-medium border border-[#D7D7D6] dark:border-[#2C2C32] bg-[#FCFCF9] dark:bg-[#1C1C21] text-[#222222] dark:text-[#E4E4E7] hover:bg-[#EFEFE4] dark:hover:bg-[#26262C] transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#555550] dark:text-[#A1A1AA] hover:text-[#181818] dark:hover:text-white hover:bg-[#EFEFE4] dark:hover:bg-[#26262C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div
        ref={stageRef}
        className={`relative flex-1 w-full overflow-hidden flex items-center justify-center transition-colors ${
          bp === "desktop" ? "bg-[#FFFFFF]" : "bg-[#18181B]"
        }`}
      >
        {loading && !hasLive && !item.thumbnailUrl ? (
          <div className="flex items-center gap-2 text-sm text-[#666660] dark:text-[#A1A1AA]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading component preview...</span>
          </div>
        ) : hasLive && previewHtml ? (
          <div
            className="relative h-full flex"
            style={{
              width: bp === "desktop" ? "100%" : `${customW ?? (bp === "phone" ? phoneW : 1280)}px`,
              maxWidth: "100%",
              transition: isDraggingResize ? "none" : "width 220ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <iframe
              key={`${item.id}`}
              title={item.name || "Showcase Preview"}
              srcDoc={previewHtml}
              sandbox="allow-scripts allow-forms allow-popups allow-same-origin"
              style={{
                width: "100%",
                height: "100%",
                border: "none",
                display: "block",
                background: "#FFFFFF",
                pointerEvents: isDraggingResize ? "none" : "auto",
              }}
            />
            {bp !== "desktop" && (
              <div
                onMouseDown={startResize}
                title="Drag to resize viewport width"
                className="w-3 shrink-0 h-full cursor-ew-resize flex items-center justify-center bg-[#18181B] hover:bg-[#27272A] border-l border-white/10 select-none group"
              >
                <div className="w-1 h-12 rounded-full bg-white/30 group-hover:bg-[#3B82F6] transition-colors" />
              </div>
            )}
            {isDraggingResize && (
              <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[10002] px-2.5 py-1 rounded-full bg-[#111114] border border-white/15 text-white text-[11px] font-mono shadow-lg pointer-events-none">
                {customW ?? (bp === "phone" ? phoneW : 1280)}px
              </div>
            )}
          </div>
        ) : item.thumbnailUrl ? (
          <img
            src={item.thumbnailUrl}
            alt={item.name || "Component preview"}
            className="max-w-full max-h-full object-contain rounded-lg shadow-xl border border-black/10 dark:border-white/10"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-sm text-[#666660] dark:text-[#A1A1AA]">
            <Layers className="w-8 h-8 opacity-40" />
            <span>Preview unavailable for this frame.</span>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(showcaseModalContent, document.body)
    : showcaseModalContent;
}

export default function ShowcaseGallery({ userId = null }) {
  const [items, setItems] = useState([]);
  const [creators, setCreators] = useState([]);
  const [profile, setProfile] = useState(null);
  const [notFoundProfile, setNotFoundProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);
  const [copiedProfile, setCopiedProfile] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFoundProfile(false);

    const endpoint = userId
      ? `/api/showcase/user/${encodeURIComponent(userId)}`
      : "/api/showcase";

    fetch(endpoint)
      .then(async (res) => {
        if (res.status === 404 && userId) {
          if (!cancelled) {
            setNotFoundProfile(true);
            setProfile(null);
            setItems([]);
          }
          return null;
        }
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (cancelled || !data) return;
        if (userId) {
          if (!data.profile || !Array.isArray(data.items) || data.items.length === 0) {
            setNotFoundProfile(true);
            setProfile(null);
            setItems([]);
          } else {
            setProfile(data.profile);
            setItems(data.items);
          }
        } else {
          setItems(Array.isArray(data.items) ? data.items : []);
          setCreators(Array.isArray(data.creators) ? data.creators : []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        (item.name || "").toLowerCase().includes(q) ||
        (item.author?.name || "").toLowerCase().includes(q),
    );
  }, [items, query]);

  const handleShareProfile = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedProfile(true);
      setTimeout(() => setCopiedProfile(false), 1800);
    } catch {}
  };

  if (userId && !loading && notFoundProfile) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-24 text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl border border-[#D7D7D6] dark:border-[#26262A] bg-[#FCFCF9] dark:bg-[#141416] mb-5">
          <Layers className="w-5 h-5 text-[#888880]" />
        </div>
        <h1 className="text-2xl font-semibold text-[#181818] dark:text-[#F4F4F5] tracking-tight">
          No public profile available
        </h1>
        <p className="mt-2.5 text-[15px] text-[#666660] dark:text-[#A1A1AA] max-w-md mx-auto">
          This creator has not published any frames or components to the public Showcase yet.
        </p>
        <Link
          href="/showcase"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-[#181818] text-white dark:bg-[#F4F4F5] dark:text-[#181818] hover:opacity-90 transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" />
          Explore Showcase
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full">
      {userId ? (
        <>
          <ProfileCoverBanner userId={userId} />

          <div className="max-w-[1320px] mx-auto px-6 sm:px-8 pb-16">
            {/* Overlapping Behance Profile Header with aligned avatar, name, and controls */}
            <div className="relative -mt-10 sm:-mt-12 mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5">
                <div className="shrink-0">
                  <UserAvatar
                    name={profile?.name}
                    avatarUrl={profile?.avatarUrl}
                    size="xl"
                    ring
                  />
                </div>
                <div className="sm:pt-[60px] pb-0.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-2xl sm:text-[28px] leading-tight font-bold text-[#181818] dark:text-[#F4F4F5] tracking-tight">
                      {profile?.name || "Creator"}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#146EE6]/12 text-[#146EE6]">
                      Anchor Creator
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-[#666660] dark:text-[#A1A1AA]">
                    {profile?.componentCount || items.length}{" "}
                    {(profile?.componentCount || items.length) === 1
                      ? "published component"
                      : "published components"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 md:pb-0.5">
                <div className="relative w-full sm:w-60">
                  <Search className="w-3.5 h-3.5 text-[#888880] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter components..."
                    className="w-full pl-9 pr-3.5 py-2 text-[13px] rounded-full border border-[#D7D7D6] dark:border-[#2C2C32] bg-[#FCFCF9] dark:bg-[#141418] text-[#181818] dark:text-[#F4F4F5] placeholder:text-[#888880] focus:outline-none focus:border-[#146EE6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleShareProfile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium bg-[#146EE6] text-white hover:bg-[#115EC4] transition-colors cursor-pointer"
                >
                  {copiedProfile ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share Profile</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Behance Work Tabs */}
            <div className="flex items-center gap-6 border-b border-[#E5E5DC] dark:border-[#222228] mb-8">
              <div className="relative pb-3 text-[14px] font-semibold text-[#181818] dark:text-[#F4F4F5] flex items-center gap-2">
                <span>Work</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#EFEFE4] dark:bg-[#222228] text-[#555550] dark:text-[#A1A1AA]">
                  {filteredItems.length}
                </span>
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#146EE6] rounded-full" />
              </div>
            </div>

            {renderGrid()}
          </div>
        </>
      ) : (
        <div className="max-w-[1320px] mx-auto px-6 sm:px-8 py-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E5E5DC] dark:border-[#222228] mb-8">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#146EE6]/10 text-[#146EE6] mb-3">
                <Sparkles className="w-3 h-3" />
                Anchor Showcase
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold text-[#181818] dark:text-[#F4F4F5] tracking-tight">
                Curated UI Frames &amp; Components
              </h1>
              <p className="mt-2 text-[15px] text-[#666660] dark:text-[#A1A1AA] max-w-2xl">
                Explore live frames published directly from the Anchor canvas. Click any work to inspect it full-screen.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-[#888880] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search components or creators..."
                className="w-full pl-10 pr-4 py-2.5 text-[13px] rounded-full border border-[#D7D7D6] dark:border-[#2C2C32] bg-[#FCFCF9] dark:bg-[#141418] text-[#181818] dark:text-[#F4F4F5] placeholder:text-[#888880] focus:outline-none focus:border-[#146EE6]"
              />
            </div>
          </div>

          {creators.length > 0 && (
            <div className="mb-8 flex items-center gap-2.5 overflow-x-auto pb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#777770] dark:text-[#8E8E93] mr-1 shrink-0">
                Creators
              </span>
              {creators.map((creator) => (
                <Link
                  key={creator.id}
                  href={`/showcase/${encodeURIComponent(creator.id)}`}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-[#D7D7D6] dark:border-[#26262C] bg-[#FCFCF9] dark:bg-[#141418] hover:border-[#146EE6] dark:hover:border-[#60A5FA] transition-colors shrink-0"
                >
                  <UserAvatar name={creator.name} avatarUrl={creator.avatarUrl} size="sm" />
                  <span className="text-[12px] font-medium text-[#181818] dark:text-[#EDEDED]">
                    {creator.name}
                  </span>
                  <span className="text-[11px] text-[#888880]">{creator.componentCount}</span>
                </Link>
              ))}
            </div>
          )}

          {renderGrid()}
        </div>
      )}

      {selectedItem && (
        <ShowcasePreviewModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onDeleted={(deletedId) => {
            const removed = items.find((it) => it.id === deletedId);
            const nextItems = items.filter((it) => it.id !== deletedId);
            setItems(nextItems);
            if (removed?.author?.id) {
              setCreators((prev) =>
                prev
                  .map((c) =>
                    c.id === removed.author.id
                      ? { ...c, componentCount: Math.max(0, (c.componentCount || 0) - 1) }
                      : c,
                  )
                  .filter((c) => c.componentCount > 0),
              );
            }
            if (userId && nextItems.length === 0) {
              setNotFoundProfile(true);
            }
            setSelectedItem(null);
          }}
        />
      )}
    </div>
  );

  function renderGrid() {
    if (loading) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="animate-pulse">
              <div className="aspect-[4/3] rounded-xl bg-[#E6E6DC] dark:bg-[#1C1C22]" />
              <div className="mt-3 flex items-center justify-between">
                <div className="h-4 w-1/2 rounded bg-[#E6E6DC] dark:bg-[#222228]" />
                <div className="h-3 w-14 rounded bg-[#E6E6DC] dark:bg-[#222228]" />
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (filteredItems.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[#D7D7D6] dark:border-[#2A2A2E] bg-[#FCFCF9]/60 dark:bg-[#121214]/60 px-6 py-16 text-center">
          <Layers className="w-8 h-8 text-[#888880] mx-auto mb-3 opacity-60" />
          <h2 className="text-[16px] font-semibold text-[#181818] dark:text-[#F4F4F5]">
            {query.trim() ? "No matching components" : "No components published yet"}
          </h2>
          <p className="mt-1.5 text-[13px] text-[#666660] dark:text-[#A1A1AA] max-w-md mx-auto">
            {query.trim()
              ? "Try a different component name or creator."
              : "Right-click any Frame on the Anchor canvas and select Showcase to publish it here."}
          </p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
        {filteredItems.map((item) => {
          const author = item.author || profile || {};
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedItem(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedItem(item);
                }
              }}
              className="group text-left cursor-pointer flex flex-col focus:outline-none"
            >
              <LiveCardThumbnail item={item} />

              <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <h3 className="text-[14px] font-semibold text-[#181818] dark:text-[#F4F4F5] truncate group-hover:text-[#146EE6] dark:group-hover:text-[#60A5FA] transition-colors">
                    {item.name || "Untitled Frame"}
                  </h3>
                  {author?.id && !userId && (
                    <Link
                      href={`/showcase/${encodeURIComponent(author.id)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 mt-1 text-[12px] text-[#666660] dark:text-[#A1A1AA] hover:text-[#181818] dark:hover:text-white transition-colors"
                    >
                      <UserAvatar name={author.name} avatarUrl={author.avatarUrl} size="sm" />
                      <span className="truncate font-medium">{author.name || "Creator"}</span>
                    </Link>
                  )}
                </div>

                {item.width > 0 && item.height > 0 && (
                  <span className="text-[11px] font-mono text-[#888880] shrink-0 self-start mt-0.5">
                    {item.width}×{item.height}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
}

export function LatestShowcaseCards() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/showcase")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setItems(data.items.slice(0, 2));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[0, 1].map((n) => (
          <div key={n} className="animate-pulse">
            <div className="aspect-[4/3] rounded-xl bg-[#E6E6DC] dark:bg-[#1C1C22]" />
            <div className="mt-2.5 flex items-center justify-between">
              <div className="h-3.5 w-1/2 rounded bg-[#E6E6DC] dark:bg-[#222228]" />
              <div className="h-3 w-12 rounded bg-[#E6E6DC] dark:bg-[#222228]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D7D7D6] dark:border-[#2A2A2E] bg-[#EFEFE4]/40 dark:bg-[#111114]/60 px-6 py-12 text-center">
        <Layers className="w-7 h-7 text-[#888880] mx-auto mb-2.5 opacity-60" />
        <p className="text-[13px] text-[#5B5B5B] dark:text-[#909090]">
          No showcase frames published yet. Right-click any frame in the editor and select{" "}
          <span className="font-medium text-[#010101] dark:text-[#EFEFE4]">Showcase</span> to feature it here.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {items.map((item) => {
          const author = item.author || {};
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedItem(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedItem(item);
                }
              }}
              className="group text-left cursor-pointer flex flex-col focus:outline-none"
            >
              <LiveCardThumbnail item={item} />
              <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <h3 className="text-[13px] font-semibold text-[#010101] dark:text-[#EFEFE4] truncate group-hover:text-[#2D6FCD] dark:group-hover:text-[#81ADEC] transition-colors">
                    {item.name || "Untitled Frame"}
                  </h3>
                  {author?.id && (
                    <Link
                      href={`/showcase/${encodeURIComponent(author.id)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1.5 mt-1 text-[11px] text-[#5B5B5B] dark:text-[#909090] hover:text-[#010101] dark:hover:text-white transition-colors"
                    >
                      <UserAvatar name={author.name} avatarUrl={author.avatarUrl} size="sm" />
                      <span className="truncate font-medium">{author.name || "Creator"}</span>
                    </Link>
                  )}
                </div>
                {item.width > 0 && item.height > 0 && (
                  <span className="text-[11px] font-mono text-[#7A7A75] shrink-0 self-start mt-0.5">
                    {item.width}×{item.height}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedItem && (
        <ShowcasePreviewModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onDeleted={(deletedId) => {
            setItems((prev) => prev.filter((it) => it.id !== deletedId));
            setSelectedItem(null);
          }}
        />
      )}
    </>
  );
}
