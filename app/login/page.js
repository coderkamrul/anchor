"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { motion } from "motion/react";
import { useSession } from "@/lib/auth";
import ThemeToggleButton from "@/components/ThemeToggleButton";

const TRANSITION_CLS =
  "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]";

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

const heroContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.2,
    },
  },
};

const heroItemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut" },
  },
};

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, configured, emailConfigured, googleConfigured, refresh } =
    useSession();

  const initialView =
    searchParams.get("view") === "signup"
      ? "signup"
      : searchParams.get("view") === "otp"
        ? "otp"
        : "login";

  // "login" | "signup" | "otp" | "forgot"
  const [view, setView] = useState(initialView);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState(() => searchParams.get("email") || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Signup OTP state
  const [signupOtpSent, setSignupOtpSent] = useState(false);
  const [signupCode, setSignupCode] = useState("");

  // Magic Code OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [code, setCode] = useState("");

  // Forgot Password state
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => searchParams.get("error"));
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const paramView = searchParams.get("view");
    if (paramView === "signup" || paramView === "login" || paramView === "otp") {
      setView(paramView);
    }
    const emailParam = searchParams.get("email");
    if (emailParam) {
      setEmail((prev) => prev || emailParam);
    }
    const errParam = searchParams.get("error");
    if (errParam) setError(errParam);
  }, [searchParams]);

  const postAuthTarget = (() => {
    const nextParam = searchParams.get("next");
    if (nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")) {
      return nextParam;
    }
    const inviteParam = searchParams.get("invite");
    if (inviteParam) {
      return `/invite?token=${encodeURIComponent(inviteParam)}`;
    }
    return "/dashboard";
  })();

  useEffect(() => {
    if (configured && status === "signed-in") {
      router.replace(postAuthTarget);
    }
  }, [configured, status, router, postAuthTarget]);

  const switchView = (nextView) => {
    setView(nextView);
    setError(null);
    setMessage(null);
    setSignupOtpSent(false);
    setSignupCode("");
    setOtpSent(false);
    setCode("");
    setResetOtpSent(false);
    setResetCode("");
  };

  const handleGoogleAuth = () => {
    setError(null);
    setMessage(null);
    if (!configured) {
      setError("Cloud sign-in is currently unavailable.");
      return;
    }
    if (!googleConfigured) {
      setError(
        "Google sign-in is not enabled yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local.",
      );
      return;
    }
    window.location.href = `/api/auth/google/start?mode=${view === "signup" ? "signup" : "login"}`;
  };

  const sendSignupVerification = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), purpose: "signup" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to send verification code");
      }
      setSignupOtpSent(true);
      setMessage(`Verification code sent to ${email.trim()}.`);
    } catch (err) {
      setError(err.message || "Failed to send verification code");
    } finally {
      setBusy(false);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (!configured || busy) return;

    if (!signupOtpSent) {
      await sendSignupVerification();
      return;
    }

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          code: signupCode.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not verify email and create account");
      }
      await refresh();
      router.replace(postAuthTarget);
    } catch (err) {
      setError(err.message || "Could not verify email and create account");
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Invalid email or password");
      }
      await refresh();
      router.replace(postAuthTarget);
    } catch (err) {
      setError(err.message || "Sign in failed");
    } finally {
      setBusy(false);
    }
  };

  const sendOtpCode = async (e) => {
    e.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), purpose: "login" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to send verification code");
      }
      setOtpSent(true);
      setMessage(`One-time code sent to ${email.trim()}.`);
    } catch (err) {
      setError(err.message || "Failed to send verification code");
    } finally {
      setBusy(false);
    }
  };

  const verifyOtpCode = async (e) => {
    e.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Verification failed");
      }
      await refresh();
      router.replace(postAuthTarget);
    } catch (err) {
      setError(err.message || "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  const sendResetCode = async (e) => {
    if (e) e.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), purpose: "reset" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to send reset code");
      }
      setResetOtpSent(true);
      setMessage(`Reset code sent to ${email.trim()}.`);
    } catch (err) {
      setError(err.message || "Failed to send reset code");
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordResetSubmit = async (e) => {
    e.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: resetCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Could not reset password");
      }
      await refresh();
      router.replace("/dashboard");
    } catch (err) {
      setError(err.message || "Could not reset password");
    } finally {
      setBusy(false);
    }
  };

  const heroCopy =
    view === "signup"
      ? {
          heading: "Join Anchor",
          subtitle: "Follow these 3 quick phases to activate your space.",
          steps: [
            { num: 1, text: "Register your identity", active: !signupOtpSent },
            { num: 2, text: "Verify your email", active: signupOtpSent },
            { num: 3, text: "Configure your studio", active: false },
          ],
        }
      : view === "forgot"
        ? {
            heading: "Reset Access",
            subtitle: "Follow these steps to recover your workspace safely.",
            steps: [
              { num: 1, text: "Request reset code", active: !resetOtpSent },
              { num: 2, text: "Enter code & new password", active: resetOtpSent },
              { num: 3, text: "Return to your workspace", active: false },
            ],
          }
        : {
            heading: "Anchor Studio",
            subtitle: "Sign in cleanly to pick up your artboards and tokens.",
            steps: [
              { num: 1, text: "Authenticate your account", active: true },
              { num: 2, text: "Sync files & snapshots", active: false },
              { num: 3, text: "Design at vector speed", active: false },
            ],
          };

  return (
    <main className="flex min-h-screen w-full bg-white dark:bg-black text-[#111111] dark:text-white font-sans antialiased selection:bg-[#10B981]/30 p-2 lg:h-screen lg:overflow-hidden lg:p-4 transition-colors duration-300">
      {/* Left Column: Hero & Pure Background Video (Matches Aurora reference cleanly with no overlay) */}
      <section className="relative hidden lg:flex w-[52%] flex-col items-center justify-end pb-28 xl:pb-32 px-12 rounded-3xl overflow-hidden shadow-2xl h-full">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
        >
          <source
            src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260506_081238_406ed0e3-5d83-436e-a512-0bbff7ec5b95.mp4"
            type="video/mp4"
          />
        </video>

        <motion.div
          key={view + String(signupOtpSent) + String(resetOtpSent)}
          variants={heroContainerVariants}
          initial="hidden"
          animate="visible"
          className="relative z-10 w-full max-w-xs space-y-8 text-center"
        >
          <motion.div
            variants={heroItemVariants}
            className="flex items-center justify-center gap-2.5"
          >
            <img
              src="/brand-logo-dark.png"
              alt="Anchor"
              className="h-7 w-7 rounded-lg object-cover shadow-sm"
            />
            <span className="text-xl font-semibold tracking-tight text-white">
              Anchor
            </span>
          </motion.div>

          <motion.div variants={heroItemVariants} className="space-y-3">
            <h2 className="text-4xl font-medium tracking-tight text-white whitespace-nowrap">
              {heroCopy.heading}
            </h2>
            <p className="text-white/60 text-sm leading-relaxed px-4">
              {heroCopy.subtitle}
            </p>
          </motion.div>

          <motion.div variants={heroItemVariants} className="space-y-3 text-left">
            {heroCopy.steps.map((s) => (
              <StepItem
                key={s.num}
                number={s.num}
                text={s.text}
                active={s.active}
              />
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* Right Column: Clean Minimal Form */}
      <section className="flex-1 flex flex-col py-4 px-4 sm:px-10 lg:px-14 xl:px-20 overflow-y-auto lg:overflow-hidden">
        {/* Top Row: Back to Home + Single Light/Dark Toggle */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <Link
            href="/"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-black/60 dark:text-white/60 hover:bg-black/5 dark:hover:bg-white/10 hover:text-black dark:hover:text-white ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
          >
            <ArrowLeft size={15} strokeWidth={1.6} aria-hidden="true" />
            <span>Back to home</span>
          </Link>

          <ThemeToggleButton />
        </div>

        {/* Vertically Centered Form Body */}
        <div className="flex-1 flex flex-col items-center justify-center py-8 lg:py-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="w-full max-w-md space-y-6"
          >
            {/* Mobile Logo */}
            <div className="flex lg:hidden items-center justify-center gap-2.5">
              <img
                src="/brand-logo-light.png"
                alt="Anchor"
                className="h-8 w-8 rounded-lg object-cover block dark:hidden"
              />
              <img
                src="/brand-logo-dark.png"
                alt="Anchor"
                className="h-8 w-8 rounded-lg object-cover hidden dark:block"
              />
              <span className="text-xl font-semibold tracking-tight">Anchor</span>
            </div>

            {status === "loading" ? (
              <div className="py-12 text-center text-xs text-black/50 dark:text-white/40">
                Loading session
              </div>
            ) : !configured ? (
              <div className="rounded-2xl bg-[#F4F4F5] dark:bg-[#1A1A1A] p-6 space-y-4 text-center">
                <h1 className="text-xl font-medium tracking-tight">
                  Local Workspace Ready
                </h1>
                <p className="text-sm text-black/60 dark:text-white/50">
                  Cloud accounts are currently unavailable. Continue directly in your workspace.
                </p>
                <Link
                  href="/dashboard"
                  className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-black dark:bg-white text-sm font-semibold text-white dark:text-black hover:opacity-90"
                >
                  Open workspace
                </Link>
              </div>
            ) : (
              <>
                {/* Centered Heading Block matching Aurora reference */}
                <div className="text-center space-y-1.5">
                  <h1 className="text-3xl font-medium tracking-tight text-black dark:text-white">
                    {view === "signup"
                      ? signupOtpSent
                        ? "Verify Your Email"
                        : "Create New Profile"
                      : view === "forgot"
                        ? "Reset Password"
                        : view === "otp"
                          ? "Magic Code Login"
                          : "Sign In to Anchor"}
                  </h1>
                  <p className="text-sm text-black/50 dark:text-white/40">
                    {view === "signup"
                      ? signupOtpSent
                        ? `Enter the 6-digit code sent to ${email.trim()}.`
                        : "Input your basic details to verify your email and begin."
                      : view === "forgot"
                        ? resetOtpSent
                          ? `Enter the reset code sent to ${email.trim()} and choose a new password.`
                          : "Enter your account email to receive a 6-digit reset code."
                        : view === "otp"
                          ? "Enter your email to receive a 6-digit one-time code."
                          : "Input your credentials or continue quickly with Google."}
                  </p>
                </div>

                {/* Google Quick Sign Up / Sign In + OR Divider */}
                {(view === "login" || (view === "signup" && !signupOtpSent)) && (
                  <>
                    <SocialButton
                      icon={<GoogleIcon />}
                      label={
                        view === "signup"
                          ? "Continue with Google"
                          : "Continue with Google"
                      }
                      onClick={handleGoogleAuth}
                    />

                    <div className="relative flex items-center">
                      <div className="w-full border-t border-black/10 dark:border-white/10" />
                      <span className="shrink-0 bg-white dark:bg-black px-4 text-xs font-medium text-black/40 dark:text-white/40 uppercase tracking-widest">
                        Or
                      </span>
                      <div className="w-full border-t border-black/10 dark:border-white/10" />
                    </div>
                  </>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400"
                  >
                    {error}
                  </div>
                )}

                {message && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#047857] dark:text-[#34D399]"
                  >
                    {message}
                  </div>
                )}

                {/* SIGN UP FORM */}
                {view === "signup" && (
                  <form onSubmit={handleSignupSubmit} className="space-y-4">
                    {!signupOtpSent ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <InputGroup
                            id="signup-first-name"
                            label="First Name"
                            placeholder="ex. Alex"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            autoComplete="given-name"
                            required
                          />
                          <InputGroup
                            id="signup-last-name"
                            label="Last Name"
                            placeholder="ex. Sterling"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            autoComplete="family-name"
                            required
                          />
                        </div>

                        <InputGroup
                          id="signup-email"
                          label="Email"
                          type="email"
                          placeholder="ex. alex@studio.design"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          required
                        />

                        <div className="space-y-1.5">
                          <label
                            htmlFor="signup-password"
                            className="block text-sm font-medium text-black dark:text-white"
                          >
                            Password
                          </label>
                          <div className="relative">
                            <input
                              id="signup-password"
                              type={showPassword ? "text" : "password"}
                              autoComplete="new-password"
                              minLength={8}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Secure your account"
                              className="w-full bg-[#F4F4F5] dark:bg-[#1A1A1A] border-none rounded-xl h-11 pl-4 pr-11 text-sm text-black dark:text-white placeholder:text-black/30 dark:placeholder:text-white/20 outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? "Hide password" : "Show password"}
                              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white"
                            >
                              {showPassword ? (
                                <EyeOff size={16} strokeWidth={1.6} />
                              ) : (
                                <Eye size={16} strokeWidth={1.6} />
                              )}
                            </button>
                          </div>
                          <p className="text-[11px] text-black/45 dark:text-white/40">
                            Requires at least 8 symbols.
                          </p>
                        </div>

                        <button
                          type="submit"
                          disabled={
                            busy ||
                            !firstName.trim() ||
                            !lastName.trim() ||
                            !email.trim() ||
                            password.length < 8
                          }
                          className={`w-full h-12 mt-2 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          {busy ? "Sending Verification Code" : "Create Account"}
                        </button>
                      </>
                    ) : (
                      <>
                        <InputGroup
                          id="signup-otp-code"
                          label="Verification Code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          autoFocus
                          value={signupCode}
                          onChange={(e) =>
                            setSignupCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                          placeholder="123456"
                          extraClass="font-mono tracking-[0.35em] text-center text-base"
                        />

                        <button
                          type="submit"
                          disabled={busy || signupCode.trim().length < 6}
                          className={`w-full h-12 mt-2 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          {busy ? "Verifying Account" : "Verify & Create Account"}
                        </button>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={sendSignupVerification}
                            className="text-black/70 dark:text-white/70 hover:underline"
                          >
                            Resend code
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setSignupOtpSent(false);
                              setSignupCode("");
                              setError(null);
                              setMessage(null);
                            }}
                            className="text-black/50 dark:text-white/50 hover:underline"
                          >
                            Edit details
                          </button>
                        </div>
                      </>
                    )}

                    <p className="pt-1 text-center text-xs text-black/50 dark:text-white/45">
                      Member of the studio?{" "}
                      <button
                        type="button"
                        onClick={() => switchView("login")}
                        className="font-medium text-black dark:text-white hover:underline"
                      >
                        Log in
                      </button>
                    </p>
                  </form>
                )}

                {/* SIGN IN FORM */}
                {view === "login" && (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <InputGroup
                      id="login-email"
                      label="Email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      autoFocus
                      required
                    />

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="text-sm font-medium text-black dark:text-white"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => switchView("forgot")}
                          className="text-xs text-black/55 dark:text-white/55 hover:text-black dark:hover:text-white hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full bg-[#F4F4F5] dark:bg-[#1A1A1A] border-none rounded-xl h-11 pl-4 pr-11 text-sm text-black dark:text-white placeholder:text-black/30 dark:placeholder:text-white/20 outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white"
                        >
                          {showPassword ? (
                            <EyeOff size={16} strokeWidth={1.6} />
                          ) : (
                            <Eye size={16} strokeWidth={1.6} />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy || !email.trim() || !password}
                      className={`w-full h-12 mt-2 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                    >
                      {busy ? "Signing In" : "Sign In"}
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-1 text-xs text-black/50 dark:text-white/45">
                      <button
                        type="button"
                        onClick={() => switchView("otp")}
                        className="hover:text-black dark:hover:text-white hover:underline"
                      >
                        Sign in with Magic Code
                      </button>
                      <span>
                        Need an account?{" "}
                        <button
                          type="button"
                          onClick={() => switchView("signup")}
                          className="font-medium text-black dark:text-white hover:underline"
                        >
                          Sign up
                        </button>
                      </span>
                    </div>
                  </form>
                )}

                {/* MAGIC CODE VIEW */}
                {view === "otp" && (
                  <>
                    {!otpSent ? (
                      <form onSubmit={sendOtpCode} className="space-y-4">
                        {!emailConfigured && (
                          <p className="rounded-xl bg-[#F4F4F5] dark:bg-[#1A1A1A] px-4 py-3 text-xs text-black/60 dark:text-white/60">
                            One-time email codes are currently unavailable. Please sign in with your password.
                          </p>
                        )}
                        <InputGroup
                          id="otp-email"
                          label="Email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          autoFocus
                          required
                        />
                        <button
                          type="submit"
                          disabled={busy || !email.trim()}
                          className={`w-full h-12 inline-flex items-center justify-center gap-2 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          <Mail size={16} strokeWidth={1.7} />
                          <span>{busy ? "Sending Code" : "Send 6-Digit Code"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => switchView("login")}
                          className="block w-full text-center text-xs text-black/55 dark:text-white/55 hover:underline"
                        >
                          Back to password sign in
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={verifyOtpCode} className="space-y-4">
                        <InputGroup
                          id="otp-code"
                          label="One-Time Code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          autoFocus
                          value={code}
                          onChange={(e) =>
                            setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                          placeholder="123456"
                          extraClass="font-mono tracking-[0.35em] text-center text-base"
                        />
                        <button
                          type="submit"
                          disabled={busy || code.trim().length < 6}
                          className={`w-full h-12 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          {busy ? "Verifying" : "Sign In"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setCode("");
                            setError(null);
                            setMessage(null);
                          }}
                          className="block w-full text-center text-xs text-black/55 dark:text-white/55 hover:underline"
                        >
                          Use a different email
                        </button>
                      </form>
                    )}
                  </>
                )}

                {/* FORGOT PASSWORD VIEW */}
                {view === "forgot" && (
                  <>
                    {!resetOtpSent ? (
                      <form onSubmit={sendResetCode} className="space-y-4">
                        <InputGroup
                          id="reset-email"
                          label="Account Email"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          autoComplete="email"
                          autoFocus
                          required
                        />

                        <button
                          type="submit"
                          disabled={busy || !email.trim()}
                          className={`w-full h-12 inline-flex items-center justify-center gap-2 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          <KeyRound size={16} strokeWidth={1.7} />
                          <span>{busy ? "Sending Reset Code" : "Send Reset Code"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => switchView("login")}
                          className="block w-full text-center text-xs text-black/55 dark:text-white/55 hover:underline"
                        >
                          Back to sign in
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                        <InputGroup
                          id="reset-code"
                          label="6-Digit Reset Code"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          required
                          autoFocus
                          value={resetCode}
                          onChange={(e) =>
                            setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                          placeholder="123456"
                          extraClass="font-mono tracking-[0.35em] text-center text-base"
                        />

                        <div className="space-y-1.5">
                          <label
                            htmlFor="reset-new-password"
                            className="block text-sm font-medium text-black dark:text-white"
                          >
                            New Password
                          </label>
                          <div className="relative">
                            <input
                              id="reset-new-password"
                              type={showNewPassword ? "text" : "password"}
                              autoComplete="new-password"
                              minLength={8}
                              required
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Secure your account"
                              className="w-full bg-[#F4F4F5] dark:bg-[#1A1A1A] border-none rounded-xl h-11 pl-4 pr-11 text-sm text-black dark:text-white placeholder:text-black/30 dark:placeholder:text-white/20 outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((v) => !v)}
                              aria-label={
                                showNewPassword ? "Hide password" : "Show password"
                              }
                              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-black/40 dark:text-white/40 hover:text-black dark:hover:text-white"
                            >
                              {showNewPassword ? (
                                <EyeOff size={16} strokeWidth={1.6} />
                              ) : (
                                <Eye size={16} strokeWidth={1.6} />
                              )}
                            </button>
                          </div>
                          <p className="text-[11px] text-black/45 dark:text-white/40">
                            Requires at least 8 symbols.
                          </p>
                        </div>

                        <button
                          type="submit"
                          disabled={
                            busy || resetCode.trim().length < 6 || newPassword.length < 8
                          }
                          className={`w-full h-12 bg-black dark:bg-white text-white dark:text-black text-sm font-semibold rounded-xl hover:opacity-90 active:scale-[0.98] disabled:opacity-40 ${TRANSITION_CLS}`}
                        >
                          {busy ? "Updating Password" : "Reset Password & Sign In"}
                        </button>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => sendResetCode()}
                            className="text-black/70 dark:text-white/70 hover:underline"
                          >
                            Resend code
                          </button>
                          <button
                            type="button"
                            onClick={() => switchView("login")}
                            className="text-black/50 dark:text-white/50 hover:underline"
                          >
                            Back to sign in
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </>
            )}
          </motion.div>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white dark:bg-black" />}>
      <AuthPageInner />
    </Suspense>
  );
}

function StepItem({ number, text, active = false }) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all ${active
        ? "bg-white text-black border border-white"
        : "bg-[#1A1A1A] text-white border-none"
        }`}
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${active ? "bg-black text-white" : "bg-white/10 text-white/40"
          }`}
      >
        {number}
      </span>
      <span>{text}</span>
    </div>
  );
}

function SocialButton({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-transparent border border-black/10 dark:border-white/10 text-sm font-medium text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/5 active:scale-[0.99] ${TRANSITION_CLS} focus-visible:outline-2 focus-visible:outline-[#0D99FF]`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function InputGroup({
  id,
  label,
  placeholder,
  type = "text",
  extraClass = "",
  ...rest
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-black dark:text-white"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        className={`w-full bg-[#F4F4F5] dark:bg-[#1A1A1A] border-none rounded-xl h-11 px-4 text-sm text-black dark:text-white placeholder:text-black/30 dark:placeholder:text-white/20 outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20 ${extraClass}`}
        {...rest}
      />
    </div>
  );
}
