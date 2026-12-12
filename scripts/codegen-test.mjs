/**
 * Standalone checks for lib/codegen.js (M3) — run with:
 *   node scripts/codegen-test.mjs
 *
 * Loaded through a data: URL when a direct import fails (same pattern as
 * the other suites: the package has no "type": "module").
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

async function load(rel) {
  try {
    return await import(rel);
  } catch {
    const src = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
    return import(`data:text/javascript,${encodeURIComponent(src)}`);
  }
}

const C = await load("../lib/codegen.js");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

// Fixture: a flex row whose gap is token-bound, with a Fixed child, a Fill
// child whose fill is a colour token, and a text child. ----------------------
const doc = {
  tokens: [
    { id: "tok-brand", type: "color", name: "Brand / Primary", value: "#3B82F6" },
    { id: "tok-gap", type: "spacing", name: "Spacing / Section gap", value: 24 },
  ],
  nodes: {
    "frame-flex": {
      id: "frame-flex",
      type: "frame",
      name: "Flex row",
      parentId: null,
      childIds: ["flex-a", "flex-b", "text-1"],
      layout: {
        mode: "flex",
        direction: "row",
        reverse: false,
        wrap: false,
        gap: { tokenId: "tok-gap" },
        padding: { h: 16, v: 16 },
        alignMain: "start",
        alignCross: "start",
      },
      position: { x: 96, y: 440 },
      size: { w: { kind: "fixed", px: 560 }, h: { kind: "fixed", px: 160 } },
      style: { fill: { kind: "solid", color: "#FFFFFF" }, radius: 8 },
    },
    "flex-a": {
      id: "flex-a",
      type: "rect",
      name: "Flex fixed",
      parentId: "frame-flex",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fixed", px: 120 }, h: { kind: "fill" } },
      style: { fill: { kind: "solid", color: "#B9CFFB" }, radius: 6 },
    },
    "flex-b": {
      id: "flex-b",
      type: "rect",
      name: "Flex fill",
      parentId: "frame-flex",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fill" }, h: { kind: "fixed", px: 96 } },
      style: { fill: { kind: "token", tokenId: "tok-brand" }, radius: 6 },
    },
    "text-1": {
      id: "text-1",
      type: "text",
      name: "Caption",
      parentId: "frame-flex",
      childIds: [],
      layout: { mode: "freeform" },
      position: { x: 0, y: 0 },
      size: { w: { kind: "fixed", px: 200 }, h: { kind: "fit" } },
      style: { fill: { kind: "solid", color: "#1F1F1F" } },
      text: {
        content: "Hello canvas",
        fontSize: 16,
        fontWeight: 600,
        lineHeight: 1.25,
        align: "left",
      },
    },
  },
};
const root = doc.nodes["frame-flex"];

// 1. CSS: token :root block ---------------------------------------------------
check("CSS emits the token :root block", () => {
  const css = C.nodeToCss(root, doc);
  assert.ok(css.includes(":root {"), "missing :root block");
  assert.ok(css.includes("--brand-primary: #3B82F6;"), "missing colour var");
  assert.ok(
    css.includes("--spacing-section-gap: 24px;"),
    "spacing token should be a px value",
  );
});

// 2. CSS: flex props + token references -----------------------------------------
check("CSS emits flex props and var() references", () => {
  const css = C.nodeToCss(root, doc);
  assert.ok(css.includes("display: flex;"));
  assert.ok(css.includes("flex-direction: row;"));
  assert.ok(
    css.includes("gap: var(--spacing-section-gap);"),
    "token-bound gap should emit var()",
  );
  assert.ok(css.includes("padding: 16px 16px;"));
  // the token-bound fill exports as a var() background
  assert.ok(css.includes("background: var(--brand-primary);"));
  // first (only) Fill child takes the remainder
  assert.ok(css.includes("flex: 1 1 0px;"));
  // fixed child exports its basis + cross-axis stretch
  assert.ok(css.includes("flex: 0 0 120px;"));
  assert.ok(css.includes("align-self: stretch;"));
  // text styles travel too
  assert.ok(css.includes("font-size: 16px;"));
  assert.ok(css.includes("color: #1F1F1F;"));
});

// 3. Tailwind: arbitrary-value classes --------------------------------------------
check("Tailwind emits arbitrary-value classes", () => {
  const tw = C.nodeToTailwind(root, doc);
  assert.ok(tw.includes("flex"), "container should be flex");
  assert.ok(tw.includes("flex-row"));
  assert.ok(
    tw.includes("gap-[var(--spacing-section-gap)]"),
    "token gap should be an arbitrary var() class",
  );
  assert.ok(
    tw.includes("bg-[#B9CFFB]"),
    "solid fill should be an arbitrary colour class",
  );
  assert.ok(tw.includes("bg-[var(--brand-primary)]"), "token fill as var()");
  assert.ok(tw.includes("flex-1"), "first Fill child should flex-1");
  assert.ok(tw.includes("basis-[120px]"), "fixed child basis");
  assert.ok(tw.includes("Hello canvas"), "text content included");
});

// 4. React: component name + style values -------------------------------------------
check("React emits a named component with style objects", () => {
  const react = C.nodeToReact(root, doc);
  assert.ok(
    react.includes("export default function FlexRow()"),
    "component should be named after the root node",
  );
  assert.ok(react.includes('display: "flex"'));
  assert.ok(react.includes('flexDirection: "row"'));
  assert.ok(react.includes('gap: "var(--spacing-section-gap)"'));
  assert.ok(react.includes('background: "var(--brand-primary)"'));
  assert.ok(react.includes("fontWeight: 600"), "numeric style values stay numeric");
  assert.ok(react.includes("Hello canvas"));
});

// 5. Standalone HTML with Tailwind CDN ----------------------------------------------
check("Standalone HTML document emits HTML5 with Tailwind CDN and Google Fonts", () => {
  const html = C.nodeToHtmlDocument(root, doc);
  assert.ok(html.includes("<!DOCTYPE html>"), "should have DOCTYPE");
  assert.ok(html.includes("<title>Flex row</title>"), "should include frame title");
  assert.ok(html.includes("https://cdn.tailwindcss.com"), "should include Tailwind CDN");
  assert.ok(html.includes("fonts.googleapis.com"), "should include Google Fonts");
  assert.ok(html.includes('class="'), "should have class attribute instead of className");
  assert.ok(html.includes("Hello canvas"), "should contain text content");
  assert.ok(html.includes(":root {"), "should embed :root design tokens in style block");
  assert.ok(html.includes("--brand-primary: #3B82F6;"), "should include color tokens");
  assert.ok(html.includes("--container-1280: 1280px;"), "should include container-1280 token");
});

// 6. Hidden fill toggle is respected across codegen ----------------------------------
check("Hidden fill toggle suppresses background across all codegen outputs", () => {
  const hiddenFillDoc = {
    ...doc,
    nodes: {
      ...doc.nodes,
      "flex-a": {
        ...doc.nodes["flex-a"],
        style: {
          ...doc.nodes["flex-a"].style,
          fill: { kind: "solid", color: "#B9CFFB", visible: false },
        },
      },
    },
  };
  const tw = C.nodeToTailwind(hiddenFillDoc.nodes["frame-flex"], hiddenFillDoc);
  assert.ok(!tw.includes("bg-[#B9CFFB]"), "hidden fill should not emit bg color class in Tailwind");

  const css = C.nodeToCss(hiddenFillDoc.nodes["frame-flex"], hiddenFillDoc);
  assert.ok(!css.includes("background: #B9CFFB"), "hidden fill should not emit background in CSS");

  const react = C.nodeToReact(hiddenFillDoc.nodes["frame-flex"], hiddenFillDoc);
  assert.ok(!react.includes('"#B9CFFB"'), "hidden fill should not emit background in React");

  const html = C.nodeToHtmlDocument(hiddenFillDoc.nodes["frame-flex"], hiddenFillDoc);
  assert.ok(!html.includes("bg-[#B9CFFB]"), "hidden fill should not emit bg color class in HTML document");
});

// 7. Image fill on rectangle is exported correctly -----------------------------------
check("Rectangle with image fill emits background-image across all codegen outputs", () => {
  const imgDoc = {
    ...doc,
    assets: {
      "asset-pic-1": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    },
    nodes: {
      ...doc.nodes,
      "flex-a": {
        ...doc.nodes["flex-a"],
        style: {
          ...doc.nodes["flex-a"].style,
          fill: {
            kind: "image",
            assetId: "asset-pic-1",
            fit: "cover",
            visible: true,
          },
        },
      },
    },
  };
  const tw = C.nodeToTailwind(imgDoc.nodes["frame-flex"], imgDoc);
  assert.ok(tw.includes("style={{ backgroundImage: \"url('data:image/png;base64,"), "Tailwind should include image fill url in style prop");
  assert.ok(tw.includes("bg-cover"), "Tailwind should include bg-cover");

  const css = C.nodeToCss(imgDoc.nodes["frame-flex"], imgDoc);
  assert.ok(css.includes("background-image: url('data:image/png;base64,"), "CSS should include background-image url");
  assert.ok(css.includes("background-size: cover;"), "CSS should include background-size cover");

  const react = C.nodeToReact(imgDoc.nodes["frame-flex"], imgDoc);
  assert.ok(react.includes("backgroundImage: \"url('data:image/png;base64,"), "React should include backgroundImage");
  assert.ok(react.includes('backgroundSize: "cover"'), "React should include backgroundSize cover");

  const html = C.nodeToHtmlDocument(imgDoc.nodes["frame-flex"], imgDoc);
  assert.ok(html.includes("background-image: url('data:image/png;base64,"), "HTML doc should include inline background-image");
  assert.ok(html.includes("background-size: cover"), "HTML doc should include inline background-size cover");
});

// 8. Vertical padding and customCss export correctly -----------------------------------
check("Vertical padding (py) and custom CSS emit correctly in codegen", () => {
  const padDoc = {
    ...doc,
    nodes: {
      ...doc.nodes,
      "frame-flex": {
        ...doc.nodes["frame-flex"],
        layout: {
          ...doc.nodes["frame-flex"].layout,
          padding: { l: 12, r: 12, t: 100, b: 100 },
        },
        style: {
          ...doc.nodes["frame-flex"].style,
          customCss: {
            "max-width": { value: "1536px", enabled: true },
            "margin-left": { value: "auto", enabled: true },
          },
        },
      },
    },
  };
  const tw = C.nodeToTailwind(padDoc.nodes["frame-flex"], padDoc);
  assert.ok(tw.includes("px-[12px]"), "Tailwind should include px-[12px]");
  assert.ok(tw.includes("py-[100px]"), "Tailwind should include py-[100px]");
  assert.ok(tw.includes("[max-width:1536px]"), "Tailwind should include custom max-width");
  assert.ok(tw.includes("[margin-left:auto]"), "Tailwind should include custom margin-left");

  const css = C.nodeToCss(padDoc.nodes["frame-flex"], padDoc);
  assert.ok(css.includes("padding: 100px 12px;"), "CSS should emit padding: 100px 12px");
  assert.ok(css.includes("max-width: 1536px;"), "CSS should emit max-width");
  assert.ok(css.includes("margin-left: auto;"), "CSS should emit margin-left");
});

// 9. React / Next.js JSX component export ----------------------------------------------
check("React / Next.js JSX export produces functional component with props", () => {
  const jsx = C.nodeToReactJsx(root, doc);
  assert.ok(jsx.includes('"use client";'), "JSX should include 'use client' by default");
  assert.ok(jsx.includes('export default function FlexRow({ className = "", ...props })'), "JSX should export component with props");
  assert.ok(jsx.includes("className={`relative"), "JSX should spread root className");
  assert.ok(jsx.includes("Hello canvas"), "JSX should include child text content");
});

// 10. React / Next.js TSX component export ---------------------------------------------
check("React / Next.js TSX export produces typed component with interface", () => {
  const tsx = C.nodeToReactTsx(root, doc);
  assert.ok(tsx.includes('"use client";'), "TSX should include 'use client'");
  assert.ok(tsx.includes("export interface FlexRowProps extends React.HTMLAttributes<HTMLDivElement>"), "TSX should define interface");
  assert.ok(tsx.includes("export default function FlexRow({ className = \"\", children, ...props }: FlexRowProps)"), "TSX should type component props");
  assert.ok(tsx.includes("Hello canvas"), "TSX should include child content");
});

// 11. Astro component export -----------------------------------------------------------
check("Astro component export produces frontmatter fence and HTML class attributes", () => {
  const astro = C.nodeToAstro(root, doc);
  assert.ok(astro.includes("---"), "Astro should have frontmatter fence");
  assert.ok(astro.includes("const { class: className = \"\", ...props } = Astro.props;"), "Astro should extract Astro.props");
  assert.ok(astro.includes("class={`relative"), "Astro should use class attribute instead of className");
  assert.ok(astro.includes("Hello canvas"), "Astro should contain text content");
});

// 12. Margin codegen export ------------------------------------------------------------
check("Margin emits correctly in CSS and Tailwind", () => {
  const marginDoc = {
    nodes: {
      "box-margin": {
        id: "box-margin",
        name: "Box Margin",
        type: "rect",
        layout: {
          margin: { t: 24, b: 32, l: 16, r: 16 },
        },
      },
    },
  };
  const tw = C.nodeToTailwind(marginDoc.nodes["box-margin"], marginDoc);
  assert.ok(tw.includes("mt-[24px]"), "Tailwind should include mt-[24px]");
  assert.ok(tw.includes("mb-[32px]"), "Tailwind should include mb-[32px]");
  assert.ok(tw.includes("mx-[16px]"), "Tailwind should include mx-[16px]");

  const css = C.nodeToCss(marginDoc.nodes["box-margin"], marginDoc);
  assert.ok(css.includes("margin: 24px 16px 32px 16px;"), "CSS should emit margin shorthand");
});

// 13. Rich text formatted spans ---------------------------------------------------------
check("Rich text formatted spans emit HTML/JSX and link custom Google Fonts", () => {
  const richDoc = {
    nodes: {
      "txt-rich": {
        id: "txt-rich",
        name: "Rich Text",
        type: "text",
        text: {
          content: "How can i Help You!",
          html: 'How can <span style="font-weight: 700; color: #3F74EE; font-family: \'Lobster Two\', sans-serif">i Help</span> You!',
          fontFamily: "Roboto",
          fontSize: 24,
        },
        childIds: [],
      },
    },
  };
  const html = C.nodeToHtmlDocument(richDoc.nodes["txt-rich"], richDoc);
  assert.ok(html.includes("family=Lobster+Two"), "HTML should detect Lobster Two from child span and link Google Fonts");
  assert.ok(html.includes('<span style="font-weight: 700; color: #3F74EE; font-family: \'Lobster Two\', sans-serif">i Help</span>'), "HTML should render child span markup");

  const jsx = C.nodeToReactJsx(richDoc.nodes["txt-rich"], richDoc);
  assert.ok(jsx.includes("dangerouslySetInnerHTML"), "JSX should render rich text via dangerouslySetInnerHTML");
  assert.ok(jsx.includes("family=Lobster+Two"), "JSX should link Lobster Two from span");
});

// 14. Multi-fill on frame (Solid color + Image fill) ----------------------------
check("Multi-fill on frame preserves solid background and image fill without duplicate classes", () => {
  const multiDoc = {
    tokens: [],
    nodes: {
      "frame-multi": {
        id: "frame-multi",
        name: "Frame 5",
        type: "frame",
        size: { w: { kind: "fixed", px: 636 }, h: { kind: "fixed", px: 800 } },
        style: {
          radius: 16,
          fills: [
            { kind: "solid", color: "#1D3A85", visible: true, blendMode: "hard-light" },
            { kind: "image", fileName: "hero-product-serum.jpg", fit: "cover", visible: true },
          ],
        },
        layout: { mode: "flex", direction: "column", gap: 40, padding: { h: 32, v: 32 } },
        childIds: [],
      },
    },
  };
  const node = multiDoc.nodes["frame-multi"];

  // 1. CSS
  const css = C.nodeToCss(node, multiDoc);
  assert.ok(css.includes("background-color: #1D3A85;"), "CSS should emit solid background-color");
  assert.ok(css.includes("url('./hero-product-serum.jpg')"), "CSS should emit image background-image");
  assert.ok(css.includes("background-size:"), "CSS should emit background-size");

  // 2. Tailwind
  const tw = C.nodeToTailwind(node, multiDoc);
  assert.ok(tw.includes("bg-[#1D3A85]"), "Tailwind should include bg-[#1D3A85]");
  assert.ok(tw.includes("bg-cover"), "Tailwind should include bg-cover");
  // Check no duplicate box-border
  const boxBorderCount = (tw.match(/box-border/g) || []).length;
  assert.equal(boxBorderCount, 1, "box-border should not be duplicated");

  // 3. Standalone HTML
  const html = C.nodeToHtmlDocument(node, multiDoc);
  assert.ok(html.includes("hero-product-serum.jpg"), "HTML should include image fill filename");
  assert.ok(html.includes("bg-[#1D3A85]"), "HTML should include solid background color");

  // 4. JSX
  const jsx = C.nodeToReactJsx(node, multiDoc);
  assert.ok(jsx.includes("hero-product-serum.jpg"), "JSX should include image fill");

  // 5. TSX
  const tsx = C.nodeToReactTsx(node, multiDoc);
  assert.ok(tsx.includes("hero-product-serum.jpg"), "TSX should include image fill");

  // 6. Astro
  const astro = C.nodeToAstro(node, multiDoc);
  assert.ok(astro.includes("hero-product-serum.jpg"), "Astro should include image fill");
});

// 15. Frame 5 fidelity check (Drop shadow, child relative positioning, clean rich text)
check("Frame 5 codegen fidelity: text drop-shadow, relative on child frames, clean flat rich text", () => {
  const userClip = {
    nodes: {
      "node-12": {
        id: "node-12",
        name: "Frame 5",
        type: "frame",
        size: { w: { px: 636, kind: "fixed" }, h: { px: 800, kind: "fixed" } },
        layout: { mode: "flex", direction: "column", gap: 40, alignCross: "center" },
        childIds: ["node-13", "node-14", "node-15"],
      },
      "node-13": {
        id: "node-13",
        name: "Frame 6",
        type: "frame",
        size: { w: { kind: "fill" }, h: { kind: "auto" } },
        layout: { mode: "flex", direction: "row" },
        childIds: ["svg-logo"],
        parentId: "node-12",
      },
      "svg-logo": {
        id: "svg-logo",
        name: "SVG",
        type: "svg",
        size: { w: { px: 100, kind: "fixed" }, h: { px: 25, kind: "fixed" } },
        position: { x: 443, y: 19, absolute: true },
        parentId: "node-13",
      },
      "node-14": {
        id: "node-14",
        name: "Text 4",
        type: "text",
        text: { content: "7k", fontSize: 173, fontWeight: 900 },
        style: {
          fill: { kind: "solid", color: "#FAFAFA" },
          shadow: [{ x: 2, y: 2, blur: 6, alpha: 0.2, color: "#000000" }],
          shadowType: "drop",
        },
        parentId: "node-12",
      },
      "node-15": {
        id: "node-15",
        name: "Text 5",
        type: "text",
        size: { w: { px: 461, kind: "fixed" }, h: { px: 29, kind: "fixed" } },
        text: {
          html: 'A <span style="font-style: italic; color: rgb(40, 43, 49);"></span><span style="color: rgb(231, 202, 250);"><span style="font-style: italic; color: rgb(227, 198, 244);">surprise</span></span> for you in the caption',
          content: "A surprise for you in the caption",
          fontSize: 36,
          fontFamily: "Handlee",
          fontWeight: 700,
        },
        style: {
          fill: { kind: "solid", color: "#FAFAFA" },
          shadow: [{ x: 2, y: 2, blur: 3, alpha: 1, color: "#000000" }],
          shadowType: "drop",
        },
        parentId: "node-12",
      },
    },
  };

  const html = C.nodeToHtmlDocument(userClip.nodes["node-12"], userClip);
  // 1. Text 14 ("7k") must have drop-shadow, NOT rectangular box shadow
  assert.ok(html.includes("drop-shadow"), "Text 4 must use drop-shadow, not box shadow");
  assert.ok(!/(?:^|\s)shadow-\[/.test(html), "Text 4 must NOT use box-shadow");

  // 2. Frame 6 (node-13) must be relative so absolute SVG is positioned inside it
  assert.ok(html.includes("relative"), "Frame 6 must have relative positioning");

  // 3. Rich text must be cleaned: no empty spans, no nested spans
  assert.ok(!html.includes('<span style="font-style: italic; color: rgb(40, 43, 49);"></span>'), "Empty span must be removed");
  assert.ok(!html.includes('<span style="color: rgb(231, 202, 250);"><span'), "Nested spans must be flattened");
  assert.ok(html.includes('<span style="color: rgb(227, 198, 244); font-style: italic">surprise</span>'), "Flat span must be produced");
});

// 16. HTML input default & custom styling across CSS, Tailwind, HTML, and JSX
check("HTML input default and custom styling emit accurately across all exports", () => {
  const inputDoc = {
    tokens: [],
    nodes: {
      "form-root": {
        id: "form-root",
        name: "Form",
        type: "frame",
        size: { w: { kind: "fixed", px: 360 }, h: { kind: "fixed", px: 240 } },
        layout: { mode: "flex", direction: "column", gap: 12 },
        childIds: ["inp-email", "inp-submit", "inp-check"],
      },
      "inp-email": {
        id: "inp-email",
        name: "Email Input",
        type: "input",
        parentId: "form-root",
        size: { w: { kind: "fixed", px: 320 }, h: { kind: "fixed", px: 44 } },
        input: { kind: "email", placeholder: "you@example.com", name: "email" },
        text: { fontFamily: "Inter", fontSize: 14, fontWeight: 400, color: "#18181B", align: "left" },
        style: {
          fill: { kind: "solid", color: "#FFFFFF" },
          border: { width: 1, style: "solid", side: "all", color: "#D4D4D8" },
          radius: 8,
        },
      },
      "inp-submit": {
        id: "inp-submit",
        name: "Submit Button",
        type: "input",
        parentId: "form-root",
        size: { w: { kind: "fixed", px: 320 }, h: { kind: "fixed", px: 44 } },
        input: { kind: "submit", label: "Send" },
        text: { fontFamily: "Inter", fontSize: 15, fontWeight: 600, color: "#FFFFFF", align: "center" },
        style: {
          fill: { kind: "solid", color: "#4F46E5" },
          border: { width: 0, color: "#D4D4D8" },
          radius: 10,
        },
      },
      "inp-check": {
        id: "inp-check",
        name: "Terms Checkbox",
        type: "input",
        parentId: "form-root",
        size: { w: { kind: "fixed", px: 240 }, h: { kind: "fixed", px: 32 } },
        input: { kind: "checkbox", label: "Accept terms", checked: true },
        text: { fontFamily: "Inter", fontSize: 14, fontWeight: 400, color: "#18181B" },
        style: { fill: { kind: "none" }, border: { width: 0, color: "#D4D4D8" }, radius: 8 },
      },
    },
  };

  const css = C.nodeToCss(inputDoc.nodes["form-root"], inputDoc);
  assert.ok(css.includes("border: 1px solid #D4D4D8;"), "CSS should emit border from b.color");
  assert.ok(css.includes("padding: 0 12px;"), "CSS should emit default input horizontal padding");
  assert.ok(css.includes("font-size: 14px;"), "CSS should emit input font-size");
  assert.ok(css.includes("background: transparent;"), "CSS should emit background: transparent for none-fill inputs");
  assert.ok(css.includes("border: none;"), "CSS should emit border: none for borderless inputs");

  const twHtml = C.nodeToTailwindHtml(inputDoc.nodes["form-root"], inputDoc);
  assert.ok(twHtml.includes("border-[1px] border-solid border-[#D4D4D8]"), "Tailwind HTML should emit input border from b.color");
  assert.ok(twHtml.includes("px-[12px]"), "Tailwind HTML should emit default input padding");
  assert.ok(twHtml.includes("bg-[#4F46E5]"), "Tailwind HTML should emit submit fill");
  assert.ok(twHtml.includes("text-[#FFFFFF]"), "Tailwind HTML should emit submit text color");
  assert.ok(twHtml.includes("bg-transparent"), "Tailwind HTML should emit bg-transparent for none-fill checkbox");
  assert.ok(twHtml.includes("accent-color: #146EE6"), "Tailwind HTML should emit checkbox accent-color");
});

// 17. State effects (per-node hover/pressed + component variation nested child states)
check("State hover/pressed effects, transitions, and component variation child states emit across all exports", () => {
  const stateDoc = {
    tokens: [],
    components: [
      {
        id: "comp-cta",
        name: "CTA Button",
        variations: [
          {
            id: "v1",
            name: "V1",
            states: {
              initial: { rootNodeId: "m-root" },
              hover: {
                enabled: true,
                rootNodeId: "mh-root",
                transition: { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)", delay: 0 },
              },
            },
          },
        ],
      },
    ],
    nodes: {
      "page-root": {
        id: "page-root",
        name: "Page",
        type: "frame",
        size: { w: { kind: "fixed", px: 600 }, h: { kind: "fixed", px: 300 } },
        layout: { mode: "flex", direction: "row", gap: 16 },
        childIds: ["hover-card", "inst-cta"],
      },
      "hover-card": {
        id: "hover-card",
        name: "Card",
        type: "frame",
        parentId: "page-root",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 60 } },
        style: { fill: { kind: "solid", color: "#18181B" }, radius: 12 },
        states: {
          hover: {
            enabled: true,
            style: { fill: { kind: "solid", color: "#FF6B1A" } },
            rawStyle: { transform: "translateY(-4px) scale(1.03)" },
            transition: { duration: 180, easing: "ease-out", delay: 0 },
          },
          pressed: {
            enabled: true,
            rawStyle: { transform: "scale(0.97)" },
          },
        },
        childIds: [],
      },
      "inst-cta": {
        id: "inst-cta",
        name: "CTA Instance",
        type: "frame",
        parentId: "page-root",
        masterNodeId: "m-root",
        componentRef: { componentId: "comp-cta", variationId: "v1" },
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#111111" }, radius: 10 },
        childIds: ["inst-label"],
      },
      "inst-label": {
        id: "inst-label",
        name: "Label",
        type: "text",
        parentId: "inst-cta",
        masterNodeId: "m-label",
        text: { content: "Go", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "m-root": {
        id: "m-root",
        name: "CTA",
        type: "frame",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#111111" }, radius: 10 },
        childIds: ["m-label"],
      },
      "m-label": {
        id: "m-label",
        name: "Label",
        type: "text",
        parentId: "m-root",
        text: { content: "Go", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "mh-root": {
        id: "mh-root",
        name: "CTA Hover",
        type: "frame",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#FF6B1A" }, radius: 10 },
        rawStyle: { transform: "translateY(-2px)" },
        childIds: ["mh-label"],
      },
      "mh-label": {
        id: "mh-label",
        name: "Label Hover",
        type: "text",
        parentId: "mh-root",
        masterNodeId: "m-label",
        text: { content: "Go", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#000000" } },
      },
    },
  };

  const css = C.nodeToCss(stateDoc.nodes["page-root"], stateDoc);
  assert.ok(css.includes(":hover"), "CSS should include :hover rules");
  assert.ok(css.includes(":active"), "CSS should include :active rules");
  assert.ok(css.includes("translateY(-4px) scale(1.03)"), "CSS should include hover transform effect");
  assert.ok(css.includes("scale(0.97)"), "CSS should include pressed transform effect");
  assert.ok(css.includes("transition: all 180ms ease-out 0ms;"), "CSS should include hover transition");
  assert.ok(css.includes("translateY(-2px)"), "CSS should include component variation hover transform");
  assert.ok(/:hover\s+\.\S+/.test(css), "CSS should include descendant selector for component child hover");

  const htmlCss = C.nodeToHtmlDocument(stateDoc.nodes["page-root"], stateDoc);
  assert.ok(htmlCss.includes(":hover"), "HTML+CSS should include :hover rules");
  assert.ok(htmlCss.includes(":active"), "HTML+CSS should include :active rules");
  assert.ok(htmlCss.includes("translateY(-4px) scale(1.03)"), "HTML+CSS should include hover transform effect");
  assert.ok(/:hover\s+\.anchor-n-\d+/.test(htmlCss), "HTML+CSS should include component child :hover rule");

  const twHtml = C.nodeToTailwindHtml(stateDoc.nodes["page-root"], stateDoc);
  assert.ok(twHtml.includes(":hover"), "Tailwind HTML should include :hover rules");
  assert.ok(twHtml.includes(":active"), "Tailwind HTML should include :active rules");
  assert.ok(twHtml.includes("translateY(-4px) scale(1.03)"), "Tailwind HTML should include hover transform effect");
  assert.ok(/\.anchor-inst-cta:hover\s+\.anchor-inst-label/.test(twHtml), "Tailwind HTML should include component child :hover rule");
});

// 18. Component instance variation switching (V2) resolves V2 initial + V2 hover without V1 mixup
check("Component instance switched to V2 exports V2 initial tree, styles, and V2 hover rules cleanly", () => {
  const varDoc = {
    tokens: [],
    components: [
      {
        id: "comp-btn",
        name: "CTA Button",
        variations: [
          {
            id: "v1",
            name: "V1",
            states: {
              initial: { rootNodeId: "v1-root" },
              hover: { enabled: true, rootNodeId: "v1-hover" },
            },
          },
          {
            id: "v2",
            name: "V2",
            states: {
              initial: { rootNodeId: "v2-root" },
              hover: { enabled: true, rootNodeId: "v2-hover" },
            },
          },
        ],
      },
    ],
    nodes: {
      "page-inst": {
        id: "page-inst",
        name: "CTA Button",
        type: "frame",
        masterNodeId: "v1-root",
        componentRef: { componentId: "comp-btn", variationId: "v2" },
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#18181B" }, radius: 12 },
        childIds: ["page-inst-txt"],
      },
      "page-inst-txt": {
        id: "page-inst-txt",
        name: "Label",
        type: "text",
        parentId: "page-inst",
        masterNodeId: "v1-txt",
        text: { content: "Get started", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "v1-root": {
        id: "v1-root",
        name: "CTA",
        type: "frame",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#18181B" }, radius: 12 },
        childIds: ["v1-txt"],
      },
      "v1-txt": {
        id: "v1-txt",
        name: "Label",
        type: "text",
        parentId: "v1-root",
        text: { content: "Get started", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "v1-hover": {
        id: "v1-hover",
        name: "CTA Hover",
        type: "frame",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#FF6B1A" }, radius: 12 },
        childIds: ["v1-hover-txt"],
      },
      "v1-hover-txt": {
        id: "v1-hover-txt",
        name: "Label",
        type: "text",
        parentId: "v1-hover",
        masterNodeId: "v1-txt",
        text: { content: "Get started", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#000000" } },
      },
      "v2-root": {
        id: "v2-root",
        name: "CTA",
        type: "frame",
        masterNodeId: "v1-root",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#16A34A" }, radius: 12 },
        childIds: ["v2-txt", "v2-badge"],
      },
      "v2-txt": {
        id: "v2-txt",
        name: "Label",
        type: "text",
        parentId: "v2-root",
        masterNodeId: "v1-txt",
        text: { content: "Order Now !", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "v2-badge": {
        id: "v2-badge",
        name: "Badge",
        type: "text",
        parentId: "v2-root",
        masterNodeId: "v2-badge-master",
        text: { content: "NEW", fontFamily: "Inter", fontSize: 11, fontWeight: 700 },
        style: { fill: { kind: "solid", color: "#FEF08A" } },
      },
      "v2-hover": {
        id: "v2-hover",
        name: "CTA Hover",
        type: "frame",
        masterNodeId: "v1-root",
        size: { w: { kind: "fixed", px: 200 }, h: { kind: "fixed", px: 52 } },
        style: { fill: { kind: "solid", color: "#15803D" }, radius: 12 },
        childIds: ["v2-hover-txt", "v2-hover-badge"],
      },
      "v2-hover-txt": {
        id: "v2-hover-txt",
        name: "Label",
        type: "text",
        parentId: "v2-hover",
        masterNodeId: "v1-txt",
        text: { content: "Order Now !", fontFamily: "Inter", fontSize: 14, fontWeight: 600 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
      "v2-hover-badge": {
        id: "v2-hover-badge",
        name: "Badge",
        type: "text",
        parentId: "v2-hover",
        masterNodeId: "v2-badge-master",
        text: { content: "NEW", fontFamily: "Inter", fontSize: 11, fontWeight: 700 },
        style: { fill: { kind: "solid", color: "#FFFFFF" } },
      },
    },
  };

  const htmlCss = C.nodeToHtmlDocument(varDoc.nodes["page-inst"], varDoc);
  assert.ok(htmlCss.includes("#16A34A"), "HTML+CSS should emit V2 initial green fill");
  assert.ok(htmlCss.includes("#15803D"), "HTML+CSS should emit V2 hover fill");
  assert.ok(htmlCss.includes("Order Now !"), "HTML+CSS should emit V2 text content");
  assert.ok(htmlCss.includes("NEW"), "HTML+CSS should emit V2 extra child node");
  assert.ok(!htmlCss.includes("#18181B"), "HTML+CSS must NOT mix in V1 initial fill");
  assert.ok(!htmlCss.includes("#FF6B1A"), "HTML+CSS must NOT mix in V1 hover fill");
  assert.ok(!htmlCss.includes("Get started"), "HTML+CSS must NOT mix in V1 text");

  const twHtml = C.nodeToTailwindHtml(varDoc.nodes["page-inst"], varDoc);
  assert.ok(twHtml.includes("bg-[#16A34A]"), "Tailwind HTML should emit V2 initial green fill");
  assert.ok(twHtml.includes("Order Now !"), "Tailwind HTML should emit V2 text");
  assert.ok(!twHtml.includes("Get started"), "Tailwind HTML must NOT mix in V1 text");
});

// 19. SVG icons (stroke-based svgMarkup) and standalone path nodes render visibly across exports
check("Stroke-based SVG icons and standalone path nodes render accurately across exports", () => {
  const iconDoc = {
    tokens: [],
    nodes: {
      "icon-box": {
        id: "icon-box",
        name: "Icons",
        type: "frame",
        size: { w: { kind: "fixed", px: 120 }, h: { kind: "fixed", px: 60 } },
        layout: { mode: "flex", direction: "row", gap: 12 },
        childIds: ["svg-stroke", "path-tri"],
      },
      "svg-stroke": {
        id: "svg-stroke",
        name: "Spark Icon",
        type: "svg",
        parentId: "icon-box",
        size: { w: { kind: "fixed", px: 24 }, h: { kind: "fixed", px: 24 } },
        viewBox: "0 0 24 24",
        style: { fill: { kind: "solid", color: "#38BDF8" } },
        svgMarkup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>',
      },
      "path-tri": {
        id: "path-tri",
        name: "Corner Accent",
        type: "path",
        parentId: "icon-box",
        size: { w: { kind: "fixed", px: 16 }, h: { kind: "fixed", px: 16 } },
        style: { fill: { kind: "solid", color: "#FF6B1A" } },
        path: {
          closed: true,
          anchors: [
            { x: 0, y: 0, in: null, out: null },
            { x: 16, y: 0, in: null, out: null },
            { x: 16, y: 16, in: null, out: null },
          ],
        },
      },
    },
  };

  const htmlCss = C.nodeToHtmlDocument(iconDoc.nodes["icon-box"], iconDoc);
  assert.ok(htmlCss.includes('stroke="currentColor"'), "HTML+CSS should preserve stroke='currentColor' on SVG");
  assert.ok(htmlCss.includes('stroke-width="2"'), "HTML+CSS should preserve stroke-width on SVG");
  assert.ok(htmlCss.includes('<path d="M 0 0 L 16 0 L 16 16 L 0 0 Z" fill="#FF6B1A"'), "HTML+CSS should render path node as SVG path");

  const jsx = C.nodeToReactJsx(iconDoc.nodes["icon-box"], iconDoc);
  assert.ok(jsx.includes('strokeWidth="2"'), "JSX should camelCase strokeWidth on SVG");
  assert.ok(jsx.includes('fill="#FF6B1A"'), "JSX should render standalone path node fill");
});

// 20. Fluid responsive sizing for wide root frames (1920px) and containers (>260px), keeping small icons fixed
check("Wide root frames and >260px containers export fluid width + max-width while small icons stay fixed", () => {
  const fluidDoc = {
    tokens: [],
    nodes: {
      "desktop-root": {
        id: "desktop-root",
        name: "Desktop Hero",
        type: "frame",
        size: { w: { kind: "fixed", px: 1920 }, h: { kind: "fixed", px: 900 } },
        layout: { mode: "flex", direction: "column", align: "center" },
        childIds: ["inner-container"],
      },
      "inner-container": {
        id: "inner-container",
        name: "Inner Container",
        type: "frame",
        parentId: "desktop-root",
        size: { w: { kind: "fixed", px: 1440 }, h: { kind: "fit" } },
        layout: { mode: "flex", direction: "row", gap: 16, align: "center" },
        childIds: ["email-input", "badge-icon"],
      },
      "email-input": {
        id: "email-input",
        name: "Email Input",
        type: "input",
        parentId: "inner-container",
        size: { w: { kind: "fixed", px: 320 }, h: { kind: "fixed", px: 44 } },
        input: { inputType: "email", placeholder: "you@example.com" },
      },
      "badge-icon": {
        id: "badge-icon",
        name: "Badge Icon",
        type: "svg",
        parentId: "inner-container",
        size: { w: { kind: "fixed", px: 24 }, h: { kind: "fixed", px: 24 } },
        viewBox: "0 0 24 24",
        svgMarkup: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>',
      },
    },
  };

  const htmlCss = C.nodeToHtmlDocument(fluidDoc.nodes["desktop-root"], fluidDoc);
  assert.ok(!htmlCss.includes("width: 1920px"), "HTML+CSS should not hardcode width: 1920px on root frame");
  assert.ok(htmlCss.includes("width: 100%;"), "HTML+CSS should use width: 100% for fluid root/containers");
  assert.ok(htmlCss.includes("max-width: 1440px;"), "HTML+CSS should cap inner 1440px container with max-width: 1440px");
  assert.ok(htmlCss.includes("max-width: 320px;"), "HTML+CSS should cap 320px input with max-width: 320px");
  assert.ok(htmlCss.includes("width: 24px;"), "HTML+CSS should keep 24px icon fixed");

  const twHtml = C.nodeToTailwindHtml(fluidDoc.nodes["desktop-root"], fluidDoc);
  assert.ok(!twHtml.includes("w-[1920px]"), "Tailwind should not hardcode w-[1920px] on root frame");
  assert.ok(twHtml.includes("w-full"), "Tailwind should emit w-full on wide root/containers");
  assert.ok(twHtml.includes("max-w-[1440px]"), "Tailwind should emit max-w-[1440px] on 1440px container");
  assert.ok(twHtml.includes("max-w-[320px]"), "Tailwind should emit max-w-[320px] on 320px input");
  assert.ok(twHtml.includes("w-[24px]"), "Tailwind should keep 24px icon fixed at w-[24px]");

  const jsx = C.nodeToReactJsx(fluidDoc.nodes["desktop-root"], fluidDoc);
  assert.ok(!jsx.includes("w-[1920px]"), "Next.js/React JSX should not hardcode w-[1920px] on root frame");
  assert.ok(jsx.includes("max-w-[1440px]"), "Next.js/React JSX should emit max-w-[1440px]");
});

// 21. Website builder features: semantic tags, animations, interactions, formConfig, mobile stacking, runtime JS
check("Website builder semantic tags, animations, interactions, formConfig, and mobile hints export cleanly", () => {
  const webDoc = {
    tokens: [],
    nodes: {
      "site-root": {
        id: "site-root",
        name: "Landing",
        type: "frame",
        tag: "section",
        size: { w: { kind: "fixed", px: 1920 }, h: { kind: "fit" } },
        layout: { mode: "flex", direction: "column", gap: 24 },
        responsive: { stackOnMobile: true },
        animation: { enabled: true, trigger: "scroll", preset: "fade-up", duration: 650, delay: 0, easing: "cubic-bezier(0.22, 1, 0.36, 1)", once: true },
        childIds: ["faq-btn", "faq-ans", "contact-form"],
      },
      "faq-btn": {
        id: "faq-btn",
        name: "FAQ Trigger",
        type: "frame",
        parentId: "site-root",
        size: { w: { kind: "fixed", px: 400 }, h: { kind: "fit" } },
        interactions: [{ id: "i1", trigger: "click", action: "toggle_visibility", targetId: "faq-ans" }],
        childIds: [],
      },
      "faq-ans": {
        id: "faq-ans",
        name: "FAQ Answer",
        type: "frame",
        parentId: "site-root",
        size: { w: { kind: "fixed", px: 400 }, h: { kind: "fit" } },
        childIds: [],
      },
      "contact-form": {
        id: "contact-form",
        name: "Contact Form",
        type: "frame",
        tag: "form",
        parentId: "site-root",
        size: { w: { kind: "fixed", px: 400 }, h: { kind: "fit" } },
        formConfig: { successMessage: "Sent successfully!" },
        childIds: [],
      },
    },
  };

  const html = C.nodeToHtmlDocument(webDoc.nodes["site-root"], webDoc);
  assert.ok(html.includes("<section"), "HTML+CSS should emit semantic <section> tag");
  assert.ok(html.includes("<form"), "HTML+CSS should emit semantic <form> tag");
  assert.ok(html.includes('data-anchor-anim="fade-up"'), "HTML+CSS should emit scroll animation attribute");
  assert.ok(html.includes("data-anchor-interactions="), "HTML+CSS should emit click interaction attribute");
  assert.ok(html.includes('data-anchor-stack-mobile="true"'), "HTML+CSS should emit mobile stacking attribute");
  assert.ok(html.includes('data-anchor-success="Sent successfully!"'), "HTML+CSS should emit form success message");
  assert.ok(html.includes("IntersectionObserver"), "HTML+CSS should embed lightweight runtime JS");

  const tw = C.nodeToTailwindHtml(webDoc.nodes["site-root"], webDoc);
  assert.ok(tw.includes("<section"), "Tailwind HTML should emit semantic <section> tag");
  assert.ok(tw.includes("IntersectionObserver"), "Tailwind HTML should embed lightweight runtime JS");
});

// 22. Single-frame breakpoint overrides emit clean @media queries
check("Breakpoint overrides (laptop/phone) emit clean @media CSS rules", () => {
  const bpDoc = {
    tokens: [],
    nodes: {
      "bp-root": {
        id: "bp-root",
        name: "Responsive Hero",
        type: "frame",
        size: { w: { kind: "fixed", px: 1920 }, h: { kind: "fit" } },
        layout: { mode: "flex", direction: "row", gap: 32, padding: { t: 48, r: 48, b: 48, l: 48 } },
        bpOverrides: {
          laptop: { layout: { gap: 20 } },
          phone: { layout: { direction: "column", gap: 12, padding: { t: 24, r: 16, b: 24, l: 16 } } },
        },
        childIds: ["bp-title"],
      },
      "bp-title": {
        id: "bp-title",
        name: "Title",
        type: "text",
        parentId: "bp-root",
        size: { w: { kind: "fit" }, h: { kind: "fit" } },
        text: { content: "Hello", fontSize: 64, fontWeight: 700, color: "#111111" },
        bpOverrides: {
          phone: { text: { fontSize: 36 } },
        },
      },
    },
  };

  const html = C.nodeToHtmlDocument(bpDoc.nodes["bp-root"], bpDoc);
  assert.ok(html.includes("@media (max-width: 1280px)"), "HTML+CSS should emit laptop @media query");
  assert.ok(html.includes("gap: 20px !important;"), "Laptop @media should include overridden gap");
  assert.ok(html.includes("@media (max-width: 768px)"), "HTML+CSS should emit phone @media query");
  assert.ok(html.includes("flex-direction: column !important;"), "Phone @media should include overridden flex-direction");
  assert.ok(html.includes("font-size: 36px !important;"), "Phone @media should include overridden font-size");
});

console.log(`\n${passed} codegen checks passed`);
