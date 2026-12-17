"use client";

import { useEffect, useMemo, useState } from "react";
import { StockRow, dateKeyInOffset } from "@/lib/stock";

function todayLocal(): string {
  const now = new Date();
  return dateKeyInOffset(now.toISOString(), now.getTimezoneOffset());
}

export default function MarkPaidModal({
  parcel,
  allStock,
  onClose,
  onSaved,
}: {
  parcel: StockRow;
  allStock: StockRow[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [paidDate, setPaidDate] = useState<string>(() => todayLocal());
  const [paymentNote, setPaymentNote] = useState("");
  const [applyToSameBill, setApplyToSameBill] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const siblingBillParcels = useMemo(() => {
    if (!parcel.bill_number || !parcel.bill_number.trim()) return [];
    return allStock.filter(
      (s) =>
        s.id !== parcel.id &&
        !s.paid_at &&
        s.bill_number === parcel.bill_number &&
        (s.party_name || "") === (parcel.party_name || "")
    );
  }, [allStock, parcel]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/parcels/${parcel.id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paid: true,
        paidDate,
        paymentNote,
        applyToSameBill: siblingBillParcels.length > 0 && applyToSameBill,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      const count = data.updatedCount ?? 1;
      const settled = data.settledCount ?? 0;
      const pending = data.pendingCount ?? 0;
      let msg =
        count === 1
          ? `GR ${parcel.gr_number} marked as paid`
          : `${count} GRs on Bill ${parcel.bill_number} marked as paid`;

      if (settled > 0 && pending === 0) {
        msg += " — moved to Settled Archive.";
      } else if (pending > 0 && settled === 0) {
        msg += " — stays in Pending Stock until completely sold.";
      } else {
        msg += ` — ${settled} moved to Settled Archive, ${pending} still in Pending Stock.`;
      }

      onSaved(msg);
      onClose();
    } else {
      setError(data.error || "Failed to mark parcel as paid.");
    }
    setSaving(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border bg-surface text-ink p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold">Mark Purchase Bill as Paid</h2>
            <p className="text-xs text-muted mt-0.5">
              GR <span className="font-mono font-semibold text-ink">{parcel.gr_number}</span> ·{" "}
              {parcel.item_description}
              {parcel.party_name ? ` · ${parcel.party_name}` : ""}
              {parcel.bill_number ? ` · Bill ${parcel.bill_number}` : ""}
            </p>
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

        {/* Behavior notice */}
        <div
          className={`mb-4 rounded-lg border px-3 py-2 text-xs leading-relaxed ${
            parcel.is_active
              ? "bg-warn-soft border-warn/30 text-warn"
              : "bg-ok-soft border-ok/30 text-ok"
          }`}
        >
          {parcel.is_active ? (
            <>
              <strong>Still in stock</strong> ({parcel.quantity_remaining} {parcel.primary_unit}{" "}
              remaining) — this lot will stay visible on your normal Dashboard with a{" "}
              <strong>Paid</strong> badge and automatically move to{" "}
              <strong>Settled / Paid Archive</strong> once completely sold.
            </>
          ) : (
            <>
              <strong>Completely sold out</strong> — marking this bill paid will move it out of the
              normal Dashboard into <strong>Settled / Paid Archive</strong>.
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Payment Date</label>
            <input
              type="date"
              required
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1">
              Payment Note / Ref <span className="text-subtle font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="e.g. RTGS / Cheque #412 / Cash"
              className="w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {siblingBillParcels.length > 0 && (
            <label className="flex items-start gap-2.5 rounded-lg border bg-soft/50 p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={applyToSameBill}
                onChange={(e) => setApplyToSameBill(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <span className="font-medium text-ink block">
                  Also mark {siblingBillParcels.length} other unpaid GR
                  {siblingBillParcels.length > 1 ? "s" : ""} on Bill {parcel.bill_number} as paid
                </span>
                <span className="text-muted block mt-0.5 font-mono text-[11px]">
                  {siblingBillParcels.map((s) => `${s.gr_number}${s.is_active ? " (active)" : " (sold)"}`).join(", ")}
                </span>
              </span>
            </label>
          )}

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-soft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent text-accent-ink px-4 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : siblingBillParcels.length > 0 && applyToSameBill
                  ? `Mark ${siblingBillParcels.length + 1} GRs Paid`
                  : "Mark as Paid"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
