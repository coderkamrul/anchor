-- canvas-tool — Cloudflare D1 (SQLite) schema
-- =====================================================================
-- Applied to D1 database "canvas-tool-db"
--
-- Tables:
--   users       user accounts (email + optional scrypt password_hash)
--   otp_codes   6-digit email OTP verification codes (hashed)
--   sessions    server-side session tokens (hashed) for HTTP-only cookies
--   files       one row per design file; doc, versions, and share are
--               JSON-encoded TEXT columns (mapped by lib/rows.js)
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  avatar_url TEXT,
  plan TEXT NOT NULL DEFAULT 'free',
  whop_membership_id TEXT,
  password_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS otp_codes_email_idx
  ON otp_codes (email, created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_user_idx
  ON sessions (user_id);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  doc TEXT NOT NULL,
  versions TEXT NOT NULL DEFAULT '[]',
  share TEXT NOT NULL DEFAULT '{"access":"anyone","permission":"edit"}',
  archived INTEGER NOT NULL DEFAULT 0,
  swatch TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS files_owner_id_idx
  ON files (owner_id);

CREATE INDEX IF NOT EXISTS files_owner_updated_idx
  ON files (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS file_blobs (
  file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (file_id, kind, chunk_index)
);

CREATE TABLE IF NOT EXISTS workspaces (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Anchor Studio',
  invite_token TEXT NOT NULL,
  ai_usage_date TEXT,
  ai_usage_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Editor',
  status TEXT NOT NULL DEFAULT 'Pending',
  invited_at TEXT NOT NULL,
  UNIQUE(owner_id, email)
);

CREATE INDEX IF NOT EXISTS team_members_owner_idx
  ON team_members (owner_id);

CREATE TABLE IF NOT EXISTS user_ai_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS showcase_components (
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
);

CREATE INDEX IF NOT EXISTS showcase_components_user_idx
  ON showcase_components (user_id, updated_at DESC);
