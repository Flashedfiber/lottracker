"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Lock, Unlock } from "lucide-react";
import { toast } from "sonner";
import EditPasswordGate from "./EditPasswordGate";

const SYNC_STORAGE_KEY = "lt-edit-mode-sync";
const SYNC_CHANNEL = "lt-edit-mode";

export type EditModeContextValue = {
  editMode: boolean;
  loading: boolean;
  expiresAt: number | null;
  remainingMinutes: number;
  openUnlockModal: () => void;
  lockEditMode: (opts?: { silent?: boolean }) => Promise<void>;
  refreshStatus: () => Promise<void>;
  handleEditAuthError: (message?: string) => void;
};

const EditModeContext = createContext<EditModeContextValue | null>(null);

function calcRemainingMinutes(expiresAt: number | null): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / 60_000));
}

function notifyOtherTabs() {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.postMessage({ type: "sync", ts: Date.now() });
      ch.close();
    }
  } catch {}
  try {
    localStorage.setItem(SYNC_STORAGE_KEY, String(Date.now()));
  } catch {}
}

export function EditModeProvider({ children }: { children: React.ReactNode }) {
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingMinutes, setRemainingMinutes] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [unlockOpen, setUnlockOpen] = useState<boolean>(false);

  const applyServerState = useCallback((unlocked: boolean, nextExpiresAt: number | null) => {
    if (unlocked && typeof nextExpiresAt === "number") {
      const mins = calcRemainingMinutes(nextExpiresAt);
      if (mins > 0) {
        setExpiresAt(nextExpiresAt);
        setRemainingMinutes(mins);
        return;
      }
    }
    setExpiresAt(null);
    setRemainingMinutes(0);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/edit-mode", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      applyServerState(Boolean(data.unlocked), typeof data.expiresAt === "number" ? data.expiresAt : null);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [applyServerState]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/edit-mode", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        applyServerState(
          Boolean(data.unlocked),
          typeof data.expiresAt === "number" ? data.expiresAt : null
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyServerState]);

  // Sync across tabs & when returning to the tab.
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === SYNC_STORAGE_KEY) {
        refreshStatus();
      }
    }
    function onVisibility() {
      if (document.visibilityState === "visible") {
        refreshStatus();
      }
    }

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(SYNC_CHANNEL);
        channel.onmessage = () => {
          refreshStatus();
        };
      }
    } catch {}

    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
      channel?.close();
    };
  }, [refreshStatus]);

  // Countdown & auto-lock when session expires.
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => {
      const mins = calcRemainingMinutes(expiresAt);
      if (mins <= 0) {
        setExpiresAt(null);
        setRemainingMinutes(0);
        fetch("/api/auth/edit-mode", { method: "DELETE" }).catch(() => {});
        notifyOtherTabs();
        toast.info("Edit Mode auto-locked after 60 minutes.");
      } else {
        setRemainingMinutes(mins);
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const openUnlockModal = useCallback(() => {
    setUnlockOpen(true);
  }, []);

  const lockEditMode = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      await fetch("/api/auth/edit-mode", { method: "DELETE" });
    } catch {}
    setExpiresAt(null);
    setRemainingMinutes(0);
    notifyOtherTabs();
    if (!opts?.silent) {
      toast.info("Edit Mode locked.");
    }
  }, []);

  const handleEditAuthError = useCallback((message?: string) => {
    setExpiresAt(null);
    setRemainingMinutes(0);
    notifyOtherTabs();
    toast.error(message || "Edit Mode expired. Unlock Edit Mode to continue.");
    setUnlockOpen(true);
  }, []);

  const handleUnlocked = useCallback((nextExpiresAt: number) => {
    const mins = calcRemainingMinutes(nextExpiresAt);
    setExpiresAt(nextExpiresAt);
    setRemainingMinutes(Math.max(1, mins));
    setUnlockOpen(false);
    notifyOtherTabs();
    toast.success("Edit Mode unlocked — edits & remnant closing enabled without re-entering password.");
  }, []);

  const editMode = expiresAt !== null && remainingMinutes > 0;

  const value = useMemo<EditModeContextValue>(
    () => ({
      editMode,
      loading,
      expiresAt,
      remainingMinutes,
      openUnlockModal,
      lockEditMode,
      refreshStatus,
      handleEditAuthError,
    }),
    [
      editMode,
      loading,
      expiresAt,
      remainingMinutes,
      openUnlockModal,
      lockEditMode,
      refreshStatus,
      handleEditAuthError,
    ]
  );

  return (
    <EditModeContext.Provider value={value}>
      {children}
      {unlockOpen && (
        <EditPasswordGate
          onUnlocked={handleUnlocked}
          onClose={() => setUnlockOpen(false)}
        />
      )}
    </EditModeContext.Provider>
  );
}

export function useEditMode(): EditModeContextValue {
  const ctx = useContext(EditModeContext);
  if (!ctx) {
    throw new Error("useEditMode must be used within EditModeProvider");
  }
  return ctx;
}

export function EditModeBanner() {
  const { editMode, remainingMinutes, lockEditMode } = useEditMode();
  if (!editMode) return null;

  return (
    <div className="print:hidden sticky top-14 lg:top-0 z-20 border-b border-warn/35 bg-warn-soft backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold text-warn shrink-0">
            <Unlock className="w-3.5 h-3.5" />
            <span>Edit Mode Active</span>
          </span>
          <span className="text-muted hidden sm:inline truncate">
            Edit parcels &amp; sales, close remnants, void sales, or unmark paid without re-entering password.
          </span>
          <span className="rounded-full border border-warn/30 bg-surface/70 px-2 py-0.5 text-[10px] font-medium tabular-nums text-warn shrink-0">
            {remainingMinutes}m left
          </span>
        </div>
        <button
          type="button"
          onClick={() => lockEditMode()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-warn/40 bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-soft transition-colors shrink-0"
        >
          <Lock className="w-3 h-3 text-warn" />
          <span>Exit Edit Mode</span>
        </button>
      </div>
    </div>
  );
}

export function EditModeButton({ className = "" }: { className?: string }) {
  const { editMode, openUnlockModal, lockEditMode } = useEditMode();

  if (editMode) {
    return (
      <button
        type="button"
        onClick={() => lockEditMode()}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 font-medium text-warn hover:opacity-90 transition-opacity ${className}`}
        title="Lock and exit Edit Mode"
      >
        <Unlock className="w-3.5 h-3.5" />
        <span>Exit Edit Mode</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openUnlockModal}
      className={`inline-flex items-center gap-1.5 rounded-lg border bg-surface px-3 py-2 font-medium text-ink hover:bg-soft transition-colors ${className}`}
      title="Unlock password-protected Edit Mode"
    >
      <Lock className="w-3.5 h-3.5 text-muted" />
      <span>Edit Mode</span>
    </button>
  );
}
