/**
 * Share capability link helpers — pure browser/Node helpers with no external deps.
 *
 * Each file carries two independent capability tokens inside `meta.share`:
 *  - `viewToken` (`sv_...`): opens the file in strict read-only view mode.
 *  - `editToken` (`se_...`): opens the file with edit permission (when enabled).
 */

function randomBase64Url(byteCount = 9) {
  const bytes = new Uint8Array(byteCount);
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(bin)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateShareToken(prefix = "s_") {
  return `${prefix}${randomBase64Url(9)}`;
}

/**
 * Normalize a file's `share` object and ensure both `viewToken` and `editToken`
 * exist and are distinct. Set `forceRotate` to issue fresh tokens.
 */
export function ensureShareTokens(rawShare, { forceRotate = false } = {}) {
  const s = rawShare && typeof rawShare === "object" ? rawShare : {};
  const access =
    s.access === "private" || s.access === "team" || s.access === "anyone"
      ? s.access
      : "team";
  const permission =
    s.permission === "view" || s.permission === "edit" ? s.permission : "edit";

  let viewToken =
    !forceRotate && typeof s.viewToken === "string" && s.viewToken.trim()
      ? s.viewToken.trim()
      : generateShareToken("sv_");
  let editToken =
    !forceRotate && typeof s.editToken === "string" && s.editToken.trim()
      ? s.editToken.trim()
      : generateShareToken("se_");

  if (editToken === viewToken) {
    editToken = generateShareToken("se_");
  }

  return {
    access,
    permission,
    viewToken,
    editToken,
  };
}

/**
 * Strip secret share tokens when returning metadata to non-owners so a view-only
 * visitor cannot read `editToken` from API responses.
 */
export function sanitizeShareForResponse(rawShare, isOwner) {
  const normalized = ensureShareTokens(rawShare);
  if (isOwner) return normalized;
  return {
    access: normalized.access,
    permission: normalized.permission,
  };
}

/** Build the share URL for a specific file and capability token. */
export function buildShareUrl(fileId, token, origin = "") {
  const base = origin ? `${origin.replace(/\/+$/, "")}/file/${fileId}` : `/file/${fileId}`;
  if (!token) return base;
  return `${base}?share=${encodeURIComponent(token)}`;
}
