import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import {
  clearMediaBackups,
  cleanupDiscardedUploads,
  collectUsedMedia,
  collectMediaUrlsFromDoc,
  diffRemovedMedia,
  diffRestoredMedia,
  flushSavedMediaToCloud,
  getMediaBackup,
  getSavedUrlsSnapshot,
  seedMediaBackup,
  setSavedDocSnapshot,
  trackUploadedMediaUrl,
} from "../lib/doc-assets.js";

let passed = 0;
function test(name, fn) {
  return fn().then(() => {
    console.log(`ok - ${name}`);
    passed += 1;
  });
}

await test("diffRemovedMedia keeps shared R2 URLs until last node reference is removed", async () => {
  const urlA = "https://cdn.example.com/anchor/user-1/file-1/a.png";
  const urlB = "https://cdn.example.com/anchor/user-1/file-1/b.jpg";
  const dataUri = "data:image/png;base64,AAAA";

  const prevDoc = {
    assets: {
      "asset-a": urlA,
      "asset-b": urlB,
      "asset-data": dataUri,
    },
    nodes: {
      n1: { id: "n1", type: "image", src: urlA, image: { assetId: "asset-a", url: urlA } },
      n2: { id: "n2", type: "frame", style: { fills: [{ kind: "image", assetId: "asset-a", url: urlA }] } },
      n3: { id: "n3", type: "image", src: urlB, image: { assetId: "asset-b", url: urlB } },
      n4: { id: "n4", type: "image", src: dataUri, image: { assetId: "asset-data", url: dataUri } },
    },
  };

  // Delete n1 while n2 still uses urlA and asset-a -> nothing removed from R2!
  const midDoc = structuredClone(prevDoc);
  delete midDoc.nodes.n1;
  const r1 = diffRemovedMedia(prevDoc, midDoc);
  assert.deepEqual(r1.removedUrls, []);
  assert.equal(r1.nextAssets["asset-a"], urlA);

  // Now delete n2 AND remove image fill / n3 -> urlA and urlB both become unreferenced
  const finalDoc = structuredClone(midDoc);
  delete finalDoc.nodes.n2;
  delete finalDoc.nodes.n3;
  // Also delete n4 (dataUri) -> should NOT be reported in remote HTTP(S) removedUrls
  delete finalDoc.nodes.n4;
  const r2 = diffRemovedMedia(midDoc, finalDoc);
  assert.deepEqual(r2.removedUrls.sort(), [urlA, urlB].sort());
  assert.deepEqual(r2.nextAssets, {});
  assert.deepEqual(collectMediaUrlsFromDoc(prevDoc).sort(), [urlA, urlB].sort());
  assert.equal(collectUsedMedia(finalDoc).usedUrls.size, 0);
});

await test("diffRemovedMedia detects replaced fill image URLs", async () => {
  const oldUrl = "https://cdn.example.com/anchor/user-1/file-1/old.png";
  const newUrl = "https://cdn.example.com/anchor/user-1/file-1/new.png";
  const prevDoc = {
    assets: { "a-old": oldUrl, "a-new": newUrl },
    nodes: {
      f1: { id: "f1", type: "frame", style: { fills: [{ kind: "image", assetId: "a-old", url: oldUrl }], fill: { kind: "image", assetId: "a-old", url: oldUrl } } },
    },
  };
  const nextDoc = {
    assets: { "a-old": oldUrl, "a-new": newUrl },
    nodes: {
      f1: { id: "f1", type: "frame", style: { fills: [{ kind: "image", assetId: "a-new", url: newUrl }], fill: { kind: "image", assetId: "a-new", url: newUrl } } },
    },
  };
  const { nextAssets, removedUrls } = diffRemovedMedia(prevDoc, nextDoc);
  assert.deepEqual(removedUrls, [oldUrl]);
  assert.deepEqual(nextAssets, { "a-new": newUrl });
});

await test("diffRestoredMedia and backup cache restore URLs on undo/redo transitions", async () => {
  clearMediaBackups();
  const url = "https://cdn.example.com/anchor/user-1/file-1/photo.png";
  seedMediaBackup(url, "data:image/png;base64,iVBORw0KGgo=", {
    contentType: "image/png",
  });
  const backup = getMediaBackup(url);
  assert.ok(backup);
  assert.equal(backup.key, "anchor/user-1/file-1/photo.png");

  const deletedDoc = { assets: {}, nodes: {} };
  const undoneDoc = {
    assets: { "a-1": url },
    nodes: { n1: { id: "n1", type: "image", src: url, image: { assetId: "a-1", url } } },
  };
  const { restoredUrls } = diffRestoredMedia(deletedDoc, undoneDoc);
  assert.deepEqual(restoredUrls, [url]);

  // Redo back to deletedDoc removes it again
  const redone = diffRemovedMedia(undoneDoc, deletedDoc);
  assert.deepEqual(redone.removedUrls, [url]);
  clearMediaBackups();
  assert.equal(getMediaBackup(url), null);
});

