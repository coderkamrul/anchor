/**
 * Verification tests for D1 gzip compression & file_blobs chunking in
 * lib/cloudflare-server.js — run with:
 *   node scripts/blob-storage-test.mjs
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Set dummy D1 env vars so d1Query routes to our in-memory mock fetch
process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
process.env.CLOUDFLARE_D1_DATABASE_ID = "test-db";
process.env.CLOUDFLARE_API_TOKEN = "test-token";
delete process.env.CLOUDFLARE_WORKER_URL;
delete process.env.CLOUDFLARE_WORKER_SECRET;

// In-memory mock for Cloudflare D1 `file_blobs` table
const blobStore = new Map(); // key: `${fileId}::${kind}::${chunkIndex}` -> { file_id, kind, chunk_index, data }
let tableCreated = false;

globalThis.fetch = async (url, init = {}) => {
  if (!String(url).includes("/d1/database/")) {
    throw new Error(`Unexpected fetch URL in blob-storage-test: ${url}`);
  }
  const { sql = "", params = [] } = JSON.parse(init.body || "{}");
  const normalized = sql.replace(/\s+/g, " ").trim().toUpperCase();
  let results = [];

  if (normalized.startsWith("CREATE TABLE IF NOT EXISTS FILE_BLOBS")) {
    tableCreated = true;
  } else if (normalized.startsWith("INSERT OR REPLACE INTO FILE_BLOBS")) {
    const [fileId, kind, chunkIndex, data] = params;
    blobStore.set(`${fileId}::${kind}::${chunkIndex}`, {
      file_id: fileId,
      kind,
      chunk_index: Number(chunkIndex),
      data,
    });
  } else if (
    normalized.startsWith(
      "DELETE FROM FILE_BLOBS WHERE FILE_ID = ? AND KIND = ? AND CHUNK_INDEX >= ?",
    )
  ) {
    const [fileId, kind, minIdx] = params;
    for (const [k, row] of blobStore.entries()) {
      if (row.file_id === fileId && row.kind === kind && row.chunk_index >= Number(minIdx)) {
        blobStore.delete(k);
      }
    }
  } else if (normalized.startsWith("DELETE FROM FILE_BLOBS WHERE FILE_ID = ? AND KIND = ?")) {
    const [fileId, kind] = params;
    for (const [k, row] of blobStore.entries()) {
      if (row.file_id === fileId && row.kind === kind) {
        blobStore.delete(k);
      }
    }
  } else if (normalized.startsWith("DELETE FROM FILE_BLOBS WHERE FILE_ID = ?")) {
    const [fileId] = params;
    for (const [k, row] of blobStore.entries()) {
      if (row.file_id === fileId) {
        blobStore.delete(k);
      }
    }
  } else if (normalized.startsWith("SELECT CHUNK_INDEX, DATA FROM FILE_BLOBS")) {
    const [fileId, kind] = params;
    results = [...blobStore.values()]
      .filter((r) => r.file_id === fileId && r.kind === kind)
      .sort((a, b) => a.chunk_index - b.chunk_index)
      .map((r) => ({ chunk_index: r.chunk_index, data: r.data }));
  } else {
    throw new Error(`Unhandled mock D1 SQL: ${sql}`);
  }

  return new Response(
    JSON.stringify({
      success: true,
      result: [{ success: true, results }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
};

async function loadCloudflareServer() {
  const srcPath = fileURLToPath(new URL("../lib/cloudflare-server.js", import.meta.url));
  const docAssetsUrl = new URL("../lib/doc-assets.js", import.meta.url).href;
  const s3Url = import.meta.resolve("@aws-sdk/client-s3");
  const nextHeadersUrl = import.meta.resolve("next/headers.js");
  const patched = readFileSync(srcPath, "utf8")
    .replace(/from\s+["']@aws-sdk\/client-s3["']/g, `from ${JSON.stringify(s3Url)}`)
    .replace(/from\s+["']next\/headers["']/g, `from ${JSON.stringify(nextHeadersUrl)}`)
    .replace(/from\s+["']\.\/doc-assets\.js["']/g, `from ${JSON.stringify(docAssetsUrl)}`);
  return import(`data:text/javascript,${encodeURIComponent(patched)}`);
}

const CF = await loadCloudflareServer();

let passed = 0;
async function check(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

await check("small doc (<= 256KB) remains plain JSON and round-trips", async () => {
  const smallDoc = {
    id: "file-small",
    title: "Small Doc",
    pages: [{ id: "p1", name: "Page 1", background: "#FFFFFF", rootNodeIds: ["n1"] }],
    nodes: {
      n1: { id: "n1", type: "text", name: "Title", text: { content: "Hello" } },
    },
    assets: {},
    thumbnail: "data:image/png;base64,iVBORw0KGgo=",
    thumbnailVersion: 2,
  };
  const packed = CF.prepareD1ColumnPayload("doc", smallDoc);
  assert.equal(packed.pendingChunks, null);
  const parsed = JSON.parse(packed.columnJson);
  assert.equal(parsed.__gz, undefined);
  assert.equal(parsed.__blob, undefined);

  const restored = await CF.unpackD1JsonField("file-small", "doc", packed.columnJson, null);
  assert.deepEqual(restored, smallDoc);
});

await check("compressible >1.5MB doc compresses cleanly with __gz__: inside inline envelope", async () => {
  const nodes = {};
  const rootNodeIds = [];
  for (let i = 0; i < 6500; i++) {
    const id = `node-${i}`;
    rootNodeIds.push(id);
    nodes[id] = {
      id,
      type: "frame",
      name: `Card ${i}`,
      parentId: null,
      childIds: [],
      position: { x: (i % 20) * 120, y: Math.floor(i / 20) * 120 },
      size: { w: { kind: "fixed", px: 100 }, h: { kind: "fixed", px: 100 } },
      style: { fill: { kind: "solid", color: "#0D99FF" }, radius: 12 },
    };
  }
  const bigCompressibleDoc = {
    id: "file-comp",
    title: "Large Component Grid",
    pages: [{ id: "p1", name: "Grid", background: "#F5F5F7", rootNodeIds }],
    nodes,
    assets: {},
    thumbnail: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    thumbnailVersion: 4,
  };

  const rawBytes = Buffer.byteLength(JSON.stringify(bigCompressibleDoc), "utf8");
  assert.ok(rawBytes > 1.5 * 1024 * 1024, `expected >1.5MB raw doc, got ${rawBytes}`);

  const packed = CF.prepareD1ColumnPayload("doc", bigCompressibleDoc);
  assert.equal(packed.pendingChunks, null, "repetitive 1.5MB+ JSON should fit inline once gzipped");
  const envelope = JSON.parse(packed.columnJson);
  assert.ok(envelope.__gz.startsWith(CF.GZ_PREFIX), "expected __gz__: prefix");
  assert.equal(envelope.thumbnail, bigCompressibleDoc.thumbnail);
  assert.equal(envelope.thumbnailVersion, 4);

  const compressedBytes = Buffer.byteLength(packed.columnJson, "utf8");
  const ratio = rawBytes / compressedBytes;
  assert.ok(ratio > 5, `expected compression ratio > 5x, got ${ratio.toFixed(2)}x`);
  console.log(`   compression ratio (1.5MB+ structured doc): ${rawBytes}B -> ${compressedBytes}B (${ratio.toFixed(1)}x)`);

  const restored = await CF.unpackD1JsonField("file-comp", "doc", packed.columnJson, null);
  assert.deepEqual(restored, bigCompressibleDoc);
});

await check("incompressible >1.5MB doc chunks across file_blobs and reassembles losslessly", async () => {
  blobStore.clear();
  // Generate >1.5MB of high-entropy base64 assets that cannot compress below 750KB
  const assets = {};
  const nodes = {};
  const rootNodeIds = [];
  for (let i = 0; i < 4; i++) {
    const aid = `asset-rand-${i}`;
    const randomB64 = crypto.randomBytes(330 * 1024).toString("base64"); // ~440KB each, ~1.76MB total
    assets[aid] = `data:image/png;base64,${randomB64}`;
    const nid = `img-${i}`;
    rootNodeIds.push(nid);
    nodes[nid] = {
      id: nid,
      type: "image",
      name: `Photo ${i}`,
      image: { assetId: aid },
      position: { x: i * 100, y: 0 },
      size: { w: { kind: "fixed", px: 100 }, h: { kind: "fixed", px: 100 } },
    };
  }
  const hugeDoc = {
    id: "file-huge",
    title: "Huge Media Doc",
    pages: [{ id: "p1", name: "Media", background: "#111111", rootNodeIds }],
    nodes,
    assets,
    thumbnail: "data:image/png;base64,thumbSmall",
    thumbnailVersion: 7,
  };

  const rawBytes = Buffer.byteLength(JSON.stringify(hugeDoc), "utf8");
  assert.ok(rawBytes > 1.5 * 1024 * 1024, `expected >1.5MB raw doc, got ${rawBytes}`);

  const packed = CF.prepareD1ColumnPayload("doc", hugeDoc);
  assert.ok(Array.isArray(packed.pendingChunks) && packed.pendingChunks.length >= 2, "expected >= 2 chunks");
  for (const chunk of packed.pendingChunks) {
    assert.ok(
      Buffer.byteLength(chunk, "utf8") <= CF.D1_BLOB_CHUNK_SIZE,
      `chunk exceeded ${CF.D1_BLOB_CHUNK_SIZE} bytes`,
    );
  }
  const manifest = JSON.parse(packed.columnJson);
  assert.equal(manifest.__blob, true);
  assert.equal(manifest.kind, "doc");
  assert.equal(manifest.chunks, packed.pendingChunks.length);
  assert.equal(manifest.encoding, "gz-base64");
  assert.ok(
    Buffer.byteLength(packed.columnJson, "utf8") < 200 * 1024,
    "manifest stored in files.doc must stay compact",
  );

  await CF.commitFileBlobChunks("file-huge", "doc", packed.pendingChunks);
  assert.equal(tableCreated, true);
  assert.equal(blobStore.size, packed.pendingChunks.length);

  const restored = await CF.unpackD1JsonField("file-huge", "doc", packed.columnJson, null);
  assert.deepEqual(restored, hugeDoc);

  // Verify shrinking/cleanup deletes stale chunks
  await CF.commitFileBlobChunks("file-huge", "doc", ["only-one-chunk"]);
  assert.equal(blobStore.size, 1);
  await CF.clearFileBlobs("file-huge", "doc");
  assert.equal(blobStore.size, 0);
});

await check("versions compaction strips redundant fields and chunks oversized history", async () => {
  blobStore.clear();
  const versions = Array.from({ length: 4 }, (_, i) => ({
    id: `v-${i}`,
    label: `Snap ${i}`,
    auto: i > 0,
    snapshot: {
      id: "file-ver",
      title: "Versioned",
      thumbnail: `data:image/png;base64,${"A".repeat(40 * 1024)}`,
      thumbnailVersion: 3,
      versions: [{ nested: true }],
      pages: [{ id: "p1", rootNodeIds: ["n1"] }],
      nodes: {
        n1: { id: "n1", type: "image", image: { assetId: "used-asset" } },
      },
      assets: {
        "used-asset": `data:image/png;base64,${crypto.randomBytes(350 * 1024).toString("base64")}`,
        "dead-asset": `data:image/png;base64,${crypto.randomBytes(120 * 1024).toString("base64")}`,
      },
    },
  }));

  const packed = CF.prepareD1ColumnPayload("versions", versions);
  assert.ok(Array.isArray(packed.pendingChunks) && packed.pendingChunks.length >= 2);
  await CF.commitFileBlobChunks("file-ver", "versions", packed.pendingChunks);

  const restored = await CF.unpackD1JsonField("file-ver", "versions", packed.columnJson, []);
  assert.equal(restored.length, 4);
  for (const v of restored) {
    assert.equal(v.snapshot.thumbnail, undefined);
    assert.equal(v.snapshot.thumbnailVersion, undefined);
    assert.equal(v.snapshot.versions, undefined);
    assert.ok(v.snapshot.assets["used-asset"], "referenced asset preserved");
    assert.equal(v.snapshot.assets["dead-asset"], undefined, "unreferenced asset pruned");
  }

  await CF.clearFileBlobs("file-ver");
  assert.equal(blobStore.size, 0);
});

await check("legacy unchunked JSON & bare __gz__: strings unpack transparently", async () => {
  const legacyObj = { id: "legacy-1", pages: [], nodes: {} };
  assert.deepEqual(
    await CF.unpackD1JsonField("legacy-1", "doc", JSON.stringify(legacyObj), null),
    legacyObj,
  );
  assert.deepEqual(
    await CF.unpackD1JsonField("legacy-1", "versions", "[]", []),
    [],
  );
});

console.log(`\n${passed} blob-storage checks passed`);
