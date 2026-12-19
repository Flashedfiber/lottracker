"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { formatHundredths, formatInr, toHundredths } from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";
import { useActiveParcelsQuery, useInvalidateInventory, usePartiesQuery } from "@/lib/queries";
import SearchableSelect, { SelectOption } from "../components/SearchableSelect";
import { AppDialog } from "../components/ModalShell";

type DuplicateSaleMatch = {
  sale_id: string;
  sale_code: string;
  outbound_party_name: string | null;
  buyer_ref: string | null;
  sold_date: string;
  line_count: number;
  items_summary: string;
};

type ActiveParcel = {
  gr_number: string;
  item_description: string;
  quantity_remaining: number;
  primary_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
};

type Line = { item: string; party: string; text: string; gr: string; qty: string; rate: string };
const emptyLine = (): Line => ({ item: "", party: "", text: "", gr: "", qty: "", rate: "" });

export default function OutboundPage() {
  const parcelsQuery = useActiveParcelsQuery();
  const parcels = useMemo(() => parcelsQuery.data ?? [], [parcelsQuery.data]);
  const { data: outboundParties = [] } = usePartiesQuery("outbound");
  const invalidateInventory = useInvalidateInventory();
  const [outboundParty, setOutboundParty] = useState("");
  const [buyerRef, setBuyerRef] = useState("");
  const [soldDate, setSoldDate] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [grHighlight, setGrHighlight] = useState(0);
  const [loading, setLoading] = useState(false);
  const [checkingDup, setCheckingDup] = useState(false);
  const [dupState, setDupState] = useState<{ checkedRef: string; matches: DuplicateSaleMatch[] }>({
    checkedRef: "",
    matches: [],
  });
  const [dupConfirmMatches, setDupConfirmMatches] = useState<DuplicateSaleMatch[] | null>(null);
  const submittingRef = useRef(false);
  const [showRates, setShowRates] = useShowRates();

  // Debounced live check for existing active sales with the same Invoice / Ref number.
  useEffect(() => {
    const ref = buyerRef.trim();
    const norm = ref.toLowerCase();

    if (!ref) {
      const t = setTimeout(() => setDupState({ checkedRef: "", matches: [] }), 0);
      return () => clearTimeout(t);
    }

    let active = true;
    const timer = setTimeout(() => {
      fetch(`/api/outbound/check?ref=${encodeURIComponent(ref)}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { refMatches?: DuplicateSaleMatch[] } | null) => {
          if (active && json) {
            setDupState({ checkedRef: norm, matches: json.refMatches ?? [] });
          }
        })
        .catch(() => {});
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [buyerRef]);

  const activeRefMatches = useMemo(() => {
    const norm = buyerRef.trim().toLowerCase();
    if (!norm || dupState.checkedRef !== norm) return [];
    return dupState.matches;
  }, [buyerRef, dupState]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest("[data-combo]")) setOpenIdx(null);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const outboundPartyOptions: SelectOption[] = useMemo(
    () => outboundParties.map((name) => ({ value: name, label: name })),
    [outboundParties]
  );

  // Parcels available to line i (excludes GRs already selected on other lines).
  function availableParcelsFor(i: number): ActiveParcel[] {
    const chosenElsewhere = new Set(
      lines.filter((_, idx) => idx !== i).map((l) => l.gr).filter(Boolean)
    );
    return parcels.filter((p) => !chosenElsewhere.has(p.gr_number));
  }

  // Items that currently have active stock (narrowed by selected supplier on this line if set).
  function itemOptionsFor(i: number): SelectOption[] {
    const avail = availableParcelsFor(i);
    const party = lines[i].party;
    const relevant = party ? avail.filter((p) => p.party_name === party) : avail;

    const map = new Map<string, { count: number; remH: number; unit: string }>();
    for (const p of relevant) {
      const cur = map.get(p.item_description) ?? {
        count: 0,
        remH: 0,
        unit: p.primary_unit || "",
      };
      cur.count += 1;
      cur.remH += toHundredths(p.quantity_remaining);
      map.set(p.item_description, cur);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, m]) => ({
        value: name,
        label: name,
        sublabel: `${m.count} GR · ${formatHundredths(m.remH)} ${m.unit}`.trim(),
      }));
  }

  // Suppliers that actually have active stock for the currently selected item on line i!
  function supplierOptionsFor(i: number): SelectOption[] {
    const avail = availableParcelsFor(i);
    const item = lines[i].item;
    const relevant = item ? avail.filter((p) => p.item_description === item) : avail;

    const map = new Map<string, { count: number; remH: number; unit: string }>();
    for (const p of relevant) {
      if (!p.party_name) continue;
      const cur = map.get(p.party_name) ?? {
        count: 0,
        remH: 0,
        unit: p.primary_unit || "",
      };
      cur.count += 1;
      cur.remH += toHundredths(p.quantity_remaining);
      map.set(p.party_name, cur);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, m]) => ({
        value: name,
        label: name,
        sublabel: `${m.count} GR · ${formatHundredths(m.remH)} ${m.unit}`.trim(),
      }));
  }

  function optionsFor(i: number) {
    const avail = availableParcelsFor(i);
    const q = lines[i].text.trim().toLowerCase();
    return avail.filter((p) => {
      if (lines[i].item && p.item_description !== lines[i].item) return false;
      if (lines[i].party && p.party_name !== lines[i].party) return false;
      if (!q) return true;
      return (
        p.gr_number.toLowerCase().includes(q) ||
        p.item_description.toLowerCase().includes(q) ||
        (p.party_name || "").toLowerCase().includes(q) ||
        (p.bill_number || "").toLowerCase().includes(q)
      );
    });
  }

  function handleItemChange(i: number, nextItem: string) {
    const avail = availableParcelsFor(i);
    const currentParty = lines[i].party;
    // Keep supplier only if they still have active stock for the newly selected item.
    const partyStillHasStock =
      !nextItem ||
      !currentParty ||
      avail.some((p) => p.item_description === nextItem && p.party_name === currentParty);

    update(i, {
      item: nextItem,
      party: partyStillHasStock ? currentParty : "",
      gr: "",
      text: "",
    });
    setOpenIdx(null);
  }

  function handleSupplierChange(i: number, nextParty: string) {
    const avail = availableParcelsFor(i);
    const currentItem = lines[i].item;
    const itemStillHasStock =
      !nextParty ||
      !currentItem ||
      avail.some((p) => p.party_name === nextParty && p.item_description === currentItem);

    update(i, {
      party: nextParty,
      item: itemStillHasStock ? currentItem : "",
      gr: "",
      text: "",
    });
    setOpenIdx(null);
  }

  const ready =
    outboundParty.trim() !== "" &&
    buyerRef.trim() !== "" &&
    soldDate.trim() !== "" &&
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

  const totalSaleAmount = useMemo(() => {
    let sum = 0;
    let hasAny = false;
    for (const l of lines) {
      const q = Number(l.qty);
      const r = Number(l.rate);
      if (l.rate.trim() !== "" && Number.isFinite(q) && Number.isFinite(r) && q > 0 && r >= 0) {
        sum += q * r;
        hasAny = true;
      }
    }
    return hasAny ? Math.round(sum * 100) / 100 : null;
  }, [lines]);

  async function submitSale() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);

    try {
      const res = await fetch("/api/outbound", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outboundParty,
          buyerRef,
          soldDate,
          lines: lines.map((l) => ({
            grNumber: l.gr,
            quantity: l.qty,
            saleRate: l.rate.trim() !== "" ? l.rate.trim() : null,
          })),
        }),
      });
      const data = await res.json();

      if (res.ok) {
        toast.success(`Sale ${data.saleCode} logged (${data.lines} item${data.lines > 1 ? "s" : ""}).`);
        setOutboundParty("");
        setBuyerRef("");
        setSoldDate("");
        setLines([emptyLine()]);
        setOpenIdx(null);
        setDupState({ checkedRef: "", matches: [] });
        setDupConfirmMatches(null);
        invalidateInventory();
      } else {
        toast.error(data.error || "Failed to log sale.");
      }
    } catch {
      toast.error("Network error while logging sale.");
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current || checkingDup) return;
    if (!outboundParty.trim()) {
      toast.error("Outbound Party (Buyer) is required.");
      return;
    }
    const cleanRef = buyerRef.trim();
    if (!cleanRef) {
      toast.error("Invoice / Ref is required.");
      return;
    }
    if (!soldDate.trim()) {
      toast.error("Sale Date is required.");
      return;
    }

    // Ensure duplicate invoice/ref check is fresh even if submitted faster than debounce.
    const norm = cleanRef.toLowerCase();
    let matches = dupState.checkedRef === norm ? dupState.matches : null;
    if (matches === null) {
      setCheckingDup(true);
      try {
        const checkRes = await fetch(`/api/outbound/check?ref=${encodeURIComponent(cleanRef)}`, {
          cache: "no-store",
        });
        if (checkRes.ok) {
          const json = (await checkRes.json()) as { refMatches?: DuplicateSaleMatch[] };
          matches = json.refMatches ?? [];
          setDupState({ checkedRef: norm, matches });
        } else {
          matches = [];
        }
      } catch {
        matches = [];
      } finally {
        setCheckingDup(false);
      }
    }

    if (matches.length > 0) {
      setDupConfirmMatches(matches);
      return;
    }

    await submitSale();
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

      <form onSubmit={handleSubmit} className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-4">
          {/* Buyer card */}
          <section className="rounded-xl border bg-surface p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
              Buyer Details
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Outbound Party <span className="text-danger">*</span>
                </label>
                <SearchableSelect
                  required
                  options={outboundPartyOptions}
                  value={outboundParty}
                  onChange={setOutboundParty}
                  placeholder="Type or select outbound buyer..."
                  noMatchesText="No matching outbound buyer."
                />
                <p className="mt-1 text-[11px] text-subtle">
                  Missing buyer?{" "}
                  <Link href="/parties?type=outbound" className="text-accent hover:underline">
                    Add outbound party
                  </Link>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Invoice / Ref <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={buyerRef}
                  onChange={(e) => setBuyerRef(e.target.value)}
                  placeholder="e.g. 388 or invoice note"
                  className={`w-full border rounded-lg px-3 py-2 text-sm ${
                    activeRefMatches.length > 0 ? "border-warn" : ""
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Sale Date <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={soldDate}
                  onChange={(e) => setSoldDate(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            {activeRefMatches.length > 0 && (
              <div className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2.5 text-xs text-warn space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="font-semibold leading-snug">
                      Double-check bill: Invoice / Ref{" "}
                      <span className="font-mono">{buyerRef.trim()}</span> is already present on{" "}
                      {activeRefMatches.length} active sale{activeRefMatches.length > 1 ? "s" : ""}:
                    </p>
                  </div>
                  <Link
                    href={`/dashboard?q=${encodeURIComponent(buyerRef.trim())}#sales`}
                    target="_blank"
                    className="shrink-0 underline text-[11px] font-medium hover:opacity-80"
                  >
                    Inspect →
                  </Link>
                </div>
                <ul className="space-y-1 pl-6 text-[11px] opacity-95">
                  {activeRefMatches.map((m) => (
                    <li key={m.sale_id}>
                      • <span className="font-mono font-semibold">{m.sale_code}</span>
                      {m.outbound_party_name ? ` — ${m.outbound_party_name}` : ""} (
                      {new Date(m.sold_date).toLocaleDateString()}
                      {m.items_summary ? ` · ${m.items_summary}` : ""})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Line items */}
          <div className="space-y-3">
            {lines.map((line, i) => {
              const p = parcels.find((x) => x.gr_number === line.gr);
              const opts = openIdx === i ? optionsFor(i) : [];
              const itemOpts = itemOptionsFor(i);
              const supplierOpts = supplierOptionsFor(i);
              const activeGrIdx = opts.length === 0 ? -1 : Math.min(grHighlight, opts.length - 1);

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
                      <label className="block text-xs font-medium text-muted mb-1">
                        Filter by Item
                      </label>
                      <SearchableSelect
                        options={itemOpts}
                        value={line.item}
                        onChange={(val) => handleItemChange(i, val)}
                        placeholder="Type or select item..."
                        emptyLabel="All items in stock"
                        noMatchesText="No matching items in stock."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-muted mb-1">
                        Filter by Supplier{" "}
                        {line.item && (
                          <span className="text-subtle font-normal">
                            ({supplierOpts.length} with stock)
                          </span>
                        )}
                      </label>
                      <SearchableSelect
                        options={supplierOpts}
                        value={line.party}
                        onChange={(val) => handleSupplierChange(i, val)}
                        placeholder={
                          line.item
                            ? `Type or select ${line.item} supplier...`
                            : "Type or select supplier..."
                        }
                        emptyLabel={
                          line.item
                            ? `All suppliers with ${line.item} (${supplierOpts.length})`
                            : "All suppliers in stock"
                        }
                        noMatchesText={
                          line.item
                            ? `No suppliers with active ${line.item} stock.`
                            : "No matching suppliers in stock."
                        }
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3 items-start">
                    <div data-combo className="sm:col-span-2 relative">
                      <label className="block text-xs font-medium text-muted mb-1">
                        GR Number <span className="text-danger">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={line.text}
                          onChange={(e) => {
                            update(i, { text: e.target.value, gr: "" });
                            setOpenIdx(i);
                            setGrHighlight(0);
                          }}
                          onFocus={() => {
                            setOpenIdx(i);
                            setGrHighlight(0);
                          }}
                          onKeyDown={(e) => {
                            if (openIdx !== i) {
                              if (e.key === "ArrowDown") {
                                e.preventDefault();
                                setOpenIdx(i);
                                setGrHighlight(0);
                              }
                              return;
                            }
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              if (opts.length > 0) setGrHighlight((h) => (h + 1) % opts.length);
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              if (opts.length > 0) setGrHighlight((h) => (h - 1 + opts.length) % opts.length);
                            } else if (e.key === "Enter" && activeGrIdx >= 0 && opts[activeGrIdx]) {
                              e.preventDefault();
                              const picked = opts[activeGrIdx];
                              update(i, {
                                gr: picked.gr_number,
                                text: picked.gr_number,
                                item: line.item || picked.item_description,
                                party: line.party || picked.party_name || "",
                              });
                              setOpenIdx(null);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              setOpenIdx(null);
                            }
                          }}
                          placeholder="Type or select GR Number, Item, or Bill No..."
                          className="w-full border rounded-lg pl-3 pr-9 py-2 text-sm font-mono"
                          autoComplete="off"
                        />
                        {line.text && (
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-label="Clear GR"
                            onClick={() => {
                              update(i, { gr: "", text: "" });
                              setOpenIdx(i);
                              setGrHighlight(0);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-ink px-1"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                      {openIdx === i && opts.length > 0 && (
                        <ul className="absolute z-20 mt-1 w-full bg-menu border rounded-xl max-h-64 overflow-y-auto shadow-xl divide-y divide-line">
                          {opts.map((o, idx) => (
                            <li
                              key={o.gr_number}
                              onMouseEnter={() => setGrHighlight(idx)}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                update(i, {
                                  gr: o.gr_number,
                                  text: o.gr_number,
                                  item: line.item || o.item_description,
                                  party: line.party || o.party_name || "",
                                });
                                setOpenIdx(null);
                              }}
                              className={`px-3 py-2.5 cursor-pointer text-xs transition-colors ${
                                idx === activeGrIdx ? "bg-soft" : "hover:bg-soft"
                              }`}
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

                  {showRates && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="w-44">
                        <label className="block text-xs font-medium text-muted mb-1">
                          Sale Rate (₹/{p?.primary_unit || "unit"}) <span className="text-subtle font-normal">(opt)</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.rate}
                          onChange={(e) => update(i, { rate: e.target.value })}
                          placeholder="e.g. 175.00"
                          className="w-full border rounded-lg px-3 py-1.5 text-sm tabular-nums"
                        />
                      </div>
                      {line.rate.trim() !== "" && Number(line.qty) > 0 && (
                        <p className="text-xs text-muted pt-5 tabular-nums">
                          Line total:{" "}
                          <strong className="text-ink">
                            {formatInr(Math.round(Number(line.qty) * Number(line.rate) * 100) / 100)}
                          </strong>
                        </p>
                      )}
                    </div>
                  )}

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
              <dd className="text-right flex items-center justify-end gap-1.5">
                <span>{buyerRef.trim() || "—"}</span>
                {activeRefMatches.length > 0 && (
                  <span className="rounded-full bg-warn-soft border border-warn/30 px-1.5 py-0.5 text-[10px] font-semibold text-warn">
                    Duplicate
                  </span>
                )}
              </dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Sale Date</dt>
              <dd className="text-right">{soldDate || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Line Items</dt>
              <dd className="font-semibold tabular-nums">{lines.length}</dd>
            </div>
          </dl>

          <div className="rounded-lg bg-soft/60 p-3 space-y-1">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-muted">Total Dispatch Quantity</p>
              <button
                type="button"
                onClick={() => setShowRates(!showRates)}
                className="text-[11px] text-accent hover:underline"
              >
                {showRates ? "Hide ₹" : "Add ₹ rate"}
              </button>
            </div>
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
            {showRates && totalSaleAmount !== null && (
              <p className="text-sm font-semibold text-ok tabular-nums pt-1 border-t border-line">
                Total Value: {formatInr(totalSaleAmount)}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || checkingDup || !ready}
            className="w-full rounded-lg bg-accent text-accent-ink py-2.5 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading
              ? "Processing Sale..."
              : checkingDup
                ? "Checking Invoice..."
                : `Log Sale (${lines.length} item${lines.length > 1 ? "s" : ""})`}
          </button>

          <p className="text-[11px] text-subtle leading-relaxed">
            Stock is deducted atomically with row-level locks to prevent overselling across office PCs.
          </p>
        </aside>
      </form>

      {dupConfirmMatches && (
        <AppDialog
          open
          elevated
          onOpenChange={(next) => {
            if (!next && !loading) setDupConfirmMatches(null);
          }}
          maxWidth="max-w-md"
        >
          <div className="flex items-start gap-3 mb-3">
            <div className="w-9 h-9 rounded-lg bg-warn-soft text-warn flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold leading-tight">
                Duplicate Invoice / Ref — Double Check
              </h2>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Invoice / Ref <strong className="font-mono text-ink">{buyerRef.trim()}</strong> is
                already logged on {dupConfirmMatches.length} active sale
                {dupConfirmMatches.length > 1 ? "s" : ""}. Please verify this bill is not being
                entered twice.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-warn/30 bg-warn-soft/60 p-3 space-y-1.5 text-xs mb-4 max-h-48 overflow-y-auto">
            {dupConfirmMatches.map((m) => (
              <div key={m.sale_id} className="leading-snug">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink">{m.sale_code}</span>
                  <span className="text-[11px] text-muted">
                    {new Date(m.sold_date).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-[11px] text-muted">
                  {m.outbound_party_name || "No buyer"}
                  {m.items_summary ? ` · ${m.items_summary}` : ""}
                </p>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => setDupConfirmMatches(null)}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-soft disabled:opacity-50"
            >
              Cancel &amp; Check
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => submitSale()}
              className="rounded-lg bg-warn text-black px-4 py-1.5 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Logging Sale..." : "Yes, Log Sale Anyway"}
            </button>
          </div>
        </AppDialog>
      )}
    </main>
  );
}
