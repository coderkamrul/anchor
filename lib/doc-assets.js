/**
 * Pure document media-reference tracking, in-memory undo backup cache,
 * and Cloudflare R2 delete/restore helpers.
 * Keeps DOM-free so Node tests and Zustand store actions can both import it.
 */

const MAX_MEDIA_BACKUPS = 30;
const mediaBackupCache = new Map(); // url -> { url, key, contentType, dataUrl }
const deletedFromR2Urls = new Set(); // URLs actually removed from R2 in this session
const pendingDeletes = new Map(); // url -> Promise<void>
const sessionUploadedUrls = new Set(); // R2 URLs uploaded during this editing session
let savedUrlsSnapshot = new Set(); // HTTP(S) media URLs present in the last saved D1 doc

function isHttpMediaUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

function addIfString(set, value) {
  if (typeof value === "string" && value.trim()) {
    set.add(value.trim());
  }
}

export function setSavedDocSnapshot(doc) {
  savedUrlsSnapshot = new Set(collectMediaUrlsFromDoc(doc));
  sessionUploadedUrls.clear();
}

export function getSavedUrlsSnapshot() {
  return new Set(savedUrlsSnapshot);
}

export function trackUploadedMediaUrl(url) {
  if (isHttpMediaUrl(url)) {
    sessionUploadedUrls.add(url.trim());
  }
}

export function seedMediaBackup(url, dataUrl, { key = null, contentType = "image/png" } = {}) {
  if (!isHttpMediaUrl(url) || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return;
  }
  const cleanUrl = url.trim();
  if (mediaBackupCache.has(cleanUrl)) {
    mediaBackupCache.delete(cleanUrl);
  }
  let resolvedKey = key;
  if (!resolvedKey) {
    try {
      resolvedKey = new URL(cleanUrl).pathname.replace(/^\/+/, "") || null;
    } catch {
      resolvedKey = null;
    }
  }
  mediaBackupCache.set(cleanUrl, {
    url: cleanUrl,
    key: resolvedKey,
    contentType,
    dataUrl,
  });
  while (mediaBackupCache.size > MAX_MEDIA_BACKUPS) {
    const oldestKey = mediaBackupCache.keys().next().value;
    if (oldestKey !== undefined) mediaBackupCache.delete(oldestKey);
    else break;
  }
}

export function getMediaBackup(url) {
  if (typeof url !== "string") return null;
  return mediaBackupCache.get(url.trim()) ?? null;
}

export function isMediaDeletedFromR2(url) {
  if (typeof url !== "string") return false;
  const clean = url.trim();
  return deletedFromR2Urls.has(clean) || pendingDeletes.has(clean);
}

export function clearMediaBackups() {
  mediaBackupCache.clear();
  deletedFromR2Urls.clear();
  pendingDeletes.clear();
  sessionUploadedUrls.clear();
  savedUrlsSnapshot = new Set();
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
 * Return HTTP(S) URLs that became active again in `nextDoc` compared to `prevDoc`
 * (e.g. after Undo, Redo, or Version Restore).
 */
export function diffRestoredMedia(prevDoc, nextDoc) {
  const prevUsed = collectUsedMedia(prevDoc);
  const nextUsed = collectUsedMedia(nextDoc);
  const restoredUrls = [];
  for (const url of nextUsed.usedUrls) {
    if (!prevUsed.usedUrls.has(url) && isHttpMediaUrl(url)) {
      restoredUrls.push(url);
    }
  }
  return { restoredUrls };
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  const contentType = match[1];
  const binStr = atob(match[2]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: contentType });
}

/**
 * Immediately delete orphaned remote URLs from Cloudflare R2 via `/api/assets`,
 * while saving in-memory backups so an immediate Undo can restore them.
 */
