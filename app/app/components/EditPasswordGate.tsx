"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { AppDialog } from "./ModalShell";

export default function EditPasswordGate({
  title = "Unlock Edit Mode",
  description = "Enter the edit password once to unlock parcel/sale edits, remnant short-close, sale voiding, and payment reversals for 60 minutes.",
  confirmLabel = "Unlock Edit Mode",
  danger = false,
  onUnlocked,
  onClose,
}: {
  title?: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  onUnlocked: (expiresAt: number) => void | Promise<void>;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChecking(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/edit-mode", {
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

      await onUnlocked(typeof data.expiresAt === "number" ? data.expiresAt : Date.now() + 3_600_000);
    } catch {
      setError("Could not verify password. Try again.");
      setChecking(false);
    }
  }

  return (
    <AppDialog
      open
      elevated
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      maxWidth="max-w-sm"
    >
      <div className="flex items-start gap-3 mb-4">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            danger ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"
          }`}
        >
          <Lock className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-tight">{title}</h2>
          <p className="text-xs text-muted mt-1 leading-relaxed">{description}</p>
        </div>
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
    </AppDialog>
  );
}
