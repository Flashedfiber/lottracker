"use client";

import { useEffect, useState } from "react";
import { SaleRow, toDateInputValue } from "@/lib/stock";
import EditPasswordGate from "./EditPasswordGate";
import SearchableSelect from "./SearchableSelect";

export default function EditSaleModal({
  saleLines,
  onClose,
  onSaved,
}: {
  saleLines: SaleRow[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const header = saleLines[0];
  const isVoided = Boolean(header.voided_at);

  const [editPassword, setEditPassword] = useState<string | null>(null);
  const [saleCode, setSaleCode] = useState(header.sale_code);
  const [outboundParty, setOutboundParty] = useState(header.outbound_party_name || "");
  const [outboundParties, setOutboundParties] = useState<string[]>([]);
  const [buyerRef, setBuyerRef] = useState(header.buyer_ref || "");
  const [soldDate, setSoldDate] = useState(toDateInputValue(header.sold_date));
  const [lineQtys, setLineQtys] = useState<Record<string, string>>(() =>
    Object.fromEntries(saleLines.map((l) => [l.line_id, String(l.quantity_sold)]))
  );
  const [lineRates, setLineRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      saleLines.map((l) => [
        l.line_id,
        l.sale_rate !== null && l.sale_rate !== undefined ? String(l.sale_rate) : "",
      ])
    )
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/parties?type=outbound")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (active) {
          setOutboundParties(
            Array.isArray(data) ? data.filter((n): n is string => typeof n === "string") : []
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editPassword) return;
    setSaving(true);
    setError(null);

    const payload: {
      saleCode: string;
      outboundParty: string;
      buyerRef: string;
      soldDate: string;
      lines?: { lineId: string; quantity: string; saleRate: string }[];
    } = {
      saleCode,
      outboundParty,
      buyerRef,
      soldDate,
    };

    if (!isVoided) {
      payload.lines = saleLines.map((l) => ({
        lineId: l.line_id,
        quantity: lineQtys[l.line_id] ?? String(l.quantity_sold),
        saleRate: lineRates[l.line_id] ?? "",
      }));
    }

    const res = await fetch(`/api/sales/${header.sale_id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-edit-password": editPassword,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      onSaved(`Sale ${saleCode.trim().toUpperCase()} updated.`);
      onClose();
    } else if (res.status === 403) {
      setEditPassword(null);
    } else {
      setError(data.error || "Failed to update sale.");
    }
    setSaving(false);
  }

  if (!editPassword) {
    return (
      <EditPasswordGate
        title={`Unlock Edit — Sale ${header.sale_code}`}
        description="Enter the edit password to modify this sale."
        confirmLabel="Unlock Edit"
        onUnlocked={(pw) => setEditPassword(pw)}
        onClose={onClose}
      />
    );
  }

  const partyOptions =
    !outboundParty || outboundParties.includes(outboundParty)
      ? outboundParties
      : [outboundParty, ...outboundParties];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border bg-surface text-ink p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">Edit Sale {header.sale_code}</h2>
            {isVoided && (
              <p className="text-xs text-danger">Voided sale — line quantities are locked.</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-muted hover:text-ink px-2 py-1 rounded"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Sale Code</label>
              <input
                type="text"
                required
                value={saleCode}
                onChange={(e) => setSaleCode(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Sale Date</label>
              <input
                type="date"
                required
                value={soldDate}
                onChange={(e) => setSoldDate(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Outbound Party (Buyer, optional)</label>
            <SearchableSelect
              options={partyOptions.map((party) => ({ value: party, label: party }))}
              value={outboundParty}
              onChange={setOutboundParty}
              placeholder="Type or select outbound buyer..."
              emptyLabel="No outbound party"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Invoice / Buyer Ref {!outboundParty && <span className="text-muted">(required)</span>}
            </label>
            <input
              type="text"
              required={!outboundParty}
              value={buyerRef}
              onChange={(e) => setBuyerRef(e.target.value)}
              className="w-full border rounded-lg px-3 py-1.5"
            />
          </div>

          <div className="pt-1">
            <p className="text-xs font-medium mb-2">Sale Items ({saleLines.length})</p>
            <div className="space-y-2">
              {saleLines.map((line) => (
                <div
                  key={line.line_id}
                  className="border rounded-lg p-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{line.gr_number}</p>
                    <p className="text-[11px] text-muted truncate">
                      {line.item_description}
                      {line.party_name ? ` · ${line.party_name}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      required
                      min={0.01}
                      step="0.01"
                      disabled={isVoided}
                      value={lineQtys[line.line_id] ?? ""}
                      onChange={(e) =>
                        setLineQtys((cur) => ({ ...cur, [line.line_id]: e.target.value }))
                      }
                      aria-label={`Quantity for ${line.gr_number}`}
                      className="w-20 border rounded-lg px-2 py-1 text-xs text-right disabled:opacity-50"
                    />
                    <span className="text-[11px] text-subtle w-9">{line.primary_unit}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={isVoided}
                      value={lineRates[line.line_id] ?? ""}
                      onChange={(e) =>
                        setLineRates((cur) => ({ ...cur, [line.line_id]: e.target.value }))
                      }
                      placeholder="₹ rate"
                      aria-label={`Sale rate for ${line.gr_number}`}
                      className="w-20 border rounded-lg px-2 py-1 text-xs text-right disabled:opacity-50"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="border rounded-lg px-3 py-1.5 text-xs hover:bg-soft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-accent text-accent-ink rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