export function deleteCloudMediaUrls(urls) {
  if (!Array.isArray(urls) || urls.length === 0) return;
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const httpUrls = [...new Set(urls.filter(isHttpMediaUrl))];
  if (httpUrls.length === 0) return;

  const backupUrls = httpUrls.filter((u) => !mediaBackupCache.has(u));
  const reqPromise = fetch("/api/assets", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      urls: httpUrls,
      backup: backupUrls.length > 0,
      backupUrls,
    }),
    keepalive: true,
  })
    .then(async (res) => {
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (Array.isArray(data?.backups)) {
        for (const item of data.backups) {
          if (item?.url && item?.dataUrl) {
            seedMediaBackup(item.url, item.dataUrl, {
              key: item.key,
              contentType: item.contentType,
            });
          }
        }
      }
    })
    .catch(() => {})
    .finally(() => {
      for (const u of httpUrls) {
        if (pendingDeletes.get(u) === reqPromise) {
          pendingDeletes.delete(u);
        }
      }
    });

  for (const u of httpUrls) {
    deletedFromR2Urls.add(u);
    pendingDeletes.set(u, reqPromise);
  }
}

/**
 * Re-upload previously deleted media backups back to their exact Cloudflare R2
 * keys when the user triggers Undo / Redo / Restore. Awaits any in-flight delete
 * for that same URL first so delete-then-undo can never execute out of order.
 */
export async function restoreCloudMediaUrls(urls, onRestored) {
  if (!Array.isArray(urls) || urls.length === 0) return;
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  const uniqueUrls = [...new Set(urls.filter((u) => isHttpMediaUrl(u) && isMediaDeletedFromR2(u)))];
  if (uniqueUrls.length === 0) return;

  await Promise.all(
    uniqueUrls.map(async (targetUrl) => {
      try {
        const pending = pendingDeletes.get(targetUrl);
        if (pending) await pending;

        const backup = getMediaBackup(targetUrl);
        if (!backup || !backup.dataUrl || !backup.key) return;

        const blob = dataUrlToBlob(backup.dataUrl);
        if (!blob) return;

        const ext = (backup.contentType || "image/png").split("/")[1]?.split("+")[0] || "png";
        const form = new FormData();
        form.append("restoreKey", backup.key);
        form.append("file", blob, `restored.${ext}`);

        const res = await fetch("/api/assets", {
          method: "POST",
          body: form,
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.url) {
          deletedFromR2Urls.delete(targetUrl);
          deletedFromR2Urls.delete(data.url);
          if (typeof onRestored === "function") {
            onRestored(targetUrl, data.url, backup.dataUrl);
          }
        }
      } catch {}
    }),
  );
}

/**
 * Flush unreferenced media deletions to Cloudflare R2 when Save / Autosave
 * persists `savedDoc` to the database. Only deletes URLs that existed in the
 * previously saved snapshot OR were uploaded in this session, and are no longer
 * referenced anywhere in `savedDoc`. Updates the saved snapshot afterwards.
 */
export function flushSavedMediaToCloud(savedDoc) {
  if (!savedDoc || typeof savedDoc !== "object") return [];
  const nextUsed = collectUsedMedia(savedDoc);
  const candidates = new Set([...savedUrlsSnapshot, ...sessionUploadedUrls]);
  const toDelete = [];
  for (const url of candidates) {
    if (!nextUsed.usedUrls.has(url) && isHttpMediaUrl(url)) {
      toDelete.push(url);
    }
  }
  if (toDelete.length > 0) {
    deleteCloudMediaUrls(toDelete);
  }
  savedUrlsSnapshot = new Set(
    [...nextUsed.usedUrls].filter(isHttpMediaUrl),
  );
  sessionUploadedUrls.clear();
  return toDelete;
}

/**
 * Clean up brand-new R2 uploads that were created during this session when the
 * user chooses to discard unsaved draft changes without saving to the database.
 */
export function cleanupDiscardedUploads() {
  const orphanUploads = [...sessionUploadedUrls].filter(
    (u) => !savedUrlsSnapshot.has(u) && isHttpMediaUrl(u),
  );
  if (orphanUploads.length > 0) {
    deleteCloudMediaUrls(orphanUploads);
  }
  sessionUploadedUrls.clear();
  return orphanUploads;
}
