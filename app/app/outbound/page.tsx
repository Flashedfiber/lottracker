"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatHundredths, toHundredths } from "@/lib/stock";

type ActiveParcel = {
  gr_number: string;
  item_description: string;
  quantity_remaining: number;
  primary_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
};

type Line = { item: string; party: string; text: string; gr: string; qty: string };
const emptyLine = (): Line => ({ item: "", party: "", text: "", gr: "", qty: "" });

export default function OutboundPage() {
  const [parcels, setParcels] = useState<ActiveParcel[]>([]);
  const [outboundParties, setOutboundParties] = useState<string[]>([]);
  const [outboundParty, setOutboundParty] = useState("");
  const [buyerRef, setBuyerRef] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadParcels() {
    const res = await fetch("/api/parcels/active");
    if (res.ok) setParcels(await res.json());
  }

  useEffect(() => {
    let active = true;
    fetch("/api/parcels/active")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: ActiveParcel[]) => {
        if (active) setParcels(data);
      })
      .catch(() => {});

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
    function onDown(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest("[data-combo]")) setOpenIdx(null);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const supplierNames = Array.from(
    new Set(parcels.map((p) => p.party_name).filter((n): n is string => !!n))
  ).sort((a, b) => a.localeCompare(b));
  const itemNames = Array.from(new Set(parcels.map((p) => p.item_description))).sort((a, b) =>
    a.localeCompare(b)
  );

  const chosen = new Set(lines.map((l) => l.gr).filter(Boolean));

  function optionsFor(i: number) {
    const q = lines[i].text.trim().toLowerCase();
    return parcels.filter((p) => {
      if (chosen.has(p.gr_number) && lines[i].gr !== p.gr_number) return false;
      if (lines[i].item && p.item_description !== lines[i].item) return false;
      if (lines[i].party && p.party_name !== lines[i].party) return false;
      if (!q) return true;
      return (
        p.gr_number.toLowerCase().includes(q) ||
        p.item_description.toLowerCase().includes(q) ||
        (p.bill_number || "").toLowerCase().includes(q)
      );
    });
  }

  const ready =
    (outboundParty.trim() !== "" || buyerRef.trim() !== "") &&
    lines.every((l) => l.gr && l.qty);

  const summaryByUnit = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const l of lines) {
      if (!l.gr || !l.qty) continue;
      const p = parcels.find((x) => x.gr_number === l.gr);
      const unit = p?.primary_unit || "units";
      totals[unit] = (totals[unit] || 0) + toHundredths(l.qty);
    }
    return totals;
  }, [lines, parcels]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const res = await fetch("/api/outbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outboundParty,
        buyerRef,
        lines: lines.map((l) => ({ grNumber: l.gr, quantity: l.qty })),
      }),
    });
    const data = await res.json();

    if (res.ok) {
      setMessage({
        type: "success",
        text: `Sale ${data.saleCode} logged (${data.lines} item${data.lines > 1 ? "s" : ""}).`,
      });
      setOutboundParty("");
      setBuyerRef("");
      setLines([emptyLine()]);
      setOpenIdx(null);
      loadParcels();
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Record Outbound Sale</h1>
          <p className="text-xs text-muted mt-0.5">
            Dispatch one or more GR lots under a single auto-numbered sale code.
          </p>
        </div>
        <Link
          href="/dashboard#sales"
          className="rounded-lg border bg-surface px-3 py-1.5 text-xs font-medium hover:bg-soft transition-colors"
        >
          View Sales Ledger →
        </Link>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
            message.type === "success"
              ? "bg-ok-soft border-ok/30 text-ok"
              : "bg-danger-soft border-danger/30 text-danger"
          }`}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-4">
          {/* Buyer card */}
          <section className="rounded-xl border bg-surface p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
              Buyer Details
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Outbound Party <span className="text-subtle font-normal">(buyer, optional)</span>
                </label>
                <select
                  value={outboundParty}
                  onChange={(e) => setOutboundParty(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Select outbound buyer</option>
                  {outboundParties.map((party) => (
                    <option key={party} value={party}>
                      {party}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-subtle">
                  Missing buyer?{" "}
                  <Link href="/parties?type=outbound" className="text-accent hover:underline">
                    Add outbound party
                  </Link>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Invoice / Ref{" "}
                  <span className="text-subtle font-normal">
                    ({outboundParty ? "optional" : "required if no buyer"})
                  </span>
                </label>
                <input
                  type="text"
                  required={!outboundParty}
                  value={buyerRef}
                  onChange={(e) => setBuyerRef(e.target.value)}
                  placeholder="e.g. 388 or invoice note"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Line items */}
          <div className="space-y-3">
            {lines.map((line, i) => {
              const p = parcels.find((x) => x.gr_number === line.gr);
              const opts = openIdx === i ? optionsFor(i) : [];
              return (
                <section key={i} className="rounded-xl border bg-surface p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-line pb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-subtle">
                      Line Item {i + 1}
                    </span>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setLines((ls) => ls.filter((_, idx) => idx !== i));
                          setOpenIdx(null);
                        }}
                        className="text-xs text-danger hover:underline font-medium"
                      >
                        Remove line
                      </button>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">Filter by Item</label>
                      <select
                        value={line.item}
                        onChange={(e) => {
                          update(i, { item: e.target.value, gr: "", text: "" });
                          setOpenIdx(null);
                        }}
                        className="w-full border rounded-lg px-3 py-2 text-xs"
                      >
                        <option value="">All items</option>
                        {itemNames.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">
                        Filter by Supplier
                      </label>
                      <select
                        value={line.party}
                        onChange={(e) => {
                          update(i, { party: e.target.value, gr: "", text: "" });
                          setOpenIdx(null);
                        }}
                        className="w-full border rounded-lg px-3 py-2 text-xs"
                      >
                        <option value="">All suppliers</option>
                        {supplierNames.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3 items-start">
                    <div data-combo className="sm:col-span-2 relative">
                      <label className="block text-xs font-medium text-muted mb-1">
                        GR Number <span className="text-danger">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={line.text}
                        onChange={(e) => {
                          update(i, { text: e.target.value, gr: "" });
                          setOpenIdx(i);
                        }}
                        onFocus={() => setOpenIdx(i)}
                        placeholder="Search GR Number, Item, or Bill No..."
                        className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                        autoComplete="off"
                      />
                      {openIdx === i && opts.length > 0 && (
                        <ul className="absolute z-20 mt-1 w-full bg-menu border rounded-xl max-h-64 overflow-y-auto shadow-xl divide-y divide-line">
                          {opts.map((o) => (
                            <li
                              key={o.gr_number}
                              onClick={() => {
                                update(i, { gr: o.gr_number, text: o.gr_number });
                                setOpenIdx(null);
                              }}
                              className="px-3 py-2.5 cursor-pointer hover:bg-soft text-xs transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span>
                                  <span className="font-mono font-semibold text-accent">
                                    {o.gr_number}
                                  </span>{" "}
                                  — <span className="font-medium">{o.item_description}</span>
                                </span>
                                <span className="shrink-0 rounded-full bg-ok-soft text-ok px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                                  {o.quantity_remaining} {o.primary_unit}
                                </span>
                              </div>
                              {(o.party_name || o.bill_number) && (
                                <div className="text-[11px] text-subtle mt-0.5">
                                  {o.party_name && <span>{o.party_name}</span>}
                                  {o.party_name && o.bill_number && <span> · </span>}
                                  {o.bill_number && <span>Bill: {o.bill_number}</span>}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      {openIdx === i && line.text && opts.length === 0 && (
                        <div className="absolute z-20 mt-1 w-full bg-menu border rounded-xl px-3 py-2.5 text-xs text-muted shadow-lg">
                          No matching GR numbers in stock.
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-medium text-muted">
                          Qty Sold <span className="text-danger">*</span>
                        </label>
                        {p && (
                          <button
                            type="button"
                            onClick={() => update(i, { qty: String(p.quantity_remaining) })}
                            className="text-[11px] text-accent hover:underline font-medium"
                          >
                            Max ({p.quantity_remaining})
                          </button>
                        )}
                      </div>
                      <input
                        type="number"
                        required
                        min={0.01}
                        step="0.01"
                        max={p?.quantity_remaining}
                        value={line.qty}
                        onChange={(e) => update(i, { qty: e.target.value })}
                        placeholder="0.00"
                        className="w-full border rounded-lg px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  {p && (
                    <div className="rounded-lg bg-soft/60 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong className="font-medium text-ink">{p.item_description}</strong>
                        {p.party_name ? <span className="text-muted"> · {p.party_name}</span> : null}
                        {p.bill_number ? <span className="text-subtle"> · Bill {p.bill_number}</span> : null}
                      </span>
                      <span className="tabular-nums text-ok font-semibold">
                        Available: {p.quantity_remaining} {p.primary_unit}
                      </span>
                    </div>
                  )}
                </section>
              );
            })}

            <button
              type="button"
              onClick={() => setLines((ls) => [...ls, emptyLine()])}
              className="w-full rounded-xl border border-dashed bg-surface py-2.5 text-xs font-medium text-muted hover:text-ink hover:bg-soft transition-colors"
            >
              + Add another GR line item
            </button>
          </div>
        </div>

        {/* Sticky Live Sale Summary */}
        <aside className="rounded-xl border bg-surface p-5 space-y-4 lg:sticky lg:top-6">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
              Dispatch Summary
            </h2>
            <p className="text-xs text-muted mt-0.5">Live order overview</p>
          </div>

          <dl className="space-y-2 text-xs">
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Buyer</dt>
              <dd className="font-medium text-right">{outboundParty || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Invoice / Ref</dt>
              <dd className="text-right">{buyerRef.trim() || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Line Items</dt>
              <dd className="font-semibold tabular-nums">{lines.length}</dd>
            </div>
          </dl>

          <div className="rounded-lg bg-soft/60 p-3 space-y-1">
            <p className="text-[11px] font-medium text-muted">Total Dispatch Quantity</p>
            {Object.entries(summaryByUnit).length === 0 ? (
              <p className="text-lg font-semibold tabular-nums text-subtle">0</p>
            ) : (
              Object.entries(summaryByUnit).map(([unit, totalH]) => (
                <p key={unit} className="text-lg font-semibold tabular-nums">
                  {formatHundredths(totalH)}{" "}
                  <span className="text-xs font-normal capitalize text-muted">{unit}</span>
                </p>
              ))
            )}
          </div>

          <button
            type="submit"
            disabled={loading || !ready}
            className="w-full rounded-lg bg-accent text-accent-ink py-2.5 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading
              ? "Processing Sale..."
              : `Log Sale (${lines.length} item${lines.length > 1 ? "s" : ""})`}
          </button>

          <p className="text-[11px] text-subtle leading-relaxed">
            Stock is deducted atomically with row-level locks to prevent overselling across office PCs.
          </p>
        </aside>
      </form>
    </main>
  );
}
