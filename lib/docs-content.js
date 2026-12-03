export const DOC_TOPICS = [
  {
    slug: "canvas",
    category: "Canvas",
    title: "Frames, layers, and precision layout",
    summary: "Master infinite artboards, nested auto-layout stacks, and alignment guides.",
    lead: "Every document in Anchor opens onto a hardware-accelerated infinite canvas built directly on web layout primitives.",
    sections: [
      {
        heading: "1. Working with frames & artboards",
        paragraphs: [
          "Press F to draw a top-level frame or nest containers inside an existing screen. Double-click any frame title in the Layer Tree or directly on the canvas to rename it inline.",
          "Frames support CSS-accurate Flex direction, gap, padding, and clip-content masking so your layout matches browser rendering at 1:1 fidelity.",
        ],
        codeLabel: "Frame hierarchy example",
        code: `artboard: "Playlist / Desktop" (1075 x 649)
  ├── stack: Top Bar (height 48px, space-between)
  ├── grid: Playlist Split (260px left | 1fr right, gap 20px)
  └── bar: Transport Footer (height 54px, border-top 1px)`,
      },
      {
        heading: "2. Aligning & inspecting selections",
        paragraphs: [
          "Select any layer on the canvas to view exact X, Y, W, H, corner radius, and blend mode controls in the right Inspector. All spacing inputs lock cleanly onto a 4px rhythm.",
        ],
        table: [
          { col1: "Select tool", col2: "V", col3: "Click layers or drag marquee bounds" },
          { col1: "Frame tool", col2: "F", col3: "Create top-level or nested frames" },
          { col1: "Rectangle / Text", col2: "R / T", col3: "Insert primitives onto canvas" },
          { col1: "Pan viewport", col2: "Space + Drag", col3: "Scroll anywhere without clearing selection" },
        ],
      },
    ],
  },
  {
    slug: "export",
    category: "Export",
    title: "HTML, CSS, SVG, and PNG output",
    summary: "Export production code, stylesheet tokens, and crisp vector deliverables.",
    lead: "Keep your canvas and frontend codebase aligned without redrawing screens by hand.",
    sections: [
      {
        heading: "1. Exporting styles & HTML structure",
        paragraphs: [
          "Because Anchor stores layout geometry in web-standard CSS properties, any selected component exports directly to clean semantic markup and variables.",
          "Copy CSS variable blocks or raster PNG/SVG deliverables directly from the top bar when handing off finished flows.",
        ],
        codeLabel: "tokens.css",
        code: `:root {
  --surface-canvas: #080808;
  --surface-panel: #181818;
  --ink-primary: #efefe4;
  --ink-muted: #909090;
  --border-hairline: #222222;
}`,
      },
      {
        heading: "2. High-DPI raster & vector formats",
        paragraphs: [
          "Export artboards as crisp vector SVG files preserving groups and fills, or render 1x/2x PNG assets for documentation and share reviews.",
        ],
      },
    ],
  },
  {
    slug: "tokens",
    category: "Tokens",
    title: "Tokens and appearance modes",
    summary: "Use semantic palettes and theme modes cleanly across your workspace.",
    lead: "Define shared surfaces, text roles, and radii once so every artboard stays consistent.",
    sections: [
      {
        heading: "1. Light & Dark chrome polarity",
        paragraphs: [
          "Toggle Anchor's workspace appearance between Dark (#000000 / #181818) and Light (#FCFCF9 / #EFEFE4) using the header toggle or inside Workspace Settings.",
          "Your canvas artboards always retain their explicit background and layer colors regardless of chrome appearance.",
        ],
        codeLabel: "Theme storage preference",
        code: `window.localStorage.getItem("canvastool:theme")
// Accepted: "dark" | "light" | "system"
// Default when unset: "dark"`,
      },
      {
        heading: "2. Three text roles & hairline rules",
        paragraphs: [
          "Anchor keeps interfaces quiet with three contrast-checked text tiers: Primary (#EFEFE4 / #010101), Secondary (#909090), and Hairline borders (#222222 / #D7D7D6).",
        ],
      },
    ],
  },
  {
    slug: "shortcuts",
    category: "Shortcuts",
    title: "Keyboard shortcuts & workflow",
    summary: "Fast tool switching, canvas navigation, and snapshot checkpoints.",
    lead: "Navigate multi-artboard documents cleanly from the keyboard.",
    sections: [
      {
        heading: "1. Essential canvas shortcuts",
        paragraphs: [
          "Use single-letter hotkeys while hovering the viewport to switch active creation tools without moving your pointer to the toolbar.",
        ],
        table: [
          { col1: "Tools", col2: "V / F / R / T", col3: "Select, Frame, Rectangle, Text" },
          { col1: "Pan", col2: "Space + Drag", col3: "Move smoothly across the infinite board" },
          { col1: "Zoom", col2: "Cmd/Ctrl + +/-", col3: "Step viewport magnification in or out" },
          { col1: "Checkpoint", col2: "Cmd/Ctrl + S", col3: "Create a named version snapshot" },
        ],
      },
    ],
  },
  {
    slug: "billing",
    category: "Billing",
    title: "Anchor Pro & Whop checkout",
    summary: "Manage Pro upgrades, billing intervals, and workspace limits.",
    lead: "Start free and unlock unlimited files and version snapshots whenever your team needs more headroom.",
    sections: [
      {
        heading: "1. Plans & workspace quotas",
        paragraphs: [
          "Anchor Free includes up to 5 cloud files, 10 checkpoints per file, and 5 AI generations per day. Anchor Pro unlocks unlimited files, 30 checkpoints per file, and unlimited AI generations.",
          "Choose either Monthly ($15/mo) or Annual ($12/mo, billed yearly) on the Pricing page. Billing processes securely via Whop and updates your workspace immediately upon confirmation.",
        ],
        codeLabel: "Billing endpoints",
        code: `POST /api/billing/whop/checkout   // Creates Whop session for monthly/yearly Pro
POST /api/billing/whop/webhook    // Syncs active entitlement automatically`,
      },
    ],
  },
  {
    slug: "support",
    category: "Support",
    title: "FAQ & Troubleshooting",
    summary: "Common questions, authentication, and account management.",
    lead: "Quick answers for sign-in, shared review links, and browser compatibility.",
    sections: [
      {
        heading: "1. Sign-in & workspace recovery",
        paragraphs: [
          "Sign in using Google OAuth or passwordless 6-digit email verification codes sent directly to your inbox. Public review links open immediately in read-only mode without requiring sign-in.",
          "If you ever need to remove your account and wipe cloud files permanently, use the Delete Account control inside Dashboard Settings.",
        ],
      },
      {
        heading: "2. Reach our team directly",
        paragraphs: [
          "For billing help, bug reports, or custom organization setups, email hello@anchor.uiory.com.",
        ],
      },
    ],
  },
];

export function getDocBySlug(slug) {
  return DOC_TOPICS.find((item) => item.slug === slug) || null;
}
