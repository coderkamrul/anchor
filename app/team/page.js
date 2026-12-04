"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Copy, Link2, Mail, RotateCw, Trash2, UserPlus, Users, X } from "lucide-react";
import DashboardShell, {
  useDashboard,
} from "@/components/dashboard/DashboardShell";
import { useSession } from "@/lib/auth";

const TEAM_STORAGE_KEY = "canvastool:team-members";
const INVITE_TOKEN_KEY = "canvastool:invite-token";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

function loadTeamMembers() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEAM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m) =>
        m &&
        typeof m.id === "string" &&
        typeof m.email === "string" &&
        (m.role === "Editor" || m.role === "Viewer")
    );
  } catch {
    return [];
  }
}

function saveTeamMembers(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEAM_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function getOrCreateInviteToken() {
  if (typeof window === "undefined") return "ws-k83f2a";
  try {
    const existing = window.localStorage.getItem(INVITE_TOKEN_KEY);
    if (existing && /^[a-z0-9-]+$/i.test(existing)) return existing;
    const generated = `ws-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(INVITE_TOKEN_KEY, generated);
    return generated;
  } catch {
    return "ws-k83f2a";
  }
}

function deriveNameFromEmail(email) {
  if (!email) return "Local Designer";
  const part = email.split("@")[0] || "";
  const cleaned = part.replace(/[0-9_.-]+/g, " ").trim();
  if (!cleaned) return "Designer";
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function formatInvitedDate(iso) {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Today";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function TeamContent() {
  const { user, configured, status } = useSession();
  const { showToast, workspaceName, search } = useDashboard();

  const [members, setMembers] = useState([]);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [joinedTeams, setJoinedTeams] = useState([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Editor");
  const [formError, setFormError] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteNotice, setInviteNotice] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [copiedMemberId, setCopiedMemberId] = useState(null);
  const [respondingInviteId, setRespondingInviteId] = useState(null);
  const [origin, setOrigin] = useState("https://anchor.design");
  const [inviteToken, setInviteToken] = useState("ws-k83f2a");
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (configured) {
      if (status !== "signed-in") {
        setMembers([]);
        setPendingInvites([]);
        setJoinedTeams([]);
        return;
      }
      fetch("/api/cloud/team", { cache: "no-store" })
        .then((res) => res.json().catch(() => null).then((data) => ({ res, data })))
        .then(({ res, data }) => {
          if (cancelled) return;
          if (res.ok && data) {
            if (Array.isArray(data.members)) setMembers(data.members);
            if (Array.isArray(data.pendingInvites)) setPendingInvites(data.pendingInvites);
            if (Array.isArray(data.joinedTeams)) setJoinedTeams(data.joinedTeams);
            if (data.inviteToken) setInviteToken(data.inviteToken);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    setMembers(loadTeamMembers());
    setPendingInvites([]);
    setJoinedTeams([]);
    setInviteToken(getOrCreateInviteToken());
    return () => {
      cancelled = true;
    };
  }, [configured, status]);

  const ownerEmail = user?.email || "designer@anchor.local";
  const ownerName = useMemo(() => {
    if (user?.name) return user.name;
    if (user?.user_metadata?.full_name) return user.user_metadata.full_name;
    return deriveNameFromEmail(user?.email);
  }, [user]);

  const inviteUrl = `${origin}/invite?token=${encodeURIComponent(inviteToken)}`;

  const handleInvite = async (e) => {
    e.preventDefault();
    const trimmed = inviteEmail.trim().toLowerCase();
    setFormError("");
    setInviteNotice(null);

    if (!isValidEmail(trimmed)) {
      setFormError("Enter a valid email address");
      return;
    }
    if (trimmed === ownerEmail.toLowerCase()) {
      setFormError("You are already the workspace owner");
      return;
    }
    if (members.some((m) => m.email.toLowerCase() === trimmed)) {
      setFormError("This member has already been invited");
      return;
    }

    if (configured) {
      if (status !== "signed-in") {
        setFormError("Sign in to invite team members to Cloudflare");
        return;
      }
      setInviting(true);
      try {
        const res = await fetch("/api/cloud/team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: trimmed, role: inviteRole }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.member) {
          setFormError(data?.error || "Could not send invite");
          return;
        }
        setMembers((prev) => [data.member, ...prev]);
        setInviteEmail("");
        if (data.emailSent) {
          setInviteNotice({
            type: "success",
            message: `Invitation email sent to ${trimmed} as ${inviteRole}.`,
            url: data.inviteUrl || "",
          });
          showToast(`Invite email sent to ${trimmed}`);
        } else {
          setInviteNotice({
            type: "warning",
            message: `Added ${trimmed} (${inviteRole}), but automatic email could not be delivered${data.emailError ? `: ${data.emailError}` : "."} Share this direct invite link with them:`,
            url: data.inviteUrl || inviteUrl,
          });
          showToast(`Added ${trimmed} — share direct invite link`);
        }
      } catch (err) {
        setFormError(err.message || "Could not send invite");
      } finally {
        setInviting(false);
      }
      return;
    }

    const nextMember = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      email: trimmed,
      name: deriveNameFromEmail(trimmed),
      role: inviteRole,
      status: "Pending",
      invitedAt: new Date().toISOString(),
    };

    const next = [nextMember, ...members];
    setMembers(next);
    saveTeamMembers(next);
    setInviteEmail("");
    showToast(`Invited ${trimmed} as ${inviteRole}`);
  };

  const handleRoleChange = async (id, nextRole) => {
    const prevMembers = members;
    const next = members.map((m) =>
      m.id === id ? { ...m, role: nextRole } : m
    );
    setMembers(next);

    if (configured) {
      try {
        const res = await fetch("/api/cloud/team", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, role: nextRole }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Could not update member role");
        }
        const updated = next.find((m) => m.id === id);
        if (updated) {
          showToast(`Updated ${updated.email} to ${nextRole}`);
        }
      } catch (err) {
        setMembers(prevMembers);
        showToast(err.message || "Could not update member role");
      }
      return;
    }

    saveTeamMembers(next);
    const updated = next.find((m) => m.id === id);
    if (updated) {
      showToast(`Updated ${updated.email} to ${nextRole}`);
    }
  };

  const handleRemove = async (id) => {
    const target = members.find((m) => m.id === id);
    const prevMembers = members;
    const next = members.filter((m) => m.id !== id);
    setMembers(next);

    if (configured) {
      try {
        const res = await fetch(`/api/cloud/team?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Could not remove member");
        }
        if (target) {
          showToast(`Removed ${target.email}`);
        }
      } catch (err) {
        setMembers(prevMembers);
        showToast(err.message || "Could not remove member");
      }
      return;
    }

    saveTeamMembers(next);
    if (target) {
      showToast(`Removed ${target.email}`);
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      showToast("Workspace invite link copied");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast("Could not copy invite link");
    }
  };

  const handleCopyMemberInviteLink = async (member) => {
    const directUrl = `${origin}/invite?member=${encodeURIComponent(member.id)}&token=${encodeURIComponent(inviteToken)}`;
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopiedMemberId(member.id);
      showToast(`Direct invite link copied for ${member.email}`);
      setTimeout(() => setCopiedMemberId(null), 2000);
    } catch {
      showToast("Could not copy invite link");
    }
  };

  const handleResendInvite = async (member) => {
    if (!configured) return;
    setResendingId(member.id);
    setInviteNotice(null);
    try {
      const res = await fetch("/api/cloud/team", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: member.id, action: "resend" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || "Could not resend invitation");
        return;
      }
      if (data?.emailSent) {
        setInviteNotice({
          type: "success",
          message: `Re-sent invitation email to ${member.email}.`,
          url: data.inviteUrl || "",
        });
        showToast(`Invitation email re-sent to ${member.email}`);
      } else {
        setInviteNotice({
          type: "warning",
          message: `Could not deliver email to ${member.email}${data?.emailError ? `: ${data.emailError}` : "."} Copy their direct invite link below:`,
          url:
            data?.inviteUrl ||
            `${origin}/invite?member=${encodeURIComponent(member.id)}&token=${encodeURIComponent(inviteToken)}`,
        });
        showToast("Email unavailable — direct invite link ready");
      }
    } catch (err) {
      showToast(err.message || "Could not resend invitation");
    } finally {
      setResendingId(null);
    }
  };

  const handleRespondToInvite = async (invite, action) => {
    setRespondingInviteId(invite.id);
    try {
      const res = await fetch("/api/cloud/team/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: invite.id,
          token: invite.inviteToken,
          action,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || `Could not ${action} invitation`);
        return;
      }
      setPendingInvites((prev) => prev.filter((item) => item.id !== invite.id));
      if (action === "accept") {
        setJoinedTeams((prev) => [
          {
            id: invite.id,
            ownerId: invite.ownerId,
            workspaceName: invite.workspaceName,
            ownerName: invite.inviterName,
            ownerEmail: invite.inviterEmail,
            role: invite.role,
            status: "Active",
            joinedAt: Date.now(),
          },
          ...prev,
        ]);
        showToast(`Joined ${invite.workspaceName}`);
      } else {
        showToast(`Declined invitation to ${invite.workspaceName}`);
      }
    } catch (err) {
      showToast(err.message || `Could not ${action} invitation`);
    } finally {
      setRespondingInviteId(null);
    }
  };

  const totalSeats = 1 + members.length;
  const activeCount = 1 + members.filter((m) => m.status === "Active").length;
  const pendingCount = members.filter((m) => m.status !== "Active").length;

  const ownerRow = useMemo(
    () => ({
      id: "owner",
      name: ownerName,
      email: ownerEmail,
      role: "Owner",
      status: "Active",
      joined:
        configured && status === "signed-in" ? "Active session" : "Local owner",
      isOwner: true,
    }),
    [ownerName, ownerEmail, configured, status]
  );

  const allRows = useMemo(() => {
    const combined = [
      ownerRow,
      ...members.map((m) => ({
        id: m.id,
        name: m.name || deriveNameFromEmail(m.email),
        email: m.email,
        role: m.role,
        status: m.status || "Pending",
        joined: formatInvitedDate(m.invitedAt),
        isOwner: false,
      })),
    ];
    const q = search.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q)
    );
  }, [ownerRow, members, search]);

  return (
    <div className="max-w-5xl space-y-6">
      {pendingInvites.length > 0 && (
        <section className="rounded-xl border border-[#0D99FF]/30 bg-[#0D99FF]/[0.06] dark:bg-[#0D99FF]/10 p-5">
          <div className="flex items-center gap-2">
            <Mail
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[#0D99FF]"
            />
            <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
              Pending workspace invitations ({pendingInvites.length})
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-[#525252] dark:text-[#A1A1A6]">
            Accept an invitation to access files shared with that team.
          </p>

          <div className="mt-3 space-y-2.5">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-col gap-3 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#171717] dark:text-[#EDEDED]">
                    {invite.workspaceName}
                  </div>
                  <div className="mt-0.5 text-xs text-[#525252] dark:text-[#A1A1A6]">
                    Invited by {invite.inviterName} as{" "}
                    <span className="font-medium text-[#171717] dark:text-[#EDEDED]">
                      {invite.role}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={respondingInviteId === invite.id}
                    onClick={() => handleRespondToInvite(invite, "decline")}
                    className={`inline-flex h-8 items-center gap-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-3 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] disabled:opacity-50 ${TRANSITION_CLS}`}
                  >
                    <X size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>Decline</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingInviteId === invite.id}
                    onClick={() => handleRespondToInvite(invite, "accept")}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md bg-[#171717] dark:bg-[#EDEDED] px-3 text-xs font-medium text-white dark:text-[#141415] hover:opacity-90 disabled:opacity-50 ${TRANSITION_CLS}`}
                  >
                    <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {respondingInviteId === invite.id ? "Joining…" : "Accept invite"}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Seat summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-4">
          <div className="text-xs text-[#525252] dark:text-[#A1A1A6]">
            Total seats
          </div>
          <div className="mt-1 text-2xl font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
            {totalSeats}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-4">
          <div className="text-xs text-[#525252] dark:text-[#A1A1A6]">
            Active members
          </div>
          <div className="mt-1 text-2xl font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
            {activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-4">
          <div className="text-xs text-[#525252] dark:text-[#A1A1A6]">
            Pending invites
          </div>
          <div className="mt-1 text-2xl font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
            {pendingCount}
          </div>
        </div>
      </div>

      {/* Invite member form + shareable link */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-5">
          <div className="flex items-center gap-2">
            <UserPlus
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[#525252] dark:text-[#A1A1A6]"
            />
            <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
              Invite member
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-[#525252] dark:text-[#A1A1A6]">
            Add collaborators to {workspaceName} with Editor or Viewer permissions.
          </p>

          <form
            onSubmit={handleInvite}
            noValidate
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 min-w-0">
              <label
                htmlFor="invite-email"
                className="block text-xs font-medium text-[#525252] dark:text-[#A1A1A6]"
              >
                Email address
              </label>
              <input
                id="invite-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value);
                  if (formError) setFormError("");
                }}
                placeholder="colleague@company.com"
                className={`mt-2 h-9 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3 text-[13px] text-[#171717] dark:text-[#EDEDED] placeholder-[#737373] dark:placeholder-[#85858B] outline-none focus:border-[#0D99FF] focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
              />
            </div>

            <div className="w-full sm:w-32">
              <label
                htmlFor="invite-role"
                className="block text-xs font-medium text-[#525252] dark:text-[#A1A1A6]"
              >
                Role
              </label>
              <select
                id="invite-role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className={`mt-2 h-9 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3 text-[13px] text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#0D99FF] focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
              >
                <option value="Editor">Editor</option>
                <option value="Viewer">Viewer</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={inviting}
              className={`h-9 shrink-0 rounded-lg bg-[#171717] dark:bg-[#EDEDED] px-4 text-[13px] font-medium text-white dark:text-[#141415] hover:opacity-90 disabled:opacity-50 ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF] focus-visible:outline-offset-2`}
            >
              {inviting ? "Sending…" : "Send invite"}
            </button>
          </form>

          {formError && (
            <p
              role="alert"
              className="mt-2 text-xs text-[#DC2626] dark:text-[#E5484D]"
            >
              {formError}
            </p>
          )}

          {inviteNotice && (
            <div
              className={`mt-3 rounded-lg border px-3 py-2.5 text-xs ${
                inviteNotice.type === "success"
                  ? "border-[#16A34A]/25 bg-[#16A34A]/10 text-[#15803D] dark:border-[#4CC38A]/25 dark:bg-[#4CC38A]/10 dark:text-[#4CC38A]"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
              }`}
            >
              <p>{inviteNotice.message}</p>
              {inviteNotice.url && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteNotice.url}
                    aria-label="Direct member invite link"
                    onClick={(e) => e.currentTarget.select()}
                    className="h-8 flex-1 min-w-0 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-2.5 text-[11px] font-mono text-[#171717] dark:text-[#EDEDED] outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(inviteNotice.url);
                        showToast("Direct invite link copied");
                      } catch {
                        showToast("Could not copy invite link");
                      }
                    }}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-2.5 text-[11px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] ${TRANSITION_CLS}`}
                  >
                    <Copy size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Copy link</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Link2
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-[#525252] dark:text-[#A1A1A6]"
              />
              <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
                Shareable invite link
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-[#525252] dark:text-[#A1A1A6]">
              Anyone with this link can join {workspaceName} after signing in.
            </p>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <input
              type="text"
              readOnly
              aria-label="Workspace invite link"
              value={inviteUrl}
              onClick={(e) => e.currentTarget.select()}
              className="h-9 flex-1 min-w-0 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415] px-3 font-mono text-xs text-[#525252] dark:text-[#A1A1A6] outline-none"
            />
            <button
              type="button"
              onClick={handleCopyInviteLink}
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#232325] px-3 text-[13px] font-medium text-[#171717] dark:text-[#EDEDED] hover:bg-[#EAEAEA] dark:hover:bg-[#2E2E32] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
            >
              {copiedLink ? (
                <>
                  <Check
                    size={16}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="text-[#16A34A] dark:text-[#4CC38A]"
                  />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Members & pending invites table */}
      <section aria-label="Members list">
        <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#141415]">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="h-9 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] text-xs font-medium text-[#525252] dark:text-[#A1A1A6]">
                <th className="px-4 font-medium">Member</th>
                <th className="px-4 font-medium">Role</th>
                <th className="px-4 font-medium">Status</th>
                <th className="px-4 font-medium">Joined</th>
                <th className="px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {allRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-[13px] text-[#525252] dark:text-[#A1A1A6]"
                  >
                    <div className="inline-flex flex-col items-center gap-2">
                      <Users
                        size={16}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className="text-[#737373] dark:text-[#85858B]"
                      />
                      <span>No members match your search</span>
                    </div>
                  </td>
                </tr>
              ) : (
                allRows.map((row) => (
                  <tr
                    key={row.id}
                    className={`h-12 hover:bg-[#FAFAFA] dark:hover:bg-[#19191B] ${TRANSITION_CLS}`}
                  >
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-medium ${
                            row.isOwner
                              ? "bg-[#0D99FF] text-white"
                              : "border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] text-[#171717] dark:text-[#EDEDED]"
                          }`}
                        >
                          {row.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#171717] dark:text-[#EDEDED]">
                            {row.name}
                          </div>
                          <div className="truncate text-xs text-[#525252] dark:text-[#A1A1A6]">
                            {row.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-2">
                      {row.isOwner ? (
                        <span className="inline-flex items-center rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] px-2 py-0.5 text-xs font-medium text-[#171717] dark:text-[#EDEDED]">
                          Owner
                        </span>
                      ) : (
                        <select
                          aria-label={`Role for ${row.email}`}
                          value={row.role}
                          onChange={(e) =>
                            handleRoleChange(row.id, e.target.value)
                          }
                          className={`h-8 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#19191B] px-2 text-xs font-medium text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#0D99FF] focus-visible:outline-2 focus-visible:outline-[#0D99FF] ${TRANSITION_CLS}`}
                        >
                          <option value="Editor">Editor</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      )}
                    </td>

                    <td className="px-4 py-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
                          row.status === "Active"
                            ? "border-[#16A34A]/25 bg-[#16A34A]/10 text-[#16A34A] dark:border-[#4CC38A]/25 dark:bg-[#4CC38A]/10 dark:text-[#4CC38A]"
                            : "border-[#E4E4E7] dark:border-[#27272A] bg-[#F4F4F5] dark:bg-[#232325] text-[#525252] dark:text-[#A1A1A6]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            row.status === "Active"
                              ? "bg-[#16A34A] dark:bg-[#4CC38A]"
                              : "bg-[#737373] dark:bg-[#85858B]"
                          }`}
                        />
                        <span>{row.status}</span>
                      </span>
                    </td>

                    <td className="px-4 py-2 text-xs text-[#525252] dark:text-[#A1A1A6] tabular-nums whitespace-nowrap">
                      {row.joined}
                    </td>

                    <td className="px-4 py-2 text-right">
                      {row.isOwner ? (
                        <span className="text-xs text-[#737373] dark:text-[#85858B]">
                          Workspace owner
                        </span>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1">
                          {configured && row.status !== "Active" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyMemberInviteLink(row)}
                                aria-label={`Copy invite link for ${row.email}`}
                                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#EDEDED] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
                              >
                                {copiedMemberId === row.id ? (
                                  <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                                ) : (
                                  <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                                )}
                                <span>{copiedMemberId === row.id ? "Copied" : "Link"}</span>
                              </button>
                              <button
                                type="button"
                                disabled={resendingId === row.id}
                                onClick={() => handleResendInvite(row)}
                                aria-label={`Resend invite email to ${row.email}`}
                                className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:bg-[#F4F4F5] dark:hover:bg-[#232325] hover:text-[#171717] dark:hover:text-[#EDEDED] disabled:opacity-50 ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
                              >
                                <RotateCw
                                  size={14}
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                  className={resendingId === row.id ? "animate-spin" : ""}
                                />
                                <span>{resendingId === row.id ? "Sending" : "Resend"}</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemove(row.id)}
                            aria-label={`Remove ${row.email}`}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[#525252] dark:text-[#A1A1A6] hover:bg-[#DC2626]/10 hover:text-[#DC2626] dark:hover:text-[#E5484D] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
                          >
                            <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {joinedTeams.length > 0 && (
        <section className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#19191B] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
            <h2 className="text-[15px] font-medium text-[#171717] dark:text-[#EDEDED]">
              Workspaces you belong to
            </h2>
            <p className="mt-0.5 text-xs text-[#525252] dark:text-[#A1A1A6]">
              Team files shared by these workspaces appear automatically on your dashboard.
            </p>
          </div>
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {joinedTeams.map((team) => (
              <div
                key={team.id}
                className="flex items-center justify-between px-5 py-3 text-[13px]"
              >
                <div>
                  <div className="font-medium text-[#171717] dark:text-[#EDEDED]">
                    {team.workspaceName}
                  </div>
                  <div className="text-xs text-[#525252] dark:text-[#A1A1A6]">
                    Owner: {team.ownerName}
                  </div>
                </div>
                <span className="inline-flex items-center rounded-md border border-[#16A34A]/25 bg-[#16A34A]/10 px-2 py-0.5 text-xs font-medium text-[#16A34A] dark:border-[#4CC38A]/25 dark:bg-[#4CC38A]/10 dark:text-[#4CC38A]">
                  {team.role}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function TeamPage() {
  return (
    <DashboardShell
      title="Team members"
      subtitle="Manage workspace members and their permissions"
    >
      <TeamContent />
    </DashboardShell>
  );
}
