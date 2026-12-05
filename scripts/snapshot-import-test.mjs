// scripts/snapshot-import-test.mjs — lib/snapshot-import.js: clipboard
// classification, the HTML→node converter (fix-ups, walk, style
// conversion, positioning, post-passes), and image-job resolution.
// Fixture: Md's real snapshot payload (../user/files/clipboard_data.txt).
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  classifyClipboard, looksLikeSvg, looksLikeHtml, extractPaperHtml,
  parseStyleAttribute, parseColor, parseGradient, parseBorders,
  collapseWhitespace, isBigPaste,
  parseHtmlFragment, flattenElements, parseStyleAttribute as parseStyle,
  convertHtml, convertPlainTree, resolveImportedImages,
  formatNodeForCanvasTool, mapObjectFit, parseRadius,
} from "../lib/snapshot-import.js";

let passed = 0;
const check = (name, fn) => {
  const r = fn();
  if (r && typeof r.then === "function") {
    return r.then(() => {
      passed += 1;
      console.log(`ok - ${name}`);
    });
  }
  passed += 1;
  console.log(`ok - ${name}`);
  return Promise.resolve();
};

const checks = [];
const test = (name, fn) => checks.push(() => check(name, fn));

test("classifier order: SVG text beats files and HTML", () => {
  const cls = classifyClipboard({
    text: "<svg xmlns='http://www.w3.org/2000/svg'></svg>",
    html: "<x-paper-html><div></div></x-paper-html>",
    files: [{ type: "image/png" }],
  });
  assert.equal(cls.kind, "svg");
  assert.equal(looksLikeSvg('<?xml version="1.0"?><svg></svg>'), true);
  assert.equal(looksLikeSvg("<svgx>"), false);
});

test("classifier order: image files beat x-paper-html; snapshot extraction", () => {
  const withFiles = classifyClipboard({
    html: "<x-paper-html><div></div></x-paper-html>",
    files: [{ type: "image/png" }, { type: "text/plain" }],
  });
  assert.equal(withFiles.kind, "files");
  assert.equal(withFiles.files.length, 1);
  const snap = classifyClipboard({
    html: "<!--StartFragment--><x-paper-html><div>inner</div></x-paper-html><!--EndFragment-->",
  });
  assert.equal(snap.kind, "html");
  assert.equal(snap.source, "snapshot");
  assert.equal(snap.html, "<div>inner</div>");
  assert.equal(extractPaperHtml("<div>no wrapper</div>"), null);
});

test("classifier: HTML-looking text, other HTML, plain text, none", () => {
  assert.equal(classifyClipboard({ text: "  <div>hi</div>" }).source, "text");
  assert.equal(classifyClipboard({ html: "<html><body><p>x</p></body></html>" }).source, "html");
  const plain = classifyClipboard({ text: "just words" });
  assert.equal(plain.kind, "text");
  assert.equal(classifyClipboard({}).kind, "none");
  assert.equal(classifyClipboard({ text: "   " }).kind, "none");
});

test("style tokenizer respects parens, quotes and semicolons inside values", () => {
  const s = parseStyleAttribute(
    'background-image: url("a;b.png"); color: rgb(1, 2, 3); font-family: Inter, "Inter Fallback"; width: 10px !important',
  );
  assert.equal(s["background-image"], 'url("a;b.png")');
  assert.equal(s.color, "rgb(1, 2, 3)");
  assert.equal(s["font-family"], 'Inter, "Inter Fallback"');
  assert.equal(s.width, "10px");
});

