"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ThemeSwitcher from "../components/ThemeSwitcher";

function LoginForm() {
  const searchParams = useSearchParams();
  const expired = searchParams.get("expired") === "1";
  const loggedOut = searchParams.get("loggedOut") === "1";
  const rawNext = searchParams.get("next") || "/dashboard";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Invalid username or password.");
        setLoading(false);
        return;
      }

      window.location.assign(nextPath);
    } catch {
      setError("Unable to reach server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen w-full flex flex-col justify-between p-4 sm:p-6">
      <div className="flex justify-end">
        <ThemeSwitcher />
      </div>

      <div className="w-full max-w-sm mx-auto my-auto py-8">
        <div className="rounded-2xl border bg-surface p-6 sm:p-7 shadow-2xl space-y-5">
          {/* Brand header */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent text-accent-ink flex items-center justify-center shadow-sm shrink-0">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight leading-tight">Lot Tracker</h1>
              <p className="text-xs text-muted">Sign in with your personal account</p>
            </div>
          </div>

          {expired && (
            <div className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">
              Your 1-hour session expired automatically. Please sign in again.
            </div>
          )}

          {loggedOut && !expired && (
            <div className="rounded-lg border border-ok/30 bg-ok-soft px-3 py-2 text-xs text-ok">
              You have been signed out.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Username</label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                className="w-full border rounded-lg px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full border rounded-lg pl-3 pr-14 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-muted hover:text-ink px-1"
                >
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-danger rounded-lg bg-danger-soft border border-danger/25 px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !username.trim() || !password}
              className="w-full rounded-lg bg-accent text-accent-ink py-2.5 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-[11px] text-subtle text-center leading-relaxed">
            Sessions auto-logout after 1 hour. All entries &amp; edits are attributed to your account in Daily Logs.
          </p>
        </div>
      </div>

      <p className="text-center text-[11px] text-subtle">Lot Tracker · Inventory Console</p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center text-sm text-muted">
          Loading sign-in...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
