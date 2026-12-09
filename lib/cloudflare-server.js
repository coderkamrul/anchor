/**
 * Server-only Cloudflare integrations:
 * - R2 media storage (S3-compatible API via @aws-sdk/client-s3)
 * - D1 SQLite database (Cloudflare v4 HTTP API)
 * - Email Sending (Cloudflare v4 REST API)
 * - Session, password (scrypt), and OTP (HMAC-SHA256) helpers
 */
import crypto from "node:crypto";
import zlib from "node:zlib";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { cookies } from "next/headers";
import { collectUsedMedia } from "./doc-assets.js";

export const SESSION_COOKIE_NAME = "ct_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;

const CF_API_BASE = "https://api.cloudflare.com/client/v4";

// ---------------------------------------------------------------------------
// Configuration checks
// ---------------------------------------------------------------------------

export function isR2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET &&
      process.env.R2_PUBLIC_URL,
  );
}

export function isD1WorkerConfigured() {
  return Boolean(
    process.env.CLOUDFLARE_WORKER_URL && process.env.CLOUDFLARE_WORKER_SECRET,
  );
}

export function isD1RestConfigured() {
  return Boolean(
    (process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID) &&
      process.env.CLOUDFLARE_D1_DATABASE_ID &&
      process.env.CLOUDFLARE_API_TOKEN,
  );
}

export function isD1Configured() {
  return isD1WorkerConfigured() || isD1RestConfigured();
}

export function isEmailConfigured() {
  return Boolean(
    (process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID) &&
      process.env.CLOUDFLARE_API_TOKEN &&
      process.env.CLOUDFLARE_EMAIL_FROM,
  );
}

export function isGoogleConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

export function isWhopConfigured() {
  return Boolean(
    (process.env.WHOP_API_KEY &&
      process.env.WHOP_COMPANY_ID &&
      (process.env.WHOP_PRO_YEARLY_PLAN_ID ||
        process.env.WHOP_PRO_MONTHLY_PLAN_ID)) ||
      process.env.WHOP_CHECKOUT_URL,
  );
}

export function getPublicOrigin(request) {
  const fwdHost = request.headers.get("x-forwarded-host");
  const rawHost = fwdHost || request.headers.get("host") || "";
  const firstHost = rawHost.split(",")[0].trim();

  if (firstHost && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(firstHost)) {
    const fwdProto = (request.headers.get("x-forwarded-proto") || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const proto = fwdProto === "http" || fwdProto === "https" ? fwdProto : "https";
    return `${proto}://${firstHost}`;
  }

  const reqUrl = new URL(request.url);
  if (!/^(localhost|127\.0\.0\.1)$/i.test(reqUrl.hostname)) {
    return reqUrl.origin;
  }

  const envUrl = (
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (envUrl && process.env.NODE_ENV === "production") {
    return envUrl;
  }

  return reqUrl.origin;
}

function getAccountId() {
  return process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID;
}

function getAuthSecret() {
  const secret =
    process.env.AUTH_SECRET ||
    process.env.CLOUDFLARE_WORKER_SECRET ||
    process.env.CLOUDFLARE_API_TOKEN;
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured");
  }
  return secret;
}

// ---------------------------------------------------------------------------
// Cloudflare R2 (media storage)
// ---------------------------------------------------------------------------

let r2Client = null;

function getR2Client() {
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 is not configured");
  }
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return r2Client;
}

export function getR2MediaFolder() {
  const raw = (process.env.R2_MEDIA_FOLDER || "anchor").trim();
  const cleaned = raw.replace(/^\/+|\/+$/g, "");
  return cleaned || "anchor";
}

export function safeR2Segment(raw, fallback = "default") {
  const s = String(raw ?? "")
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, "-")
    .replace(/\.+/g, ".")
    .replace(/^[-.]+|[-.]+$/g, "");
  if (!s || s === "." || s === "..") return fallback;
  return s.slice(0, 80);
}