test("parseColor: rgb/rgba/hex/oklch/oklab/transparent", () => {
  assert.deepEqual(parseColor("rgb(10, 20, 30)"), { hex: "#0A141E", opacity: 100 });
  assert.deepEqual(parseColor("rgba(255, 0, 0, 0.5)"), { hex: "#FF0000", opacity: 50 });
  assert.deepEqual(parseColor("#0f0"), { hex: "#00FF00", opacity: 100 });
  assert.deepEqual(parseColor("transparent"), { hex: "#000000", opacity: 0 });
  const okl = parseColor("oklch(0.5 0.1 180)");
  assert.ok(okl && /^#[0-9A-F]{6}$/.test(okl.hex));
  const lab = parseColor("oklab(0.5 0.05 -0.05)");
  assert.ok(lab && /^#[0-9A-F]{6}$/.test(lab.hex));
  assert.equal(parseColor("not-a-color"), null);
});

test("gradient + border parsing", () => {
  const g = parseGradient("linear-gradient(90deg, rgb(255, 0, 0) 0%, #0000FF 100%)");
  assert.equal(g.kind, "linear");
  assert.equal(g.angle, 90);
  assert.deepEqual(g.stops.map((s) => s.at), [0, 100]);
  assert.equal(g.stops[0].color, "#FF0000");
  const borders = parseBorders(parseStyle("border: 2px solid rgb(1, 2, 3)"));
  assert.equal(borders.length, 4);
  assert.equal(borders[0].width, 2);
  assert.equal(borders[0].color, "#010203");
});

test("whitespace collapsing modes", () => {
  assert.equal(collapseWhitespace("a  \n\t b", ""), "a b");
  assert.equal(collapseWhitespace("a  b\n c", "pre"), "a  b\n c");
  assert.equal(collapseWhitespace("a   b\nc  d", "pre-line"), "a b\nc d");
});

test("content-box correction widens px sizes by padding + border", () => {
  const res = convertHtml(
    '<div style="box-sizing: content-box; width: 100px; height: 50px; padding: 10px; border: 5px solid #000000"></div>',
  );
  assert.equal(res.roots[0].w, 130);
  assert.equal(res.roots[0].h, 80);
});

test("form controls become frames with a text child (value, else placeholder at 50%)", () => {
  const res = convertHtml('<input value="Hello" style="width: 120px; height: 30px">');
  const frame = res.roots[0];
  assert.equal(frame.type, "frame");
  assert.equal(frame.name, "Input");
  assert.equal(frame.childIds.length, 1);
  const child = res.byId.get(frame.childIds[0]);
  assert.equal(child.type, "text");
  assert.equal(child.text.content, "Hello");
  const ph = convertHtml('<input placeholder="Search…" style="width: 120px; height: 30px">');
  const phChild = ph.byId.get(ph.roots[0].childIds[0]);
  assert.equal(phChild.text.content, "Search…");
  assert.equal(phChild.opacity, 50);
});

test("text collapse: one node per all-text subtree, whitespace collapsed", () => {
  const res = convertHtml("<p>Hello   <strong>bold</strong>\n   world</p>");
  assert.equal(res.roots.length, 1);
  assert.equal(res.roots[0].type, "text");
  assert.equal(res.roots[0].text.content, "Hello bold world");
  const pre = convertHtml("<pre>a  b\n c</pre>");
  assert.equal(pre.roots[0].text.content, "a  b\n c");
});

test("absolute elements keep their direct DOM parent hierarchy with absolute positioning", () => {
  const res = convertHtml(
    '<div style="position: relative; width: 200px; height: 200px">' +
      '<div id="direct-parent"><span style="position: absolute; left: 10px; top: 20px; width: 30px; height: 40px"></span></div>' +
      "</div>",
  );
  const directParent = res.all.find((n) => n.id !== res.roots[0].id && n.childIds?.length > 0);
  const abs = res.all.find((n) => n.absolutePosition);
  assert.ok(abs);
  assert.equal(abs.parentId, directParent.id);
  assert.equal(abs.x, 10);
  assert.equal(abs.y, 20);
  const fixed = convertHtml('<div style="width: 100px; height: 100px"><div style="position: fixed; top: 0px; left: 0px; width: 10px; height: 10px"></div></div>');
  assert.equal(fixed.all.filter((n) => n.absolutePosition).length, 1);
});

test("flex gap recovery from uniform child margins", () => {
  const kid = (margin) =>
    `<div style="width: 50px; height: 20px${margin ? `; margin-left: ${margin}` : ""}"></div>`;
  const res = convertHtml(
    `<div style="display: flex; flex-direction: row; width: 300px; height: 40px">${kid()}${kid("12px")}${kid("12px")}</div>`,
  );
  assert.equal(res.roots[0].flex.gap.value, 12);
});

test("DOM child order is preserved; z-index is kept in rawStyle without corrupting DOM order", () => {
  const kid = (z, w) => `<div style="z-index: ${z}; width: ${w}px; height: 10px"></div>`;
  const res = convertHtml(`<div style="width: 100px; height: 100px">${kid(3, 30)}${kid(1, 10)}${kid(2, 20)}</div>`);
  const widths = res.roots[0].childIds.map((id) => res.byId.get(id).w);
  assert.deepEqual(widths, [30, 10, 20]);
});

test("grid containers flatten: children placed by the template", () => {
  const kid = '<div style="width: 50px; height: 20px"></div>';
  const res = convertHtml(
    `<div style="display: grid; grid-template-columns: repeat(2, 1fr); width: 200px; height: 100px">${kid}${kid}${kid}</div>`,
  );
  const kids = res.roots[0].childIds.map((id) => res.byId.get(id));
  assert.deepEqual(kids.map((k) => [k.x, k.y]), [[0, 0], [100, 0], [0, 20]]);
  assert.equal(res.stats.grids, 1);
});

test("block flow stacks children with margins", () => {
  const res = convertHtml(
    '<div style="width: 200px"><div style="height: 30px"></div><div style="height: 40px; margin-top: 10px"></div></div>',
  );
  const kids = res.roots[0].childIds.map((id) => res.byId.get(id));
  assert.equal(kids[1].y, 40);
});

test("video placeholder, layer-name cap, locked + hidden flags, rawStyle bag", () => {
  const v = convertHtml('<video style="width: 300px; height: 200px"></video>');
  assert.equal(v.roots[0].videoPlaceholder, true);
  assert.equal(v.roots[0].w, 300);
  const named = convertHtml(`<div layer-name="${"x".repeat(250)}" data-paper-locked style="width: 10px; height: 10px"></div>`);
  assert.equal(named.roots[0].name.length, 200);
  assert.equal(named.roots[0].locked, true);
  const hidden = convertHtml('<div style="display: none; width: 5px; height: 5px"></div>');
  assert.equal(hidden.roots[0].hidden, true);
  const raw = convertHtml('<div style="width: 10px; height: 10px; min-width: 5px; transform: translateX(4px)"></div>');
  assert.equal(raw.roots[0].rawStyle["min-width"], "5px");
  assert.ok(raw.roots[0].rawStyle.transform.includes("translateX"));
});

test("big-paste thresholds", () => {
  assert.equal(isBigPaste({ htmlLength: 100000 }), true);
  assert.equal(isBigPaste({ nodeCount: 500 }), true);
  assert.equal(isBigPaste({ htmlLength: 99999, nodeCount: 499 }), false);
});

test("image jobs: failures strip the source, successes land, data: untouched", async () => {
  const res = convertHtml(
    '<div><img src="https://x.test/a.png"><img src="https://x.test/b.png"><img src="data:image/png;base64,AAAA"></div>',
  );
  assert.equal(res.imageJobs.length, 2);
  const out = await resolveImportedImages(res, async (src) =>
    src.includes("a.png") ? "data:image/png;base64,OK" : null,
  );
  assert.deepEqual(out, { applied: 1, failed: 1 });
  const imgs = res.all.filter((n) => n.type === "image");
  assert.equal(imgs.find((n) => n.src === "data:image/png;base64,OK") !== undefined, true);
  const failed = imgs.filter((n) => n.src === null);
  assert.equal(failed.length, 1);
  assert.ok(failed[0].fills.length > 0); // neutral placeholder fill
  assert.ok(imgs.some((n) => n.src === "data:image/png;base64,AAAA"));
});

test("fixture: Md's real snapshot payload converts to the plan's counts", () => {
  const path = fileURLToPath(new URL("../../user/files/clipboard_data.txt", import.meta.url));
  if (!existsSync(path)) {
    console.log("skip - fixture file clipboard_data.txt not found in ../../user/files/");
    return;
  }
  const raw = readFileSync(path, "utf8");
  // The plan's "697 elements in" counts every element in the clipboard
  // file, wrappers (<html>, <body>, <x-paper-html>) included.
  assert.equal((raw.match(/<[a-zA-Z][a-zA-Z0-9-]*/g) || []).length, 697);
  const cls = classifyClipboard({ html: raw });
  assert.equal(cls.kind, "html");
  assert.equal(cls.source, "snapshot");

  const plain = parseHtmlFragment(cls.html);
  const elements = flattenElements(plain);
  assert.equal(elements.length, 694); // inner content, wrappers excluded
  let textRuns = 0;
  let flexRaw = 0;
  const countRuns = (n) => {
    if (typeof n.text === "string") {
      if (n.text.trim()) textRuns += 1;
      return;
    }
    const st = parseStyle(n.attrs.style || "");
    if (st.display === "flex") flexRaw += 1;
    for (const c of n.children || []) countRuns(c);
  };
  for (const r of plain) countRuns(r);
  assert.equal(textRuns, 185); // the plan's "185 text runs"
  assert.equal(flexRaw, 149); // the plan's "149 flex" (display:flex only)

  const res = convertHtml(cls.html);
  assert.equal(res.roots.length, 1);
  const root = res.roots[0];
  assert.equal(root.type, "frame");
  assert.equal(root.w, 1905);
  assert.equal(root.h, 4761);
  assert.equal(res.stats.images, 12); // 11 remote + the <canvas> base64 PNG
  assert.equal(res.imageJobs.length, 11); // remote only — data: needs no fetch
  assert.equal(res.stats.svgs, 45);
  assert.equal(res.stats.videos, 4); // empty shells → flagged placeholders
  assert.equal(res.stats.grids, 6); // grids flatten (no Grid in the model)
  // Runs merge into single text nodes on collapse (this model has no
  // styled runs): 185 runs − 25 merged boundaries = 160 text nodes.
  assert.equal(res.stats.texts, 160);
  // Inline flex elements inside collapsed text subtrees are absorbed
  // into the text run (as in the reference pipeline): 154 raw
  // flex/inline-flex − 23 absorbed = 131 flex frames.
  assert.equal(res.stats.flex, 131);
  assert.ok(res.all.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)));
  for (const n of res.all) {
    for (const cid of n.childIds) {
      assert.equal(res.byId.get(cid)?.parentId, n.id);
    }
  }
});

