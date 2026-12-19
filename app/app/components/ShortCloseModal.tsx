"use client";

import { useState } from "react";
import {
  DEFAULT_REMNANT_THRESHOLD,
  StockRow,
  formatNumber,
  isRemnantRow,
} from "@/lib/stock";
import { AppDialog } from "./ModalShell";
import { useEditMode } from "./EditModeProvider";

export default function ShortCloseModal({
  parcel,
  remnantThreshold = DEFAULT_REMNANT_THRESHOLD,
  onClose,
  onClosed,
}: {
  parcel: StockRow;
  remnantThreshold?: number;
  onClose: () => void;
  onClosed: (message: string) => void;
}) {
  const { handleEditAuthError } = useEditMode();
  const [reason, setReason] = useState("SHORT CLOSE / WASTAGE");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remnant = isRemnantRow(parcel, remnantThreshold);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setClosing(true);
    setError(null);

    try {
      const res = await fetch(`/api/parcels/${parcel.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        onClosed(
          `GR ${data.grNumber} short-closed (${data.closedQuantity} ${data.primaryUnit || ""} recorded as ${data.saleCode}).`
        );
        onClose();
      } else if (res.status === 403) {
        setError(data.error || "Edit Mode expired. Unlock Edit Mode and try again.");
        handleEditAuthError(data.error);
      } else {
        setError(data.error || "Failed to short-close parcel.");
      }
    } catch {
      setError("Network error while closing remnant.");
    } finally {
      setClosing(false);
    }
  }

  return (
    <AppDialog
      open
      onOpenChange={(next) => {
        if (!next && !closing) onClose();
      }}
      maxWidth="max-w-sm"
      title={`Short-Close GR ${parcel.gr_number}`}
      description={`${parcel.item_description}${parcel.party_name ? ` · ${parcel.party_name}` : ""}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="rounded-lg border bg-soft/50 px-3 py-2.5 flex items-center justify-between gap-2">
          <span className="text-muted">Remaining to close</span>
          <span className="font-semibold tabular-nums text-sm text-ink">
            {formatNumber(parcel.quantity_remaining)} {parcel.primary_unit}
          </span>
        </div>

        {!remnant && (
          <p className="text-danger">
            Note: this lot has more than {remnantThreshold} {parcel.primary_unit} remaining.
          </p>
        )}

        <p className="text-muted leading-relaxed">
          Logs a sale entry for the remaining balance so original received quantity stays intact (reversible via Void).
        </p>

        <div>
          <label className="block font-medium text-muted mb-1">Reason / Buyer Ref</label>
          <input
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full border rounded-lg px-2.5 py-2 text-xs"
          />
        </div>

        {error && <p className="text-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={closing}
            onClick={onClose}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-soft disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            autoFocus
            disabled={closing}
            className="rounded-lg bg-danger text-white px-4 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50"
          >
            {closing ? "Closing..." : "Confirm Close"}
          </button>
        </div>
      </form>
    </AppDialog>
  );
}