export function r2KeyFromUrl(url) {
  if (typeof url !== "string" || !process.env.R2_PUBLIC_URL) return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return null;
  }
  const baseUrl = process.env.R2_PUBLIC_URL.trim().replace(/\/+$/, "");
  if (!trimmed.startsWith(`${baseUrl}/`)) return null;
  const rel = trimmed.slice(baseUrl.length + 1).split(/[?#]/)[0];
  try {
    const decoded = decodeURIComponent(rel).replace(/^\/+/, "");
    if (!decoded || decoded.includes("..")) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function uploadToR2({ key, body, contentType }) {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  const baseUrl = process.env.R2_PUBLIC_URL.replace(/\/+$/, "");
  return `${baseUrl}/${key.replace(/^\/+/, "")}`;
}

export async function readFromR2(key) {
  if (!key || !isR2Configured()) return null;
  const client = getR2Client();
  const res = await client.send(
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key.replace(/^\/+/, ""),
    }),
  );
  const bytes = await res.Body?.transformToByteArray?.();
  if (!bytes) return null;
  return {
    buffer: Buffer.from(bytes),
    contentType: res.ContentType || "application/octet-stream",
  };
}

export async function deleteFromR2(key) {
  if (!key || !isR2Configured()) return false;
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key.replace(/^\/+/, ""),
    }),
  );
  return true;
}

export async function deleteManyFromR2(keys) {
  if (!Array.isArray(keys) || keys.length === 0 || !isR2Configured()) return [];
  const unique = [...new Set(keys.map((k) => String(k || "").replace(/^\/+/, "")).filter(Boolean))];
  if (unique.length === 0) return [];
  const client = getR2Client();
  for (let i = 0; i < unique.length; i += 1000) {
    const chunk = unique.slice(i, i + 1000);
    await client.send(
      new DeleteObjectsCommand({
        Bucket: process.env.R2_BUCKET,
        Delete: {
          Objects: chunk.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    );
  }
  return unique;
}

export async function listR2Prefix(prefix) {
  if (!prefix || !isR2Configured()) return [];
  const client = getR2Client();
  const baseUrl = process.env.R2_PUBLIC_URL.replace(/\/+$/, "");
  const cleanPrefix = String(prefix).replace(/^\/+/, "");
  const items = [];
  let continuationToken;
  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: process.env.R2_BUCKET,
        Prefix: cleanPrefix,
        ContinuationToken: continuationToken,
      }),
    );
    for (const obj of res.Contents || []) {
      if (!obj?.Key) continue;
      items.push({
        key: obj.Key,
        url: `${baseUrl}/${obj.Key}`,
        size: obj.Size ?? 0,
        lastModified: obj.LastModified ? obj.LastModified.toISOString() : null,
      });
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);
  return items;
}

export async function deletePrefixFromR2(prefix) {
  const items = await listR2Prefix(prefix);
  if (!items.length) return [];
  return deleteManyFromR2(items.map((item) => item.key));
}

// ---------------------------------------------------------------------------
// Cloudflare D1 (via D1 Gateway Worker or v4 REST API)
// ---------------------------------------------------------------------------

async function queryD1ViaWorker(sql, params = []) {
  const workerUrl = process.env.CLOUDFLARE_WORKER_URL.replace(/\/+$/, "");
  const res = await fetch(`${workerUrl}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-backend-secret": process.env.CLOUDFLARE_WORKER_SECRET,
    },
    body: JSON.stringify({ sql, params }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    const err = new Error(data?.error || `D1 Worker HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data.results ?? [];
}

async function queryD1ViaRest(sql, params = []) {
  const accountId = getAccountId();
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;

  const res = await fetch(
    `${CF_API_BASE}/accounts/${accountId}/d1/database/${databaseId}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
      cache: "no-store",
    },
  );

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    const msg =
      data?.errors?.map((e) => e.message).join("; ") ||
      `D1 HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  const firstResult = Array.isArray(data.result) ? data.result[0] : data.result;
  if (firstResult && firstResult.success === false) {
    const err = new Error(firstResult.error || "D1 query failed");
    err.status = 500;
    throw err;
  }
  return firstResult?.results ?? [];
}

function isRetryableD1Error(err) {
  const s = Number(err?.status || 0);
  if ([429, 500, 502, 503, 504, 520, 521, 522, 523, 524].includes(s)) return true;
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("503") ||
    msg.includes("502") ||
    msg.includes("504") ||
    msg.includes("temporarily") ||
    msg.includes("timeout") ||
    msg.includes("fetch failed") ||
    msg.includes("network")
  );
}

export async function d1Query(sql, params = []) {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }

  const runWithRetry = async (fn, maxAttempts = 3) => {
    let lastErr = null;
    for (let i = 0; i < maxAttempts; i += 1) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        if (!isRetryableD1Error(err) || i === maxAttempts - 1) break;
        await new Promise((r) => setTimeout(r, 150 * (i + 1) + Math.floor(Math.random() * 100)));
      }
    }
    throw lastErr;
  };

  if (isD1WorkerConfigured()) {
    try {
      return await runWithRetry(() => queryD1ViaWorker(sql, params), 3);
    } catch (workerErr) {
      if (isD1RestConfigured() && isRetryableD1Error(workerErr)) {
        console.warn("canvas-tool: D1 Worker transient failure, falling back to D1 REST:", workerErr?.message);
        return await runWithRetry(() => queryD1ViaRest(sql, params), 2);
      }
      throw workerErr;
    }
  }

  return await runWithRetry(() => queryD1ViaRest(sql, params), 3);
}