test("new fidelity fixes: image fit, italic, flex tables, exactLayout", () => {
  assert.equal(mapObjectFit("contain"), "contain");
  assert.equal(mapObjectFit("scale-down"), "contain");
  assert.equal(mapObjectFit("cover"), "cover");
  assert.equal(mapObjectFit("none"), "fill");
  assert.equal(mapObjectFit("fill"), "fill");

  const html = `
    <div style="display:flex; justify-content:space-evenly; align-items:baseline;">
      <span style="font-style:italic;">Italic text</span>
      <img src="https://example.com/logo.png" style="object-fit:contain; width:50px; height:50px;">
    </div>
  `;
  const res = convertHtml(html);
  for (const n of res.all) formatNodeForCanvasTool(n);

  const root = res.roots[0];
  assert.equal(root.flex.alignMain, "space-evenly");
  assert.equal(root.flex.alignCross, "baseline");

  const textNode = res.all.find((n) => n.type === "text");
  assert.ok(textNode);
  assert.equal(textNode.text.italic, true);
  assert.equal(textNode.text.fontStyle, "Italic");

  const imgNode = res.all.find((n) => n.type === "image");
  assert.ok(imgNode);
  assert.equal(imgNode.image.fit, "contain");
});

test("button text centering & computed styles fidelity (native button, paper tag, align-content, line-height, computed meas)", () => {
  // 1. Tailwind segmented buttons without explicit flex/items-center/justify-center
  const btnHtml = `
    <div class="inline-flex h-9 items-center rounded-lg border p-0.5">
      <button type="button" class="h-7 rounded-[6px] px-3 text-xs font-medium bg-white">All</button>
      <button type="button" class="h-7 rounded-[6px] px-3 text-xs font-medium">Anyone</button>
      <button type="button" style="display:inline-block;height:36px;padding:0 16px;text-align:left;">Left Label</button>
      <div paper-snapshot-original-tag="button" style="display:inline-block;height:28px;padding:0px 12px;text-align:center;">Paper Btn</div>
      <div style="display:block;height:32px;align-content:center;text-align:center;">Block Centered</div>
      <a style="display:inline-block;height:28px;line-height:28px;padding:0 10px;text-align:center;">Line Height Pill</a>
    </div>
  `;
  const res = convertHtml(btnHtml);
  for (const n of res.all) formatNodeForCanvasTool(n);

  const byText = (txt) => {
    const tn = res.all.find((n) => n.type === "text" && n.text?.content === txt);
    assert.ok(tn, `missing text node "${txt}"`);
    return res.byId.get(tn.parentId);
  };

  const allBtn = byText("All");
  assert.equal(allBtn.layout.mode, "flex");
  assert.equal(allBtn.layout.alignMain, "center");
  assert.equal(allBtn.layout.alignCross, "center");
  assert.equal(allBtn.layout.padding.l, 12);
  assert.equal(allBtn.layout.padding.r, 12);

  const anyoneBtn = byText("Anyone");
  assert.equal(anyoneBtn.layout.mode, "flex");
  assert.equal(anyoneBtn.layout.alignMain, "center");
  assert.equal(anyoneBtn.layout.alignCross, "center");

  const leftBtn = byText("Left Label");
  assert.equal(leftBtn.layout.mode, "flex");
  assert.equal(leftBtn.layout.alignMain, "start");
  assert.equal(leftBtn.layout.alignCross, "center");

  const paperBtn = byText("Paper Btn");
  assert.equal(paperBtn.layout.mode, "flex");
  assert.equal(paperBtn.layout.alignMain, "center");
  assert.equal(paperBtn.layout.alignCross, "center");

  const blockCentered = byText("Block Centered");
  assert.equal(blockCentered.layout.mode, "flex");
  assert.equal(blockCentered.layout.alignMain, "center");
  assert.equal(blockCentered.layout.alignCross, "center");

  const lhPill = byText("Line Height Pill");
  assert.equal(lhPill.layout.mode, "flex");
  assert.equal(lhPill.layout.alignMain, "center");
  assert.equal(lhPill.layout.alignCross, "center");

  // 2. Browser measurement computed styles fallback (computedPadding, computedTextAlign, computedColor, computedFontSize)
  const plainRoots = parseHtmlFragment(`<button>Team</button>`);
  const btnEl = plainRoots[0];
  const measurements = new Map();
  measurements.set(btnEl, {
    x: 0,
    y: 0,
    w: 58,
    h: 28,
    computedDisplay: "inline-block",
    computedPadding: "0px 12px",
    computedTextAlign: "center",
    computedFontSize: "12px",
    computedFontWeight: "500",
    computedLineHeight: "16px",
    computedColor: "rgb(23, 23, 23)",
    computedBackgroundColor: "rgb(255, 255, 255)",
    computedBorderTopLeftRadius: "6px",
    computedBorderTopRightRadius: "6px",
    computedBorderBottomRightRadius: "6px",
    computedBorderBottomLeftRadius: "6px",
  });
  const measuredRes = convertPlainTree(plainRoots, { measurements, exactLayout: true });
  for (const n of measuredRes.all) formatNodeForCanvasTool(n);
  const mRoot = measuredRes.roots[0];
  const mText = measuredRes.all.find((n) => n.type === "text" && n.text?.content === "Team");
  assert.ok(mText);
  assert.equal(mRoot.layout.mode, "flex");
  assert.equal(mRoot.layout.alignMain, "center");
  assert.equal(mRoot.layout.alignCross, "center");
  assert.equal(mRoot.layout.padding.l, 12);
  assert.equal(mRoot.layout.padding.r, 12);
  assert.equal(mRoot.h, 28);
  assert.equal(mText.text.fontSize, 12);
  assert.equal(mText.text.fontWeight, 500);
  assert.equal(mText.x, 0);
  assert.equal(mText.y, 0);

  // 3. Nested measured Flex & Grid containers retain Flex/Grid layout instead of flattening to Freeform
  const nestedHtml = `
    <div style="display:flex; align-items:center; gap:8px; width:219px; height:36px;">
      <div style="display:flex; align-items:center; padding:2px; width:auto; height:36px;">
        <button style="height:28px; padding:0 12px; width:auto;">All</button>
        <button style="height:28px; padding:0 12px; width:auto;">Team</button>
      </div>
      <span style="padding:0 4px;">5 files</span>
    </div>
  `;
  const nestedRoots = parseHtmlFragment(nestedHtml.trim());
  const nRoot = nestedRoots.find((r) => r.tag);
  const nKids = (nRoot.children || []).filter((c) => typeof c.text !== "string");
  const nGroup = nKids[0];
  const nGroupKids = (nGroup.children || []).filter((c) => typeof c.text !== "string");
  const nBtn1 = nGroupKids[0];
  const nBtn2 = nGroupKids[1];
  const nSpan = nKids[1];
  const nestedMeas = new Map([
    [nRoot, { x: 0, y: 0, w: 219, h: 36, computedDisplay: "flex" }],
    [nGroup, { x: 0, y: 0, w: 120, h: 36, computedDisplay: "flex" }],
    [nBtn1, { x: 2, y: 4, w: 40, h: 28, computedDisplay: "block" }],
    [nBtn2, { x: 42, y: 4, w: 50, h: 28, computedDisplay: "block" }],
    [nSpan, { x: 128, y: 10, w: 41, h: 16, computedDisplay: "block" }],
  ]);
  const nestedRes = convertPlainTree(nestedRoots, { measurements: nestedMeas, exactLayout: true });
  for (const n of nestedRes.all) formatNodeForCanvasTool(n);
  const resRoot = nestedRes.roots[0];
  const resGroup = nestedRes.byId.get(resRoot.childIds[0]);
  const resSpan = nestedRes.byId.get(resRoot.childIds[1]);
  assert.equal(resRoot.layout.mode, "flex");
  assert.equal(resRoot.layout.gap, 8);
  assert.equal(resRoot.layout.alignCross, "center");
  assert.equal(resGroup.layout.mode, "flex");
  assert.equal(resGroup.position.absolute, false);
  assert.equal(resSpan.layout.mode, "flex");
  assert.equal(resSpan.position.absolute, false);

  // 4. Universal HTML elements (<style>, <hr>, checkbox/radio, <picture>/<source>, <table>/<tr>, <iframe>) & CSS props
  const styleSnippet = `
    <style>
      .card-shell { background-color: #111111; border-radius: 12px; padding: 16px; color: #ffffff; }
    </style>
    <div class="card-shell">
      <hr>
      <input type="checkbox" checked>
      <input type="radio">
      <picture><source srcset="https://example.com/x.webp"><img src="https://example.com/a.png" style="object-fit:contain;width:40px;height:40px"></picture>
      <table><tbody><tr><td>Cell A</td><td>Cell B</td></tr></tbody></table>
      <iframe src="https://example.com"></iframe>
    </div>
  `.trim();
  assert.equal(looksLikeHtml(styleSnippet), true);
  const fullRes = convertHtml(styleSnippet);
  for (const n of fullRes.all) formatNodeForCanvasTool(n);
  const card = fullRes.roots[0];
  assert.equal(card.style.fill.color, "#111111");
  assert.equal(card.style.radius, 12);
  const hrNode = fullRes.all.find((n) => n.name === "Divider");
  assert.ok(hrNode && hrNode.h === 1);
  const cbNode = fullRes.all.find((n) => n.name === "Checkbox");
  assert.ok(cbNode && cbNode.w === 16 && cbNode.h === 16 && cbNode.style.fill.color === "#0D99FF");
  const radioNode = fullRes.all.find((n) => n.name === "Radio");
  assert.ok(radioNode && radioNode.style.radius === 9999);
  const picImg = fullRes.all.find((n) => n.type === "image");
  assert.ok(picImg && picImg.image.fit === "contain");
  assert.equal(fullRes.all.some((n) => n.name === "source"), false);
  const trNode = fullRes.all.find((n) => n.layout?.mode === "flex" && n.layout.direction === "row");
  assert.ok(trNode, "table <tr> becomes flex row");
  const iframeNode = fullRes.all.find((n) => n.iframePlaceholder);
  assert.ok(iframeNode && iframeNode.name === "Embed");
});

