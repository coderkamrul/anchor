"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Mail, ShieldCheck, Users, AlertTriangle, ArrowRight, Loader2 } from "lucide-react";

function InviteAcceptInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const memberId = searchParams.get("member") || "";
  const token = searchParams.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [acceptedResult, setAcceptedResult] = useState(null);

  const currentInvitePath = useMemo(() => {
    const qs = new URLSearchParams();
    if (memberId) qs.set("member", memberId);
    if (token) qs.set("token", token);
    const query = qs.toString();
    return query ? `/invite?${query}` : "/invite";
  }, [memberId, token]);

  const loadInvite = useCallback(async () => {
    if (!token) {
      setInviteInfo({
        valid: false,
        error: "This invitation link is incomplete or missing a token.",
      });
      setLoading(false);
      return;
    }

    setLoading(true);
    setActionError("");
    try {
      const qs = new URLSearchParams({ token });
      if (memberId) qs.set("member", memberId);
      const res = await fetch(`/api/cloud/team/accept?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      setInviteInfo(data);
    } catch {
      setInviteInfo({
        valid: false,
        error: "Could not verify your invitation right now. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [memberId, token]);

  useEffect(() => {
    loadInvite();
  }, [loadInvite]);

  const handleAccept = async () => {
    setSubmitting(true);
    setActionError("");
    try {
      const res = await fetch("/api/cloud/team/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, token, action: "accept" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error || "Could not accept invitation.");
        return;
      }
      setAcceptedResult(data);
    } catch {
      setActionError("Network error while accepting invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    setSubmitting(true);
    setActionError("");
    try {
      const res = await fetch("/api/cloud/team/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, token, action: "decline" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setActionError(data.error || "Could not decline invitation.");
        return;
      }
      router.replace("/dashboard");
    } catch {
      setActionError("Network error while declining invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccount = async () => {
    setSubmitting(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    } finally {
      const loginQs = new URLSearchParams();
      if (inviteInfo?.invitedEmail) loginQs.set("email", inviteInfo.invitedEmail);
      loginQs.set("next", currentInvitePath);
      router.push(`/login?${loginQs.toString()}`);
    }
  };

  const loginHref = useMemo(() => {
    const qs = new URLSearchParams();
    if (inviteInfo?.invitedEmail) qs.set("email", inviteInfo.invitedEmail);
    qs.set("next", currentInvitePath);
    return `/login?${qs.toString()}`;
  }, [inviteInfo?.invitedEmail, currentInvitePath]);

  const signupHref = useMemo(() => {
    const qs = new URLSearchParams({ view: "signup" });
    if (inviteInfo?.invitedEmail) qs.set("email", inviteInfo.invitedEmail);
    qs.set("next", currentInvitePath);
    return `/login?${qs.toString()}`;
  }, [inviteInfo?.invitedEmail, currentInvitePath]);

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121216] shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white text-black font-bold text-xs">
              A
            </span>
            <span>Anchor Studio</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
            <Users className="w-3.5 h-3.5" />
            Team Invite
          </span>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
              <p className="text-sm text-zinc-400">Verifying your workspace invitation…</p>
            </div>
          ) : !inviteInfo?.valid ? (
            <div className="space-y-4">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-white">Invitation unavailable</h1>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  {inviteInfo?.error || "This workspace invitation is invalid or has expired."}
                </p>
              </div>
              <div className="pt-2 flex items-center gap-2">
                <Link
                  href="/dashboard"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition"
                >
                  Go to Dashboard
                </Link>
              </div>
            </div>
          ) : acceptedResult ? (
            <div className="space-y-4">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-white">
                  Joined {acceptedResult.workspaceName || inviteInfo.workspaceName}
                </h1>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  You now have{" "}
                  <span className="font-medium text-zinc-200">{acceptedResult.role || inviteInfo.role}</span>{" "}
                  access. Files shared with the team will appear in your dashboard.
                </p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                <Link
                  href="/dashboard"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition"
                >
                  Open Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/team"
                  className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition"
                >
                  View Team
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Workspace Invitation
                </p>
                <h1 className="mt-1 text-xl font-semibold text-white">
                  Join {inviteInfo.workspaceName}
                </h1>
                <p className="mt-1.5 text-sm text-zinc-400 leading-relaxed">
                  <span className="text-zinc-200 font-medium">{inviteInfo.inviterName}</span>{" "}
                  invited you to collaborate in{" "}
                  <span className="text-zinc-200 font-medium">{inviteInfo.workspaceName}</span> as{" "}
                  <span className="inline-flex items-center rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-medium text-white">
                    {inviteInfo.role}
                  </span>
                  .
                </p>
              </div>

              {inviteInfo.invitedEmail ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-zinc-300">
                  <Mail className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span>
                    Invited email: <strong className="text-white">{inviteInfo.invitedEmail}</strong>
                  </span>
                </div>
              ) : null}

              {actionError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  {actionError}
                </div>
              ) : null}

              {!inviteInfo.viewerEmail ? (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-zinc-400">
                    Sign in or create an account to accept this team invitation.
                  </p>
                  <Link
                    href={loginHref}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition"
                  >
                    Sign in to Accept
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href={signupHref}
                    className="inline-flex w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition"
                  >
                    Create Account
                  </Link>
                </div>
              ) : inviteInfo.isOwner ? (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>You are already the owner of {inviteInfo.workspaceName}.</span>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href="/team"
                      className="inline-flex flex-1 items-center justify-center rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition"
                    >
                      Manage Team
                    </Link>
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/10 transition"
                    >
                      Dashboard
                    </Link>
                  </div>
                </div>
              ) : inviteInfo.emailMismatch ? (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200 leading-relaxed">
                    You are currently signed in as <strong>{inviteInfo.viewerEmail}</strong>, but
                    this invitation was sent to <strong>{inviteInfo.invitedEmail}</strong>.
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchAccount}
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition disabled:opacity-50"
                  >
                    Switch Account & Sign in
                  </button>
                </div>
              ) : inviteInfo.status === "Active" ? (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                    You have already accepted this invitation as{" "}
                    <strong>{inviteInfo.viewerEmail}</strong>.
                  </div>
                  <Link
                    href="/dashboard"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition"
                  >
                    Open Dashboard
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs text-zinc-400">
                    Signed in as <strong className="text-zinc-200">{inviteInfo.viewerEmail}</strong>
                  </p>
                  <button
                    type="button"
                    onClick={handleAccept}
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-zinc-200 transition disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Joining workspace…
                      </>
                    ) : (
                      <>
                        Accept Invitation
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  {inviteInfo.isMemberTargeted ? (
                    <button
                      type="button"
                      onClick={handleDecline}
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/10 transition disabled:opacity-50"
                    >
                      Decline Invitation
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0a0a0c] text-zinc-400 flex items-center justify-center text-sm">
          Loading invitation…
        </div>
      }
    >
      <InviteAcceptInner />
    </Suspense>
  );
}
