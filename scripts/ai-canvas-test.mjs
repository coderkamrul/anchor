import assert from "node:assert/strict";
import {
  applyCanvasPayloadToDoc,
  buildCanvasContext,
  buildDetailedInspectContext,
  parseAiCanvasArtifacts,
} from "../lib/ai-canvas.js";

function makeSampleDoc() {
  return {
    title: "Payway Site",
    tokens: [],
    assets: {},
    pages: [
      {
        id: "page-1",
        name: "Home",
        background: "#FFFFFF",
        rootNodeIds: ["node-1"],
      },
      {
        id: "page-2",
        name: "Pricing",
        background: "#F2F2F2",
        rootNodeIds: ["node-20"],
      },
    ],
    nodes: {
      "node-1": {
        id: "node-1",
        type: "frame",
        name: "Payway Home 1920",
        parentId: null,
        childIds: ["node-445"],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fixed", px: 1920 }, h: { kind: "fit" } },
        layout: { mode: "flex", direction: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 } },
        style: {},
      },
      "node-445": {
        id: "node-445",
        type: "frame",
        name: "Metrics & Logos Band 1920",
        parentId: "node-1",
        childIds: ["node-446", "node-447"],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fill" }, h: { kind: "fit" } },
        layout: { mode: "flex", direction: "column", gap: 24, padding: { t: 48, r: 96, b: 48, l: 96 } },
        style: { fill: { kind: "solid", color: "#F4F4F5" }, fills: [{ kind: "solid", color: "#F4F4F5" }] },
      },
      "node-446": {
        id: "node-446",
        type: "text",
        name: "Legacy Partner",
        parentId: "node-445",
        childIds: [],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fit" }, h: { kind: "fit" } },
        layout: { mode: "none" },
        style: {},
        text: { content: "MERCURY", fontSize: 14, color: "#111111" },
      },
      "node-447": {
        id: "node-447",
        type: "svg",
        name: "Legacy Icon",
        parentId: "node-445",
        childIds: ["node-448"],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fixed", px: 24 }, h: { kind: "fixed", px: 24 } },
        layout: { mode: "none" },
        style: {},
        viewBox: "0 0 24 24",
        svgOuterHtml: "<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='10'/></svg>",
      },
      "node-448": {
        id: "node-448",
        type: "path",
        name: "Path 1",
        parentId: "node-447",
        childIds: [],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fixed", px: 24 }, h: { kind: "fixed", px: 24 } },
        layout: { mode: "none" },
        style: {},
      },
      "node-20": {
        id: "node-20",
        type: "frame",
        name: "Pricing Desktop",
        parentId: null,
        childIds: ["node-21"],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fixed", px: 1440 }, h: { kind: "fixed", px: 900 } },
        layout: { mode: "flex", direction: "column", gap: 16, padding: { t: 40, r: 40, b: 40, l: 40 } },
        style: { fill: { kind: "solid", color: "#FFFFFF" }, fills: [{ kind: "solid", color: "#FFFFFF" }] },
      },
      "node-21": {
        id: "node-21",
        type: "text",
        name: "Pricing Title",
        parentId: "node-20",
        childIds: [],
        position: { x: 0, y: 0 },
        size: { w: { kind: "fit" }, h: { kind: "fit" } },
        layout: { mode: "none" },
        style: {},
        text: { content: "Simple Pricing", fontSize: 32, color: "#111111" },
      },
    },
  };
}

// 1. Parser tolerates raw newlines/tabs inside JSON svgMarkup strings
const multilineReply = [
  "Upgraded SVG card.",
  "```json-canvas",
  "{",
  '  "summary": "Updated card",',
  '  "operations": [',
  '    { "action": "patch_node", "nodeId": "Metrics & Logos Band 1920 (node-445)", "patch": { "children": [ { "type": "svg", "name": "3D Cube", "w": 48, "h": 48, "svgMarkup": "<svg viewBox=\\"0 0 48 48\\">\n  <path d=\\"M4 4L44 44\\"/>\n</svg>" } ] } }',
  "  ]",
  "}",
  "```",
].join("\n");