export async function d1First(sql, params = []) {
  const rows = await d1Query(sql, params);
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Cloudflare Email Sending (REST API)
// ---------------------------------------------------------------------------

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Low-level Cloudflare Email Sending API helper shared by OTP and Team Invite emails.
 */
async function sendCloudflareEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) {
    throw new Error(
      "Cloudflare Email Sending is not configured (set CLOUDFLARE_EMAIL_FROM and onboard your sending domain)",
    );
  }
  const accountId = getAccountId();
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const fromAddress = process.env.CLOUDFLARE_EMAIL_FROM;
  const fromName = process.env.CLOUDFLARE_EMAIL_FROM_NAME || "Anchor";

  const res = await fetch(
    `${CF_API_BASE}/accounts/${accountId}/email/sending/send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: { address: fromAddress, name: fromName },
        to,
        subject,
        text,
        html,
      }),
      cache: "no-store",
    },
  );

  const data = await res.json().catch(() => null);
  if (!res.ok || data?.success === false) {
    const rawMsg =
      data?.errors?.map((e) => e.message).join("; ") ||
      `Email Sending HTTP ${res.status}`;
    if (
      rawMsg.includes("recipient_plan_restricted") ||
      data?.errors?.some((e) => e.code === 10208)
    ) {
      throw new Error(
        "Cloudflare Email Sending is on the Free plan (verified destination addresses only). Verify this email under Email Service -> Destination addresses in Cloudflare, or upgrade to Workers Paid to send to any address.",
      );
    }
    throw new Error(rawMsg);
  }
  return data?.result ?? data;
}

export async function sendOtpEmail({ to, code, purpose = "login" }) {
  const isSignup = purpose === "signup";
  const isReset = purpose === "reset";
  const subject = isSignup
    ? `Verify your Anchor email: ${code}`
    : isReset
      ? `Reset your Anchor password: ${code}`
      : `Your Anchor sign-in code: ${code}`;
  const heading = isSignup
    ? "Verify your email for Anchor"
    : isReset
      ? "Reset your Anchor password"
      : "Sign in to Anchor";
  const lead = isSignup
    ? "Enter this 6-digit code to verify your email address and complete your account setup:"
    : isReset
      ? "Enter this 6-digit code to verify your identity and choose a new password:"
      : "Enter this 6-digit verification code to continue:";

  return sendCloudflareEmail({
    to,
    subject,
    text: `Your 6-digit Anchor verification code is: ${code}\n\nThis code expires in 10 minutes.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 420px; margin: 0 auto; padding: 24px;">
        <h2 style="margin: 0 0 12px; font-size: 18px; color: #18181b;">${heading}</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #52525b;">${lead}</p>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 14px 18px; background: #f4f4f5; border-radius: 10px; text-align: center; color: #18181b;">
          ${code}
        </div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #71717a;">This code expires in 10 minutes. If you didn&apos;t request it, you can ignore this email.</p>
      </div>
    `,
  });
}

/**
 * Send a team workspace invitation email with a direct accept URL.
 */
export async function sendTeamInviteEmail({
  to,
  inviterName,
  inviterEmail,
  workspaceName = "Anchor Studio",
  role = "Editor",
  acceptUrl,
}) {
  const safeWorkspace = escapeHtml(workspaceName);
  const safeInviter = escapeHtml(inviterName || inviterEmail || "A teammate");
  const safeRole = escapeHtml(role);
  const safeUrl = escapeHtml(acceptUrl);
  const subject = `${inviterName || inviterEmail || "Someone"} invited you to ${workspaceName} on Anchor`;

  return sendCloudflareEmail({
    to,
    subject,
    text: `${inviterName || inviterEmail || "A teammate"} invited you to join ${workspaceName} on Anchor as ${role}.\n\nAccept your invitation:\n${acceptUrl}\n\nSign in with ${to} (or create an account) to access shared team files.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 460px; margin: 0 auto; padding: 28px 24px; color: #18181b;">
        <div style="font-size: 12px; font-weight: 600; color: #0D99FF; letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 10px;">
          Anchor Studio · Team Invite
        </div>
        <h2 style="margin: 0 0 12px; font-size: 20px; line-height: 1.3; color: #18181b;">
          Join ${safeWorkspace}
        </h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.55; color: #52525b;">
          <strong>${safeInviter}</strong> invited you to collaborate in <strong>${safeWorkspace}</strong> with <strong>${safeRole}</strong> permissions.
        </p>
        <a href="${safeUrl}" style="display: inline-block; padding: 11px 20px; border-radius: 8px; background: #18181b; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none;">
          Accept invitation
        </a>
        <p style="margin: 20px 0 0; font-size: 12px; line-height: 1.5; color: #71717a;">
          Or paste this link into your browser:<br />
          <a href="${safeUrl}" style="color: #0D99FF; word-break: break-all;">${safeUrl}</a>
        </p>
      </div>
    `,
  });
}

// ---------------------------------------------------------------------------
// Password, OTP, and Session helpers
// ---------------------------------------------------------------------------

export function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(email, code) {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`otp:${normalizeEmail(email)}:${String(code).trim()}`)
    .digest("hex");
}

export function hashSessionToken(token) {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(`session:${token}`)
    .digest("hex");
}

export function otpExpiryMs() {
  return Date.now() + OTP_TTL_MS;
}

export { OTP_MAX_ATTEMPTS };

/**
 * Verify a 6-digit email OTP code against D1 and consume all pending OTP rows
 * for the email on success.
 */
export async function verifyAndConsumeOtp(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? "").trim();

  if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
    return { ok: false, status: 400, error: "Enter a valid email and 6-digit code" };
  }

  const otpRow = await d1First(
    `SELECT id, code_hash, expires_at, attempts
     FROM otp_codes
     WHERE email = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [email],
  );

  if (!otpRow) {
    return {
      ok: false,
      status: 400,
      error: "No active verification code found. Please request a new one.",
    };
  }

  if (Number(otpRow.expires_at) <= Date.now()) {
    await d1Query("DELETE FROM otp_codes WHERE id = ?", [otpRow.id]);
    return {
      ok: false,
      status: 400,
      error: "This verification code has expired. Please request a new one.",
    };
  }

  if (Number(otpRow.attempts) >= OTP_MAX_ATTEMPTS) {
    await d1Query("DELETE FROM otp_codes WHERE id = ?", [otpRow.id]);
    return {
      ok: false,
      status: 429,
      error: "Too many failed attempts. Please request a new code.",
    };
  }

  const candidateHash = Buffer.from(hashOtp(email, code), "hex");
  const expectedHash = Buffer.from(otpRow.code_hash, "hex");
  const match =
    candidateHash.length === expectedHash.length &&
    crypto.timingSafeEqual(candidateHash, expectedHash);

  if (!match) {
    await d1Query(
      "UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?",
      [otpRow.id],
    );
    return { ok: false, status: 401, error: "Invalid verification code" };
  }

  await d1Query("DELETE FROM otp_codes WHERE email = ?", [email]);
  return { ok: true, email };
}

