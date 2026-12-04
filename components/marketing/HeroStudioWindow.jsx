"use client";

import React from "react";
import {
  Check,
  Eye,
  Frame,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  Minus,
  MousePointer2,
  PenTool,
  Pipette,
  Play,
  Plus,
  Square,
  Type,
  X,
} from "lucide-react";
import {
  Count,
  Facepile,
  Follow,
  Popover,
  Spinner,
  Stage,
  Text,
  Window,
  box,
} from "@/components/stageshow/kit";
import { useThemeMode } from "@/lib/theme-mode";
import {
  SHOWCASE_AVATARS,
  SHOWCASE_TRACKS,
  VINYL_SUNDAYS_COVER,
} from "@/components/marketing/showcase-data";
import "@/components/marketing/stageshow-demos.css";

const SAT = 0.78;
const VAL = 0.88;
const HUE_FROM = 216;
const HUE_TO = 156;

function hslToHex(h) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return VAL - VAL * SAT * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)]
    .map((c) => Math.round(c * 255).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

const MAYA = {
  rest: { x: 0.74, y: 0.2 },
  a: { x: 0.76, y: 0.36 },
  b: { x: 0.66, y: 0.32 },
  c: { x: 0.74, y: 0.44 },
  d: { x: 0.78, y: 0.56 },
};

function mayaAt(c, p) {
  return { x: c.x + c.width * p.x, y: c.y + c.height * p.y };
}

const initial = {
  hoverCta: false,
  selected: false,
  picker: false,
  hue: HUE_FROM,
  draggingHue: false,
  prompt: "",
  agentStatus: "idle", // "idle" | "running" | "done"
  mobileReady: false,
  maya: null,
};

const POSTER = {
  ...initial,
  selected: false,
  picker: false,
  hue: HUE_TO,
  prompt: "add 390px mobile",
  agentStatus: "done",
  mobileReady: true,
  maya: null,
};

const LAYERS = [
  { depth: 0, icon: "frame", label: "Desktop / 1440", parent: true },
  { depth: 1, icon: "frame", label: "Hero Stage", parent: true },
  { depth: 2, icon: "image", label: "Cover Artwork" },
  { depth: 2, icon: "rect", label: "Play CTA", target: true },
  { depth: 1, icon: "frame", label: "Track Collection" },
  { depth: 2, icon: "type", label: "Track Titles" },
  { depth: 2, icon: "image", label: "Album Thumbnails" },
];

function LayerGlyph({ kind }) {
  const props = { size: 13, strokeWidth: 1.6, className: "ss-hero-icon" };
  if (kind === "image") return <ImageIcon {...props} />;
  if (kind === "rect") return <Square {...props} />;
  if (kind === "type") return <Type {...props} />;
  return <Frame {...props} />;
}

async function script(a) {
  const compact = a.layout === "compact";
  const maya = (p) => a.set({ maya: mayaAt(a.rect("canvas"), p) });

  await a.wait(650);
  maya(MAYA.a);

  // Beat 1: Select the primary CTA token on the canvas
  a.mark("select");
  await a.move({ at: "cta-btn", x: 0.82, y: 0.65 });
  await a.set({ hoverCta: true });
  await a.wait(280);
  await a.click();
  await a.set({ hoverCta: false, selected: true });
  maya(MAYA.b);
  await a.wait(650);

  // Beat 2: Open Fill picker in the inspector & drag hue token live
  a.mark("picker");
  await a.move({ at: "fill-swatch", x: 0.5, y: 0.5 });
  await a.wait(160);
  await a.click();
  await a.set({ picker: true });
  maya(MAYA.c);
  await a.wait(500);

  a.mark("drag");
  await a.move({ at: "hue-thumb", x: 0.5, y: 0.5 });
  await a.wait(180);
  const track = a.rect("hue-track");
  const span = Math.max(24, track.width - 14);
  const endPt = {
    x: track.x + 7 + (span * HUE_TO) / 360,
    y: track.y + track.height / 2,
  };
  await a.drag(
    endPt,
    (at) => {
      const t = Math.max(0, Math.min(1, (at.x - track.x - 7) / span));
      a.put({
        draggingHue: true,
        hue: Math.max(HUE_TO, Math.min(HUE_FROM, t * 360)),
      });
    },
    { cursor: "hand" },
  );
  await a.set({ draggingHue: false, hue: HUE_TO });
  await a.wait(520);

  // Dismiss popover cleanly before prompting agent
  await a.click({ at: "blank", x: compact ? 0.55 : 0.72, y: 0.72 });
  await a.set({ picker: false, selected: false });
  await a.wait(240);

  // Beat 3: Prompt Anchor Agent to spawn responsive mobile screen
  a.mark("agent");
  await a.move({ at: "agent-input", x: 0.65, y: 0.55 });
  await a.click();
  await a.type("prompt", "add 390px mobile", { interval: 52 });
  await a.set({ agentStatus: "running" });
  maya(MAYA.d);
  await a.wait(650);
  await a.set({ agentStatus: "done", mobileReady: true });
  await a.move({ at: "blank", x: compact ? 0.58 : 0.72, y: 0.72 });

  // Beat 4: Hold calm payoff, then restore via Cmd+Z for seamless loop
  a.mark("payoff");
  await a.wait(2200);

  a.mark("undo");
  await a.key("cmd+z");
  await a.set({
    hue: HUE_FROM,
    mobileReady: false,
    agentStatus: "idle",
    prompt: "",
    selected: false,
    hoverCta: false,
    picker: false,
    maya: null,
  });
  await a.wait(1100);
}

/**
 * Hero Anchor Studio showcase aligned cleanly with the 1321px homepage grid,
 * pairing Anchor branding, rich editorial photography, live fill token drag,
 * collaborator presence, and MCP agent breakpoint synthesis.
 */
export default function HeroStudioWindow() {
  const { resolvedTheme, mounted } = useThemeMode();
  const theme = mounted ? resolvedTheme : "dark";
  const heroBrandLogo = theme === "dark" ? "/brand-logo-dark.png" : "/brand-logo-light.png";

  return (
    <div className="mx-auto w-full max-w-[1321px] px-4 sm:px-7 min-[1360px]:px-0 mb-14 lg:mb-20">
      <Stage
        width={1321}
        height={640}
        fill
        compact={{ below: 640, width: 358, height: 448 }}
        initial={initial}
        poster={POSTER}
        script={script}
        theme={theme}
        greys="warm"
        accent="#4C8EEF"
        cursor={{
          at: {
            wide: { at: "blank", x: 0.72, y: 0.72 },
            compact: { at: "blank", x: 0.62, y: 0.78 },
          },
          ripple: true,
        }}
        keys={{ wide: "bottom", compact: "bottom" }}
        className="ss-hero"
      >
        {(s, rect, layout) => {
          const hexColor = `#${hslToHex(s.hue)}`;
          const ctaRect = rect("cta-btn");
          const propsRect = rect("props-panel");
          const fillRect = rect("fill-row");

          const pickerPos =
            layout === "compact"
              ? {
                  left: Math.max(12, propsRect.x - 16),
                  top: Math.max(18, fillRect.y + fillRect.height + 8),
                }
              : {
                  left: propsRect.x - 224,
                  top: Math.max(56, Math.min(fillRect.y - 18, 640 - 236)),
                };

          return (
            <>
              <Window
                className="ss-hero-window"
                data-layout={layout}
                lead={
                  <div className="ss-hero-lead">
                    <span className="ss-hero-docbadge">
                      <img
                        src={heroBrandLogo}
                        alt=""
                        width={15}
                        height={15}
                        aria-hidden="true"
                        style={{ borderRadius: 4, objectFit: "cover" }}
                      />
                      <span>Anchor Studio</span>
                    </span>
                    {layout === "wide" && (
                      <>
                        <span className="ss-hero-tabpill" data-active>Canvas</span>
                        <span className="ss-hero-tabpill">Tokens</span>
                        <span className="ss-hero-tabpill">Codegen</span>
                      </>
                    )}
                  </div>
                }
                toolbar={
                  <div className="ss-hero-share-row">
                    <Facepile
                      names={SHOWCASE_AVATARS.map((p) => p.name)}
                      size={22}
                      tones={["accent", "success", "warning"]}
                    />
                    <span className="ss-hero-share-btn" style={{ background: hexColor }}>
                      Share
                    </span>
                  </div>
                }
              >
                <div className="ss-hero-body">
                  {/* Left Layers Tree (wide only) */}
                  {layout === "wide" && (
                    <aside className="ss-hero-layers" data-crop>
                      <div className="ss-hero-filehead">
                        <Text className="ss-hero-filename">Anchor Editorial</Text>
                        <span style={{ fontSize: 10.5, color: "var(--ss-text)", opacity: 0.72 }}>
                          4 tokens · 2 screens
                        </span>
                      </div>
                      <div className="ss-hero-layers-list">
                        {LAYERS.map((l, idx) => (
                          <div
                            key={idx}
                            className="ss-hero-layer"
                            data-parent={(l.parent && s.selected) || undefined}
                            data-selected={(l.target && s.selected) || undefined}
                            style={{ paddingLeft: 8 + l.depth * 14 }}
                          >
                            <LayerGlyph kind={l.icon} />
                            <span className="truncate">{l.label}</span>
                          </div>
                        ))}
                        {s.mobileReady && (
                          <div className="ss-hero-layer" style={{ paddingLeft: 8 }}>
                            <LayerGlyph kind="frame" />
                            <span>Mobile / 390px</span>
                          </div>
                        )}
                      </div>
                    </aside>
                  )}

                  {/* Left Tool Rail */}
                  {layout === "wide" && (
                    <div className="ss-hero-rail">
                      <span className="ss-hero-tool" data-active>
                        <MousePointer2 size={14} strokeWidth={1.6} />
                      </span>
                      <span className="ss-hero-tool">
                        <Frame size={14} strokeWidth={1.6} />
                      </span>
                      <span className="ss-hero-tool">
                        <Square size={14} strokeWidth={1.6} />
                      </span>
                      <span className="ss-hero-tool">
                        <PenTool size={14} strokeWidth={1.6} />
                      </span>
                      <span className="ss-hero-tool">
                        <Type size={14} strokeWidth={1.6} />
                      </span>
                      <span className="ss-hero-tool">
                        <MessageCircle size={14} strokeWidth={1.6} />
                      </span>
                    </div>
                  )}

                  {/* Infinite Canvas */}
                  <div className="ss-hero-canvas" data-target="canvas" data-crop>
                    <div className="ss-hero-blank" data-target="blank" />
                    <div className="ss-hero-artboards">
                      {/* Desktop Artboard */}
                      <div className="ss-hero-desktop-wrap">
                        <div className="ss-hero-art-label">
                          <span>Desktop / Featured</span>
                          <span>1440 × 900</span>
                        </div>
                        <div className="ss-hero-art-card">
                          <div className="ss-hero-music-top">
                            <img
                              src={VINYL_SUNDAYS_COVER}
                              alt="Anchor Studio featured session artwork"
                              className="ss-hero-cover"
                            />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="ss-hero-music-title">Analog Horizons</div>
                              <div className="ss-hero-music-sub">
                                Anchor Audio · 10 curated masters
                              </div>
                              <span
                                className="ss-hero-cta"
                                data-target="cta-btn"
                                data-cursor="pointer"
                                data-dragging={s.draggingHue || undefined}
                                style={{ background: hexColor }}
                              >
                                <Play size={11} fill="currentColor" strokeWidth={0} />
                                <span>Play session</span>
                              </span>
                            </div>
                          </div>

                          <div className="ss-hero-track-list" data-crop>
                            {SHOWCASE_TRACKS.slice(0, layout === "compact" ? 3 : 4).map(
                              (trk, i) => (
                                <div
                                  key={trk.num}
                                  className="ss-hero-track-row"
                                  data-active={i === 0 || undefined}
                                >
                                  <img
                                    src={trk.cover}
                                    alt={trk.album}
                                    className="ss-hero-track-thumb"
                                  />
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div
                                      style={{
                                        color: "#F3F4F6",
                                        fontWeight: 500,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {trk.title}
                                    </div>
                                    <div style={{ fontSize: 10.5, color: "#8E96A8" }}>
                                      {trk.artist}
                                    </div>
                                  </div>
                                  {layout === "wide" && (
                                    <span
                                      style={{
                                        fontFamily: "var(--ss-mono)",
                                        fontSize: 11,
                                        color: "#8E96A8",
                                      }}
                                    >
                                      {trk.duration}
                                    </span>
                                  )}
                                </div>
                              ),
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mobile Breakpoint Sibling Frame (generated on agent completion) */}
                      {layout === "wide" && (
                        <div
                          className="ss-hero-mobile-wrap"
                          data-show={s.mobileReady || undefined}
                        >
                          <div className="ss-hero-art-label">
                            <span>Mobile</span>
                            <span>390 × 844</span>
                          </div>
                          <div className="ss-hero-mobile-card">
                            <img
                              src={VINYL_SUNDAYS_COVER}
                              alt="Mobile breakpoint preview"
                              className="ss-hero-mobile-cover"
                            />
                            <div
                              style={{
                                marginTop: 8,
                                fontSize: 12,
                                fontWeight: 600,
                                color: "#fff",
                              }}
                            >
                              Analog Horizons
                            </div>
                            <div style={{ fontSize: 10.5, color: "#9BA3B4", marginTop: 2 }}>
                              10 tracks · Anchor Audio
                            </div>
                            <div
                              className="ss-hero-mobile-btn"
                              style={{ background: hexColor }}
                            >
                              Play session
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Inspector */}
                  <aside className="ss-hero-props" data-target="props-panel" data-crop>
                    <div className="ss-hero-props-head">
                      <span>{s.selected ? "Play CTA" : "Canvas"}</span>
                      <span style={{ color: "var(--ss-text)", fontWeight: 500 }}>
                        {s.mobileReady ? "100%" : "75%"}
                      </span>
                    </div>

                    {layout === "wide" && (
                      <div className="ss-hero-props-sec">
                        <div className="ss-hero-sec-title">
                          <span>Layout</span>
                          <Layers size={13} strokeWidth={1.6} className="ss-hero-icon" />
                        </div>
                        <div className="ss-hero-grid2">
                          <div className="ss-hero-field">
                            <span style={{ color: "var(--ss-text)" }}>W</span>
                            <Count value={s.mobileReady ? 390 : 1440} />
                          </div>
                          <div className="ss-hero-field">
                            <span style={{ color: "var(--ss-text)" }}>H</span>
                            <Count value={s.mobileReady ? 844 : 900} />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="ss-hero-props-sec">
                      <div className="ss-hero-sec-title">
                        <span>Fill token</span>
                        <Plus size={13} strokeWidth={1.6} className="ss-hero-icon" />
                      </div>
                      <div className="ss-hero-field" data-target="fill-row" data-open={s.picker || undefined}>
                        <span
                          className="ss-hero-swatch"
                          data-target="fill-swatch"
                          data-cursor="pointer"
                          data-dragging={s.draggingHue || undefined}
                          style={{ background: hexColor }}
                        />
                        <span style={{ fontFamily: "var(--ss-mono)" }}>{hexColor}</span>
                        <Eye
                          size={12}
                          strokeWidth={1.6}
                          className="ss-hero-icon"
                          style={{ marginLeft: "auto" }}
                        />
                      </div>
                    </div>

                    <div className="ss-hero-props-sec">
                      <div className="ss-hero-sec-title">
                        <span>Radius</span>
                        <Minus size={13} strokeWidth={1.6} className="ss-hero-icon" />
                      </div>
                      <div className="ss-hero-field">
                        <span>999px · Pill</span>
                      </div>
                    </div>
                  </aside>
                </div>
              </Window>

              {/* Floating Agent Satellite straddling bottom-left chrome margin */}
              <Window
                chrome="terminal"
                title="anchor agent — mcp"
                className="ss-hero-agent"
                data-layout={layout}
              >
                <div
                  className="ss-hero-agent-prompt"
                  data-target="agent-input"
                  data-cursor="ibeam"
                >
                  <span style={{ color: "#4C8EEF" }}>&gt;</span>
                  <span style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden" }}>
                    {s.prompt || "prompt agent..."}
                  </span>
                </div>
                <div className="ss-hero-agent-log">
                  <span className="ss-hero-cell">
                    {s.agentStatus === "running" ? (
                      <Spinner size={11} />
                    ) : s.agentStatus === "done" ? (
                      <Check size={11} color="#4ade80" strokeWidth={2} />
                    ) : (
                      <span style={{ color: "#6b7280" }}>•</span>
                    )}
                  </span>
                  <span className="truncate">
                    {s.agentStatus === "done"
                      ? `Mobile (390×844) synced · ${hexColor}`
                      : s.agentStatus === "running"
                        ? "create_artboard · applying tokens…"
                        : `token Brand/Primary -> ${hexColor}`}
                  </span>
                </div>
              </Window>

              {/* Live Canvas Hover & Selection Box */}
              <div
                className="ss-hero-hover"
                data-show={(s.hoverCta && !s.selected) || undefined}
                style={box(ctaRect)}
              />
              <div
                className="ss-hero-select"
                data-show={s.selected || undefined}
                style={box(ctaRect)}
              >
                <i data-c="tl" />
                <i data-c="tr" />
                <i data-c="bl" />
                <i data-c="br" />
              </div>

              {/* Collaborator Peer Cursor (Maya) */}
              <Follow
                className="ss-hero-maya"
                to={{
                  ...(s.maya ?? mayaAt(rect("canvas"), MAYA.rest)),
                  width: 0,
                  height: 0,
                }}
                stiffness={0.015}
              >
                <svg width="16" height="17" viewBox="0 0 16 17" className="ss-hero-maya-arrow" aria-hidden>
                  <path d="M1.5 1.5 14 7.2l-5.6 1.6-2.3 5.6Z" />
                </svg>
                <span className="ss-hero-maya-name">Maya</span>
              </Follow>

              {/* Interactive Fill Picker Popover */}
              <Popover
                show={s.picker}
                origin="top right"
                className="ss-hero-picker"
                style={pickerPos}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 8,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "var(--ss-text-strong)",
                  }}
                >
                  <span>Fill · Brand / Primary</span>
                  <X size={13} strokeWidth={1.6} className="ss-hero-icon" />
                </div>
                <div
                  className="ss-hero-sv"
                  style={{ "--hue": `hsl(${s.hue} 100% 50%)` }}
                >
                  <span
                    className="ss-hero-sv-knob"
                    style={{
                      left: `${SAT * 100}%`,
                      top: `${(1 - VAL) * 100}%`,
                      background: hexColor,
                    }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
                  <Pipette size={13} strokeWidth={1.6} className="ss-hero-icon" />
                  <div className="ss-hero-hue" data-target="hue-track" style={{ flex: 1, marginTop: 0 }}>
                    <span
                      className="ss-hero-hue-thumb"
                      data-target="hue-thumb"
                      data-cursor="hand"
                      style={{
                        left: `calc(7px + (100% - 14px) * ${s.hue / 360})`,
                      }}
                    />
                  </div>
                </div>
              </Popover>
            </>
          );
        }}
      </Stage>
    </div>
  );
}
