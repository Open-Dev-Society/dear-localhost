"use client";
import { rememberCampaign } from "@/lib/acquisition";
import { SITE_CONFIG } from "@/lib/constants";

import React, { useState } from "react";
import Link from "next/link";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Github,
  Mail,
  Eye,
  EyeOff,
  ArrowLeft,
  LockKeyhole,
  AtSign,
} from "lucide-react";

export function LoginClient({
  better,
  providers,
  configured,
  local,
  showProviderSetup = false,
  signup,
  nextPath,
  initialError,
}: {
  better: boolean;
  providers: { google: boolean; github: boolean; magic: boolean };
  configured: boolean;
  local: boolean;
  showProviderSetup?: boolean;
  signup: boolean;
  nextPath: string;
  initialError?: string;
}) {
  const [mode, setMode] = useState<"signin" | "signup" | "magic">(signup ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  React.useEffect(() => setReady(true), []);
  const disabled = !ready || !configured || busy;
  const guestPath = /^\/(admin|saved|login)(?:[/?#]|$)/.test(nextPath)
    ? "/"
    : nextPath.split("#")[0];
  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    initialError ? "Authentication could not be completed. Please try again." : "",
  );

  async function authRequest(path: string, body: Record<string, unknown>) {
    const response = await fetch("/api/auth/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, callbackURL: new URL(nextPath, location.origin).href }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result)
      throw new Error(result?.message || "Couldn’t complete sign-in. Please try again.");
    return result;
  }

  const handleOAuth = async (provider: "github" | "google") => {
    if (!configured || busy) return;
    setError("");
    setBusy(true);
    try {
      if (better) {
        const result = await authRequest("sign-in/social", {
          provider,
          disableRedirect: true,
          errorCallbackURL:
            location.origin + "/login?error=oauth&next=" + encodeURIComponent(nextPath),
        });
        if (!result.url) throw new Error("The provider is unavailable.");
        location.assign(result.url);
        return;
      }
      const supabase = createSupabaseBrowserClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl },
      });
      if (oauthErr) throw oauthErr;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "OAuth sign-in failed.");
      setBusy(false);
    }
  };

  async function completeSignup(signedIn: boolean) {
    try {
      const source =
        rememberCampaign(new URLSearchParams(location.search)) ||
        (nextPath.startsWith("/agents") ? "agents" : "account");
      let ref = new URLSearchParams(location.search).get("ref");
      try {
        ref = sessionStorage.getItem("dispatch:referral") || ref;
      } catch {}
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source, ref }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setError(
        "Your account was created, but the newsletter signup failed. Try again on the newsletter page.",
      );
      setMessage(signedIn ? "You’re signed in." : "Check your email to confirm your account.");
      return;
    }
    if (signedIn) location.replace(nextPath);
    else setMessage("Check your email to confirm your account and continue.");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured || busy) return;
    setError("");
    setMessage("");
    setBusy(true);

    try {
      if (better) {
        if (mode === "magic") {
          await authRequest("sign-in/magic-link", { email: email.trim() });
          setMessage("Check your inbox for your one-time sign-in link.");
        } else if (mode === "signup") {
          const data = await authRequest("sign-up/email", {
            email: email.trim(),
            password,
            name: username.trim().toLowerCase(),
          });
          await completeSignup(Boolean(data.token));
        } else {
          await authRequest("sign-in/email", { email: email.trim(), password });
          location.replace(nextPath);
        }
        return;
      }
      if (local) {
        const response = await fetch("/api/auth/local", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, username, email, password }),
        });
        if (!response.ok) throw new Error((await response.json()).error);
        if (mode === "signup") await completeSignup(true);
        else location.replace(nextPath);
        return;
      }
      const supabase = createSupabaseBrowserClient();
      if (mode === "magic") {
        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: callbackUrl },
        });
        if (otpErr) throw otpErr;
        setMessage("Check your inbox for your one-click sign-in link.");
      } else if (mode === "signup") {
        const cleanUser = username
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "_");
        if (cleanUser.length < 3) {
          throw new Error("Username must be at least 3 letters, numbers, or underscores.");
        }
        const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: { preferred_username: cleanUser, full_name: cleanUser },
          },
        });
        if (signUpErr) throw signUpErr;
        await completeSignup(!!data.session);
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        location.replace(nextPath);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  };

  const [visible, setVisible] = useState(false);
  const creating = mode === "signup";
  const magic = mode === "magic";
  function switchMode(value: typeof mode) {
    setError("");
    setMessage("");
    setVisible(false);
    setPassword("");
    setMode(value);
    const url = new URL(location.href);
    url.searchParams.delete("error");
    if (value === "signup") url.searchParams.set("mode", "signup");
    else url.searchParams.delete("mode");
    window.history.replaceState(null, "", url);
  }
  const title = magic ? "Check your inbox" : creating ? "Create your account" : "Welcome back";
  const context = nextPath.startsWith("/agents")
    ? "Manage API keys for your personal agent."
    : nextPath.startsWith("/admin")
      ? "Sign in with your publisher account."
      : nextPath.startsWith("/saved")
        ? "Pick up where you left off with your saved stories."
        : null;
  return (
    <>
      <Link href={guestPath} className="auth-guest">
        <ArrowLeft size={15} aria-hidden />
        {message ? "Continue" : "Continue as a guest"}
      </Link>
      <div className="auth-form">
        <h1>
          {magic && !message ? "Email me a link" : title}
          <span>.</span>
        </h1>
        <p className="auth-subtitle">
          {magic
            ? "Use a one-time link to sign in without a password."
            : context ||
              (creating
                ? "Join discussions, save stories and get The Friday Merge."
                : "Sign in to save stories and join the conversation.")}
        </p>
        {!configured && (
          <p className="auth-notice">
            Sign-in is unavailable on this server. You can still read the newsletter and browse
            discussions.
          </p>
        )}
        {!magic &&
          (providers.google ||
            providers.github ||
            local ||
            showProviderSetup) && (
            <>
              <div className="auth-social">
                {(["google", "github"] as const).map((provider) => {
                  const name = provider === "google" ? "Google" : "GitHub";
                  if (!providers[provider] && !showProviderSetup) return null;
                  return (
                    <button
                      key={provider}
                      type="button"
                      className="auth-button auth-github"
                      aria-label={"Continue with " + name}
                      disabled={disabled || !providers[provider]}
                      onClick={() => handleOAuth(provider)}
                    >
                      {provider === "github" ? (
                        <Github size={19} />
                      ) : (
                        <svg aria-hidden viewBox="0 0 24 24" width="18" height="18">
                          <path
                            fill="#4285f4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
                          />
                          <path
                            fill="#34a853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.99.66-2.25 1.05-3.72 1.05-2.86 0-5.29-1.93-6.16-4.53H2.16v2.84A11 11 0 0 0 12 23Z"
                          />
                          <path
                            fill="#fbbc05"
                            d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.16a11 11 0 0 0 0 9.88Z"
                          />
                          <path
                            fill="#ea4335"
                            d="M12 5.37c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.84 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"
                          />
                        </svg>
                      )}
                      {name}
                    </button>
                  );
                })}
              </div>
              {showProviderSetup &&
                (!providers.google || !providers.github) && (
                  <p className="auth-provider-note">
                    Add GOOGLE_CLIENT_ID / GITHUB_CLIENT_ID credentials in environment settings to
                    enable OAuth sign-in.
                  </p>
                )}
              <div className="auth-or">or use email</div>
            </>
          )}
        <form aria-busy={!ready || busy} onSubmit={handleSubmit}>
          {creating && (
            <label htmlFor="login-username">
              Username
              <span className="auth-field">
                <AtSign />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  pattern="[a-zA-Z0-9_]{3,24}"
                  title="3–24 letters, numbers or underscores"
                  placeholder="your_username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={disabled}
                />
              </span>
            </label>
          )}
          <label htmlFor="login-email">
            Email address
            <span className="auth-field">
              <Mail />
              <input
                required
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={disabled}
              />
            </span>
          </label>
          {!magic && (
            <div>
              <label htmlFor="login-password">Password</label>
              <div className="auth-field">
                <LockKeyhole />
                <input
                  required
                  minLength={8}
                  id="login-password"
                  type={visible ? "text" : "password"}
                  autoComplete={creating ? "new-password" : "current-password"}
                  placeholder={creating ? "At least 8 characters" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={disabled}
                />
                <button
                  className="icon-btn"
                  disabled={disabled}
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Hide password" : "Show password"}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
          )}
          {creating && (
            <p id="signup-newsletter">
              Email signup includes {SITE_CONFIG.newsletterName} every Friday. Unsubscribe anytime.
            </p>
          )}
          {error && (
            <p className="auth-feedback text-delta-down" role="alert">
              <AlertCircle />
              {error}
            </p>
          )}
          {message && (
            <p className="auth-feedback text-delta-up" role="status">
              <CheckCircle2 />
              {message}
            </p>
          )}
          <button
            className="auth-button auth-submit"
            type="submit"
            aria-describedby={creating ? "signup-newsletter" : undefined}
            disabled={disabled}
          >
            {busy
              ? "Working…"
              : magic
                ? "Send magic link"
                : creating
                  ? "Create free account"
                  : "Sign in"}
            <ArrowRight size={17} />
          </button>
        </form>
        {providers.magic && !creating && (
          <button
            className="auth-magic"
            disabled={!ready || busy}
            onClick={() => switchMode(magic ? "signin" : "magic")}
          >
            {magic ? "Sign in with a password" : "Email me a magic link"}
          </button>
        )}
        <div className="auth-mode">
          {creating ? "Already have an account?" : "New to Dear Localhost?"}{" "}
          <button
            disabled={!ready || busy}
            onClick={() => switchMode(creating ? "signin" : "signup")}
          >
            {creating ? "Sign in" : "Sign up free"}
          </button>
        </div>
        {local && (
          <p className="auth-local">Local preview · Use a test email and a unique password.</p>
        )}
      </div>
    </>
  );
}