export async function createSession(userId) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const sessionId = hashSessionToken(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await d1Query(
    "INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    [sessionId, userId, expiresAt, now],
  );
  return { rawToken, expiresAt };
}

export function sessionCookieOptions(expiresAt) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: new Date(expiresAt),
  };
}

export async function getSessionUser() {
  if (!isD1Configured()) return null;
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;
    const sessionId = hashSessionToken(rawToken);
    let row = null;
    try {
      row = await d1First(
        `SELECT u.id, u.email, u.name, u.avatar_url, u.plan, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ?
         LIMIT 1`,
        [sessionId],
      );
    } catch {
      row = await d1First(
        `SELECT u.id, u.email, u.name, u.plan, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ?
         LIMIT 1`,
        [sessionId],
      );
    }
    if (!row) return null;
    if (Number(row.expires_at) <= Date.now()) {
      await d1Query("DELETE FROM sessions WHERE id = ?", [sessionId]).catch(
        () => {},
      );
      return null;
    }
    return {
      id: row.id,
      email: row.email,
      name: row.name || null,
      avatarUrl: row.avatar_url || null,
      plan: row.plan === "pro" ? "pro" : "free",
    };
  } catch {
    return null;
  }
}

export async function deleteCurrentSession() {
  if (!isD1Configured()) return;
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return;
    const sessionId = hashSessionToken(rawToken);
    await d1Query("DELETE FROM sessions WHERE id = ?", [sessionId]);
  } catch {
    // ignore cleanup errors
  }
}

// ---------------------------------------------------------------------------
// Workspace, team, and daily AI usage helpers (D1)
// ---------------------------------------------------------------------------

let workspaceTablesReadyPromise = null;

