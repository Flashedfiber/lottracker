"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_REMNANT_THRESHOLD,
  SaleRow,
  StockRow,
  daysSince,
  formatHundredths,
  formatInr,
  formatNumber,
  isRemnantRow,
  toHundredths,
} from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";

export default function GrDetailDrawer({
  parcel,
  sales,
  nowMs,
  defaultShowClose = false,
  onClose,
  onEditParcel,
  onMarkPaid,
  onUnmarkPaid,
  onEditSale,
  onViewSlip,
  onClosed,
}: {
  parcel: StockRow;
  sales: SaleRow[];
  nowMs: number;
  defaultShowClose?: boolean;
  onClose: () => void;
  onEditParcel: (parcel: StockRow) => void;
  onMarkPaid?: (parcel: StockRow) => void;
  onUnmarkPaid?: (parcel: StockRow) => void;
  onEditSale?: (saleId: string) => void;
  onViewSlip?: (saleId: string) => void;
  onClosed: (message: string) => void;
}) {
  const [showCloseBox, setShowCloseBox] = useState(defaultShowClose);
  const [closeReason, setCloseReason] = useState("SHORT CLOSE / WASTAGE");
  const [closePassword, setClosePassword] = useState("");
  const [showClosePass, setShowClosePass] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [showRates] = useShowRates();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const inH = toHundredths(parcel.quantity_in);
  const soldH = toHundredths(parcel.quantity_sold);
  const remH = toHundredths(parcel.quantity_remaining);
  const sellPct = inH > 0 ? Math.round((soldH / inH) * 100) : 0;
  const age = nowMs > 0 ? daysSince(parcel.received_date, nowMs) : 0;
  const remnant = isRemnantRow(parcel, DEFAULT_REMNANT_THRESHOLD);

  const ledger = useMemo(() => {
    const grLines = sales
      .filter((s) => s.gr_number === parcel.gr_number)
      .slice()
      .sort((a, b) => {
        const diff = new Date(a.sold_date).getTime() - new Date(b.sold_date).getTime();
        return diff !== 0 ? diff : a.sale_code.localeCompare(b.sale_code);
      });

    const withBalance: (SaleRow & { balanceAfterH: number })[] = [];
    let runningH = inH;
    for (const line of grLines) {
      if (!line.voided_at) {
        runningH -= toHundredths(line.quantity_sold);
      }
      withBalance.push({
        ...line,
        balanceAfterH: runningH,
      });
    }

    return withBalance.reverse();
  }, [sales, parcel.gr_number, inH]);

  const activeSaleCount = ledger.filter((l) => !l.voided_at).length;

  async function handleShortClose(e: React.FormEvent) {
    e.preventDefault();
    setClosing(true);
    setCloseError(null);

    const res = await fetch(`/api/parcels/${parcel.id}/close`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-edit-password": closePassword,
      },
      body: JSON.stringify({ reason: closeReason }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      onClosed(
        `GR ${data.grNumber} short-closed (${data.closedQuantity} ${data.primaryUnit || ""} recorded as ${data.saleCode}).`
      );
      onClose();
    } else {
      setCloseError(data.error || "Failed to short-close parcel.");
    }
    setClosing(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex justify-end"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="w-full max-w-lg h-full overflow-y-auto border-l bg-surface text-ink p-5 shadow-2xl flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{parcel.gr_number}</h2>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  parcel.is_active
                    ? "bg-[#10b981]/15 text-[#10b981]"
                    : "bg-soft text-muted"
                }`}
              >
                {parcel.is_active ? "Active" : "Sold Out"}
              </span>
              {parcel.paid_at && (
                <span className="rounded px-2 py-0.5 text-[11px] font-semibold bg-ok-soft text-ok">
                  Paid
                </span>
              )}
              {remnant && (
                <span className="rounded px-2 py-0.5 text-[11px] font-medium bg-[#f59e0b]/15 text-[#f59e0b]">
                  Remnant
                </span>
              )}
              {parcel.is_active && age > 60 && (
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    age > 90
                      ? "bg-[#f43f5e]/15 text-[#f43f5e]"
                      : "bg-[#f59e0b]/15 text-[#f59e0b]"
                  }`}
                >
                  {age}d old
                </span>
              )}
            </div>
            <p className="text-sm text-muted mt-0.5">{parcel.item_description}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="text-sm text-muted hover:text-ink px-2 py-1 rounded"
          >
            ✕
          </button>
        </div>

        {/* Inbound metadata */}
        <div className="grid grid-cols-2 gap-3 text-xs border rounded-xl p-3">
          <div>
            <p className="text-muted">Party (Supplier)</p>
            <p className="font-medium mt-0.5">{parcel.party_name || "—"}</p>
          </div>
          <div>
            <p className="text-muted">Bill Number</p>
            <p className="font-medium mt-0.5">{parcel.bill_number || "—"}</p>
          </div>
          <div>
            <p className="text-muted">Received Date</p>
            <p className="font-medium mt-0.5">
              {new Date(parcel.received_date).toLocaleDateString()} ({age}d ago)
            </p>
          </div>
          <div>
            <p className="text-muted">Taka / Bales</p>
            <p className="font-medium mt-0.5">
              {parcel.unit_quantity ? `${parcel.unit_quantity} T/B` : "—"}
            </p>
          </div>
          {showRates && (
            <>
              <div>
                <p className="text-muted">Purchase Rate</p>
                <p className="font-medium mt-0.5 tabular-nums">
                  {parcel.purchase_rate !== null && parcel.purchase_rate !== undefined
                    ? `₹${parcel.purchase_rate}/${parcel.primary_unit || "unit"}`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted">Remaining Stock Value</p>
                <p className="font-semibold mt-0.5 tabular-nums text-ok">
                  {parcel.purchase_rate !== null && parcel.purchase_rate !== undefined
                    ? formatInr((remH / 100) * Number(parcel.purchase_rate))
                    : "—"}
                </p>
              </div>
            </>
          )}
          <div className="col-span-2 pt-2 border-t border-line flex items-center justify-between gap-2">
            <div>
              <p className="text-muted">Purchase Bill Payment</p>
              <p className="font-medium mt-0.5">
                {parcel.paid_at ? (
                  <span className="text-ok">
                    Paid on {new Date(parcel.paid_at).toLocaleDateString()}
                    {parcel.payment_note ? ` · ${parcel.payment_note}` : ""}
                  </span>
                ) : (
                  <span className="text-warn">Unpaid</span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Stock progress */}
        <div className="border rounded-xl p-3.5 bg-panel text-panel-ink">
          <div className="grid grid-cols-3 gap-2 text-center mb-2.5">
            <div>
              <p className="text-[11px] text-subtle">Received</p>
              <p className="text-base font-semibold tabular-nums">
                {formatHundredths(inH)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-subtle">Sold</p>
              <p className="text-base font-semibold tabular-nums">
                {formatHundredths(soldH)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-subtle">Remaining</p>
              <p className="text-base font-semibold tabular-nums">
                {formatHundredths(remH)}
              </p>
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-soft overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, sellPct)}%`,
                backgroundColor: sellPct >= 75 ? "#10b981" : sellPct >= 40 ? "#0ea5e9" : "#f59e0b",
              }}
            />
          </div>
          <p className="text-[11px] text-subtle mt-1.5 flex justify-between">
            <span>{sellPct}% sold</span>
            <span className="capitalize">Unit: {parcel.primary_unit || "—"}</span>
          </p>
        </div>

        {/* Quick actions */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onEditParcel(parcel)}
            className="border rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-soft transition-colors"
          >
            Edit Parcel
          </button>

          {!parcel.paid_at && onMarkPaid && (
            <button
              type="button"
              onClick={() => onMarkPaid(parcel)}
              className="border border-ok/30 bg-ok-soft text-ok rounded-lg px-3 py-1.5 text-xs font-medium hover:opacity-85 transition-opacity"
            >
              Mark Paid
            </button>
          )}

          {parcel.paid_at && onUnmarkPaid && (
            <button
              type="button"
              onClick={() => onUnmarkPaid(parcel)}
              className="border rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:text-ink hover:bg-soft transition-colors"
            >
              Unmark Paid
            </button>
          )}

          {parcel.is_active && (
            <button
              type="button"
              onClick={() => {
                setShowCloseBox((v) => !v);
                setCloseError(null);
              }}
              className="border rounded-lg px-3 py-1.5 text-xs font-medium text-danger hover:bg-soft transition-colors"
            >
              {remnant ? "Short-Close Remnant" : "Short-Close Remaining"}
            </button>
          )}
        </div>

        {/* Inline short-close confirm */}
        {showCloseBox && parcel.is_active && (
          <form onSubmit={handleShortClose} className="border rounded-xl p-3 space-y-2.5 text-xs">
            <p className="font-medium">
              Close remaining{" "}
              <span className="underline">
                {formatNumber(parcel.quantity_remaining)} {parcel.primary_unit}
              </span>{" "}
              on {parcel.gr_number}?
            </p>
            {!remnant && (
              <p className="text-danger">
                Note: this lot has more than {DEFAULT_REMNANT_THRESHOLD} {parcel.primary_unit} remaining.
              </p>
            )}
            <p className="text-muted">
              Logs a sale entry for the remaining balance so original received quantity stays intact (reversible via Void).
            </p>
            <div>
              <label className="block font-medium mb-1">Reason / Buyer Ref</label>
              <input
                type="text"
                required
                value={closeReason}
                onChange={(e) => setCloseReason(e.target.value)}
                className="w-full border rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Edit Password</label>
              <div className="relative">
                <input
                  type={showClosePass ? "text" : "password"}
                  required
                  value={closePassword}
                  onChange={(e) => setClosePassword(e.target.value)}
                  placeholder="Enter edit password"
                  className="w-full border rounded-lg pl-2.5 pr-12 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowClosePass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-medium text-muted hover:text-ink"
                >
                  {showClosePass ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            {closeError && <p className="text-danger">{closeError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCloseBox(false);
                  setClosePassword("");
                  setCloseError(null);
                }}
                className="border rounded-lg px-2.5 py-1 hover:bg-soft"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={closing || !closePassword}
                className="bg-accent text-accent-ink rounded-lg px-3 py-1 font-medium disabled:opacity-50"
              >
                {closing ? "Closing..." : "Confirm Close"}
              </button>
            </div>
          </form>
        )}

        {/* Sales Ledger */}
        <div className="pt-1">
          <div className="flex items-baseline justify-between mb-2">
            <h3 className="text-sm font-semibold">Sales Ledger</h3>
            <span className="text-xs text-muted">
              {activeSaleCount} active{ledger.length > activeSaleCount ? ` · ${ledger.length - activeSaleCount} voided` : ""}
            </span>
          </div>

          {ledger.length === 0 ? (
            <p className="text-xs text-muted border rounded-xl p-4 text-center">
              No sales logged against this GR number yet.
            </p>
          ) : (
            <div className="space-y-2">
              {ledger.map((line) => (
                <div
                  key={line.line_id}
                  className={`border rounded-lg p-2.5 text-xs ${
                    line.voided_at ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`font-semibold ${line.voided_at ? "line-through" : ""}`}>
                        {line.sale_code}
                      </span>
                      <span className="text-muted">
                        {new Date(line.sold_date).toLocaleDateString()}
                      </span>
                      {line.voided_at && (
                        <span className="rounded px-1.5 py-0.5 text-[10px] bg-soft text-muted">
                          Voided
                        </span>
                      )}
                    </div>
                    <span className={`font-semibold tabular-nums ${line.voided_at ? "line-through" : ""}`}>
                      -{line.quantity_sold} {line.primary_unit}
                      {showRates && line.sale_rate !== null && line.sale_rate !== undefined && (
                        <span className="ml-1.5 text-[11px] font-normal text-muted">
                          @ ₹{line.sale_rate}
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-muted">
                    <span className="truncate">
                      {line.outbound_party_name && line.buyer_ref
                        ? `${line.outbound_party_name} · ${line.buyer_ref}`
                        : line.outbound_party_name || line.buyer_ref || "No buyer ref"}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      Bal: {formatHundredths(line.balanceAfterH)} {line.primary_unit}
                    </span>
                  </div>

                  {(onViewSlip || onEditSale) && (
                    <div className="flex justify-end gap-3 mt-1.5 pt-1.5 border-t border-line text-[11px]">
                      {onViewSlip && (
                        <button
                          type="button"
                          onClick={() => onViewSlip(line.sale_id)}
                          className="text-muted hover:text-ink underline"
                        >
                          Slip
                        </button>
                      )}
                      {onEditSale && (
                        <button
                          type="button"
                          onClick={() => onEditSale(line.sale_id)}
                          className="text-muted hover:text-ink underline"
                        >
                          Edit Sale
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
