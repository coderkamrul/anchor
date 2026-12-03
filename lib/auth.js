"use client";

/**
 * Session state (Cloudflare D1 + Email OTP / Password) — backed by /api/auth/*.
 *
 * LOCAL MODE (D1 env vars not configured): the hook returns
 *   { status: "local", configured: false, session: "local", user: null }
 * so callers treat "local" as "no gating applies" and persistence uses
 * localStorage + local disk API.
 *
 * CONFIGURED MODE: status starts as "loading" until GET /api/auth/session
 * resolves, then "signed-in" or "signed-out".
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const INITIAL_STATE = {
  status: "loading",
  configured: false,
  r2Configured: false,
  emailConfigured: false,
  googleConfigured: false,
  whopConfigured: false,
  session: null,
  user: null,
  refresh: async () => { },
};

const AuthContext = createContext(INITIAL_STATE);

let cachedConfigPromise = null;
const authListeners = new Set();

function notifyAuthListeners(next) {
  for (const fn of authListeners) fn(next);
}

/** Fetch server backend capabilities once per page load (or force refresh). */
export function fetchAuthSession(force = false) {
  if (!force && cachedConfigPromise) return cachedConfigPromise;
  cachedConfigPromise = fetch("/api/auth/session", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  return cachedConfigPromise;
}

function toAuthState(data) {
  if (!data || !data.configured) {
    return {
      status: "local",
      configured: false,
      r2Configured: Boolean(data?.r2Configured),
      emailConfigured: Boolean(data?.emailConfigured),
      googleConfigured: Boolean(data?.googleConfigured),
      whopConfigured: Boolean(data?.whopConfigured),
      session: "local",
      user: null,
    };
  }
  const user = data.user ?? null;
  return {
    status: user ? "signed-in" : "signed-out",
    configured: true,
    r2Configured: Boolean(data.r2Configured),
    emailConfigured: Boolean(data.emailConfigured),
    googleConfigured: Boolean(data.googleConfigured),
    whopConfigured: Boolean(data.whopConfigured),
    session: user,
    user,
  };
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({
    status: "loading",
    configured: false,
    r2Configured: false,
    emailConfigured: false,
    googleConfigured: false,
    whopConfigured: false,
    session: null,
    user: null,
  });

  const refresh = useCallback(async () => {
    const data = await fetchAuthSession(true);
    const next = toAuthState(data);
    setState(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    authListeners.add(setState);
    fetchAuthSession(false).then((data) => {
      if (cancelled) return;
      setState(toAuthState(data));
    });
    return () => {
      cancelled = true;
      authListeners.delete(setState);
    };
  }, []);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** { status, configured, r2Configured, emailConfigured, session, user, refresh } */
export function useSession() {
  return useContext(AuthContext);
}

/** Sign out (configured mode); clears the HTTP-only session cookie. */
export async function signOut() {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    const prev = await fetchAuthSession(false).catch(() => null);
    const next = toAuthState({
      configured: Boolean(prev?.configured),
      r2Configured: Boolean(prev?.r2Configured),
      emailConfigured: Boolean(prev?.emailConfigured),
      user: null,
    });
    cachedConfigPromise = Promise.resolve({
      configured: next.configured,
      r2Configured: next.r2Configured,
      emailConfigured: next.emailConfigured,
      user: null,
    });
    notifyAuthListeners(next);
  }
}