export async function ensureWorkspaceTables() {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }
  if (!workspaceTablesReadyPromise) {
    workspaceTablesReadyPromise = (async () => {
      await d1Query(
        `CREATE TABLE IF NOT EXISTS workspaces (
          owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL DEFAULT 'Anchor Studio',
          invite_token TEXT NOT NULL,
          ai_usage_date TEXT,
          ai_usage_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        )`,
      );
      await d1Query(
        `CREATE TABLE IF NOT EXISTS team_members (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          email TEXT NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'Editor',
          status TEXT NOT NULL DEFAULT 'Pending',
          invited_at TEXT NOT NULL,
          UNIQUE(owner_id, email)
        )`,
      );
      await d1Query(
        `CREATE INDEX IF NOT EXISTS team_members_owner_idx
         ON team_members (owner_id)`,
      );
    })().catch((err) => {
      workspaceTablesReadyPromise = null;
      throw err;
    });
  }
  return workspaceTablesReadyPromise;
}

export function todayUtcDate() {
  return new Date().toISOString().slice(0, 10);
}

export function newInviteToken() {
  return `ws-${crypto.randomBytes(4).toString("hex")}`;
}

export function normalizeWorkspaceRow(row) {
  const today = todayUtcDate();
  const count =
    row?.ai_usage_date === today && typeof row?.ai_usage_count === "number"
      ? Math.max(0, Math.floor(row.ai_usage_count))
      : row?.ai_usage_date === today
        ? Math.max(0, Math.floor(Number(row?.ai_usage_count) || 0))
        : 0;
  return {
    name:
      typeof row?.name === "string" && row.name.trim()
        ? row.name.trim()
        : "Anchor Studio",
    inviteToken: row?.invite_token || newInviteToken(),
    aiUsage: { date: today, count },
    updatedAt: row?.updated_at || new Date().toISOString(),
  };
}

export async function getOrCreateWorkspace(userId) {
  await ensureWorkspaceTables();
  let row = await d1First(
    `SELECT owner_id, name, invite_token, ai_usage_date, ai_usage_count, updated_at
     FROM workspaces
     WHERE owner_id = ?
     LIMIT 1`,
    [userId],
  );
  if (!row) {
    const now = new Date().toISOString();
    const today = todayUtcDate();
    const token = newInviteToken();
    await d1Query(
      `INSERT OR IGNORE INTO workspaces (owner_id, name, invite_token, ai_usage_date, ai_usage_count, updated_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [userId, "Anchor Studio", token, today, now],
    );
    row = await d1First(
      `SELECT owner_id, name, invite_token, ai_usage_date, ai_usage_count, updated_at
       FROM workspaces
       WHERE owner_id = ?
       LIMIT 1`,
      [userId],
    );
    if (!row) {
      return {
        name: "Anchor Studio",
        inviteToken: token,
        aiUsage: { date: today, count: 0 },
        updatedAt: now,
      };
    }
  }
  return normalizeWorkspaceRow(row);
}

export async function recordWorkspaceAiUsage(userId) {
  const ws = await getOrCreateWorkspace(userId);
  const today = todayUtcDate();
  const nextCount = ws.aiUsage.count + 1;
  const now = new Date().toISOString();
  await d1Query(
    `UPDATE workspaces
     SET ai_usage_date = ?, ai_usage_count = ?, updated_at = ?
     WHERE owner_id = ?`,
    [today, nextCount, now, userId],
  );
  return { date: today, count: nextCount };
}

// ---------------------------------------------------------------------------
// AI Chat Threads & History persistence (D1)
// ---------------------------------------------------------------------------

let aiChatsTableReadyPromise = null;

export async function ensureAiChatsTable() {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }
  if (!aiChatsTableReadyPromise) {
    aiChatsTableReadyPromise = (async () => {
      await d1Query(
        `CREATE TABLE IF NOT EXISTS ai_chats (
          id TEXT PRIMARY KEY,
          file_id TEXT NOT NULL,
          owner_id TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT 'New chat',
          messages TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
      );
      await d1Query(
        `CREATE INDEX IF NOT EXISTS ai_chats_owner_file_idx
         ON ai_chats (owner_id, file_id, updated_at DESC)`,
      );
    })().catch((err) => {
      aiChatsTableReadyPromise = null;
      throw err;
    });
  }
  return aiChatsTableReadyPromise;
}

// ---------------------------------------------------------------------------
// Per-User AI Settings & BYOK API Keys persistence (D1)
// ---------------------------------------------------------------------------

let aiSettingsTableReadyPromise = null;

