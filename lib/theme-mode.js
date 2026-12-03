"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export const THEME_STORAGE_KEY = "canvastool:theme";
export const VALID_THEMES = ["light", "dark", "system"];

function normalizeTheme(value) {
  return VALID_THEMES.includes(value) ? value : "system";
}

function getSystemTheme() {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveThemeMode(mode) {
  return mode === "system" ? getSystemTheme() : mode;
}

function applyThemeToDocument(resolved) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.classList.toggle("light", resolved === "light");
  root.style.colorScheme = resolved;
}

const ThemeContext = createContext({
  theme: "system",
  resolvedTheme: "light",
  mounted: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState("system");
  const [resolvedTheme, setResolvedTheme] = useState("light");
  const [mounted, setMounted] = useState(false);

  // Sync from localStorage + OS preference on client mount
  useEffect(() => {
    let stored = "system";
    try {
      stored = normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      stored = "system";
    }
    const resolved = resolveThemeMode(stored);
    applyThemeToDocument(resolved);
    setThemeState(stored);
    setResolvedTheme(resolved);
    setMounted(true);
  }, []);

  // React to OS color-scheme changes while in "system" mode
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      if (theme !== "system") return;
      const nextResolved = mql.matches ? "dark" : "light";
      applyThemeToDocument(nextResolved);
      setResolvedTheme(nextResolved);
    };
    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, [theme]);

  // Sync across browser tabs
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorage = (e) => {
      if (e.key !== THEME_STORAGE_KEY) return;
      const next = normalizeTheme(e.newValue);
      const nextResolved = resolveThemeMode(next);
      applyThemeToDocument(nextResolved);
      setThemeState(next);
      setResolvedTheme(nextResolved);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setTheme = useCallback((nextMode) => {
    const next = normalizeTheme(nextMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage quota / privacy mode errors
    }
    const nextResolved = resolveThemeMode(next);
    applyThemeToDocument(nextResolved);
    setThemeState(next);
    setResolvedTheme(nextResolved);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      mounted,
      setTheme,
      toggleTheme,
    }),
    [theme, resolvedTheme, mounted, setTheme, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

/**
 * Returns { theme, resolvedTheme, mounted, setTheme, toggleTheme }.
 * `theme` is "light" | "dark" | "system".
 * `resolvedTheme` is "light" | "dark".
 */
export function useThemeMode() {
  return useContext(ThemeContext);
}
