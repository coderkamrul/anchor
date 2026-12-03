"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Download,
  HardDrive,
  Laptop,
  Layers,
  LayoutGrid,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Search,
  Settings,
  Terminal,
  User,
  Users,
  X,
  Zap,
} from "lucide-react";
import { signOut, useSession } from "@/lib/auth";
import { loadPlanId, planOf, savePlanId } from "@/lib/plans";
import UpgradeDialog from "@/components/UpgradeDialog";

export const WORKSPACE_NAME_KEY = "canvastool:workspace-name";
const DEFAULT_WORKSPACE_NAME = "Anchor Studio";

const DashboardContext = createContext({
  showToast: () => { },
  openUpgrade: () => { },
  openDesktopApp: () => { },
  planId: "free",
  setPlanId: () => { },
  workspaceName: DEFAULT_WORKSPACE_NAME,
  search: "",
  setSearch: () => { },
});

export function useDashboard() {
  return useContext(DashboardContext);
}

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

export default function DashboardShell({
  title,
  subtitle,
  badge,
  actions,
  search: controlledSearch,
  onSearchChange,
  planId: controlledPlanId,
  onPlanChange,
  children,
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, configured, user } = useSession();

  const [internalSearch, setInternalSearch] = useState("");
  const isSearchControlled = typeof controlledSearch === "string";
  const search = isSearchControlled ? controlledSearch : internalSearch;

  const setSearch = useCallback(
    (next) => {
      if (onSearchChange) {
        onSearchChange(next);
      } else {
        setInternalSearch(next);
      }
    },
    [onSearchChange]
  );

  const [internalPlanId, setInternalPlanId] = useState("free");
  const isPlanControlled = typeof controlledPlanId === "string";
  const planId = isPlanControlled ? controlledPlanId : internalPlanId;

  const [workspaceName, setWorkspaceName] = useState(DEFAULT_WORKSPACE_NAME);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [desktopAppOpen, setDesktopAppOpen] = useState(false);
  const [desktopPlatform, setDesktopPlatform] = useState("mac-arm");
  const [toast, setToast] = useState(null);

  const searchInputRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    if (configured) {
      setInternalPlanId(user?.plan === "pro" ? "pro" : "free");
      return;
    }
    setInternalPlanId(loadPlanId());
  }, [configured, status, user?.plan]);

  // Load workspace name from Cloudflare D1 when signed in (localStorage fallback only when unconfigured)
  useEffect(() => {
    let cancelled = false;

    const loadWorkspaceName = async () => {
      if (configured) {
        if (status !== "signed-in") {
          if (!cancelled) setWorkspaceName(DEFAULT_WORKSPACE_NAME);
          return;
        }
        try {
          const res = await fetch("/api/cloud/workspace", { cache: "no-store" });
          const data = await res.json().catch(() => null);
          if (!cancelled && res.ok && data?.workspace?.name) {
            setWorkspaceName(data.workspace.name);
            return;
          }
        } catch {
          // keep current/default name if transient network error occurs
        }
        return;
      }

      try {
        const stored = window.localStorage.getItem(WORKSPACE_NAME_KEY);
        if (!cancelled && stored && stored.trim()) {
          setWorkspaceName(stored.trim());
          return;
        }
      } catch {
        // ignore storage access errors
      }
      if (!cancelled) setWorkspaceName(DEFAULT_WORKSPACE_NAME);
    };

    loadWorkspaceName();

    const handleStorage = (e) => {
      if (configured) return;
      if (e.key === WORKSPACE_NAME_KEY) loadWorkspaceName();
      if (e.key === "canvastool:plan") setInternalPlanId(loadPlanId());
    };
    const handleWorkspaceEvent = (e) => {
      const nextName = e?.detail?.name;
      if (typeof nextName === "string" && nextName.trim()) {
        setWorkspaceName(nextName.trim());
        return;
      }
      loadWorkspaceName();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("canvastool:workspace-updated", handleWorkspaceEvent);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("canvastool:workspace-updated", handleWorkspaceEvent);
    };
  }, [configured, status]);

  const showToast = useCallback((message) => {
    setToast({ id: Date.now(), message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Close mobile drawer on route navigation
  useEffect(() => {
    setMobileNavOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  // Close user menu on outside click or Escape
  useEffect(() => {
    if (!userMenuOpen) return;
    const handleOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [userMenuOpen]);

  // Global search shortcut Cmd+F / Ctrl+F
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handlePlanUpdate = useCallback(
    (next) => {
      if (configured) {
        if (onPlanChange) onPlanChange(user?.plan === "pro" ? "pro" : "free");
        showToast("Plan changes are managed through Whop billing");
        return;
      }
      const saved = savePlanId(next);
      setInternalPlanId(saved);
      if (onPlanChange) onPlanChange(saved);
      showToast(
        saved === "pro"
          ? "Switched to Pro plan (demo)"
          : "Switched to Free plan"
      );
    },
    [configured, user?.plan, onPlanChange, showToast]
  );

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    await signOut();
    router.replace("/login");
  };

  const displayName = useMemo(() => {
    if (user?.name) return user.name;
    if (user?.user_metadata?.full_name) return user.user_metadata.full_name;
    if (!user?.email) return "Local Designer";
    const namePart = user.email.split("@")[0];
    const cleaned = namePart.replace(/[0-9_.-]+/g, " ").trim();
    if (!cleaned) return "Designer";
    return (
      cleaned
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ") || "Designer"
    );
  }, [user]);

  const primaryNav = [
    { href: "/dashboard", label: "Recents", Icon: Clock, match: (p) => p === "/dashboard" },
    {
      href: "/files",
      label: "All Files",
      Icon: LayoutGrid,
      match: (p) => p === "/files" || p.startsWith("/files/"),
    },
    {
      href: "/archive",
      label: "Archive",
      Icon: Archive,
      match: (p) => p === "/archive" || p.startsWith("/archive/"),
    },
  ];

  const workspaceNav = [
    {
      href: "/team",
      label: "Team",
      Icon: Users,
      match: (p) => p === "/team" || p.startsWith("/team/"),
    },
    {
      href: "/settings",
      label: "Settings",
      Icon: Settings,
      match: (p) => p === "/settings" || p.startsWith("/settings/"),
    },
  ];

  const effectivePlanId = configured
    ? user?.plan === "pro"
      ? "pro"
      : "free"
    : planId;
  const currentPlan = planOf(effectivePlanId);

  const contextValue = useMemo(
    () => ({
      showToast,
      openUpgrade: () => setUpgradeOpen(true),
      openDesktopApp: () => setDesktopAppOpen(true),
      planId: effectivePlanId,
      setPlanId: handlePlanUpdate,
      workspaceName,
      search,
      setSearch,
    }),
    [showToast, effectivePlanId, handlePlanUpdate, workspaceName, search, setSearch]
  );

  const navItemClass = (active) =>
    `flex h-9 w-full items-center gap-2 rounded-lg px-3 text-[13px] font-medium ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${active
      ? "bg-white dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED] border border-[#E4E4E7] dark:border-[#2E2E32] shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      : "border border-transparent text-[#525252] dark:text-[#A1A1A6] hover:bg-[#EAEAEA]/70 dark:hover:bg-[#19191B] hover:text-[#171717] dark:hover:text-[#EDEDED]"
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#F4F4F5] dark:bg-[#0F0F10] text-[#171717] dark:text-[#EDEDED]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0D99FF]"
        >
          <img
            src="/brand-logo-light.png"
            alt="Anchor"
            className="h-7 w-7 rounded-lg border border-[#E4E4E7] object-cover shrink-0 block dark:hidden"
          />
          <img
            src="/brand-logo-dark.png"
            alt="Anchor"
            className="h-7 w-7 rounded-lg border border-[#27272A] object-cover shrink-0 hidden dark:block"
          />
          <span className="text-[15px] font-medium tracking-[-0.015em] text-[#171717] dark:text-[#EDEDED]">
            Anchor
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className={`md:hidden flex h-8 w-8 items-center justify-center rounded-lg text-[#525252] dark:text-[#A1A1A6] hover:bg-[#EAEAEA] dark:hover:bg-[#19191B] ${TRANSITION_CLS}`}
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>

      {/* Search Input */}
      <div className="px-3 pb-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!onSearchChange && search.trim()) {
              router.push(`/files?q=${encodeURIComponent(search.trim())}`);
            }
          }}
          className={`relative flex h-9 w-full items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 ${TRANSITION_CLS} focus-within:border-[#0D99FF] focus-within:ring-1 focus-within:ring-[#0D99FF]`}
        >
          <Search
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 text-[#737373] dark:text-[#85858B]"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            aria-label="Search files"
            className="w-full min-w-0 bg-transparent text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="shrink-0 rounded p-0.5 text-[#737373] hover:text-[#171717] dark:text-[#85858B] dark:hover:text-[#EDEDED]"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex h-5 shrink-0 items-center rounded-[4px] border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] px-1.5 font-mono text-[11px] font-medium text-[#737373] dark:text-[#85858B] select-none">
              ⌘F
            </kbd>
          )}
        </form>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3">
        <div className="space-y-1">
          {primaryNav.map(({ href, label, Icon, match }) => {
            const active = match(pathname || "/");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={navItemClass(active)}
              >
                <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </div>

        {/* Workspace Section */}
        <div className="mt-6 mb-2 flex items-center justify-between px-3">
          <span className="truncate text-xs font-medium text-[#737373] dark:text-[#85858B]">
            {workspaceName}
          </span>
          <button
            type="button"
            onClick={() => setUpgradeOpen(true)}
            className={`shrink-0 rounded-[4px] border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-1.5 py-0.5 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:border-[#0D99FF] hover:text-[#0070C9] dark:hover:text-[#38A8FF] ${TRANSITION_CLS} tabular-nums`}
          >
            {currentPlan.name}
          </button>
        </div>

        <div className="space-y-1">
          {workspaceNav.map(({ href, label, Icon, match }) => {
            const active = match(pathname || "/");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={navItemClass(active)}
              >
                <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Sidebar Footer: Desktop App + User Information */}
      <div className="mt-auto border-t border-[#E4E4E7] dark:border-[#27272A] p-3 space-y-2">
        <button
          type="button"
          onClick={() => setDesktopAppOpen(true)}
          className={`flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-3 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
        >
          <Download
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="text-[#737373] dark:text-[#85858B]"
          />
          <span>Get desktop app</span>
        </button>

        {/* Bottom: User Information & Account Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((o) => !o)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            className={`flex w-full h-10 items-center justify-between rounded-[10px] px-2 hover:bg-[#EAEAEA]/80 dark:hover:bg-[#19191B] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0070C9] text-xs font-medium text-white">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 text-left">
                <div className="truncate text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  {displayName}
                </div>
                {user?.email && (
                  <div className="truncate text-[11px] text-[#737373] dark:text-[#85858B]">
                    {user.email}
                  </div>
                )}
              </div>
            </div>
            <ChevronDown
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className={`shrink-0 text-[#737373] dark:text-[#85858B] transition-transform duration-150 ${userMenuOpen ? "" : "rotate-180"
                }`}
            />
          </button>

          {userMenuOpen && (
            <div
              role="menu"
              className="absolute bottom-full left-0 right-0 mb-2 z-50 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-1 text-[13px] text-[#171717] dark:text-[#EDEDED] shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:shadow-none"
            >
              <div className="px-3 py-2 border-b border-[#E4E4E7] dark:border-[#27272A]">
                <div className="font-medium text-[#171717] dark:text-[#EDEDED] truncate">
                  {displayName}
                </div>
                <div className="text-xs text-[#737373] dark:text-[#85858B] truncate mt-0.5">
                  {user?.email || "Signed out"}
                </div>
              </div>

              <div className="py-1 space-y-0.5">
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                >
                  <User
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="text-[#737373] dark:text-[#85858B]"
                  />
                  <span>Account settings</span>
                </Link>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false);
                    setUpgradeOpen(true);
                  }}
                  className={`flex w-full items-center justify-between px-3 py-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS} text-left`}
                >
                  <span className="flex items-center gap-2">
                    <Layers
                      size={16}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className="text-[#737373] dark:text-[#85858B]"
                    />
                    <span>Manage plan</span>
                  </span>
                  <span className="text-xs font-medium text-[#0070C9] dark:text-[#38A8FF] bg-[#0D99FF]/10 px-1.5 py-0.5 rounded-[4px] tabular-nums">
                    {currentPlan.name}
                  </span>
                </button>

                <Link
                  href="/learn"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                >
                  <BookOpen
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="text-[#737373] dark:text-[#85858B]"
                  />
                  <span>Learn</span>
                </Link>
              </div>

              <div className="my-1 border-t border-[#E4E4E7] dark:border-[#27272A]" />

              {configured && status === "signed-in" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg text-[#DC2626] dark:text-[#E5484D] hover:bg-[#DC2626]/10 ${TRANSITION_CLS} text-left`}
                >
                  <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              ) : (
                <Link
                  href="/login"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                >
                  <LogIn
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="text-[#737373] dark:text-[#85858B]"
                  />
                  <span>Sign in</span>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <DashboardContext.Provider value={contextValue}>
      <div className="flex h-screen w-screen overflow-hidden bg-white dark:bg-[#141415] text-[#171717] dark:text-[#EDEDED] font-sans antialiased selection:bg-[#0D99FF]/20">
        {/* Desktop Sidebar */}
        <aside className="hidden md:block w-[244px] shrink-0 border-r border-[#E4E4E7] dark:border-[#27272A]">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-[260px] max-w-[82vw] h-full border-r border-[#E4E4E7] dark:border-[#27272A]">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex flex-1 min-w-0 flex-col overflow-hidden bg-white dark:bg-[#141415]">
          {/* Mobile Top Bar */}
          <header className="flex md:hidden h-14 shrink-0 items-center justify-between border-b border-[#E4E4E7] dark:border-[#27272A] px-4 bg-[#F4F4F5] dark:bg-[#0F0F10]">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className={`flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] text-[#171717] dark:text-[#EDEDED] ${TRANSITION_CLS}`}
            >
              <Menu size={16} strokeWidth={1.5} />
            </button>
            <span className="text-sm font-medium text-[#171717] dark:text-[#EDEDED] truncate">
              {title || workspaceName}
            </span>
            <div className="w-9" />
          </header>

          <main className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1400px] px-6 py-6 md:px-8 md:py-8">
              {(title || actions) && (
                <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      {title && (
                        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[#171717] dark:text-[#EDEDED]">
                          {title}
                        </h1>
                      )}
                      {badge}
                    </div>
                    {subtitle && (
                      <p className="mt-1 text-sm text-[#525252] dark:text-[#A1A1A6]">
                        {subtitle}
                      </p>
                    )}
                  </div>
                  {actions && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {actions}
                    </div>
                  )}
                </div>
              )}

              {children}
            </div>
          </main>
        </div>

        {/* Desktop App Modal (Two-pane platform selector inspired by Rive modal) */}
        {desktopAppOpen && (() => {
          const platforms = [
            {
              id: "mac-arm",
              name: "macOS (Apple Silicon)",
              arch: "M1 – M4 · .dmg",
              Icon: Cpu,
              toast: "Preparing Anchor for macOS Apple Silicon (.dmg)",
            },
            {
              id: "mac-intel",
              name: "macOS (Intel)",
              arch: "x86_64 · .dmg",
              Icon: Laptop,
              toast: "Preparing Anchor for macOS Intel (.dmg)",
            },
            {
              id: "win-x64",
              name: "Windows 11 / 10",
              arch: "64-bit · .exe",
              Icon: Monitor,
              toast: "Preparing Anchor for Windows x64 (.exe)",
            },
            {
              id: "linux",
              name: "Linux Desktop",
              arch: "AppImage · x64",
              Icon: Terminal,
              toast: "Preparing Anchor for Linux (.AppImage)",
            },
          ];
          const chosen =
            platforms.find((p) => p.id === desktopPlatform) || platforms[0];

          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
              role="dialog"
              aria-modal="true"
              aria-label="Download Desktop App"
              onClick={() => setDesktopAppOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-[700px] overflow-hidden rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#171717] dark:text-[#EDEDED] shadow-2xl"
              >
                <button
                  type="button"
                  onClick={() => setDesktopAppOpen(false)}
                  aria-label="Close"
                  className={`absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-[#737373] hover:text-[#171717] dark:text-[#85858B] dark:hover:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                >
                  <X size={16} strokeWidth={1.6} />
                </button>

                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left: Platform choice cards */}
                  <div className="md:col-span-6 p-6">
                    <h2 className="text-base font-semibold tracking-tight text-[#171717] dark:text-[#EDEDED]">
                      Supported platforms
                    </h2>
                    <p className="mt-1 text-xs text-[#737373] dark:text-[#85858B]">
                      Choose your operating system installer for Anchor Desktop.
                    </p>

                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5">
                      {platforms.map(({ id, name, arch, Icon }) => {
                        const selected = id === desktopPlatform;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setDesktopPlatform(id)}
                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left ${TRANSITION_CLS} ${selected
                              ? "border-[#0D99FF] bg-[#0D99FF]/[0.07] dark:bg-[#0D99FF]/[0.12]"
                              : "border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] hover:border-[#D4D4D8] dark:hover:border-[#3F3F46]"
                              }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${selected
                                  ? "border-[#0D99FF]/40 bg-[#0D99FF]/15 text-[#0D99FF]"
                                  : "border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#525252] dark:text-[#A1A1A6]"
                                  }`}
                              >
                                <Icon size={15} strokeWidth={1.6} />
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                                  {name}
                                </div>
                                <div className="font-mono text-[11px] text-[#737373] dark:text-[#85858B]">
                                  {arch}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`h-4 w-4 shrink-0 rounded-full border flex items-center justify-center ${selected
                                ? "border-[#0D99FF] bg-[#0D99FF] text-white"
                                : "border-[#D4D4D8] dark:border-[#3F3F46]"
                                }`}
                            >
                              {selected && <Check size={10} strokeWidth={2.5} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: App Callout & Primary Download Action */}
                  <div className="md:col-span-6 flex flex-col justify-between border-t md:border-t-0 md:border-l border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-6">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0D99FF]">
                        Anchor Desktop · v2.4
                      </div>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight text-[#171717] dark:text-[#EDEDED]">
                        Design without limits
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                        Run Anchor natively with hardware-accelerated rendering, offline editing, and automatic system font discovery.
                      </p>

                      <div className="mt-5 space-y-2.5 text-xs text-[#525252] dark:text-[#A1A1A6]">
                        <div className="flex items-center gap-2.5">
                          <Zap size={14} className="shrink-0 text-[#10B981]" />
                          <span>60fps native viewport & zero browser chrome</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <HardDrive size={14} className="shrink-0 text-[#0D99FF]" />
                          <span>Offline autosave with automatic cloud sync</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopAppOpen(false);
                          showToast(chosen.toast);
                        }}
                        className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0D99FF] text-[13px] font-semibold text-white hover:bg-[#007BE5] active:scale-[0.98] ${TRANSITION_CLS}`}
                      >
                        <Download size={15} strokeWidth={1.7} />
                        <span>Download {chosen.name}</span>
                      </button>
                      <Link
                        href="/learn"
                        onClick={() => setDesktopAppOpen(false)}
                        className={`flex h-9 w-full items-center justify-center rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS}`}
                      >
                        View keyboard shortcuts & release notes
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Upgrade Dialog */}
        {upgradeOpen && (
          <UpgradeDialog
            planId={effectivePlanId}
            onPlanChange={handlePlanUpdate}
            onClose={() => setUpgradeOpen(false)}
          />
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-full border border-[#27272A] dark:border-[#E4E4E7] bg-[#171717] dark:bg-[#EDEDED] px-4 py-2 text-xs font-medium text-white dark:text-[#141415] shadow-[0_8px_24px_rgba(0,0,0,0.16)]"
          >
            <Check
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[#4CC38A] dark:text-[#16A34A]"
            />
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    </DashboardContext.Provider>
  );
}
