"use client";

import React from "react";
import { Check, Code2, Play, RefreshCw } from "lucide-react";
import {
  Button,
  Code,
  Count,
  Follow,
  Roll,
  Segmented,
  Stage,
  Text,
  Window,
} from "@/components/stageshow/kit";
import { useThemeMode } from "@/lib/theme-mode";
import {
  SHOWCASE_TRACKS,
  VINYL_SUNDAYS_COVER,
} from "@/components/marketing/showcase-data";
import "@/components/marketing/stageshow-demos.css";

/* ============================================================================
   1. DESIGN TO CODE AND BACK (.ss-loop)
   ============================================================================ */
const GAP_VALUES = [12, 16, 24];

const loopInitial = {
  gapIdx: 1, // 16px
  radiusIdx: 0, // 8px
};

const LOOP_POSTER = {
  gapIdx: 2, // 24px
  radiusIdx: 1, // 14px
};

async function loopScript(a) {
  await a.wait(700);

  // Beat 1: Change Flex Gap from 16px to 24px
  a.mark("gap");
  await a.move({ at: "gap-2", x: 0.72, y: 0.55 });
  await a.wait(220);
  await a.click();
  await a.set({ gapIdx: 2 });
  await a.wait(900);

  // Beat 2: Switch Card Radius from 8px to 14px
  a.mark("radius");
  await a.move({ at: "rad-1", x: 0.72, y: 0.55 });
  await a.wait(220);
  await a.click();
  await a.set({ radiusIdx: 1 });
  await a.move({ at: "loop-blank", x: 0.55, y: 0.78 });

  // Beat 3: Hold settled Design <-> Code diff payoff
  a.mark("payoff");
  await a.wait(2200);

  // Beat 4: Clean Cmd+Z reset
  a.mark("undo");
  await a.key("cmd+z");
  await a.set({ ...loopInitial });
  await a.wait(1100);
}

