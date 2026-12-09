"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  Moon,
  Shield,
  ShieldAlert,
  Sun,
  Trash2,
  User,
  X,
} from "lucide-react";
import DashboardShell, {
  useDashboard,
  WORKSPACE_NAME_KEY,
} from "@/components/dashboard/DashboardShell";
import { signOut, useSession } from "@/lib/auth";
import { planOf } from "@/lib/plans";
import { useThemeMode } from "@/lib/theme-mode";
import {
  DEFAULT_AI_SETTINGS,
  getActiveKeysForProvider,
  AI_PROVIDERS,
  loadAiSettings,
  saveAiSettings,
  saveAiSettingsToDb,
  syncAiSettingsWithDb,
} from "@/lib/ai-models";
import AiSettingsModal from "@/components/AiSettingsModal";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

function SettingsContent() {
  const router = useRouter();
  const {
    status,
    configured,
    emailConfigured,
    googleConfigured,
    user,
    refresh,
  } = useSession();
  const { resolvedTheme, mounted, toggleTheme } = useThemeMode();
  const { showToast, openUpgrade, planId, workspaceName } = useDashboard();

  const [displayNameInput, setDisplayNameInput] = useState(user?.name || "");
  const [savingName, setSavingName] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const [workspaceInput, setWorkspaceInput] = useState(workspaceName);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [aiSettings, setAiSettings] = useState(DEFAULT_AI_SETTINGS);
  const [aiKeysModalOpen, setAiKeysModalOpen] = useState(false);

  useEffect(() => {
    setAiSettings(loadAiSettings());
    if (status === "loading") return;
    let cancelled = false;
    syncAiSettingsWithDb().then(({ settings: synced }) => {
      if (!cancelled && synced) setAiSettings(synced);
    });
    return () => {
      cancelled = true;
    };
  }, [status, user?.id]);

  const totalActiveAiKeys = AI_PROVIDERS.reduce(
    (sum, prov) => sum + getActiveKeysForProvider(aiSettings, prov.id).length,
    0,
  );

  const handleUpdateAiSettings = (next) => {
    const prevOwner = aiSettings?.ownerUserId || user?.id || null;
    const enriched =
      next && typeof next === "object" && !next.ownerUserId && prevOwner
        ? { ...next, ownerUserId: prevOwner }
        : next;
    const saved = saveAiSettings(enriched);
    setAiSettings(saved);
    void saveAiSettingsToDb(saved);
  };

  useEffect(() => {
    setDisplayNameInput(user?.name || "");
  }, [user?.name]);

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.avatarUrl]);

  useEffect(() => {
    setWorkspaceInput(workspaceName);
  }, [workspaceName]);

  const currentPlan = planOf(planId);
  const isSignedIn = configured && status === "signed-in";
  const isDark = mounted ? resolvedTheme === "dark" : false;
  const resolvedLabel = isDark ? "Dark" : "Light";

  const avatarInitial = (
    user?.name?.charAt(0) ||
    user?.email?.charAt(0) ||
    "A"
  ).toUpperCase();

  const handleSaveDisplayName = async (e) => {
    e.preventDefault();
    const trimmed = displayNameInput.trim();
    if (!trimmed || !isSignedIn || savingName) return;
    setSavingName(true);
    try {
      const res = await fetch("/api/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not update display name");
      }
      await refresh();
      showToast("Display name updated");
    } catch (err) {
      showToast(err.message || "Could not update display name");
    } finally {
      setSavingName(false);
    }
  };

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !isSignedIn || savingAvatar) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("Image must be 5 MB or smaller");
      return;
    }

    setSavingAvatar(true);
    try {
      let nextAvatarUrl = null;
      try {
        const form = new FormData();
        form.append("file", file, file.name || "avatar.png");
        form.append("id", `avatar-${user?.id || "user"}-${Date.now().toString(36)}`);
        form.append("projectId", "profile");
        const up = await fetch("/api/assets", { method: "POST", body: form });
        if (up.ok) {
          const upJson = await up.json().catch(() => null);
          if (upJson?.url) nextAvatarUrl = upJson.url;
        }
      } catch {}

      if (!nextAvatarUrl) {
        // Resize to compact 256x256 PNG/JPEG data URL fallback when R2 is unavailable
        nextAvatarUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("Could not read image"));
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Invalid image"));
            img.onload = () => {
              const maxSide = 256;
              const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
              const w = Math.max(1, Math.round(img.width * scale));
              const h = Math.max(1, Math.round(img.height * scale));
              const canvas = document.createElement("canvas");
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL("image/webp", 0.88));
            };
            img.src = String(reader.result || "");
          };
          reader.readAsDataURL(file);
        });
      }

      const res = await fetch("/api/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: nextAvatarUrl }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not update profile picture");
      }
      await refresh();
      showToast("Profile picture updated");
    } catch (err) {
      showToast(err.message || "Could not update profile picture");
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!isSignedIn || savingAvatar || !user?.avatarUrl) return;
    setSavingAvatar(true);
    try {
      const res = await fetch("/api/auth/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarUrl: null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not remove profile picture");
      }
      await refresh();
      showToast("Profile picture removed");
    } catch (err) {
      showToast(err.message || "Could not remove profile picture");
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveWorkspaceName = async (e) => {
    e.preventDefault();
    const trimmed = workspaceInput.trim();
    if (!trimmed) {
      showToast("Workspace name cannot be empty");
      return;
    }
    if (configured) {
      if (!isSignedIn) {
        showToast("Sign in to save your workspace name to Cloudflare");
        return;
      }
      if (savingWorkspace) return;
      setSavingWorkspace(true);
      try {
        const res = await fetch("/api/cloud/workspace", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Could not save workspace name");
        }
        const savedName = data?.workspace?.name || trimmed;
        window.dispatchEvent(
          new CustomEvent("canvastool:workspace-updated", {
            detail: { name: savedName },
          }),
        );
        showToast("Workspace name saved");
      } catch (err) {
        showToast(err.message || "Could not save workspace name");
      } finally {
        setSavingWorkspace(false);
      }
      return;
    }
    try {
      window.localStorage.setItem(WORKSPACE_NAME_KEY, trimmed);
      window.dispatchEvent(
        new CustomEvent("canvastool:workspace-updated", {
          detail: { name: trimmed },
        }),
      );
      showToast("Workspace name saved");
    } catch {
      showToast("Could not save workspace name");
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login");
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!isSignedIn || deletingAccount) return;
    if (deleteConfirmText.trim() !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm');
      return;
    }

    setDeletingAccount(true);
    setDeleteError(null);
    try {
      const res = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not delete account");
      }
      await refresh();
      setDeleteModalOpen(false);
      router.replace("/");
    } catch (err) {
      setDeleteError(err.message || "Could not delete account");
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="grid w-full grid-cols-1 items-start gap-6 xl:grid-cols-12">
      {/* Left Primary Column (8/12) */}
      <div className="space-y-6 xl:col-span-8">
        {/* 1. Account & Workspace Identity */}
        <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] dark:border-[#27272A] px-6 py-4">
            <div className="flex items-center gap-3 min-w-0">
              {isSignedIn && user?.avatarUrl && !avatarImgError ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name || "Profile"}
                  onError={() => setAvatarImgError(true)}
                  className="h-10 w-10 shrink-0 rounded-full object-cover border border-[#E4E4E7] dark:border-[#27272A]"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-sm font-semibold text-[#047857] dark:text-[#34D399]">
                  {isSignedIn ? avatarInitial : <User size={16} />}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
                    {status === "loading"
                      ? "Loading account..."
                      : user?.name || user?.email || "Local Designer"}
                  </h2>
                  {isSignedIn && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-medium text-[#047857] dark:text-[#34D399]">
                      <CheckCircle2 size={11} />
                      Verified
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[#737373] dark:text-[#85858B]">
                  {user?.email || "Sign in to sync your profile and cloud files"}
                </p>
              </div>
            </div>

            {isSignedIn ? (
              <button
                type="button"
                onClick={handleSignOut}
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
              >
                <LogOut size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : (
              <Link
                href="/login"
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
              >
                <LogIn size={15} strokeWidth={1.6} aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            )}
          </div>

          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] bg-white dark:bg-[#141415]">
            {isSignedIn && (
              <div className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-5">
                  <span className="block text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                    Profile picture
                  </span>
                  <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                    Shown on your public Showcase profile and collaborations.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-7">
                  {user?.avatarUrl && !avatarImgError ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name || "Profile"}
                      onError={() => setAvatarImgError(true)}
                      className="h-11 w-11 shrink-0 rounded-full object-cover border border-[#E4E4E7] dark:border-[#27272A]"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#10B981]/15 text-sm font-semibold text-[#047857] dark:text-[#34D399]">
                      {avatarInitial}
                    </div>
                  )}
                  <label
                    className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] cursor-pointer ${savingAvatar ? "opacity-50 pointer-events-none" : ""} ${TRANSITION_CLS}`}
                  >
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={handleAvatarFileChange}
                      disabled={savingAvatar}
                      className="sr-only"
                    />
                    <span>{savingAvatar ? "Uploading..." : "Upload photo"}</span>
                  </label>
                  {user?.avatarUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={savingAvatar}
                      className={`h-9 rounded-lg px-3 text-[13px] font-medium text-[#737373] dark:text-[#85858B] hover:text-[#DC2626] dark:hover:text-[#F87171] disabled:opacity-40 ${TRANSITION_CLS}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}

            {isSignedIn && (
              <form
                onSubmit={handleSaveDisplayName}
                className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-5">
                  <label
                    htmlFor="display-name-input"
                    className="block text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]"
                  >
                    Display name
                  </label>
                  <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                    Visible on your profile menu and collaborations.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 sm:col-span-7">
                  <input
                    id="display-name-input"
                    type="text"
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    placeholder="Your name"
                    maxLength={80}
                    className={`h-9 min-w-0 flex-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3 text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none focus:border-[#0D99FF] ${TRANSITION_CLS}`}
                  />
                  <button
                    type="submit"
                    disabled={
                      savingName ||
                      !displayNameInput.trim() ||
                      displayNameInput.trim() === (user?.name || "")
                    }
                    className={`h-9 shrink-0 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 disabled:opacity-40 ${TRANSITION_CLS}`}
                  >
                    {savingName ? "Saving" : "Save"}
                  </button>
                </div>
              </form>
            )}

            <form
              onSubmit={handleSaveWorkspaceName}
              className="grid grid-cols-1 gap-4 px-6 py-5 sm:grid-cols-12 sm:items-center"
            >
              <div className="sm:col-span-5">
                <label
                  htmlFor="workspace-name-input"
                  className="block text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]"
                >
                  Workspace name
                </label>
                <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                  Shown across sidebar navigation and team invites.
                </p>
              </div>
              <div className="flex items-center gap-2.5 sm:col-span-7">
                <input
                  id="workspace-name-input"
                  type="text"
                  value={workspaceInput}
                  onChange={(e) => setWorkspaceInput(e.target.value)}
                  placeholder="Anchor Studio"
                  maxLength={64}
                  className={`h-9 min-w-0 flex-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3 text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none focus:border-[#0D99FF] ${TRANSITION_CLS}`}
                />
                <button
                  type="submit"
                  disabled={
                    savingWorkspace ||
                    !workspaceInput.trim() ||
                    workspaceInput.trim() === workspaceName
                  }
                  className={`h-9 shrink-0 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 disabled:opacity-40 ${TRANSITION_CLS}`}
                >
                  {savingWorkspace ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* 2. Interface & Preferences */}
        <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] overflow-hidden">
          <div className="border-b border-[#E4E4E7] dark:border-[#27272A] px-6 py-4">
            <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
              Appearance & Security
            </h2>
            <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
              Customize interface theme and account recovery options.
            </p>
          </div>

          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] bg-white dark:bg-[#141415]">
            {/* Theme Row */}
            <div className="flex items-center justify-between gap-6 px-6 py-5">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  Interface theme
                </div>
                <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                  Switch between Light and Dark workspace chrome. Canvas artboards preserve their document colors.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                onClick={() => {
                  const next = isDark ? "light" : "dark";
                  toggleTheme();
                  showToast(`Theme set to ${next === "dark" ? "Dark" : "Light"}`);
                }}
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#0D99FF] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
              >
                {isDark ? (
                  <Sun size={15} strokeWidth={1.6} aria-hidden="true" />
                ) : (
                  <Moon size={15} strokeWidth={1.6} aria-hidden="true" />
                )}
                <span>{resolvedLabel} mode</span>
              </button>
            </div>

            {/* Password Recovery Row */}
            <div className="flex items-center justify-between gap-6 px-6 py-5">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  Password & Sign-In Methods
                </div>
                <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                  Reset your password via 6-digit email verification or manage sign-in sessions.
                </p>
              </div>
              <Link
                href="/login"
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#EAEAEA] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
              >
                <KeyRound size={14} strokeWidth={1.6} aria-hidden="true" />
                <span>Manage access</span>
              </Link>
            </div>

            {/* AI Provider API Keys Row */}
            <div className="flex items-center justify-between gap-6 px-6 py-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  <span>AI Providers &amp; API Keys</span>
                  {isSignedIn && (
                    <span className="inline-flex items-center rounded-full border border-[#16A34A]/25 bg-[#16A34A]/10 px-2 py-0.5 text-[10px] font-medium text-[#16A34A] dark:border-[#4CC38A]/25 dark:bg-[#4CC38A]/10 dark:text-[#4CC38A]">
                      Database synced
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#737373] dark:text-[#85858B]">
                  {totalActiveAiKeys > 0
                    ? `${totalActiveAiKeys} active API ${totalActiveAiKeys === 1 ? "key" : "keys"} saved to your account.`
                    : "Add your OpenAI, Anthropic, Google, or OpenRouter keys to use the AI assistant across devices."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiKeysModalOpen(true)}
                className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] px-3.5 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#0D99FF] ${TRANSITION_CLS}`}
              >
                <KeyRound size={14} strokeWidth={1.6} aria-hidden="true" />
                <span>Manage keys</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. Danger Zone */}
        <section className="rounded-xl border border-[#DC2626]/25 dark:border-[#E5484D]/30 bg-[#DC2626]/[0.03] dark:bg-[#E5484D]/[0.05] px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/25 dark:border-[#E5484D]/30 bg-white dark:bg-[#141415] text-[#DC2626] dark:text-[#E5484D]">
                <ShieldAlert size={16} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  Delete account
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
                  Permanently erase your account, active sessions, and all cloud design files. This action cannot be undone.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!isSignedIn}
              onClick={() => {
                setDeleteConfirmText("");
                setDeleteError(null);
                setDeleteModalOpen(true);
              }}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#DC2626]/35 dark:border-[#E5484D]/40 bg-white dark:bg-[#141415] px-4 text-[13px] font-medium text-[#DC2626] dark:text-[#E5484D] hover:bg-[#DC2626] hover:text-white dark:hover:bg-[#E5484D] dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none ${TRANSITION_CLS}`}
            >
              <Trash2 size={14} strokeWidth={1.7} aria-hidden="true" />
              <span>Delete account</span>
            </button>
          </div>
          {!isSignedIn && configured && (
            <p className="mt-3 text-xs text-[#737373] dark:text-[#85858B]">
              Sign in to delete a cloud account.
            </p>
          )}
        </section>
      </div>

      {/* Right Context Column (4/12) */}
      <aside className="space-y-6 xl:col-span-4">
        {/* Plan & Quotas */}
        <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#0D99FF]">
                <Layers size={15} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-[14px] font-medium text-[#171717] dark:text-[#EDEDED]">
                  Plan & Quotas
                </h2>
                <p className="text-xs text-[#737373] dark:text-[#85858B]">
                  Active workspace tier
                </p>
              </div>
            </div>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-medium ${currentPlan.id === "pro"
                ? "bg-[#0D99FF]/15 text-[#0070C9] dark:text-[#0D99FF]"
                : "border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#232325] text-[#525252] dark:text-[#A1A1A6]"
                }`}
            >
              {currentPlan.name}
            </span>
          </div>

          <div className="mt-4 divide-y divide-[#E4E4E7] dark:divide-[#27272A] rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415]">
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">Documents</span>
              <span className="font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
                {Number.isFinite(currentPlan.maxFiles)
                  ? `${currentPlan.maxFiles} files`
                  : "Unlimited"}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">
                Version snapshots
              </span>
              <span className="font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
                {currentPlan.versionCap} per file
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">AI quota</span>
              <span className="font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
                {Number.isFinite(currentPlan.aiPerDay)
                  ? `${currentPlan.aiPerDay} / day`
                  : "Unlimited"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={openUpgrade}
            className={`mt-4 h-9 w-full rounded-lg bg-[#171717] dark:bg-[#EDEDED] text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 ${TRANSITION_CLS}`}
          >
            {currentPlan.id === "pro" ? "Manage plan" : "Upgrade to Pro"}
          </button>
        </section>

        {/* Session & Auth Status Overview */}
        <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] text-[#10B981]">
              <Shield size={15} strokeWidth={1.6} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[14px] font-medium text-[#171717] dark:text-[#EDEDED]">
                Account Security
              </h2>
              <p className="text-xs text-[#737373] dark:text-[#85858B]">
                Verified methods & access
              </p>
            </div>
          </div>

          <div className="mt-4 divide-y divide-[#E4E4E7] dark:divide-[#27272A] rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415]">
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">Session</span>
              <span className="font-medium text-[#171717] dark:text-[#EDEDED]">
                {isSignedIn ? "Active" : "Signed out"}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">
                Email verification
              </span>
              <span className="font-medium text-[#047857] dark:text-[#34D399]">
                {emailConfigured ? "Enabled" : "Disabled"}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
              <span className="text-[#525252] dark:text-[#A1A1A6]">
                Google Sign-In
              </span>
              <span className="font-medium text-[#047857] dark:text-[#34D399]">
                {googleConfigured ? "Enabled" : "Not configured"}
              </span>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-1.5 text-xs">
            <Link
              href="/team"
              className="flex items-center justify-between rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3.5 py-2 font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#D4D4D8] dark:hover:border-[#3F3F46]"
            >
              <span>Team & invitations</span>
              <ArrowUpRight size={14} className="text-[#737373]" />
            </Link>
            <Link
              href="/learn"
              className="flex items-center justify-between rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3.5 py-2 font-medium text-[#171717] dark:text-[#EDEDED] hover:border-[#D4D4D8] dark:hover:border-[#3F3F46]"
            >
              <span>Shortcuts & guides</span>
              <ArrowUpRight size={14} className="text-[#737373]" />
            </Link>
          </div>
        </section>
      </aside>

      <AiSettingsModal
        isOpen={aiKeysModalOpen}
        onClose={() => setAiKeysModalOpen(false)}
        settings={aiSettings}
        onUpdateSettings={handleUpdateAiSettings}
        isDbSynced={isSignedIn}
      />

      {/* Permanent Account Deletion Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => !deletingAccount && setDeleteModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            className="w-full max-w-md rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#DC2626] dark:text-[#E5484D]">
                <AlertTriangle size={18} strokeWidth={1.8} />
                <h3
                  id="delete-account-title"
                  className="text-base font-semibold text-[#171717] dark:text-[#EDEDED]"
                >
                  Permanently delete account?
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-[#737373] hover:bg-[#F4F4F5] dark:hover:bg-[#232325]"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-3 text-[13px] leading-relaxed text-[#525252] dark:text-[#A1A1A6]">
              This will permanently erase{" "}
              <span className="font-medium text-[#171717] dark:text-[#EDEDED]">
                {user?.email}
              </span>{" "}
              and all cloud files owned by this account.
            </p>

            <form onSubmit={handleDeleteAccount} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="delete-confirm-input"
                  className="block text-xs font-medium text-[#525252] dark:text-[#A1A1A6]"
                >
                  Type{" "}
                  <span className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">
                    DELETE
                  </span>{" "}
                  to confirm
                </label>
                <input
                  id="delete-confirm-input"
                  type="text"
                  autoFocus
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#141415] px-3 font-mono text-sm text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#DC2626]"
                />
              </div>

              {deleteError && (
                <p className="text-xs text-[#DC2626] dark:text-[#E5484D]">
                  {deleteError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={deletingAccount}
                  onClick={() => setDeleteModalOpen(false)}
                  className="h-9 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-4 text-[13px] font-medium text-[#525252] dark:text-[#A1A1A6] hover:bg-[#F4F4F5] dark:hover:bg-[#232325]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount || deleteConfirmText.trim() !== "DELETE"}
                  className="h-9 rounded-lg bg-[#DC2626] px-4 text-[13px] font-medium text-white hover:bg-[#B91C1C] disabled:opacity-40"
                >
                  {deletingAccount ? "Deleting..." : "Delete my account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <DashboardShell
      title="Settings"
      subtitle="Manage your profile, workspace identity, appearance, and account security"
    >
      <SettingsContent />
    </DashboardShell>
  );
}