export async function ensureAiSettingsTable() {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }
  if (!aiSettingsTableReadyPromise) {
    aiSettingsTableReadyPromise = (async () => {
      await d1Query(
        `CREATE TABLE IF NOT EXISTS user_ai_settings (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          settings TEXT NOT NULL DEFAULT '{}',
          updated_at TEXT NOT NULL
        )`,
      );
    })().catch((err) => {
      aiSettingsTableReadyPromise = null;
      throw err;
    });
  }
  return aiSettingsTableReadyPromise;
}

// ---------------------------------------------------------------------------
// D1 Large File / Version Compression & Chunked Overflow (file_blobs)
// ---------------------------------------------------------------------------

export const GZ_PREFIX = "__gz__:";
export const D1_GZIP_THRESHOLD_BYTES = 256 * 1024;
export const D1_INLINE_LIMIT_BYTES = 750 * 1024;
export const D1_BLOB_CHUNK_SIZE = 600 * 1024;
const MAX_VERSIONS_COMPRESSED_BYTES = 4 * 1024 * 1024;

let fileBlobsTableReadyPromise = null;

export async function ensureFileBlobsTable() {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }
  if (!fileBlobsTableReadyPromise) {
    fileBlobsTableReadyPromise = (async () => {
      await d1Query(
        `CREATE TABLE IF NOT EXISTS file_blobs (
          file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          chunk_index INTEGER NOT NULL,
          data TEXT NOT NULL,
          PRIMARY KEY (file_id, kind, chunk_index)
        )`,
      );
    })().catch((err) => {
      fileBlobsTableReadyPromise = null;
      throw err;
    });
  }
  return fileBlobsTableReadyPromise;
}

function encodeGzipPayload(rawJson) {
  const compressed = zlib.gzipSync(Buffer.from(rawJson, "utf8"), { level: 6 });
  return `${GZ_PREFIX}${compressed.toString("base64")}`;
}

function decodeGzipPayload(gzString) {
  const b64 = gzString.startsWith(GZ_PREFIX)
    ? gzString.slice(GZ_PREFIX.length)
    : gzString;
  const buf = Buffer.from(b64, "base64");
  return zlib.gunzipSync(buf).toString("utf8");
}

function buildDocStubMeta(doc) {
  if (!doc || typeof doc !== "object") return {};
  const stub = {};
  if (doc.isScratchpad) stub.isScratchpad = true;
  if (
    typeof doc.thumbnail === "string" &&
    doc.thumbnail &&
    Buffer.byteLength(doc.thumbnail, "utf8") <= 180 * 1024
  ) {
    stub.thumbnail = doc.thumbnail;
  }
  if (doc.thumbnailVersion) {
    stub.thumbnailVersion = doc.thumbnailVersion;
  }
  return stub;
}

function compactSingleVersionSnapshot(version) {
  if (!version || typeof version !== "object") return version;
  const snap = version.snapshot;
  if (!snap || typeof snap !== "object") return version;

  const nextSnap = { ...snap };
  delete nextSnap.thumbnail;
  delete nextSnap.thumbnailVersion;
  delete nextSnap.versions;

  if (nextSnap.assets && typeof nextSnap.assets === "object") {
    const { usedAssetIds, usedUrls } = collectUsedMedia(nextSnap);
    const prunedAssets = {};
    for (const [aid, val] of Object.entries(nextSnap.assets)) {
      const trimmed = typeof val === "string" ? val.trim() : "";
      if (!trimmed) continue;
      if (usedAssetIds.has(aid) || usedUrls.has(trimmed)) {
        prunedAssets[aid] = val;
      }
    }
    nextSnap.assets = prunedAssets;
  }

  return { ...version, snapshot: nextSnap };
}

/**
 * Strip heavyweight redundant data from version snapshots (thumbnails and
 * unreferenced assets) and, only if the compressed result still exceeds
 * MAX_VERSIONS_COMPRESSED_BYTES, prune oldest auto versions first while
 * keeping the most recent snapshots intact.
 */
