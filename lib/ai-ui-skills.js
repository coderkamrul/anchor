/**
 * Distills installed Antigravity UI/UX skills (`ui-ux-pro-max`, `design`,
 * `ui-styling`, `design-system`, `unslop`) into compact, intent-aware design
 * guidance tailored to Anchor Studio's JSON canvas schema.
 */

function parseHexLuminance(hex) {
  if (typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  let full = clean;
  if (clean.length === 3) {
    full = clean
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function extractMessageText(msg) {
  if (!msg) return "";
  if (typeof msg.text === "string") return msg.text;
  if (typeof msg.content === "string") return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .map((part) => (part && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function extractUserIntentText(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return "";
  const userTexts = messages
    .filter((m) => m && m.role === "user")
    .map(extractMessageText)
    .map((t) => t.trim())
    .filter(Boolean);
  if (userTexts.length === 0) return "";
  return userTexts.slice(-2).join(" \n ").toLowerCase();
}

function summarizeCanvasDesignProfile(canvasContext) {
  if (!canvasContext || typeof canvasContext !== "object") return null;

  const activeBg = canvasContext.activePage?.background || null;
  const lum = parseHexLuminance(activeBg);
  const polarity = lum === null ? null : lum < 0.22 ? "dark" : "light";

  const tokens = Array.isArray(canvasContext.tokens)
    ? canvasContext.tokens
        .filter((t) => t && t.name && t.value != null)
        .slice(0, 8)
        .map((t) => `${t.name}=${t.value}`)
    : [];

  const fontSet = new Set();
  const colorSet = new Set();
  const frames = Array.isArray(canvasContext.rootFrames) ? canvasContext.rootFrames : [];
  for (const frame of frames) {
    if (Array.isArray(frame?.fonts)) {
      for (const f of frame.fonts) {
        if (f && typeof f === "string") fontSet.add(f);
      }
    }
    if (Array.isArray(frame?.colors)) {
      for (const c of frame.colors) {
        if (c && typeof c === "string") colorSet.add(c);
      }
    }
  }

  return {
    activeBg,
    polarity,
    tokens,
    fonts: Array.from(fontSet).slice(0, 5),
    colors: Array.from(colorSet).slice(0, 8),
    pageCount: Array.isArray(canvasContext.pages) ? canvasContext.pages.length : 0,
    hasSelection: Array.isArray(canvasContext.selection) && canvasContext.selection.length > 0,
    imageCount: Array.isArray(canvasContext.pageImages) ? canvasContext.pageImages.length : 0,
  };
}

function detectDesignIntents(intentText, profile) {
  const txt = intentText || "";
  const hasScreenOrUiKeyword =
    /\b(page|pages|screen|screens|app|dashboard|landing|hero|pricing|section|card|modal|dialog|form|navbar|header|footer|sidebar|bento|checkout|onboarding|auth|login|signup|table|ui|ux|design system|component|mobile|desktop|responsive)\b/.test(
      txt,
    );
  const hasVectorKeyword = /\b(svg|icon|icons|logo|mark|badge|emblem|illustration|vector)\b/.test(txt);

  return {
    isSvgOnly: hasVectorKeyword && !hasScreenOrUiKeyword,
    wantsMultiPage:
      /\b(multi[-\s]?page|flow|journey|onboarding|checkout|signup|sign up|login|auth|wizard|screens|pages|mobile.*desktop|desktop.*mobile|responsive)\b/.test(
        txt,
      ) || (profile?.pageCount || 0) > 1,
    wantsDashboard:
      /\b(dashboard|saas|bento|analytics|metrics|kpi|chart|charts|table|sidebar|admin|crm|workspace|console|portal|monitoring|settings)\b/.test(
        txt,
      ),
    wantsLanding:
      /\b(landing|hero|pricing|marketing|homepage|website|site|waitlist|cta|testimonial|testimonials|feature|features|banner|portfolio)\b/.test(
        txt,
      ),
    wantsComponentPolish:
      /\b(component|components|button|card|modal|dialog|form|input|table|nav|token|tokens|system|unslop|polish|clean|redesign|upgrade|theme|dark|light|style|restyle)\b/.test(
        txt,
      ) || Boolean(profile?.hasSelection),
  };
}

/**
 * Build concise, intent-aware UI/UX craft and anti-slop guidance for Anchor Studio's system prompt.
 *
 * @param {Array} messages Conversation messages (expects user/assistant objects with `text` or `content`)
 * @param {object|null} canvasContext Active Anchor Studio canvas summary from `buildCanvasContext`
 * @returns {string} Formatted prompt section ready to embed in `buildSystemPrompt`
 */
export function buildUiUxSkillGuidance(messages = [], canvasContext = null) {
  const intentText = extractUserIntentText(messages);
  const profile = summarizeCanvasDesignProfile(canvasContext);
  const intents = detectDesignIntents(intentText, profile);

  const lines = [
    "### UI/UX Design System & Anti-Slop Craft (Anchor Studio Product Designer Standards):",
    "- **3-Tier Token & Surface Architecture**: Model color & spacing deliberately across primitive -> semantic (`bg/canvas`, `bg/surface`, `bg/elevated`, `border/hairline`, `text/primary`, `text/secondary`, `text/muted`, `accent/primary`) -> component roles using `tokens` (`add_token`/`set_tokens`) when establishing or updating a system. Separate surfaces with subtle tonal steps + quiet `1px` hairline `border` (6-10% contrast) instead of heavy shadows; enforce >=4.5:1 text contrast in both dark and light modes.",
    "- **Layout Rhythm, Typography & Nested Radii**: Snap all `layout.padding`, `layout.gap`, and dimensions to a 4px/8px grid (`4, 8, 12, 16, 20, 24, 32, 48, 64`). Keep nested corner `radius` harmonious (`innerRadius = outerRadius - padding`, e.g. panels `16-20`, cards `12-16`, inputs/buttons `8-10`). Use restrained weights (`400`, `500`, `600`; `700` only for large hero headlines), sentence-case labels, and clear scale (`lineHeight` `1.1-1.25` headings, `1.45-1.6` body).",
    "- **Anti-Slop Discipline**: NEVER use generic purple/cyan glow blobs, multi-hue neon borders, gradient text filler, emoji icons, \"Lorem ipsum\" / `[Placeholder]` copy, fake `unsplash.com/photo-...` URLs, or empty blank boxes. Use crisp single-line vector `svg` icons (consistent `16-20px` size and `1.5` stroke), plausible domain-authentic copy & numeric data, real `image` nodes (`canvasContext.pageImages` when reusing existing assets, or `image: { imageQuery: \"...\", fit: \"cover\" }` so the app fetches matching real public photos automatically), and **native `type: \"input\"` nodes** (never fake inputs/select dropdowns with static frames + text).",
  ];

  if (profile) {
    const contextHints = [];
    if (profile.polarity) {
      contextHints.push(`active page is ${profile.polarity} (${profile.activeBg})`);
    } else if (profile.activeBg) {
      contextHints.push(`active page bg ${profile.activeBg}`);
    }
    if (profile.fonts.length > 0) contextHints.push(`fonts: ${profile.fonts.join(", ")}`);
    if (profile.colors.length > 0) contextHints.push(`palette: ${profile.colors.join(", ")}`);
    if (profile.tokens.length > 0) contextHints.push(`tokens: ${profile.tokens.join(", ")}`);
    if (profile.imageCount > 0) contextHints.push(`${profile.imageCount} reusable pageImages available`);

    if (contextHints.length > 0) {
      lines.push(
        `- **File Consistency**: Existing design signals detected (${contextHints.join(" | ")}). Match the existing palette, fonts, surface polarity, and tokens when editing or adding sections unless explicitly asked to retheme.`,
      );
    }
  }

  if (intents.isSvgOnly) {
    lines.push(
      "- **Vector Craft**: Output clean integer `viewBox` geometry (`0 0 24 24` for UI icons, `0 0 120 120`+ for marks/illustrations) with uniform stroke widths, balanced negative space, and flat/tonal fills without filter glows.",
    );
    lines.push(
    "- **Media & Reference Fidelity**: Use `imageQuery` ONLY for genuine photography (portraits, products, places, food). For abstract glass waves, ribbons, blobs, glows, icons, and decorative backdrops, ALWAYS generate crisp `type: \"svg\"` with `<linearGradient>`/`<radialGradient>` or `type: \"shader\"` — never stock-search abstract decorations. When matching a reference UI, keep generous card height/whitespace so headers never overlap bottom panels, and set pill buttons to `w: \"fit\"` + `whiteSpace: \"nowrap\"` so labels never wrap.",
  );
  lines.push(
    "- **GSAP Scroll Motion & Full Canvas Capabilities**: You can read, create, and `patch_node` all canvas properties: `type: \"video\"` (`video: { url (YouTube/Vimeo/.mp4/.webm), poster, fit, autoplay, loop, muted, controls, playbackRate, scrollPlay, scrollStart, scrollEnd, scrollScrub, scrollPin, overlay }`), `animation` (including `preset: \"parallax-x\"` for horizontal scroll shift, `\"parallax-y\"`, `\"scroll-scrub\"` / `\"gsap-reveal\"` with `useGsap: true, trigger: \"parallax\"|\"scroll\"|\"load\", fromX, toX, fromY, toY, fromScale, toScale, fromRotate, toRotate, fromOpacity, toOpacity, fromBlur, toBlur, scrub, pin, start, end, stagger, gsapEase`), `image.overlay` (`{ enabled, mode: \"color\"|\"gradient\"|\"pattern\", color, alpha, gradient, opacity }`), `image.mask` (`{ enabled, svgMarkup, fit, x, y, zoom }`), `flexGrow`/`flexShrink`, `position` (`mode: \"sticky\"|\"fixed\"|\"absolute\"|\"relative\", top, right, bottom, left`), `zIndex`, `interactions`, and `bpOverrides.laptop` / `bpOverrides.phone`.",
  );

  return lines.join("\n");
  }

  if (intents.wantsMultiPage) {
    lines.push(
      "- **Multi-Page & Responsive Flows**: For multi-screen journeys (onboarding, auth, checkout, desktop+mobile), chain `create_page` + `create_frame` (e.g. Desktop `1440x900` / Mobile `390x844`) sharing consistent `tokens`, navigation chrome, step indicators, and primary CTA placement.",
    );
  }

  if (intents.wantsDashboard) {
    lines.push(
      "- **SaaS Dashboard & Bento Grids**: Use real app proportions (`240-260px` sidebar + `fill` workspace), `layout.mode: \"grid\"` or nested flex bento rows with varied card spans (1 dominant hero chart + compact KPI cards with comparison deltas like `+12.4% vs last mo` + ranked list/table), and bespoke `svg` data visualizations.",
    );
  }

  if (intents.wantsLanding) {
    lines.push(
      "- **Landing, Hero & Pricing Architecture**: Compose a quiet single-row navbar (mark + 3-4 links + 1 CTA), clear above-the-fold hero (specific value headline + 1 primary + 1 secondary action + crisp product UI preview or `image` scene), bento feature proof, and transparent pricing tiers (highlight recommended tier via border/surface step, never neon glow).",
    );
  }

  if (intents.wantsComponentPolish) {
    lines.push(
      "- **Component & Redesign Precision**: Size interactive controls >=40-44px tall with aligned icon+label rows, clear form label/input/helper spacing (`6-8px` internal, `16-20px` between fields), and state variants when building design-system sheets. When upgrading an existing frame/section, use `replace_children` or deep `patch_node`/`replace_node` ops rather than only restyling outer wrappers.",
    );
  }

  lines.push(
    "- **Media & Reference Fidelity**: Use `imageQuery` ONLY for genuine photography (portraits, products, places, food). For abstract glass waves, ribbons, blobs, glows, icons, and decorative backdrops, ALWAYS generate crisp `type: \"svg\"` with `<linearGradient>`/`<radialGradient>` or `type: \"shader\"` — never stock-search abstract decorations. When matching a reference UI, keep generous card height/whitespace so headers never overlap bottom panels, and set pill buttons to `w: \"fit\"` + `whiteSpace: \"nowrap\"` so labels never wrap.",
  );
  lines.push(
    "- **GSAP Scroll Motion & Full Canvas Capabilities**: You can read, create, and `patch_node` all canvas properties: `type: \"video\"` (`video: { url (YouTube/Vimeo/.mp4/.webm), poster, fit, autoplay, loop, muted, controls, playbackRate, scrollPlay, scrollStart, scrollEnd, scrollScrub, scrollPin, overlay }`), `animation` (including `preset: \"parallax-x\"` for horizontal scroll shift, `\"parallax-y\"`, `\"scroll-scrub\"` / `\"gsap-reveal\"` with `useGsap: true, trigger: \"parallax\"|\"scroll\"|\"load\", fromX, toX, fromY, toY, fromScale, toScale, fromRotate, toRotate, fromOpacity, toOpacity, fromBlur, toBlur, scrub, pin, start, end, stagger, gsapEase`), `image.overlay` (`{ enabled, mode: \"color\"|\"gradient\"|\"pattern\", color, alpha, gradient, opacity }`), `image.mask` (`{ enabled, svgMarkup, fit, x, y, zoom }`), `flexGrow`/`flexShrink`, `position` (`mode: \"sticky\"|\"fixed\"|\"absolute\"|\"relative\", top, right, bottom, left`), `zIndex`, `interactions`, and `bpOverrides.laptop` / `bpOverrides.phone`.",
  );

  return lines.join("\n");
}