export function ContinuousLoopStage() {
  const { resolvedTheme, mounted } = useThemeMode();
  const theme = mounted ? resolvedTheme : "dark";
  const brandLogo = theme === "dark" ? "/brand-logo-dark.png" : "/brand-logo-light.png";

  return (
    <div className="w-full">
      <Stage
        width={1209}
        height={490}
        fill
        compact={{ below: 640, width: 358, height: 420 }}
        initial={loopInitial}
        poster={LOOP_POSTER}
        script={loopScript}
        theme={theme}
        greys="warm"
        accent="#4C8EEF"
        cursor={{
          at: {
            wide: { at: "loop-blank", x: 0.55, y: 0.78 },
            compact: { at: "loop-blank", x: 0.65, y: 0.8 },
          },
          ripple: true,
        }}
        keys={{ wide: "bottom", compact: "bottom" }}
        className="ss-loop"
      >
        {(s, _rect, layout) => {
          const gapPx = GAP_VALUES[s.gapIdx] ?? 16;
          const radiusPx = s.radiusIdx === 1 ? 14 : 8;
          const changed = s.gapIdx !== 1 || s.radiusIdx !== 0;

          const codeLines = [
            "export function AnchorFeaturedCard() {",
            "  return (",
            s.gapIdx === 2
              ? { text: `    <div className="flex gap-6 rounded-[${radiusPx}px]">`, kind: "add" }
              : `    <div className="flex gap-4 rounded-[${radiusPx}px]">`,
            '      <Artwork src="/featured-session.jpg" />',
            `      {/* spacing: ${gapPx}px · radius: ${radiusPx}px */}`,
            "      <SessionMeta count={10} />",
            "    </div>",
            "  );",
            "}",
          ];

          return (
            <>
              <Window
                title={
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <img
                      src={brandLogo}
                      alt=""
                      width={13}
                      height={13}
                      style={{ borderRadius: 3, objectFit: "cover" }}
                    />
                    <span>Anchor Studio — SessionHeader</span>
                  </span>
                }
                className="ss-loop-window"
                data-layout={layout}
                toolbar={
                  layout === "wide" && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 11,
                        color: "var(--ss-text)",
                      }}
                    >
                      <Code2 size={13} strokeWidth={1.6} />
                      <span>Two-way sync</span>
                    </span>
                  )
                }
              >
                <div
                  data-target="loop-blank"
                  style={{
                    height: "100%",
                    padding: layout === "compact" ? 12 : 22,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    background: "var(--ss-canvas)",
                  }}
                >
                  {/* Visual Component Preview with real photography */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: gapPx,
                      padding: layout === "compact" ? 12 : 18,
                      borderRadius: radiusPx,
                      background: "#141822",
                      color: "#F3F4F6",
                      border: "1px solid rgba(76, 142, 239, 0.45)",
                      boxShadow: "0 18px 36px -14px rgba(0,0,0,0.4)",
                      transition:
                        "gap 280ms cubic-bezier(0.22,1,0.36,1), border-radius 280ms cubic-bezier(0.22,1,0.36,1)",
                    }}
                  >
                    <img
                      src={VINYL_SUNDAYS_COVER}
                      alt="Analog Horizons"
                      style={{
                        width: layout === "compact" ? 50 : 76,
                        height: layout === "compact" ? 50 : 76,
                        borderRadius: Math.max(4, radiusPx - 4),
                        objectFit: "cover",
                        flexShrink: 0,
                        transition: "border-radius 280ms cubic-bezier(0.22,1,0.36,1)",
                      }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "#fff" }}>
                        Analog Horizons
                      </div>
                      <div style={{ fontSize: 11.5, color: "#9BA3B4", marginTop: 4 }}>
                        Flex row · gap{" "}
                        <Roll variant="roll">{`${gapPx}px`}</Roll>
                      </div>
                      {layout === "wide" && (
                        <div style={{ marginTop: 8, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10.5, color: "#7AAEFF" }}>
                          <span>Anchor Design Tokens</span>
                          <span>·</span>
                          <span>Radius {radiusPx}px</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive Token Stepper Bar */}
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      paddingTop: 12,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 11, fontWeight: 550 }}>Gap</Text>
                      <Segmented
                        items={["12px", "16px", "24px"]}
                        value={s.gapIdx}
                        targets={["gap-0", "gap-1", "gap-2"]}
                        cursor="pointer"
                      />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Text style={{ fontSize: 11, fontWeight: 550 }}>Radius</Text>
                      <Segmented
                        items={["8px", "14px"]}
                        value={s.radiusIdx}
                        targets={["rad-0", "rad-1"]}
                        cursor="pointer"
                      />
                    </div>
                  </div>
                </div>
              </Window>

              {/* Floating Live TSX Diff Satellite */}
              <Window
                title="components/AnchorFeaturedCard.tsx"
                className="ss-loop-code"
                data-layout={layout}
              >
                <div style={{ padding: "8px 0" }}>
                  <Code lines={changed ? codeLines : codeLines} start={1} />
                </div>
              </Window>
            </>
          );
        }}
      </Stage>
    </div>
  );
}

/* ============================================================================
   2. CONNECTED TO REAL CONTENT & LIVE API DATA (.ss-data)
   ============================================================================ */
const dataInitial = {
  endpoint: "draft",
  statusLabel: "Idle",
  synced: false,
  selectedRow: 0,
  boost: 0,
};

const DATA_POSTER = {
  endpoint: "analog-horizons",
  statusLabel: "200 OK",
  synced: true,
  selectedRow: 2,
  boost: 1420,
};