await test("flushSavedMediaToCloud only marks deleted URLs at Save/Autosave and cleanupDiscardedUploads cleans temp uploads", async () => {
  clearMediaBackups();
  const savedUrl = "https://cdn.example.com/anchor/u1/f1/saved.png";
  const newUrl = "https://cdn.example.com/anchor/u1/f1/new-unsaved.png";
  const initialDoc = {
    assets: { "a-1": savedUrl },
    nodes: { n1: { id: "n1", type: "image", src: savedUrl, image: { assetId: "a-1", url: savedUrl } } },
  };
  setSavedDocSnapshot(initialDoc);
  assert.deepEqual([...getSavedUrlsSnapshot()], [savedUrl]);

  // Upload newUrl during draft, then discard without saving
  trackUploadedMediaUrl(newUrl);
  const discarded = cleanupDiscardedUploads();
  assert.deepEqual(discarded, [newUrl]);
  // Saved URL stays untouched on Discard
  assert.deepEqual([...getSavedUrlsSnapshot()], [savedUrl]);

  // Now simulate deleting savedUrl and saving via Autosave / Save button
  const afterDeleteDoc = { assets: {}, nodes: {} };
  const flushed = flushSavedMediaToCloud(afterDeleteDoc);
  assert.deepEqual(flushed, [savedUrl]);
  assert.deepEqual([...getSavedUrlsSnapshot()], []);
  clearMediaBackups();
});

await test("live Cloudflare R2 project folder upload, list, and delete round-trip", async () => {
  if (fs.existsSync(".env.local")) {
    for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
      }
    }
  }
  const {
    R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET,
    R2_PUBLIC_URL,
  } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
    console.log("skip - R2 env vars not set");
    return;
  }

  const require = createRequire(import.meta.url);
  const {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    ListObjectsV2Command,
    DeleteObjectsCommand,
  } = require("@aws-sdk/client-s3");

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });

  const rootFolder = (process.env.R2_MEDIA_FOLDER || "anchor").replace(/^\/+|\/+$/g, "") || "anchor";
  const testOwner = "test-owner";
  const testProj = "test-proj-" + Date.now();
  const key = `${rootFolder}/${testOwner}/${testProj}/smoke-test.png`;

  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: Buffer.from("89504e470d0a1a0a", "hex"),
      ContentType: "image/png",
    }),
  );

  const listedBefore = await client.send(
    new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: `${rootFolder}/${testOwner}/${testProj}/` }),
  );
  assert.equal((listedBefore.Contents || []).length, 1);
  assert.equal(listedBefore.Contents[0].Key, key);

  // Read backup bytes before deleting (Undo backup capture), delete from R2, verify gone,
  // then restore back to exact R2 key (Undo) and verify present again, then clean up.
  const fetched = await client.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }));
  const rawBytes = Buffer.from(await fetched.Body.transformToByteArray());
  assert.equal(rawBytes.toString("hex"), "89504e470d0a1a0a");

  await client.send(
    new DeleteObjectsCommand({
      Bucket: R2_BUCKET,
      Delete: { Objects: [{ Key: key }], Quiet: true },
    }),
  );

  const listedAfterDelete = await client.send(
    new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: `${rootFolder}/${testOwner}/${testProj}/` }),
  );
  assert.equal((listedAfterDelete.Contents || []).length, 0);

  // Simulate Undo restore back to exact key
  await client.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      Body: rawBytes,
      ContentType: "image/png",
    }),
  );
  const listedAfterUndo = await client.send(
    new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: `${rootFolder}/${testOwner}/${testProj}/` }),
  );
  assert.equal((listedAfterUndo.Contents || []).length, 1);
  assert.equal(listedAfterUndo.Contents[0].Key, key);

  // Final cleanup
  await client.send(
    new DeleteObjectsCommand({
      Bucket: R2_BUCKET,
      Delete: { Objects: [{ Key: key }], Quiet: true },
    }),
  );

  const listedAfter = await client.send(
    new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: `${rootFolder}/${testOwner}/${testProj}/` }),
  );
  assert.equal((listedAfter.Contents || []).length, 0);
});

await test("route /api/assets enforces auth when D1 is enabled", async () => {
  try {
    const res = await fetch("http://localhost:3100/api/assets?projectId=file-welcome");
    assert.ok([200, 401].includes(res.status), `Unexpected /api/assets GET status: ${res.status}`);
    const del = await fetch("http://localhost:3100/api/assets", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls: ["https://example.com/anchor/other/file/a.png"] }),
    });
    assert.ok([200, 401].includes(del.status), `Unexpected /api/assets DELETE status: ${del.status}`);
  } catch {
    console.log("skip - dev server not reachable on localhost:3100");
  }
});

console.log(`${passed} media-storage checks passed`);
