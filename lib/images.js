/**
 * Image ingestion (M4) — browser-only (uses Image/canvas), so unlike the
 * pure lib modules this one is never loaded by the node test scripts.
 *
 * Assets live inside the document (`doc.assets` maps asset id → string).
 * When Cloudflare R2 is configured on the server (/api/assets), the
 * downscaled image is uploaded to the R2 bucket and the document stores
 * the returned public R2 URL. Otherwise (or on any upload failure) it
 * silently falls back to a dataURL, so intake never breaks.
 */

import { seedMediaBackup, trackUploadedMediaUrl } from "./doc-assets.js";

export const MAX_ASSET_EDGE = 1600;
export const MAX_PLACED_EDGE = 800;

/** Fresh asset id (assets persist inside docs, so no bare counters). */
export function newAssetId() {
  return `asset-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image file"));
    img.src = url;
  });
}

/** Scale (w, h) down so the long edge is at most `maxEdge`; never upscale. */
export function capSize(w, h, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return {
    w: Math.max(1, Math.round(w * scale)),
    h: Math.max(1, Math.round(h * scale)),
  };
}

/**
 * Upload a rendered canvas to Cloudflare R2 via /api/assets inside this
 * project's folder and return its public URL — or null when R2 isn't
 * configured or upload fails (caller falls back to the dataURL).
 */
async function tryUploadToStorage(id, canvas, isPng, { projectId } = {}) {
  try {
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, isPng ? "image/png" : "image/jpeg", 0.85),
    );
    if (!blob) return null;
    const form = new FormData();
    form.append("id", id);
    if (projectId) form.append("projectId", String(projectId));
    form.append("file", blob, `${id}.${isPng ? "png" : "jpg"}`);
    const res = await fetch("/api/assets", {
      method: "POST",
      body: form,
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.url ? { url: data.url, key: data.key ?? null } : null;
  } catch {
    return null;
  }
}

/**
 * Read a File into a stored asset: decode it, downscale to at most
 * 1600px on the long edge, and re-encode — PNG sources stay PNG (alpha
 * survives), everything else becomes JPEG at quality 0.85.
 *
 * @param {File} file
 * @param {{ projectId?: string }} [options]
 * @returns {Promise<{ id: string, dataUrl: string,
 *                     width: number, height: number }>}
 *   `dataUrl` is a dataURL in local mode, or the asset's public R2
 *   URL when Cloudflare R2 upload succeeds.
 *   width/height are the STORED (post-downscale) pixel dimensions.
 */
export async function fileToAsset(file, options = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const { w, h } = capSize(
      img.naturalWidth,
      img.naturalHeight,
      MAX_ASSET_EDGE,
    );
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const isPng = file.type === "image/png";
    const dataUrl = isPng
      ? canvas.toDataURL("image/png")
      : canvas.toDataURL("image/jpeg", 0.85);
    const id = newAssetId();
    const uploaded = await tryUploadToStorage(id, canvas, isPng, options);
    if (uploaded?.url) {
      trackUploadedMediaUrl(uploaded.url);
      seedMediaBackup(uploaded.url, dataUrl, {
        key: uploaded.key,
        contentType: isPng ? "image/png" : "image/jpeg",
      });
      return { id, dataUrl: uploaded.url, width: w, height: h };
    }
    return { id, dataUrl, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Upload a video File to Cloudflare R2 via /api/assets inside this project's
 * folder and return its public URL — or fall back to a local dataURL when
 * R2 isn't configured or the upload fails.
 */
export async function videoFileToAsset(file, { projectId } = {}) {
  const id = newAssetId();
  try {
    const form = new FormData();
    form.append("id", id);
    if (projectId) form.append("projectId", String(projectId));
    form.append("file", file, file.name || `${id}.mp4`);
    const res = await fetch("/api/assets", {
      method: "POST",
      body: form,
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.url) {
        return { id, dataUrl: data.url, key: data.key ?? null, fileName: file.name, remote: true };
      }
    }
  } catch {
    // Fall back to local data URL below
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read video file"));
    reader.onabort = () => reject(new Error("Video read aborted"));
    reader.readAsDataURL(file);
  });
  return { id, dataUrl, fileName: file.name, remote: false };
}

/**
 * Resolve an external image URL during HTML/snapshot paste into an R2/dataURL asset,
 * preserving loadable cross-origin HTTPS images while stripping broken relative URLs.
 */
export async function resolveRemoteImageSrc(src, options = {}) {
  if (typeof src !== "string" || !src) return null;
  if (src.startsWith("data:")) {
    if (src.startsWith("data:image/svg")) return src;
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/") || blob.type === "image/svg+xml") return src;
      const ext = blob.type.split("/")[1] || "png";
      const file = new File([blob], `snapshot.${ext}`, { type: blob.type });
      const asset = await fileToAsset(file, options);
      return asset?.dataUrl || src;
    } catch {
      return src;
    }
  }
  // Prefer direct live-site HTTP(S) URLs when loadable in the browser; only upload
  // to R2 storage if direct loading fails or the source is a blob/relative asset.
  if (/^https?:\/\//i.test(src)) {
    try {
      await loadImage(src);
      return src;
    } catch {
      // Fall through to fetch + R2 upload fallback
    }
  }
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;
    if (blob.type === "image/svg+xml") {
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    }
    const ext = blob.type.split("/")[1] || "png";
    const file = new File([blob], `imported.${ext}`, { type: blob.type });
    const asset = await fileToAsset(file, options);
    return asset.dataUrl;
  } catch {
    return null;
  }
}