test("Fill section regression: hidden inputs, collapsed wrappers, flex stretch default, measured margins", () => {
  // Simulates Inspector FillSection with:
  // - block section container (w: 239)
  // - flex-col body with align-items: normal (should stretch children -> Fill width)
  // - hidden <input type="file" style="display:none"> and <input type="hidden">
  // - Fill Row 1 (flex-row items-center) containing a wrapper whose opacity:0 button gets dropped
  // - ColorRow (FFFFFF 100%) immediately below
  const fillHtml = `
    <div style="width: 271px; padding: 16px; display: block;">
      <div style="display: block; border-bottom: 1px solid rgb(226, 226, 226); margin-bottom: 16px; padding-bottom: 16px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
          <span style="font-size: 13px; font-weight: 500;">Fill</span>
          <button style="width: 20px; height: 20px; display: flex; align-items: center; justify-content: center;">+</button>
        </div>
        <div style="display: flex; flex-direction: column; align-items: normal; gap: 8px;">
          <input type="file" style="display: none;">
          <input type="hidden" value="x">
          <div style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; height: 28px; padding: 2px;">
              <button style="height: 24px; padding: 0 8px;">Solid</button>
            </div>
            <div style="display: flex; align-items: center; gap: 4px;">
              <div style="display: flex; align-items: center;">
                <button style="opacity: 0; width: 20px; height: 20px;">B</button>
              </div>
              <button style="width: 20px; height: 20px;">E</button>
            </div>
          </div>
          <div style="display: flex; align-items: center; height: 30px; margin-top: 2px;">
            <span>FFFFFF</span>
            <span>100%</span>
          </div>
        </div>
      </div>
      <div style="display: block; border-bottom: 1px solid rgb(226, 226, 226); padding-bottom: 16px;">
        <div style="display: flex; align-items: center; justify-content: space-between;">
          <span style="font-size: 13px;">Outline</span>
        </div>
      </div>
    </div>
  `.trim();

  const res = convertHtml(fillHtml);
  for (const n of res.all) formatNodeForCanvasTool(n);

  // Hidden inputs must be marked hidden and never take 100px of height
  const hiddenInputs = res.all.filter((n) => n.name === "Input");
  assert.equal(hiddenInputs.length, 2);
  assert.ok(hiddenInputs.every((n) => n.hidden === true));

  // The wrapper around the dropped opacity:0 button must be hidden with 0x0 size (not 100x100)
  const solidText = res.all.find((n) => n.type === "text" && n.text?.content === "Solid");
  assert.ok(solidText);
  const colBody = res.all.find((n) => n.flex?.direction === "column");
  assert.ok(colBody, "flex-col Fill body exists");
  assert.equal(colBody.flex.alignCross, "stretch");
  assert.equal(colBody.layout.alignCross, "stretch");

  // Fill Row 1 is the second child of Fill body (first visible child): its size must be Fill x Fit, ~28px
  const row1 = colBody.childIds.map((id) => res.byId.get(id)).find((n) => !n.hidden);
  assert.ok(row1 && row1.flex?.direction === "row");
  assert.equal(row1.wMode, "Fill");
  assert.equal(row1.hMode, "Fit");

  // No non-hidden empty wrapper with 100x100 inside row1's subtree
  const checkNoPhantom100 = (node) => {
    if (!node.hidden && node.type === "frame" && node.childIds.length === 0 && !node.fills?.length && !node.borders?.length) {
      assert.notEqual(node.h, 100, `Phantom 100px empty frame detected: ${node.id}`);
    }
    for (const cid of node.childIds || []) checkNoPhantom100(res.byId.get(cid));
  };
  checkNoPhantom100(colBody);

  // FillSection (first block section) and OutlineSection (second block section) must not overlap:
  // FillSection bottom <= OutlineSection top
  const root = res.roots[0];
  const fillSec = res.byId.get(root.childIds[0]);
  const outlineSec = res.byId.get(root.childIds[1]);
  assert.ok(fillSec && outlineSec);
  assert.ok(fillSec.y + fillSec.h <= outlineSec.y + 0.5, `Fill (${fillSec.y}+${fillSec.h}) overlaps Outline (${outlineSec.y})`);
  // Block section children with margins baked into y must not retain duplicate top margin in freeform
  assert.equal(outlineSec.margin?.t ?? 0, 0);
});

