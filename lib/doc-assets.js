/**
 * Pure document media-reference tracking & Cloudflare R2 cleanup helpers.
 * Keeps DOM-free so Node tests and Zustand store actions can both import it.
 */

function isHttpMediaUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

function addIfString(set, value) {
  if (typeof value === "string" && value.trim()) {
    set.add(value.trim());
  }
}

/** Collect all asset IDs and media URLs actively referenced by nodes in `doc`. */
export function collectUsedMedia(doc) {
  const usedAssetIds = new Set();
  const usedUrls = new Set();
  if (!doc || typeof doc !== "object") return { usedAssetIds, usedUrls };

  const assetsMap = doc.assets && typeof doc.assets === "object" ? doc.assets : {};
  const nodesMap = doc.nodes && typeof doc.nodes === "object" ? doc.nodes : {};

  const recordRef = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.assetId === "string" && obj.assetId) {
      usedAssetIds.add(obj.assetId);
      addIfString(usedUrls, assetsMap[obj.assetId]);
    }
    addIfString(usedUrls, obj.url);
    addIfString(usedUrls, obj.src);
  };

  for (const node of Object.values(nodesMap)) {
    if (!node || typeof node !== "object") continue;
    addIfString(usedUrls, node.src);
    recordRef(node.image);
    recordRef(node.style?.fill);
    if (Array.isArray(node.style?.fills)) {
      for (const f of node.style.fills) {
        recordRef(f);
      }
    }
  }

  return { usedAssetIds, usedUrls };
}

/** Collect every unique HTTP(S) media URL found in `doc.assets` or live nodes. */
export function collectMediaUrlsFromDoc(doc) {
  const { usedUrls } = collectUsedMedia(doc);
  const allUrls = new Set(usedUrls);
  if (doc?.assets && typeof doc.assets === "object") {
    for (const val of Object.values(doc.assets)) {
      addIfString(allUrls, val);
    }
  }
  return [...allUrls].filter(isHttpMediaUrl);
}

/**
 * Given `prevDoc` and `nextDoc`, prune unreferenced entries from `nextAssets`
 * and return the HTTP(S) URLs that became completely unreferenced in `nextDoc`
 * so the caller can delete them from Cloudflare R2.
 */
export function diffRemovedMedia(prevDoc, nextDoc) {
  const prevUsed = collectUsedMedia(prevDoc);
  const nextUsed = collectUsedMedia(nextDoc);

  const prevAllUrls = new Set(prevUsed.usedUrls);
  const prevAssets = prevDoc?.assets && typeof prevDoc.assets === "object" ? prevDoc.assets : {};
  for (const url of Object.values(prevAssets)) {
    addIfString(prevAllUrls, url);
  }

  const nextAssetsSrc = nextDoc?.assets && typeof nextDoc.assets === "object" ? nextDoc.assets : {};
  const nextAssets = {};
  for (const [aid, val] of Object.entries(nextAssetsSrc)) {
    const trimmed = typeof val === "string" ? val.trim() : "";
    if (!trimmed) continue;
    if (nextUsed.usedAssetIds.has(aid) || nextUsed.usedUrls.has(trimmed)) {
      nextAssets[aid] = val;
    }
  }

  const removedUrls = [];
  for (const url of prevAllUrls) {
    if (!nextUsed.usedUrls.has(url) && isHttpMediaUrl(url)) {
      removedUrls.push(url);
    }
  }

  return { nextAssets, removedUrls };
}

/**
 * Fire-and-forget cleanup call to `/api/assets` for orphaned remote URLs.
 * Server ignores any third-party URLs not belonging to the caller's R2 folder.
 */
export function deleteCloudMediaUrls(urls) {
  if (!Array.isArray(urls) || urls.length === 0) return;
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const httpUrls = [...new Set(urls.filter(isHttpMediaUrl))];
  if (httpUrls.length === 0) return;
  fetch("/api/assets", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ urls: httpUrls }),
    keepalive: true,
  }).catch(() => {});
}