async function dataScript(a) {
  await a.wait(650);

  // Beat 1: Focus endpoint input & type collection slug
  a.mark("type");
  await a.move({ at: "api-field", x: 0.65, y: 0.55 });
  await a.wait(180);
  await a.click();
  await a.set({ endpoint: "" });
  await a.type("endpoint", "analog-horizons", { interval: 48 });
  await a.wait(280);

  // Beat 2: Click Sync button -> roll status & stream counts
  a.mark("sync");
  await a.move({ at: "sync-btn", x: 0.68, y: 0.55 });
  await a.wait(180);
  await a.click();
  await a.set({ statusLabel: "Syncing", synced: false });
  await a.wait(520);
  await a.set({ statusLabel: "200 OK", synced: true, selectedRow: 2, boost: 1420 });
  await a.move({ at: "data-blank", x: 0.72, y: 0.85 });

  // Beat 3: Payoff hold
  a.mark("payoff");
  await a.wait(2200);

  // Beat 4: Clean Cmd+Z reset
  a.mark("undo");
  await a.key("cmd+z");
  await a.set({ ...dataInitial });
  await a.wait(1100);
}

export function RealDataStage() {
  const { resolvedTheme, mounted } = useThemeMode();
  const theme = mounted ? resolvedTheme : "dark";
  const brandLogo = theme === "dark" ? "/brand-logo-dark.png" : "/brand-logo-light.png";

  return (
    <div className="w-full">
      <Stage
        width={1209}
        height={490}
        fill
        compact={{ below: 640, width: 358, height: 400 }}
        initial={dataInitial}
        poster={DATA_POSTER}
        script={dataScript}
        theme={theme}
        greys="warm"
        accent="#4C8EEF"
        cursor={{
          at: {
            wide: { at: "data-blank", x: 0.72, y: 0.85 },
            compact: { at: "data-blank", x: 0.65, y: 0.82 },
          },
          ripple: true,
        }}
        keys={{ wide: "bottom", compact: "bottom" }}
        className="ss-data"
      >
        {(s, rect, layout) => {
          const basePlays = [128440, 94210, 212900, 76120, 184300];
          const activeRowRect = rect(`track-${s.selectedRow}`);

          return (
            <Window
              title={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <img
                    src={brandLogo}
                    alt=""
                    width={13}
                    height={13}
                    style={{ borderRadius: 3, objectFit: "cover" }}
                  />
                  <span>Anchor Studio Catalog</span>
                </span>
              }
              className="ss-data-window"
              data-layout={layout}
              toolbar={
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontFamily: "var(--ss-mono)",
                      whiteSpace: "nowrap",
                      background: s.synced ? "var(--ss-success-soft)" : "var(--ss-ink-2)",
                      color: s.synced ? "var(--ss-success-text)" : "var(--ss-text)",
                    }}
                  >
                    <Roll>{s.statusLabel}</Roll>
                  </span>
                  <Button
                    variant="primary"
                    size="small"
                    data-target="sync-btn"
                    icon={
                      s.synced ? (
                        <Check size={12} strokeWidth={2.2} />
                      ) : (
                        <RefreshCw size={12} strokeWidth={1.8} />
                      )
                    }
                  >
                    {s.synced ? "Synced" : "Sync"}
                  </Button>
                </div>
              }
            >
              <div
                data-target="data-blank"
                style={{
                  position: "relative",
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  background: "var(--ss-surface)",
                }}
              >
                {/* Live Endpoint Address Input */}
                <div
                  style={{
                    padding: "10px 18px",
                    borderBottom: "1px solid var(--ss-line)",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div
                    data-target="api-field"
                    data-cursor="ibeam"
                    style={{
                      flex: 1,
                      height: 30,
                      borderRadius: 6,
                      padding: "0 12px",
                      background: "var(--ss-ink-1)",
                      border: "1px solid var(--ss-line)",
                      display: "flex",
                      alignItems: "center",
                      fontFamily: "var(--ss-mono)",
                      fontSize: 11.5,
                      color: "var(--ss-text-strong)",
                      overflow: "hidden",
                    }}
                  >
                    <span style={{ color: "var(--ss-text)" }}>
                      api.anchor.studio/v1/collections/
                    </span>
                    <span>{s.endpoint}</span>
                  </div>
                </div>

                {/* Highlight Follow Indicator */}
                <Follow
                  to={activeRowRect}
                  style={{
                    background: "var(--ss-accent-soft)",
                    borderRadius: 0,
                    pointerEvents: "none",
                  }}
                />

                {/* Populated Tracks Table with Real Photography + Count */}
                <div style={{ flex: 1, overflow: "hidden" }} data-crop>
                  {SHOWCASE_TRACKS.slice(0, 5).map((row, idx) => (
                    <div
                      key={row.num}
                      data-target={`track-${idx}`}
                      className="ss-data-row"
                    >
                      {layout === "wide" && (
                        <span
                          style={{
                            fontFamily: "var(--ss-mono)",
                            fontSize: 11,
                            color: "var(--ss-text)",
                          }}
                        >
                          {row.num}
                        </span>
                      )}
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <img
                          src={row.cover}
                          alt={row.album}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 6,
                            objectFit: "cover",
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 550,
                              color: "var(--ss-text-strong)",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {row.title}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--ss-text)" }}>
                            {row.artist}
                          </div>
                        </div>
                      </div>
                      {layout === "wide" && (
                        <span
                          style={{
                            color: "var(--ss-text)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {row.album}
                        </span>
                      )}
                      <span
                        style={{
                          textAlign: "right",
                          fontFamily: "var(--ss-mono)",
                          fontSize: 11.5,
                          color: "var(--ss-accent-text)",
                        }}
                      >
                        <Count value={basePlays[idx] + s.boost} />
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Window>
          );
        }}
      </Stage>
    </div>
  );
}

/* ============================================================================
   3. MULTI-SCREEN RESPONSIVE & LIVE EDGE RESIZE (.ss-mobile)
   ============================================================================ */
const mobileInitial = {
  bpIndex: 1, // 390px
  frameWidth: 390,
  selectedId: 1,
};

const MOBILE_POSTER = {
  bpIndex: 2, // 430px
  frameWidth: 430,
  selectedId: 1,
};

async function mobileScript(a) {
  await a.wait(650);

  // Beat 1: Drag right resize handle on Mobile / Session outward smoothly (390 -> 430px)
  a.mark("resize");
  const edge = a.rect("resize-edge");
  await a.move({ at: "resize-edge", x: 0.5, y: 0.5 });
  await a.wait(220);
  await a.drag(
    { x: edge.x + 28, y: edge.y + edge.height / 2 },
    (at) => {
      const dx = Math.max(0, Math.min(28, at.x - edge.x));
      const w = Math.round(390 + (dx / 28) * 40);
      a.put({ frameWidth: w, bpIndex: w >= 420 ? 2 : 1 });
    },
    { cursor: "preserve" },
  );
  await a.set({ frameWidth: 430, bpIndex: 2 });
  await a.move({ at: "mob-blank", x: 0.78, y: 0.8 });

  // Beat 2: Hold payoff
  a.mark("payoff");
  await a.wait(2200);

  // Beat 3: Clean Cmd+Z undo
  a.mark("undo");
  await a.key("cmd+z");
  await a.set({ ...mobileInitial });
  await a.wait(1100);
}

export function MultiScreenMobileStage() {
  const { resolvedTheme, mounted } = useThemeMode();
  const theme = mounted ? resolvedTheme : "dark";
  const brandLogo = theme === "dark" ? "/brand-logo-dark.png" : "/brand-logo-light.png";

  return (
    <div className="w-full">
      <Stage
        width={1209}
        height={500}
        fill
        compact={{ below: 640, width: 358, height: 420 }}
        initial={mobileInitial}
        poster={MOBILE_POSTER}
        script={mobileScript}
        theme={theme}
        greys="warm"
        accent="#4C8EEF"
        cursor={{
          at: {
            wide: { at: "mob-blank", x: 0.78, y: 0.8 },
            compact: { at: "mob-blank", x: 0.75, y: 0.82 },
          },
          ripple: true,
        }}
        keys={{ wide: "bottom", compact: "bottom" }}
        className="ss-mobile"
      >
        {(s, _rect, layout) => {
          const visualCardW =
            layout === "compact"
              ? Math.round(204 + ((s.frameWidth - 390) / 40) * 24)
              : Math.round(230 + ((s.frameWidth - 390) / 40) * 34);

          const screens = [
            { id: 0, label: "Mobile / Home", track: SHOWCASE_TRACKS[0] },
            { id: 1, label: "Mobile / Player", track: SHOWCASE_TRACKS[1] },
            { id: 2, label: "Mobile / Library", track: SHOWCASE_TRACKS[4] },
          ];
          const shownScreens = layout === "compact" ? [screens[1]] : screens;

          return (
            <Window
              title={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <img
                    src={brandLogo}
                    alt=""
                    width={13}
                    height={13}
                    style={{ borderRadius: 3, objectFit: "cover" }}
                  />
                  <span>Responsive Breakpoints</span>
                </span>
              }
              className="ss-mobile-window"
              data-layout={layout}
              toolbar={
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--ss-mono)",
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "var(--ss-accent-text)",
                      fontVariantNumeric: "tabular-nums",
                      minWidth: 74,
                      textAlign: "right",
                    }}
                  >
                    {s.frameWidth} × 844
                  </span>
                  {layout === "wide" && (
                    <Segmented
                      items={["360px", "390px", "430px"]}
                      value={s.bpIndex}
                      targets={["bp-0", "bp-1", "bp-2"]}
                      cursor="pointer"
                    />
                  )}
                </div>
              }
            >
              <div
                data-target="mob-blank"
                style={{
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 32,
                  padding: "22px 28px",
                  background: "var(--ss-canvas)",
                  backgroundImage:
                    "linear-gradient(to right, var(--ss-line-faint) 1px, transparent 1px), linear-gradient(to bottom, var(--ss-line-faint) 1px, transparent 1px)",
                  backgroundSize: "24px 24px",
                }}
              >
                {shownScreens.map((scr) => {
                  const isCenter = scr.id === 1;
                  const cardW = isCenter ? visualCardW : 210;
                  return (
                    <div key={scr.id} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                      <div
                        style={{
                          width: cardW,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 7,
                          fontSize: 11,
                          fontWeight: isCenter ? 600 : 500,
                          color: isCenter ? "var(--ss-accent-text)" : "var(--ss-text)",
                        }}
                      >
                        <span>{scr.label}</span>
                        <span style={{ fontFamily: "var(--ss-mono)", fontVariantNumeric: "tabular-nums" }}>
                          {isCenter ? `${s.frameWidth}w` : "390w"}
                        </span>
                      </div>

                      <div
                        className="ss-mobile-frame"
                        data-selected={isCenter || undefined}
                        style={{
                          width: cardW,
                          height: layout === "compact" ? 274 : 332,
                        }}
                      >
                        <img
                          src={scr.track.cover}
                          alt={scr.track.album}
                          style={{
                            width: "100%",
                            height: layout === "compact" ? 132 : 184,
                            borderRadius: 10,
                            objectFit: "cover",
                          }}
                        />
                        <div style={{ marginTop: 12, fontSize: 13.5, fontWeight: 600, color: "#fff" }}>
                          {scr.track.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: "#9BA3B4", marginTop: 3 }}>
                          {scr.track.artist} · {scr.track.duration}
                        </div>

                        <div
                          style={{
                            marginTop: "auto",
                            height: 30,
                            borderRadius: 999,
                            background: "#4C8EEF",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 6,
                            fontSize: 11.5,
                            fontWeight: 600,
                          }}
                        >
                          <Play size={11} fill="currentColor" strokeWidth={0} />
                          <span>Play master</span>
                        </div>

                        {isCenter && (
                          <div
                            className="ss-mobile-resize-edge"
                            data-target="resize-edge"
                            data-cursor="resize-ew"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Window>
          );
        }}
      </Stage>
    </div>
  );
}
