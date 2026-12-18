"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  SaleRow,
  StockRow,
  dateKeyInOffset,
  formatTotals,
  isSettledRow,
  toHundredths,
} from "@/lib/stock";
import GrDetailDrawer from "../components/GrDetailDrawer";
import EditParcelModal from "../components/EditParcelModal";
import EditSaleModal from "../components/EditSaleModal";
import DispatchSlipModal from "../components/DispatchSlipModal";
import EditPasswordGate from "../components/EditPasswordGate";
import MarkPaidModal from "../components/MarkPaidModal";

function sumQuantityInByUnit(rows: StockRow[]): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, r) => {
    const u = r.primary_unit || "unknown";
    acc[u] = (acc[u] || 0) + toHundredths(r.quantity_in);
    return acc;
  }, {});
}

function SettledContent() {
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";

  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [tab, setTab] = useState<"settled" | "paid_active">("settled");
  const [viewMode, setViewMode] = useState<"flat" | "supplier">("flat");
  const [search, setSearch] = useState(urlQ);
  const [paidFrom, setPaidFrom] = useState("");
  const [paidTo, setPaidTo] = useState("");

  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [editingParcel, setEditingParcel] = useState<StockRow | null>(null);
  const [markingPaidParcel, setMarkingPaidParcel] = useState<StockRow | null>(null);
  const [unmarkTarget, setUnmarkTarget] = useState<StockRow | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [slipSaleId, setSlipSaleId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    const [stockRes, salesRes] = await Promise.all([fetch("/api/stock"), fetch("/api/sales")]);
    if (stockRes.ok) setStock(await stockRes.json());
    if (salesRes.ok) setSales(await salesRes.json());
    setLastUpdated(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/stock"), fetch("/api/sales")])
      .then(async ([stockRes, salesRes]) => {
        if (!active) return;
        if (stockRes.ok) setStock(await stockRes.json());
        if (salesRes.ok) setSales(await salesRes.json());
        setLastUpdated(new Date());
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const nowMs = lastUpdated ? lastUpdated.getTime() : 0;
  const tzOffset = lastUpdated ? lastUpdated.getTimezoneOffset() : 0;

  const settledAll = useMemo(
    () =>
      stock
        .filter((s) => isSettledRow(s))
        .sort((a, b) => new Date(b.paid_at!).getTime() - new Date(a.paid_at!).getTime()),
    [stock]
  );

  const paidActiveAll = useMemo(
    () =>
      stock
        .filter((s) => s.is_active && Boolean(s.paid_at))
        .sort((a, b) => new Date(b.paid_at!).getTime() - new Date(a.paid_at!).getTime()),
    [stock]
  );

  const unpaidSoldOutCount = useMemo(
    () => stock.filter((s) => !s.is_active && !s.paid_at).length,
    [stock]
  );

  const activeList = useMemo(() => {
    const base = tab === "settled" ? settledAll : paidActiveAll;
    const q = search.trim().toLowerCase();
    return base.filter((row) => {
      if (paidFrom || paidTo) {
        const key = row.paid_at ? dateKeyInOffset(row.paid_at, tzOffset) : "";
        if (paidFrom && key < paidFrom) return false;
        if (paidTo && key > paidTo) return false;
      }
      if (!q) return true;
      return (
        row.gr_number.toLowerCase().includes(q) ||
        row.item_description.toLowerCase().includes(q) ||
        (row.party_name || "").toLowerCase().includes(q) ||
        (row.bill_number || "").toLowerCase().includes(q) ||
        (row.payment_note || "").toLowerCase().includes(q)
      );
    });
  }, [tab, settledAll, paidActiveAll, search, paidFrom, paidTo, tzOffset]);

  const groupedBySupplier = useMemo(() => {
    const map = new Map<string, StockRow[]>();
    for (const r of activeList) {
      const k = r.party_name || "No supplier";
      const list = map.get(k) ?? [];
      list.push(r);
      map.set(k, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [activeList]);

  const settledTotals = useMemo(() => sumQuantityInByUnit(settledAll), [settledAll]);
  const distinctSettledSuppliers = useMemo(
    () => new Set(settledAll.map((s) => s.party_name).filter(Boolean)).size,
    [settledAll]
  );

  const selectedParcel = useMemo(
    () => (selectedParcelId ? stock.find((s) => s.id === selectedParcelId) ?? null : null),
    [selectedParcelId, stock]
  );

  const editingSaleLines = useMemo(
    () => (editingSaleId ? sales.filter((s) => s.sale_id === editingSaleId) : []),
    [editingSaleId, sales]
  );

  const slipSaleLines = useMemo(
    () => (slipSaleId ? sales.filter((s) => s.sale_id === slipSaleId) : []),
    [slipSaleId, sales]
  );

  async function executeUnmarkPaid(parcel: StockRow, editPassword: string) {
    setBanner(null);
    const res = await fetch(`/api/parcels/${parcel.id}/pay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-edit-password": editPassword,
      },
      body: JSON.stringify({ paid: false }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBanner({
        type: "success",
        text: `GR ${parcel.gr_number} unmarked as paid and restored to the main Dashboard.`,
      });
      loadAll();
    } else {
      setBanner({ type: "error", text: data.error || "Failed to unmark paid status." });
    }
    setUnmarkTarget(null);
  }

  function renderTable(rows: StockRow[], hideSupplier = false) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
              <th className="py-2.5 pl-4 pr-3 font-medium">GR Number</th>
              <th className="py-2.5 pr-3 font-medium">Item</th>
              {!hideSupplier && <th className="py-2.5 pr-3 font-medium">Supplier</th>}
              <th className="py-2.5 pr-3 font-medium">Bill</th>
              <th className="py-2.5 pr-3 font-medium">Received</th>
              <th className="py-2.5 pr-3 text-right font-medium">Qty In</th>
              {tab === "paid_active" && (
                <th className="py-2.5 pr-3 text-right font-medium">Remaining</th>
              )}
              <th className="py-2.5 pr-3 font-medium">Paid On</th>
              <th className="py-2.5 pr-3 font-medium">Payment Note</th>
              <th className="py-2.5 pr-4 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-surface-hover transition-colors">
                <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setSelectedParcelId(row.id)}
                    className="font-mono font-semibold text-accent hover:underline text-left"
                  >
                    {row.gr_number}
                  </button>
                </td>
                <td className="py-2.5 pr-3 font-medium">{row.item_description}</td>
                {!hideSupplier && <td className="py-2.5 pr-3 text-muted">{row.party_name || "—"}</td>}
                <td className="py-2.5 pr-3 font-mono text-muted">{row.bill_number || "—"}</td>
                <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                  {new Date(row.received_date).toLocaleDateString()}
                </td>
                <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                  {row.quantity_in} <span className="text-subtle">{row.primary_unit}</span>
                </td>
                {tab === "paid_active" && (
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums font-semibold">
                    {row.quantity_remaining} <span className="text-subtle font-normal">{row.primary_unit}</span>
                  </td>
                )}
                <td className="py-2.5 pr-3 whitespace-nowrap">
                  <span className="inline-block rounded-full bg-ok-soft text-ok px-2 py-0.5 text-[10px] font-semibold">
                    {row.paid_at ? new Date(row.paid_at).toLocaleDateString() : "Paid"}
                  </span>
                </td>
                <td className="py-2.5 pr-3 text-muted max-w-[200px] truncate" title={row.payment_note || undefined}>
                  {row.payment_note || "—"}
                </td>
                <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setUnmarkTarget(row)}
                    className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft"
                  >
                    Unmark Paid
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className={slipSaleLines.length > 0 ? "print:hidden space-y-5" : "space-y-5"}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Settled &amp; Paid Purchases</h1>
            <p className="text-xs text-muted mt-0.5">
              Completely sold &amp; paid inbound bills are archived here so your main Dashboard stays clean.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href="/api/stock/export?scope=settled"
              className="rounded-lg border bg-surface px-3 py-2 font-medium hover:bg-soft transition-colors"
            >
              Export Settled CSV
            </a>
            <Link
              href="/dashboard"
              className="rounded-lg border bg-surface px-3 py-2 font-medium text-accent hover:bg-soft transition-colors"
            >
              Back to Dashboard →
            </Link>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
              banner.type === "success"
                ? "bg-ok-soft border-ok/30 text-ok"
                : "bg-danger-soft border-danger/30 text-danger"
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="text-xs">
              ✕
            </button>
          </div>
        )}

        {/* KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Settled &amp; Archived</p>
            <p className="text-2xl font-semibold tabular-nums mt-1 text-ok">{settledAll.length}</p>
            <p className="text-xs text-subtle mt-1">
              {distinctSettledSuppliers} supplier{distinctSettledSuppliers === 1 ? "" : "s"}
            </p>
          </div>

          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Total Settled Volume</p>
            <p className="text-xl font-semibold tabular-nums mt-1 leading-tight">
              {formatTotals(settledTotals)}
            </p>
            <p className="text-xs text-subtle mt-1">Sold &amp; paid purchases</p>
          </div>

          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Paid — Still Selling</p>
            <p className="text-2xl font-semibold tabular-nums mt-1">{paidActiveAll.length}</p>
            <p className="text-xs text-subtle mt-1">Visible in Dashboard Pending</p>
          </div>

          <Link
            href="/dashboard#soldout"
            className="rounded-xl border bg-surface p-4 hover:bg-surface-hover transition-colors block"
          >
            <p className="text-xs font-medium text-muted">Sold Out — Unpaid</p>
            <p className="text-2xl font-semibold tabular-nums mt-1 text-warn">
              {unpaidSoldOutCount}
            </p>
            <p className="text-xs text-accent mt-1">Review on Dashboard →</p>
          </Link>
        </div>

        {/* Tabs + Filters */}
        <div className="rounded-xl border bg-surface p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              <button
                type="button"
                onClick={() => setTab("settled")}
                className={`px-3 py-1.5 transition-colors ${
                  tab === "settled" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                Settled Archive ({settledAll.length})
              </button>
              <button
                type="button"
                onClick={() => setTab("paid_active")}
                className={`px-3 py-1.5 transition-colors ${
                  tab === "paid_active" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                Paid — Still in Stock ({paidActiveAll.length})
              </button>
            </div>

            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={`px-3 py-1.5 ${
                  viewMode === "flat" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                Flat Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode("supplier")}
                className={`px-3 py-1.5 ${
                  viewMode === "supplier" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                By Supplier
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GR, item, supplier, bill no, or payment note..."
              className="flex-1 min-w-[220px] border rounded-lg px-3 py-1.5 text-sm"
            />
            <label className="flex items-center gap-1.5 text-muted">
              <span>Paid From</span>
              <input
                type="date"
                value={paidFrom}
                onChange={(e) => setPaidFrom(e.target.value)}
                className="border rounded-lg px-2 py-1.5 text-ink"
              />
            </label>
            <label className="flex items-center gap-1.5 text-muted">
              <span>To</span>
              <input
                type="date"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                className="border rounded-lg px-2 py-1.5 text-ink"
              />
            </label>
            {(search || paidFrom || paidTo) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPaidFrom("");
                  setPaidTo("");
                }}
                className="text-accent hover:underline font-medium px-1"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="rounded-xl border bg-surface py-12 text-center text-sm text-muted">
            Loading settled purchases...
          </div>
        ) : activeList.length === 0 ? (
          <div className="rounded-xl border bg-surface py-12 px-4 text-center space-y-2">
            <p className="text-sm text-muted">
              {tab === "settled"
                ? settledAll.length === 0
                  ? "No settled & paid purchases archived yet."
                  : "No settled purchases match your current filter."
                : paidActiveAll.length === 0
                  ? "No active parcels marked paid yet."
                  : "No paid active parcels match your current filter."}
            </p>
            {tab === "settled" && settledAll.length === 0 && unpaidSoldOutCount > 0 && (
              <p className="text-xs text-subtle">
                You have{" "}
                <Link href="/dashboard#soldout" className="text-accent underline">
                  {unpaidSoldOutCount} sold-out GR{unpaidSoldOutCount === 1 ? "" : "s"}
                </Link>{" "}
                ready to be marked paid on the Dashboard.
              </p>
            )}
          </div>
        ) : viewMode === "flat" ? (
          <section className="rounded-xl border bg-surface overflow-hidden">
            {renderTable(activeList)}
          </section>
        ) : (
          <div className="space-y-4">
            {groupedBySupplier.map(([supplier, rows]) => (
              <section key={supplier} className="rounded-xl border bg-surface overflow-hidden">
                <div className="px-4 py-3 border-b flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold">{supplier}</h2>
                    <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] text-muted font-medium">
                      {rows.length} GR{rows.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-muted tabular-nums">
                    {formatTotals(sumQuantityInByUnit(rows))}
                  </span>
                </div>
                {renderTable(rows, true)}
              </section>
            ))}
          </div>
        )}
      </div>

      {selectedParcel && (
        <GrDetailDrawer
          parcel={selectedParcel}
          sales={sales}
          nowMs={nowMs}
          onClose={() => setSelectedParcelId(null)}
          onEditParcel={(row) => {
            setSelectedParcelId(null);
            setEditingParcel(row);
          }}
          onMarkPaid={(row) => {
            setSelectedParcelId(null);
            setMarkingPaidParcel(row);
          }}
          onUnmarkPaid={(row) => {
            setSelectedParcelId(null);
            setUnmarkTarget(row);
          }}
          onEditSale={(saleId) => {
            setSelectedParcelId(null);
            setEditingSaleId(saleId);
          }}
          onViewSlip={(saleId) => {
            setSelectedParcelId(null);
            setSlipSaleId(saleId);
          }}
          onClosed={(text) => {
            setBanner({ type: "success", text });
            loadAll();
          }}
        />
      )}

      {markingPaidParcel && (
        <MarkPaidModal
          parcel={markingPaidParcel}
          allStock={stock}
          onClose={() => setMarkingPaidParcel(null)}
          onSaved={(text) => {
            setBanner({ type: "success", text });
            loadAll();
          }}
        />
      )}

      {editingParcel && (
        <EditParcelModal
          parcel={editingParcel}
          onClose={() => setEditingParcel(null)}
          onSaved={(text) => {
            setBanner({ type: "success", text });
            loadAll();
          }}
        />
      )}

      {editingSaleLines.length > 0 && (
        <EditSaleModal
          saleLines={editingSaleLines}
          onClose={() => setEditingSaleId(null)}
          onSaved={(text) => {
            setBanner({ type: "success", text });
            loadAll();
          }}
        />
      )}

      {slipSaleLines.length > 0 && (
        <DispatchSlipModal
          saleLines={slipSaleLines}
          onClose={() => setSlipSaleId(null)}
        />
      )}

      {unmarkTarget && (
        <EditPasswordGate
          title={`Unmark Paid — GR ${unmarkTarget.gr_number}`}
          description="Enter the edit password to clear the paid status and restore this purchase to the main Dashboard."
          confirmLabel="Unmark Paid"
          onUnlocked={(pw) => executeUnmarkPaid(unmarkTarget, pw)}
          onClose={() => setUnmarkTarget(null)}
        />
      )}
    </main>
  );
}

export default function SettledPage() {
  return (
    <Suspense
      fallback={
        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-sm text-muted">
          Loading settled purchases...
        </main>
      }
    >
      <SettledContent />
    </Suspense>
  );
}
