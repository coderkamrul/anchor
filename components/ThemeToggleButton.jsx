"use client";

import { Moon, Sun } from "lucide-react";
import { useThemeMode } from "@/lib/theme-mode";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export default function ThemeToggleButton({ className = "" }) {
  const { resolvedTheme, mounted, toggleTheme } = useThemeMode();
  const isDark = mounted ? resolvedTheme === "dark" : false;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/10 dark:border-white/15 bg-white dark:bg-[#1A1A1A] text-[#171717] dark:text-white hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] active:scale-95 ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${className}`}
    >
      {isDark ? (
        <Sun size={16} strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.6} aria-hidden="true" />
      )}
    </button>
  );
}
