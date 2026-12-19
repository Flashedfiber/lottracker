"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { AppDialog } from "./ModalShell";

export default function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  busyLabel = "Working...",
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppDialog
      open
      elevated
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      maxWidth="max-w-sm"
    >
      <div className="flex items-start gap-3 mb-4">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            danger ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-tight">{title}</h2>
          <p className="text-xs text-muted mt-1 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-soft disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={handleConfirm}
          className={`rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50 ${
            danger
              ? "bg-danger text-white hover:opacity-90"
              : "bg-accent text-accent-ink hover:opacity-90"
          }`}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </AppDialog>
  );
}