export function compactVersionsForD1(versions) {
  const list = Array.isArray(versions) ? versions.map(compactSingleVersionSnapshot) : [];
  let rawJson = JSON.stringify(list);
  if (Buffer.byteLength(rawJson, "utf8") <= D1_INLINE_LIMIT_BYTES) {
    return { versions: list, rawJson };
  }

  let gzStr = encodeGzipPayload(rawJson);
  if (Buffer.byteLength(gzStr, "utf8") <= MAX_VERSIONS_COMPRESSED_BYTES || list.length <= 1) {
    return { versions: list, rawJson, gzStr };
  }

  const pruned = [...list];
  const minKeep = Math.min(5, pruned.length);
  // Drop oldest auto versions first (keeping newest minKeep intact)
  for (let i = pruned.length - 1; i >= minKeep; i--) {
    if (pruned[i]?.auto) {
      pruned.splice(i, 1);
      rawJson = JSON.stringify(pruned);
      gzStr = encodeGzipPayload(rawJson);
      if (Buffer.byteLength(gzStr, "utf8") <= MAX_VERSIONS_COMPRESSED_BYTES) {
        return { versions: pruned, rawJson, gzStr };
      }
    }
  }
  // Still over cap: drop oldest remaining snapshots beyond minKeep, then down to 1
  while (pruned.length > 1) {
    pruned.pop();
    rawJson = JSON.stringify(pruned);
    gzStr = encodeGzipPayload(rawJson);
    if (Buffer.byteLength(gzStr, "utf8") <= MAX_VERSIONS_COMPRESSED_BYTES) {
      return { versions: pruned, rawJson, gzStr };
    }
  }

  return { versions: pruned, rawJson, gzStr };
}

/**
 * Prepare a `doc` or `versions` column for D1 storage.
 * - Small payloads stay plain JSON for full backwards compatibility.
 * - Medium/large payloads (> 256 KB) are gzipped inside a valid JSON wrapper
 *   so SQLite `json_extract` calls on `files.doc` continue to work.
 * - If even the gzipped wrapper exceeds 750 KB, the gzipped payload is split
 *   into 600 KB chunks for `file_blobs` and `files.<kind>` stores a small
 *   JSON manifest.
 */
export function prepareD1ColumnPayload(kind, value) {
  let rawJson;
  let precomputedGz = null;

  if (kind === "versions") {
    const compacted = compactVersionsForD1(value);
    rawJson = compacted.rawJson;
    precomputedGz = compacted.gzStr ?? null;
  } else {
    rawJson = JSON.stringify(value);
  }

  const rawBytes = Buffer.byteLength(rawJson, "utf8");
  const stubMeta = kind === "doc" ? buildDocStubMeta(value) : {};

  if (rawBytes <= D1_GZIP_THRESHOLD_BYTES) {
    return { columnJson: rawJson, pendingChunks: null, stubMeta };
  }

  const gzStr = precomputedGz || encodeGzipPayload(rawJson);
  const inlineEnvelope = JSON.stringify({ ...stubMeta, __gz: gzStr });
  if (Buffer.byteLength(inlineEnvelope, "utf8") <= D1_INLINE_LIMIT_BYTES) {
    return { columnJson: inlineEnvelope, pendingChunks: null, stubMeta };
  }

  // Even without stubMeta thumbnail, check if gzStr itself pushed over 750 KB
  if (stubMeta.thumbnail) {
    const noThumbStub = { ...stubMeta };
    delete noThumbStub.thumbnail;
    const envelopeNoThumb = JSON.stringify({ ...noThumbStub, __gz: gzStr });
    if (Buffer.byteLength(envelopeNoThumb, "utf8") <= D1_INLINE_LIMIT_BYTES) {
      return { columnJson: envelopeNoThumb, pendingChunks: null, stubMeta: noThumbStub };
    }
  }

  const pendingChunks = [];
  for (let i = 0; i < gzStr.length; i += D1_BLOB_CHUNK_SIZE) {
    pendingChunks.push(gzStr.slice(i, i + D1_BLOB_CHUNK_SIZE));
  }

  const manifestJson = JSON.stringify({
    ...stubMeta,
    __blob: true,
    kind,
    chunks: pendingChunks.length,
    encoding: "gz-base64",
  });

  return { columnJson: manifestJson, pendingChunks, stubMeta };
}

export async function commitFileBlobChunks(fileId, kind, chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return clearFileBlobs(fileId, kind);
  }
  await ensureFileBlobsTable();
  for (let i = 0; i < chunks.length; i++) {
    await d1Query(
      `INSERT OR REPLACE INTO file_blobs (file_id, kind, chunk_index, data)
       VALUES (?, ?, ?, ?)`,
      [fileId, kind, i, chunks[i]],
    );
  }
  await d1Query(
    "DELETE FROM file_blobs WHERE file_id = ? AND kind = ? AND chunk_index >= ?",
    [fileId, kind, chunks.length],
  );
}

export async function clearFileBlobs(fileId, kind = null) {
  if (!fileId) return;
  await ensureFileBlobsTable();
  if (kind) {
    await d1Query(
      "DELETE FROM file_blobs WHERE file_id = ? AND kind = ?",
      [fileId, kind],
    );
  } else {
    await d1Query("DELETE FROM file_blobs WHERE file_id = ?", [fileId]);
  }
}