test("image border-radius preservation: px, per-corner, percentage, and computed measurements", () => {
  // 1. parseRadius unit checks
  assert.deepEqual(parseRadius({ "border-radius": "50%" }, { w: 32, h: 32 }).value, 16);
  assert.deepEqual(parseRadius({ "border-radius": "50%" }, null).value, 9999);
  assert.deepEqual(parseRadius({ "border-top-left-radius": "50%", "border-top-right-radius": "50%", "border-bottom-right-radius": "50%", "border-bottom-left-radius": "50%" }, { w: 40, h: 40 }).value, 20);
  assert.deepEqual(parseRadius({ "border-radius": "12px 4px 8px 0px" }).corners, [12, 4, 8, 0]);

  // 2. <img> elements preserve radius and clipContent across inline/attr sizes
  const html = `
    <div style="display: flex; gap: 12px; background-color: #0f0f0f;">
      <img src="https://example.com/avatar.jpg" style="width: 32px; height: 32px; border-radius: 50%;" />
      <img src="https://example.com/badge.jpg" width="40" height="40" style="border-radius: 50%;" />
      <img src="https://example.com/card.jpg" style="width: 120px; height: 80px; border-radius: 12px 4px 8px 0px;" />
      <img src="https://example.com/pill.jpg" style="border-radius: 50%;" />
    </div>
  `.trim();
  const res = convertHtml(html);
  for (const n of res.all) formatNodeForCanvasTool(n);
  const imgs = res.all.filter((n) => n.type === "image");
  assert.equal(imgs.length, 4);

  assert.equal(imgs[0].style.radius, 16);
  assert.equal(imgs[0].clipContent, true);
  assert.equal(imgs[0].style.overflow, "hidden");

  assert.equal(imgs[1].style.radius, 20);
  assert.equal(imgs[1].clipContent, true);

  assert.deepEqual(imgs[2].style.radius, { tl: 12, tr: 4, br: 8, bl: 0 });
  assert.equal(imgs[2].clipContent, true);

  assert.equal(imgs[3].style.radius, 9999);
  assert.equal(imgs[3].clipContent, true);

  // 3. Computed measurement percentage radius (50%) on <img> with no inline border-radius
  const roots = parseHtmlFragment(`<img src="https://example.com/computed.jpg" />`);
  const measMap = new Map();
  measMap.set(roots[0], {
    x: 0,
    y: 0,
    w: 36,
    h: 36,
    computedBorderTopLeftRadius: "50%",
    computedBorderTopRightRadius: "50%",
    computedBorderBottomRightRadius: "50%",
    computedBorderBottomLeftRadius: "50%",
    computedObjectFit: "cover",
  });
  const measuredConv = convertPlainTree(roots, { measurements: measMap, exactLayout: true });
  for (const n of measuredConv.all) formatNodeForCanvasTool(n);
  const measuredImg = measuredConv.all[0];
  assert.equal(measuredImg.style.radius, 18);
  assert.equal(measuredImg.clipContent, true);
  assert.equal(measuredImg.style.overflow, "hidden");
});

