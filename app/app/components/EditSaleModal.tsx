"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Lock } from "lucide-react";
import { SaleRow, toDateInputValue } from "@/lib/stock";
import { usePartiesQuery } from "@/lib/queries";
import SearchableSelect from "./SearchableSelect";
import { AppDialog } from "./ModalShell";
import { useEditMode } from "./EditModeProvider";

type DuplicateSaleMatch = {
  sale_id: string;
  sale_code: string;
  outbound_party_name: string | null;
  buyer_ref: string | null;
  sold_date: string;
  line_count: number;
  items_summary: string;
};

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

  const { editMode, openUnlockModal, handleEditAuthError } = useEditMode();
  const [saleCode, setSaleCode] = useState(header.sale_code);
  const [outboundParty, setOutboundParty] = useState(header.outbound_party_name || "");
  const { data: outboundParties = [] } = usePartiesQuery("outbound");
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
  const [dupState, setDupState] = useState<{ checkedRef: string; matches: DuplicateSaleMatch[] }>({
    checkedRef: "",
    matches: [],
  });
  const [ackDuplicate, setAckDuplicate] = useState(false);

  useEffect(() => {
    const ref = buyerRef.trim();
    const norm = ref.toLowerCase();

    if (!ref) {
      const t = setTimeout(() => {
        setDupState({ checkedRef: "", matches: [] });
        setAckDuplicate(false);
      }, 0);
      return () => clearTimeout(t);
    }

    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ ref, excludeId: header.sale_id });
      fetch(`/api/outbound/check?${params.toString()}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { refMatches?: DuplicateSaleMatch[] } | null) => {
          if (active && json) {
            setDupState({ checkedRef: norm, matches: json.refMatches ?? [] });
            setAckDuplicate(false);
          }
        })
        .catch(() => {});
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [buyerRef, header.sale_id]);

  const activeRefMatches = useMemo(() => {
    const norm = buyerRef.trim().toLowerCase();
    if (!norm || dupState.checkedRef !== norm) return [];
    return dupState.matches;
  }, [buyerRef, dupState]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMode) {
      openUnlockModal();
      return;
    }
    if (!saleCode.trim()) {
      setError("Sale Code is required.");
      return;
    }
    if (!outboundParty.trim()) {
      setError("Outbound Party (Buyer) is required.");
      return;
    }
    if (!buyerRef.trim()) {
      setError("Invoice / Ref is required.");
      return;
    }
    if (!soldDate.trim()) {
      setError("Sale Date is required.");
      return;
    }

    const cleanRef = buyerRef.trim();
    const norm = cleanRef.toLowerCase();
    let matches = dupState.checkedRef === norm ? dupState.matches : null;
    if (matches === null) {
      setSaving(true);
      try {
        const params = new URLSearchParams({ ref: cleanRef, excludeId: header.sale_id });
        const checkRes = await fetch(`/api/outbound/check?${params.toString()}`, {
          cache: "no-store",
        });
        if (checkRes.ok) {
          const json = (await checkRes.json()) as { refMatches?: DuplicateSaleMatch[] };
          matches = json.refMatches ?? [];
          setDupState({ checkedRef: norm, matches });
          setAckDuplicate(false);
        } else {
          matches = [];
        }
      } catch {
        matches = [];
      }
      if (matches.length > 0) {
        setError("Duplicate Invoice / Ref found — please review the warning above and confirm before saving.");
        setSaving(false);
        return;
      }
    }

    if (matches.length > 0 && !ackDuplicate) {
      setError("Please confirm the duplicate Invoice / Ref warning before saving.");
      return;
    }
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

    try {
      const res = await fetch(`/api/sales/${header.sale_id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        onSaved(`Sale ${saleCode.trim().toUpperCase()} updated.`);
        onClose();
      } else if (res.status === 403) {
        setError(data.error || "Edit Mode expired. Unlock Edit Mode and save again.");
        handleEditAuthError(data.error);
      } else {
        setError(data.error || "Failed to update sale.");
      }
    } catch {
      setError("Network error while updating sale.");
    } finally {
      setSaving(false);
    }
  }

  const partyOptions =
    !outboundParty || outboundParties.includes(outboundParty)
      ? outboundParties
      : [outboundParty, ...outboundParties];

  return (
    <AppDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={`Edit Sale ${header.sale_code}`}
      description={isVoided ? "Voided sale — line quantities are locked." : undefined}
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">
                Sale Code <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                required
                value={saleCode}
                onChange={(e) => setSaleCode(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Sale Date <span className="text-danger">*</span>
              </label>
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
            <label className="block text-xs font-medium mb-1">
              Outbound Party <span className="text-danger">*</span>
            </label>
            <SearchableSelect
              required
              options={partyOptions.map((party) => ({ value: party, label: party }))}
              value={outboundParty}
              onChange={setOutboundParty}
              placeholder="Type or select outbound buyer..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Invoice / Buyer Ref <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={buyerRef}
              onChange={(e) => setBuyerRef(e.target.value)}
              className={`w-full border rounded-lg px-3 py-1.5 ${
                activeRefMatches.length > 0 ? "border-warn" : ""
              }`}
            />
            {activeRefMatches.length > 0 && (
              <div className="mt-2 rounded-lg border border-warn/40 bg-warn-soft p-2.5 text-xs text-warn space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Double-check: &ldquo;{buyerRef.trim()}&rdquo; already exists on{" "}
                    {activeRefMatches.length} other active sale
                    {activeRefMatches.length > 1 ? "s" : ""}:
                  </span>
                </p>
                <ul className="space-y-0.5 pl-5 text-[11px] opacity-95">
                  {activeRefMatches.map((m) => (
                    <li key={m.sale_id}>
                      • <span className="font-mono font-semibold">{m.sale_code}</span>
                      {m.outbound_party_name ? ` — ${m.outbound_party_name}` : ""} (
                      {new Date(m.sold_date).toLocaleDateString()})
                    </li>
                  ))}
                </ul>
                <label className="flex items-center gap-2 pt-1 text-[11px] text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ackDuplicate}
                    onChange={(e) => setAckDuplicate(e.target.checked)}
                  />
                  <span>I double-checked — save duplicate Invoice / Ref anyway</span>
                </label>
              </div>
            )}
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

          {!editMode && (
            <div className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn flex items-center justify-between gap-2">
              <span>Edit Mode is locked. Unlock to save your changes.</span>
              <button
                type="button"
                onClick={openUnlockModal}
                className="inline-flex items-center gap-1 rounded-md border border-warn/40 bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-soft shrink-0"
              >
                <Lock className="w-3 h-3 text-warn" />
                Unlock
              </button>
            </div>
          )}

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
              disabled={saving || !editMode || (activeRefMatches.length > 0 && !ackDuplicate)}
              className="bg-accent text-accent-ink rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
    </AppDialog>
  );
}