const parsed = parseAiCanvasArtifacts(multilineReply);
assert.ok(parsed.canvasPayload, "multiline svgMarkup inside json-canvas should parse");
assert.equal(parsed.canvasPayload.operations.length, 1);

// 2. patch_node with children + parenthetical nodeId replaces section children cleanly
{
  const doc = makeSampleDoc();
  const page = doc.pages[0];
  const res = applyCanvasPayloadToDoc(doc, page, parsed.canvasPayload, { x: 0, y: 0 }, ["node-445"]);
  assert.equal(res.appliedCount, 1);
  assert.equal(doc.nodes["node-445"].childIds.length, 1);
  const newSvgId = doc.nodes["node-445"].childIds[0];
  assert.equal(doc.nodes[newSvgId].type, "svg");
  assert.ok(doc.nodes[newSvgId].svgMarkup.includes("<path"), "SVG child created with markup");
  assert.equal(doc.nodes["node-446"], undefined, "old children removed");
}

// 3. patch_node on existing imported SVG clears stale svgOuterHtml & childIds
{
  const doc = makeSampleDoc();
  const page = doc.pages[0];
  const res = applyCanvasPayloadToDoc(
    doc,
    page,
    {
      operations: [
        {
          action: "patch_node",
          nodeId: "node-447",
          patch: { svgMarkup: '<svg viewBox="0 0 32 32"><rect width="32" height="32"/></svg>' },
        },
      ],
    },
    { x: 0, y: 0 },
  );
  assert.equal(res.appliedCount, 1);
  assert.equal(doc.nodes["node-447"].svgOuterHtml, undefined);
  assert.deepEqual(doc.nodes["node-447"].childIds, []);
  assert.equal(doc.nodes["node-448"], undefined);
  assert.equal(doc.nodes["node-447"].viewBox, "0 0 32 32");
}

// 4. create_page + chained create_frame puts frame in newly created page and switches activePageId
{
  const doc = makeSampleDoc();
  const page = doc.pages[0];
  const res = applyCanvasPayloadToDoc(
    doc,
    page,
    {
      operations: [
        { action: "create_page", name: "Checkout", background: "#0A0A0C" },
        {
          action: "create_frame",
          parentId: null,
          node: { type: "frame", name: "Checkout Desktop", w: 1440, h: 900, children: [] },
        },
      ],
    },
    { x: 720, y: 450 },
  );
  assert.equal(res.appliedCount, 2);
  assert.equal(doc.pages.length, 3);
  const checkoutPg = doc.pages.find((p) => p.name === "Checkout");
  assert.ok(checkoutPg);
  assert.equal(res.nextActivePageId, checkoutPg.id);
  assert.equal(checkoutPg.rootNodeIds.length, 1);
  assert.equal(doc.pages[0].rootNodeIds.length, 1, "original page untouched");
}

// 5. Inspect all pages across the file & cross-page node edit + delete
{
  const doc = makeSampleDoc();
  const st = { doc, activePageId: "page-1", selection: [] };
  const ctx = buildCanvasContext(st);
  assert.equal(ctx.pages.length, 2);
  assert.equal(ctx.pages[1].frames[0].name, "Pricing Desktop");

  const inspectedAll = buildDetailedInspectContext(st, [], ["all"]);
  assert.equal(inspectedAll.length, 2);
  assert.ok(inspectedAll.some((f) => f.id === "node-20" && f.pageName === "Pricing"));

  const crossEdit = applyCanvasPayloadToDoc(doc, doc.pages[0], {
    operations: [{ action: "patch_node", nodeId: "node-21", patch: { text: "Enterprise Pricing" } }],
  });
  assert.equal(crossEdit.appliedCount, 1);
  assert.equal(doc.nodes["node-21"].text.content, "Enterprise Pricing");
}

// 6. Invalid node ref reports failure honestly in failedOps (appliedCount === 0)
{
  const doc = makeSampleDoc();
  const res = applyCanvasPayloadToDoc(doc, doc.pages[0], {
    operations: [{ action: "patch_node", nodeId: "node-99999", patch: { text: "Nope" } }],
  });
  assert.equal(res.appliedCount, 0);
  assert.equal(res.failedOps.length, 1);
}

console.log("\n6 ai-canvas checks passed");
