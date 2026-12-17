"use client";

import { useEffect, useState } from "react";

export default function EditPasswordGate({
  title,
  description,
  confirmLabel = "Unlock",
  danger = false,
  onUnlocked,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onUnlocked: (password: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/verify-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Incorrect edit password.");
        setChecking(false);
        return;
      }

      await onUnlocked(password);
    } catch {
      setError("Could not verify password. Try again.");
      setChecking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-xl border bg-surface text-ink p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                danger ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"
              }`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-semibold leading-tight">{title}</h2>
              <p className="text-xs text-muted mt-1 leading-relaxed">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-sm text-muted hover:text-ink px-1.5 py-0.5 rounded"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Edit Password</label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                required
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter edit password"
                className="w-full border rounded-lg pl-3 pr-14 py-2 text-sm"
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

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-soft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={checking || !password}
              className={`rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50 ${
                danger
                  ? "bg-danger text-white hover:opacity-90"
                  : "bg-accent text-accent-ink hover:opacity-90"
              }`}
            >
              {checking ? "Verifying..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