test("text inputs avoid auto white background and inherit dark container styling", () => {
  // Unstyled <input> inside dark header stays transparent & inherits light text
  const darkSearchHtml = `
    <div style="display: flex; align-items: center; background-color: #0f0f0f; color: #f1f1f1; padding: 4px 12px;">
      <input type="text" value="free hermes agent" />
      <input type="text" value="explicit white" style="background-color: #ffffff; color: #111111;" />
    </div>
  `.trim();
  const roots = parseHtmlFragment(darkSearchHtml);
  const measMap = new Map();
  const flat = flattenElements(roots);
  measMap.set(flat[0], {
    x: 0, y: 0, w: 500, h: 40,
    computedBackgroundColor: "rgb(15, 15, 15)",
    computedColor: "rgb(241, 241, 241)",
    computedDisplay: "flex",
  });
  // First input behaves as reset in measureHtml (transparent bg, inherited light color)
  measMap.set(flat[1], {
    x: 12, y: 8, w: 399, h: 24,
    computedBackgroundColor: "rgba(0, 0, 0, 0)",
    computedColor: "rgb(241, 241, 241)",
    computedDisplay: "inline-block",
  });
  // Second input explicitly overrides bg & color
  measMap.set(flat[2], {
    x: 415, y: 8, w: 70, h: 24,
    computedBackgroundColor: "rgb(255, 255, 255)",
    computedColor: "rgb(17, 17, 17)",
    computedDisplay: "inline-block",
  });
  const conv = convertPlainTree(roots, { measurements: measMap, exactLayout: true });
  for (const n of conv.all) formatNodeForCanvasTool(n);

  const inputs = conv.all.filter((n) => n.name === "Input");
  assert.equal(inputs.length, 2);

  // First input must NOT have a white fill
  assert.equal(inputs[0].style.fills.length, 0);
  assert.equal(inputs[0].style.fill, null);
  const firstText = conv.byId.get(inputs[0].childIds[0]);
  assert.equal(firstText?.text?.content, "free hermes agent");
  assert.equal(firstText?.style?.fill?.color?.toUpperCase(), "#F1F1F1");

  // Second input explicitly requested white -> preserves #FFFFFF
  assert.equal(inputs[1].style.fills.length, 1);
  assert.equal(inputs[1].style.fill?.color?.toUpperCase(), "#FFFFFF");
  const secondText = conv.byId.get(inputs[1].childIds[0]);
  assert.equal(secondText?.text?.content, "explicit white");
  assert.equal(secondText?.style?.fill?.color?.toUpperCase(), "#111111");
});

for (const run of checks) await run();
console.log(`${passed} snapshot-import checks passed`);