/**
 * Transparently unpack a `doc` or `versions` column from `files`,
 * reassembling `file_blobs` chunks and gunzipping `"__gz__:"` payloads
 * while leaving legacy plain-JSON rows completely unchanged.
 */
export async function unpackD1JsonField(fileId, kind, rawValue, fallback) {
  if (rawValue === undefined || rawValue === null) return fallback;

  let parsed = rawValue;
  if (typeof rawValue === "string") {
    if (rawValue.startsWith(GZ_PREFIX)) {
      try {
        return JSON.parse(decodeGzipPayload(rawValue));
      } catch {
        return fallback;
      }
    }
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      return fallback;
    }
  }

  if (!parsed || typeof parsed !== "object") {
    return parsed ?? fallback;
  }

  if (typeof parsed.__gz === "string") {
    const unpacked = JSON.parse(decodeGzipPayload(parsed.__gz));
    if (kind === "doc" && unpacked && typeof unpacked === "object") {
      if (typeof parsed.thumbnail === "string" && parsed.thumbnail) {
        unpacked.thumbnail = parsed.thumbnail;
      }
      if (parsed.thumbnailVersion) {
        unpacked.thumbnailVersion = parsed.thumbnailVersion;
      }
    }
    return unpacked;
  }

  if (parsed.__blob === true) {
    await ensureFileBlobsTable();
    const rows = await d1Query(
      `SELECT chunk_index, data
       FROM file_blobs
       WHERE file_id = ? AND kind = ?
       ORDER BY chunk_index ASC`,
      [fileId, parsed.kind || kind],
    );
    const activeRows =
      typeof parsed.chunks === "number"
        ? rows.filter(
            (r) => Number(r.chunk_index) >= 0 && Number(r.chunk_index) < parsed.chunks,
          )
        : rows;
    if (
      !activeRows.length ||
      (typeof parsed.chunks === "number" && activeRows.length < parsed.chunks)
    ) {
      throw new Error(`Missing file_blobs chunks for ${fileId} (${kind})`);
    }
    const joined = activeRows.map((r) => r.data).join("");
    const jsonStr =
      joined.startsWith(GZ_PREFIX) || parsed.encoding === "gz-base64"
        ? decodeGzipPayload(joined)
        : joined;
    const unpacked = JSON.parse(jsonStr);
    if (kind === "doc" && unpacked && typeof unpacked === "object") {
      if (typeof parsed.thumbnail === "string" && parsed.thumbnail) {
        unpacked.thumbnail = parsed.thumbnail;
      }
      if (parsed.thumbnailVersion) {
        unpacked.thumbnailVersion = parsed.thumbnailVersion;
      }
    }
    return unpacked;
  }

  return parsed;
}

// ---------------------------------------------------------------------------
// Public Showcase Components & User Profiles (D1)
// ---------------------------------------------------------------------------

let showcaseTablesReadyPromise = null;

export async function ensureShowcaseTables() {
  if (!isD1Configured()) {
    throw new Error("Cloudflare D1 is not configured");
  }
  if (!showcaseTablesReadyPromise) {
    showcaseTablesReadyPromise = (async () => {
      try {
        await d1Query("ALTER TABLE users ADD COLUMN avatar_url TEXT");
      } catch {
        // Column already exists
      }
      await d1Query(
        `CREATE TABLE IF NOT EXISTS showcase_components (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          file_id TEXT,
          node_id TEXT NOT NULL,
          name TEXT NOT NULL,
          thumbnail_url TEXT,
          payload TEXT NOT NULL,
          width INTEGER NOT NULL DEFAULT 400,
          height INTEGER NOT NULL DEFAULT 300,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(user_id, file_id, node_id)
        )`,
      );
      await d1Query(
        `CREATE INDEX IF NOT EXISTS showcase_components_user_idx
         ON showcase_components (user_id, updated_at DESC)`,
      );
    })().catch((err) => {
      showcaseTablesReadyPromise = null;
      throw err;
    });
  }
  return showcaseTablesReadyPromise;
}

export function encodeShowcasePayload(payloadObj) {
  const raw = JSON.stringify(payloadObj ?? {});
  if (Buffer.byteLength(raw, "utf8") > 64 * 1024) {
    return encodeGzipPayload(raw);
  }
  return raw;
}

export function decodeShowcasePayload(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const jsonStr = raw.startsWith(GZ_PREFIX) ? decodeGzipPayload(raw) : raw;
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}
