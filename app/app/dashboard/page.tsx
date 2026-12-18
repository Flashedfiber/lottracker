"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DEFAULT_REMNANT_THRESHOLD,
  SaleRow,
  StockRow,
  computeInventoryValuation,
  daysSince,
  formatHundredths,
  formatInr,
  formatTotals,
  groupAnchor,
  isRemnantRow,
  isSettledRow,
  matchesSalesFilters,
  sumByUnit,
  sumSalesByUnit,
  toHundredths,
} from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";
import StockBreakdownChart from "../components/StockBreakdownChart";
import EditParcelModal from "../components/EditParcelModal";
import EditSaleModal from "../components/EditSaleModal";
import GrDetailDrawer from "../components/GrDetailDrawer";
import DispatchSlipModal from "../components/DispatchSlipModal";
import EditPasswordGate from "../components/EditPasswordGate";
import MarkPaidModal from "../components/MarkPaidModal";

function StockTable({
  rows,
  hideItem = false,
  hideParty = false,
  showRates = false,
  onSelect,
  onEdit,
  onMarkPaid,
  nowMs,
}: {
  rows: StockRow[];
  hideItem?: boolean;
  hideParty?: boolean;
  showRates?: boolean;
  onSelect: (row: StockRow) => void;
  onEdit: (row: StockRow) => void;
  onMarkPaid: (row: StockRow) => void;
  nowMs: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
            <th className="py-2.5 pl-4 pr-3 font-medium">GR Number</th>
            {!hideItem && <th className="py-2.5 pr-3 font-medium">Item</th>}
            {!hideParty && <th className="py-2.5 pr-3 font-medium">Supplier</th>}
            <th className="py-2.5 pr-3 font-medium">Bill</th>
            <th className="py-2.5 pr-3 font-medium">Received</th>
            <th className="py-2.5 pr-3 text-right font-medium">In</th>
            <th className="py-2.5 pr-3 text-right font-medium">Sold</th>
            <th className="py-2.5 pr-3 text-right font-medium">Remaining</th>
            {showRates && <th className="py-2.5 pr-3 text-right font-medium">Rate / Value</th>}
            <th className="py-2.5 pr-3 font-medium">Taka/Bales</th>
            <th className="py-2.5 pr-4 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => {
            const age = row.is_active && nowMs > 0 ? daysSince(row.received_date, nowMs) : 0;
            const remnant = isRemnantRow(row, DEFAULT_REMNANT_THRESHOLD);
            return (
              <tr
                key={row.id || row.gr_number}
                className={`hover:bg-surface-hover transition-colors ${!row.is_active ? "text-subtle" : ""}`}
              >
                <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onSelect(row)}
                    className="font-mono font-semibold text-accent hover:underline text-left"
                    title="Inspect GR ledger & history"
                  >
                    {row.gr_number}
                  </button>
                  {remnant && (
                    <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-warn-soft text-warn">
                      Remnant
                    </span>
                  )}
                  {row.paid_at && (
                    <span
                      title={`Paid on ${new Date(row.paid_at).toLocaleDateString()}${row.payment_note ? ` · ${row.payment_note}` : ""}`}
                      className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-ok-soft text-ok"
                    >
                      Paid
                    </span>
                  )}
                </td>
                {!hideItem && <td className="py-2.5 pr-3 font-medium">{row.item_description}</td>}
                {!hideParty && <td className="py-2.5 pr-3 text-muted">{row.party_name || "—"}</td>}
                <td className="py-2.5 pr-3 font-mono text-muted">{row.bill_number || "—"}</td>
                <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                  {new Date(row.received_date).toLocaleDateString()}
                  {row.is_active && age > 90 && (
                    <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-danger-soft text-danger">
                      {age}d
                    </span>
                  )}
                  {row.is_active && age > 60 && age <= 90 && (
                    <span className="ml-1.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold bg-warn-soft text-warn">
                      {age}d
                    </span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums text-muted">
                  {row.quantity_in} <span className="text-subtle">{row.primary_unit}</span>
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-muted">{row.quantity_sold}</td>
                <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap tabular-nums">
                  {row.quantity_remaining}{" "}
                  <span className="text-subtle font-normal">{row.primary_unit}</span>
                </td>
                {showRates && (
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                    {row.purchase_rate !== null && row.purchase_rate !== undefined ? (
                      <div>
                        <span className="text-muted">₹{row.purchase_rate}</span>
                        {row.is_active && (
                          <span className="block text-[10px] font-semibold text-ok">
                            {formatInr(
                              (toHundredths(row.quantity_remaining) / 100) * Number(row.purchase_rate)
                            )}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-subtle">—</span>
                    )}
                  </td>
                )}
                <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                  {row.unit_quantity ? `${row.unit_quantity} T/B` : "—"}
                </td>
                <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    {!row.paid_at && (
                      <button
                        type="button"
                        onClick={() => onMarkPaid(row)}
                        className="rounded-md border border-ok/30 bg-ok-soft px-2 py-1 text-[11px] font-medium text-ok hover:opacity-85 transition-opacity"
                      >
                        {row.is_active ? "Pay" : "Mark Paid"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(row)}
                      className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft transition-colors"
                    >
                      Edit
                    </button>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const SALES_PAGE_SIZE = 25;

function DashboardContent() {
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const urlGr = searchParams.get("gr") ?? "";

  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [search, setSearch] = useState(urlQ);
  const [salesFrom, setSalesFrom] = useState("");
  const [salesTo, setSalesTo] = useState("");
  const [salesStatus, setSalesStatus] = useState<"all" | "active" | "voided">("all");
  const [hideSettledSales, setHideSettledSales] = useState(false);
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [showChart, setShowChart] = useState(true);
  const [hideRemnants, setHideRemnants] = useState(false);
  const [groupBy, setGroupBy] = useState<"item" | "party">("item");
  const [salesShown, setSalesShown] = useState(SALES_PAGE_SIZE);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<{ id: string; code: string } | null>(null);
  const [markingPaidParcel, setMarkingPaidParcel] = useState<StockRow | null>(null);
  const [unmarkTarget, setUnmarkTarget] = useState<StockRow | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [editingParcel, setEditingParcel] = useState<StockRow | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [slipSaleId, setSlipSaleId] = useState<string | null>(null);
  const [showRates, setShowRates] = useShowRates();
  const [handledGrParam, setHandledGrParam] = useState<string>("");

  // Sync URL query params from Ctrl+K command palette jumps.
  useEffect(() => {
    if (urlQ) {
      const t = setTimeout(() => setSearch(urlQ), 0);
      return () => clearTimeout(t);
    }
  }, [urlQ]);

  useEffect(() => {
    if (!urlGr || urlGr === handledGrParam || stock.length === 0) return;
    const match = stock.find((s) => s.gr_number.toLowerCase() === urlGr.toLowerCase());
    if (match) {
      const t = setTimeout(() => {
        setSelectedParcelId(match.id);
        setHandledGrParam(urlGr);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [urlGr, handledGrParam, stock]);

  const loadStock = useCallback(async () => {
    const res = await fetch("/api/stock");
    if (!res.ok) return;
    const data = await res.json();
    setStock(data);
    setLastUpdated(new Date());
  }, []);

  const loadSales = useCallback(async () => {
    const res = await fetch("/api/sales");
    if (!res.ok) return;
    const data = await res.json();
    setSales(data);
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      fetch("/api/stock")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data) {
            setStock(data);
            setLastUpdated(new Date());
          }
        })
        .catch(() => {});

      fetch("/api/sales")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data) setSales(data);
        })
        .catch(() => {});
    };

    refresh();
    const interval = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  async function executeVoid(id: string, editPassword: string) {
    setVoidingId(id);
    setActionMessage(null);

    const res = await fetch(`/api/sales/${id}/void`, {
      method: "POST",
      headers: { "x-edit-password": editPassword },
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      setActionMessage({ type: "success", text: "Sale voided, stock restored." });
      loadStock();
      loadSales();
    } else {
      setActionMessage({ type: "error", text: data.error || "Failed to void sale." });
    }
    setVoidingId(null);
    setVoidTarget(null);
  }

  async function executeUnmarkPaid(parcel: StockRow, editPassword: string) {
    setActionMessage(null);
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
      setActionMessage({ type: "success", text: `GR ${parcel.gr_number} unmarked as paid.` });
      loadStock();
      loadSales();
    } else {
      setActionMessage({ type: "error", text: data.error || "Failed to unmark paid." });
    }
    setUnmarkTarget(null);
  }

  const nowMs = lastUpdated ? lastUpdated.getTime() : 0;
  const tzOffsetMinutes = lastUpdated ? lastUpdated.getTimezoneOffset() : 0;
  const q = search.trim().toLowerCase();

  const filteredStock = useMemo(
    () =>
      stock.filter((s) => {
        if (!q) return true;
        return (
          s.gr_number.toLowerCase().includes(q) ||
          s.item_description.toLowerCase().includes(q) ||
          (s.bill_number || "").toLowerCase().includes(q) ||
          (s.party_name || "").toLowerCase().includes(q)
        );
      }),
    [stock, q]
  );

  const filteredSales = useMemo(
    () =>
      sales.filter((s) => {
        if (hideSettledSales && s.parcel_settled) return false;
        return matchesSalesFilters(s, {
          q: search,
          from: salesFrom,
          to: salesTo,
          status: salesStatus,
          tzOffsetMinutes,
        });
      }),
    [sales, hideSettledSales, search, salesFrom, salesTo, salesStatus, tzOffsetMinutes]
  );

  const filteredSalesTotals = useMemo(
    () => sumSalesByUnit(filteredSales, salesStatus === "voided"),
    [filteredSales, salesStatus]
  );

  const salesExportQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (salesFrom) params.set("from", salesFrom);
    if (salesTo) params.set("to", salesTo);
    if (salesStatus !== "all") params.set("status", salesStatus);
    params.set("tz", String(tzOffsetMinutes));
    return params.toString();
  }, [search, salesFrom, salesTo, salesStatus, tzOffsetMinutes]);

  const allPendingStock = useMemo(() => filteredStock.filter((s) => s.is_active), [filteredStock]);
  const remnantCount = useMemo(
    () => allPendingStock.filter((s) => isRemnantRow(s, DEFAULT_REMNANT_THRESHOLD)).length,
    [allPendingStock]
  );
  const aging60Count = useMemo(
    () =>
      nowMs > 0
        ? allPendingStock.filter((s) => daysSince(s.received_date, nowMs) > 60).length
        : 0,
    [allPendingStock, nowMs]
  );
  const pendingStock = useMemo(
    () =>
      hideRemnants
        ? allPendingStock.filter((s) => !isRemnantRow(s, DEFAULT_REMNANT_THRESHOLD))
        : allPendingStock,
    [allPendingStock, hideRemnants]
  );
  // Completely sold + paid purchases move out of the normal Dashboard into /settled.
  const settledStockCount = useMemo(
    () => stock.filter((s) => isSettledRow(s)).length,
    [stock]
  );
  const unpaidSoldOutStock = useMemo(
    () => filteredStock.filter((s) => !s.is_active && !s.paid_at),
    [filteredStock]
  );
  const dashboardStock = useMemo(
    () => filteredStock.filter((s) => !isSettledRow(s)),
    [filteredStock]
  );

  const visibleSales = filteredSales.slice(0, salesShown);
  const firstLine = useMemo(() => {
    const seen = new Set<string>();
    const first = new Set<string>();
    for (const s of visibleSales) {
      if (!seen.has(s.sale_id)) {
        seen.add(s.sale_id);
        first.add(s.line_id);
      }
    }
    return first;
  }, [visibleSales]);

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

  const totalsByUnit = useMemo(() => sumByUnit(pendingStock), [pendingStock]);
  const valuation = useMemo(() => computeInventoryValuation(pendingStock), [pendingStock]);

  const sellThroughByGroup = useMemo(() => {
    const keyOf = (s: StockRow) => (groupBy === "item" ? s.item_description : s.party_name || "No party");
    const acc = new Map<string, { inH: number; soldH: number }>();
    for (const s of dashboardStock) {
      const k = keyOf(s);
      const cur = acc.get(k) ?? { inH: 0, soldH: 0 };
      cur.inH += toHundredths(s.quantity_in);
      cur.soldH += toHundredths(s.quantity_sold);
      acc.set(k, cur);
    }
    const pctMap = new Map<string, number>();
    for (const [k, v] of acc.entries()) {
      pctMap.set(k, v.inH > 0 ? Math.round((v.soldH / v.inH) * 100) : 0);
    }
    return pctMap;
  }, [dashboardStock, groupBy]);

  const itemGroups = useMemo(() => {
    const keyOf = (s: StockRow) => (groupBy === "item" ? s.item_description : s.party_name || "No party");
    const map = new Map<string, StockRow[]>();
    for (const s of pendingStock) {
      const list = map.get(keyOf(s)) ?? [];
      list.push(s);
      map.set(keyOf(s), list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [pendingStock, groupBy]);

  function scrollToGroup(name: string) {
    const el = document.getElementById(groupAnchor(groupBy, name));
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openParcelByGr(grNumber: string) {
    const found = stock.find((s) => s.gr_number === grNumber);
    if (found) setSelectedParcelId(found.id);
  }

  const hasSalesFilter = Boolean(salesFrom || salesTo || salesStatus !== "all");

  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className={slipSaleLines.length > 0 ? "print:hidden space-y-5" : "space-y-5"}>
        {/* Top Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight">Stock Dashboard</h1>
              {lastUpdated && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ok-soft px-2.5 py-0.5 text-[11px] font-medium text-ok">
                  <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
                  Live · {lastUpdated.toLocaleTimeString()}
                </span>
              )}
            </div>
            <p className="text-xs text-muted mt-0.5">
              Real-time GR inventory, stock distribution, and outbound sales ledger.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={`/api/export/xlsx?rates=${showRates ? "1" : "0"}&tz=${tzOffsetMinutes}`}
              className="rounded-lg border bg-surface px-3 py-2 font-medium hover:bg-soft transition-colors"
              title="Download multi-sheet Excel workbook (Pending, Sales, Item Summary, Supplier Summary, Settled)"
            >
              Export Excel (.xlsx)
            </a>
            <a
              href="/api/stock/export"
              className="rounded-lg border bg-surface px-3 py-2 font-medium hover:bg-soft transition-colors"
            >
              Stock CSV
            </a>
            <Link
              href="/inbound"
              className="rounded-lg border bg-surface px-3 py-2 font-medium hover:bg-soft transition-colors"
            >
              + Inbound
            </Link>
            <Link
              href="/outbound"
              className="rounded-lg bg-accent text-accent-ink px-3.5 py-2 font-medium hover:opacity-90 transition-opacity"
            >
              + Record Sale
            </Link>
          </div>
        </div>

        {/* Status banner */}
        {actionMessage && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between gap-2 ${
              actionMessage.type === "success"
                ? "bg-ok-soft border-ok/30 text-ok"
                : "bg-danger-soft border-danger/30 text-danger"
            }`}
          >
            <span>{actionMessage.text}</span>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-xs opacity-75 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {/* KPI Strip */}
        <div className={`grid grid-cols-2 ${showRates ? "lg:grid-cols-5" : "lg:grid-cols-4"} gap-3.5`}>
          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Active GR Lots</p>
            <p className="text-2xl font-semibold tabular-nums mt-1">{pendingStock.length}</p>
            <p className="text-xs text-subtle mt-1">
              {unpaidSoldOutStock.length} unpaid sold out · {settledStockCount} settled
            </p>
          </div>

          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Remaining Inventory</p>
            {Object.entries(totalsByUnit).length === 0 ? (
              <p className="text-2xl font-semibold tabular-nums mt-1">0</p>
            ) : (
              <div className="mt-1 space-y-0.5">
                {Object.entries(totalsByUnit).map(([unit, total]) => (
                  <p key={unit} className="text-xl font-semibold tabular-nums leading-tight">
                    {formatHundredths(total)}{" "}
                    <span className="text-xs font-normal capitalize text-subtle">{unit}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {showRates && (
            <div className="rounded-xl border bg-surface p-4">
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-medium text-muted">Live Stock Value</p>
                <button
                  type="button"
                  onClick={() => setShowRates(false)}
                  className="text-[10px] text-subtle hover:text-ink"
                >
                  Hide
                </button>
              </div>
              <p className="text-xl font-semibold tabular-nums mt-1 text-ok">
                {formatInr(valuation.totalValue)}
              </p>
              <p className="text-xs text-subtle mt-1">
                {valuation.pricedCount}/{valuation.totalCount} active GRs priced
              </p>
            </div>
          )}

          <Link
            href="/analytics"
            className="rounded-xl border bg-surface p-4 hover:bg-surface-hover transition-colors block"
          >
            <p className="text-xs font-medium text-muted">Aging Lots (60d+)</p>
            <p className="text-2xl font-semibold tabular-nums mt-1 text-warn">{aging60Count}</p>
            <p className="text-xs text-subtle mt-1">Inspect in Analytics →</p>
          </Link>

          <button
            type="button"
            onClick={() => setHideRemnants((v) => !v)}
            className="text-left rounded-xl border bg-surface p-4 hover:bg-surface-hover transition-colors"
          >
            <p className="text-xs font-medium text-muted">
              Remnant Lots (≤{DEFAULT_REMNANT_THRESHOLD})
            </p>
            <p className="text-2xl font-semibold tabular-nums mt-1">{remnantCount}</p>
            <p className="text-xs text-accent mt-1">
              {hideRemnants ? "Hidden · click to show" : "Visible · click to hide"}
            </p>
          </button>
        </div>

        {/* Unified Search & View Controls Bar */}
        <div className="rounded-xl border bg-surface p-3 space-y-3">
          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="text"
                placeholder="Search GR number, item, supplier, buyer party, bill no, or sale code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border rounded-lg pl-9 pr-8 py-2 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-ink px-1"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex rounded-lg border overflow-hidden bg-input">
                {(["item", "party"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupBy(g)}
                    className={`px-3 py-2 capitalize transition-colors ${
                      groupBy === g ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                    }`}
                  >
                    By {g === "party" ? "Supplier" : "Item"}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowChart((v) => !v)}
                className={`rounded-lg border px-3 py-2 transition-colors ${
                  showChart ? "bg-accent-soft text-accent border-accent/30 font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                {showChart ? "Chart: On" : "Chart: Off"}
              </button>
            </div>
          </div>

          {/* Section jump pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href="#pending"
                className="rounded-md bg-soft px-2.5 py-1 font-medium text-ink hover:opacity-85"
              >
                Pending <span className="text-muted ml-1">{pendingStock.length}</span>
              </a>
              <a
                href="#soldout"
                className="rounded-md px-2.5 py-1 text-muted hover:bg-soft hover:text-ink transition-colors"
              >
                Sold Out (Unpaid) <span className="text-subtle ml-1">{unpaidSoldOutStock.length}</span>
              </a>
              <a
                href="#sales"
                className="rounded-md px-2.5 py-1 text-muted hover:bg-soft hover:text-ink transition-colors"
              >
                All Sales <span className="text-subtle ml-1">{filteredSales.length}</span>
              </a>
              <Link
                href="/settled"
                className="rounded-md px-2.5 py-1 text-ok hover:bg-ok-soft transition-colors font-medium"
              >
                Settled Archive <span className="ml-1">{settledStockCount} →</span>
              </Link>
            </div>
            <Link href="/analytics" className="text-accent hover:underline font-medium">
              Full Analytics →
            </Link>
          </div>
        </div>

        {/* Present-Stock Breakdown Chart */}
        {showChart && pendingStock.length > 0 && (
          <StockBreakdownChart
            activeRows={pendingStock}
            allRows={dashboardStock}
            groupBy={groupBy}
            onSelectGroup={scrollToGroup}
            compact
          />
        )}

        {/* Group Summary Cards */}
        {itemGroups.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {itemGroups.map(([name, rows]) => {
              const sellPct = sellThroughByGroup.get(name) ?? 0;
              return (
                <a
                  key={name}
                  href={`#${groupAnchor(groupBy, name)}`}
                  className="group rounded-xl border bg-surface p-3.5 hover:bg-surface-hover hover:border-line-strong transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-muted truncate group-hover:text-ink">
                      {name}
                    </p>
                    <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-[10px] font-medium text-muted">
                      {rows.length} GR
                    </span>
                  </div>
                  <p className="text-base font-semibold tabular-nums mt-1.5">
                    {formatTotals(sumByUnit(rows))}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-soft overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${sellPct}%`,
                          backgroundColor:
                            sellPct >= 75 ? "#10b981" : sellPct >= 40 ? "#0ea5e9" : "#f59e0b",
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-subtle tabular-nums">{sellPct}% sold</span>
                  </div>
                </a>
              );
            })}
          </div>
        )}

        {/* Pending Stock Tables */}
        <section id="pending" className="scroll-mt-20 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold tracking-tight">
              Pending Stock{" "}
              <span className="text-sm font-normal text-subtle">({pendingStock.length} lots)</span>
            </h2>
            <p className="text-xs text-muted">Click any GR Number to view its full ledger</p>
          </div>

          {itemGroups.map(([name, rows]) => {
            const sellPct = sellThroughByGroup.get(name) ?? 0;
            return (
              <div
                key={name}
                id={groupAnchor(groupBy, name)}
                className="rounded-xl border bg-surface overflow-hidden scroll-mt-20"
              >
                <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{name}</h3>
                    <span className="rounded-full bg-soft px-2 py-0.5 text-[11px] font-medium text-muted">
                      {rows.length} GR{rows.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="text-xs text-muted tabular-nums flex items-center gap-3">
                    <span className="font-semibold text-ink">
                      {formatTotals(sumByUnit(rows))} remaining
                    </span>
                    <span className="text-subtle">· {sellPct}% sold</span>
                  </div>
                </div>
                <StockTable
                  rows={rows}
                  hideItem={groupBy === "item"}
                  hideParty={groupBy === "party"}
                  showRates={showRates}
                  onSelect={(row) => setSelectedParcelId(row.id)}
                  onEdit={(row) => {
                    setActionMessage(null);
                    setEditingParcel(row);
                  }}
                  onMarkPaid={(row) => {
                    setActionMessage(null);
                    setMarkingPaidParcel(row);
                  }}
                  nowMs={nowMs}
                />
              </div>
            );
          })}

          {stock.length === 0 && (
            <div className="rounded-xl border bg-surface p-10 text-center text-sm text-muted">
              No parcels logged yet.
            </div>
          )}
          {stock.length > 0 && pendingStock.length === 0 && (
            <div className="rounded-xl border bg-surface p-10 text-center text-sm text-muted">
              {search
                ? `No pending matches for "${search}".`
                : hideRemnants && remnantCount > 0
                  ? "Only remnant lots remain — click the Remnant Lots card above to show them."
                  : "No pending stock — everything is sold out."}
            </div>
          )}
        </section>

        {/* Sold Out (Awaiting Payment) Accordion */}
        <section id="soldout" className="scroll-mt-20 rounded-xl border bg-surface overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSoldOut((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-sm font-semibold hover:bg-surface-hover transition-colors"
          >
            <span className="flex items-center gap-2">
              <span className="text-xs text-muted">{showSoldOut ? "▼" : "▶"}</span>
              Sold Out — Awaiting Payment
              <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">
                {unpaidSoldOutStock.length}
              </span>
            </span>
            <span className="text-xs font-normal text-muted">
              {showSoldOut ? "Collapse" : "Mark paid to move to Settled Archive"}
            </span>
          </button>
          {showSoldOut && (
            <div className="border-t border-line">
              {unpaidSoldOutStock.length === 0 ? (
                <p className="text-center text-muted py-6 text-sm">
                  All sold-out purchases have been paid and moved to{" "}
                  <Link href="/settled" className="text-accent underline">
                    Settled Archive
                  </Link>
                  .
                </p>
              ) : (
                <StockTable
                  rows={unpaidSoldOutStock}
                  showRates={showRates}
                  onSelect={(row) => setSelectedParcelId(row.id)}
                  onEdit={(row) => {
                    setActionMessage(null);
                    setEditingParcel(row);
                  }}
                  onMarkPaid={(row) => {
                    setActionMessage(null);
                    setMarkingPaidParcel(row);
                  }}
                  nowMs={nowMs}
                />
              )}
            </div>
          )}
        </section>

        {/* All Sales Card */}
        <section id="sales" className="scroll-mt-20 rounded-xl border bg-surface overflow-hidden">
          <div className="p-4 border-b space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">
                  Outbound Sales Ledger{" "}
                  <span className="text-xs font-normal text-subtle">
                    ({filteredSales.length} lines)
                  </span>
                </h2>
                {filteredSales.length > 0 && (
                  <p className="text-xs text-muted mt-0.5 tabular-nums">
                    Filtered total: <strong className="text-ink">{formatTotals(filteredSalesTotals)}</strong>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <a
                  href={`/api/sales/export?${salesExportQuery}`}
                  className="rounded-lg border px-3 py-1.5 font-medium hover:bg-soft transition-colors"
                >
                  Export CSV
                </a>
                <a
                  href={`/api/sales/export/pdf?${salesExportQuery}`}
                  className="rounded-lg bg-accent text-accent-ink px-3 py-1.5 font-medium hover:opacity-90 transition-opacity"
                >
                  Export PDF
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <label className="flex items-center gap-1.5">
                <span>From</span>
                <input
                  type="date"
                  value={salesFrom}
                  onChange={(e) => {
                    setSalesFrom(e.target.value);
                    setSalesShown(SALES_PAGE_SIZE);
                  }}
                  className="border rounded-lg px-2 py-1 text-ink"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span>To</span>
                <input
                  type="date"
                  value={salesTo}
                  onChange={(e) => {
                    setSalesTo(e.target.value);
                    setSalesShown(SALES_PAGE_SIZE);
                  }}
                  className="border rounded-lg px-2 py-1 text-ink"
                />
              </label>

              <div className="inline-flex rounded-lg border overflow-hidden bg-input">
                {(["all", "active", "voided"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setSalesStatus(st);
                      setSalesShown(SALES_PAGE_SIZE);
                    }}
                    className={`px-2.5 py-1 capitalize transition-colors ${
                      salesStatus === st ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {settledStockCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHideSettledSales((v) => !v);
                    setSalesShown(SALES_PAGE_SIZE);
                  }}
                  className={`rounded-lg border px-2.5 py-1 transition-colors ${
                    hideSettledSales
                      ? "bg-pill text-pill-ink font-medium"
                      : "text-muted hover:bg-soft"
                  }`}
                >
                  {hideSettledSales ? "Settled sales hidden" : "Hide settled sales"}
                </button>
              )}

              {hasSalesFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSalesFrom("");
                    setSalesTo("");
                    setSalesStatus("all");
                    setSalesShown(SALES_PAGE_SIZE);
                  }}
                  className="text-accent hover:underline px-1 font-medium"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
                  <th className="py-2.5 pl-4 pr-3 font-medium">Code</th>
                  <th className="py-2.5 pr-3 font-medium">Date</th>
                  <th className="py-2.5 pr-3 font-medium">GR Number</th>
                  <th className="py-2.5 pr-3 font-medium">Item</th>
                  <th className="py-2.5 pr-3 font-medium">Supplier</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Qty Sold</th>
                  {showRates && <th className="py-2.5 pr-3 text-right font-medium">Rate / Amt</th>}
                  <th className="py-2.5 pr-3 font-medium">Buyer / Ref</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleSales.map((sale) => (
                  <tr
                    key={sale.line_id}
                    className={`hover:bg-surface-hover transition-colors ${
                      sale.voided_at ? "text-subtle opacity-70" : ""
                    }`}
                  >
                    <td className={`py-2.5 pl-4 pr-3 font-mono text-muted whitespace-nowrap ${sale.voided_at ? "line-through" : ""}`}>
                      {sale.sale_code}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                      {new Date(sale.sold_date).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openParcelByGr(sale.gr_number)}
                        className="font-mono font-semibold text-accent hover:underline text-left"
                      >
                        {sale.gr_number}
                      </button>
                    </td>
                    <td className={`py-2.5 pr-3 ${sale.voided_at ? "line-through" : "font-medium"}`}>
                      {sale.item_description}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">{sale.party_name || "—"}</td>
                    <td className={`py-2.5 pr-3 text-right whitespace-nowrap tabular-nums font-semibold ${sale.voided_at ? "line-through font-normal" : ""}`}>
                      {sale.quantity_sold} <span className="font-normal text-subtle">{sale.primary_unit}</span>
                    </td>
                    {showRates && (
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                        {sale.sale_rate !== null && sale.sale_rate !== undefined ? (
                          <div>
                            <span className="text-muted">₹{sale.sale_rate}</span>
                            {!sale.voided_at && (
                              <span className="block text-[10px] font-semibold text-ok">
                                {formatInr(
                                  (toHundredths(sale.quantity_sold) / 100) * Number(sale.sale_rate)
                                )}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 pr-3">
                      {sale.outbound_party_name ? (
                        <>
                          <span className="font-medium text-ink">{sale.outbound_party_name}</span>
                          {sale.buyer_ref && <span className="text-muted"> · {sale.buyer_ref}</span>}
                        </>
                      ) : (
                        <span className="text-muted">{sale.buyer_ref || "—"}</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          sale.voided_at
                            ? "bg-soft text-subtle"
                            : "bg-ok-soft text-ok"
                        }`}
                      >
                        {sale.voided_at ? "Voided" : "Active"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                      {firstLine.has(sale.line_id) && (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSlipSaleId(sale.sale_id)}
                            className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft"
                          >
                            Slip
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActionMessage(null);
                              setEditingSaleId(sale.sale_id);
                            }}
                            className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft"
                          >
                            Edit
                          </button>
                          {!sale.voided_at && (
                            <button
                              type="button"
                              onClick={() => setVoidTarget({ id: sale.sale_id, code: sale.sale_code })}
                              disabled={voidingId === sale.sale_id}
                              className="rounded-md border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] font-medium text-danger hover:opacity-85 disabled:opacity-50"
                            >
                              {voidingId === sale.sale_id ? "..." : "Void"}
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {sales.length === 0 && (
              <p className="text-center text-muted py-8 text-sm">No sales logged yet.</p>
            )}
            {sales.length > 0 && filteredSales.length === 0 && (
              <p className="text-center text-muted py-8 text-sm">
                No sales match the current filters.
              </p>
            )}
            {filteredSales.length > salesShown && (
              <button
                onClick={() => setSalesShown((n) => n + SALES_PAGE_SIZE)}
                className="w-full text-center text-xs font-medium text-accent hover:bg-soft py-3 border-t border-line transition-colors"
              >
                Load {Math.min(SALES_PAGE_SIZE, filteredSales.length - salesShown)} more lines (
                {filteredSales.length - salesShown} remaining)
              </button>
            )}
          </div>
        </section>
      </div>

      {selectedParcel && (
        <GrDetailDrawer
          parcel={selectedParcel}
          sales={sales}
          nowMs={nowMs}
          onClose={() => setSelectedParcelId(null)}
          onEditParcel={(row) => {
            setSelectedParcelId(null);
            setActionMessage(null);
            setEditingParcel(row);
          }}
          onMarkPaid={(row) => {
            setSelectedParcelId(null);
            setActionMessage(null);
            setMarkingPaidParcel(row);
          }}
          onUnmarkPaid={(row) => {
            setSelectedParcelId(null);
            setActionMessage(null);
            setUnmarkTarget(row);
          }}
          onEditSale={(saleId) => {
            setSelectedParcelId(null);
            setActionMessage(null);
            setEditingSaleId(saleId);
          }}
          onViewSlip={(saleId) => {
            setSelectedParcelId(null);
            setSlipSaleId(saleId);
          }}
          onClosed={(text) => {
            setActionMessage({ type: "success", text });
            loadStock();
            loadSales();
          }}
        />
      )}

      {markingPaidParcel && (
        <MarkPaidModal
          parcel={markingPaidParcel}
          allStock={stock}
          onClose={() => setMarkingPaidParcel(null)}
          onSaved={(text) => {
            setActionMessage({ type: "success", text });
            loadStock();
            loadSales();
          }}
        />
      )}

      {unmarkTarget && (
        <EditPasswordGate
          title={`Unmark Paid — GR ${unmarkTarget.gr_number}`}
          description="Enter the edit password to clear the paid status for this purchase."
          confirmLabel="Unmark Paid"
          onUnlocked={(pw) => executeUnmarkPaid(unmarkTarget, pw)}
          onClose={() => setUnmarkTarget(null)}
        />
      )}

      {editingParcel && (
        <EditParcelModal
          parcel={editingParcel}
          onClose={() => setEditingParcel(null)}
          onSaved={(text) => {
            setActionMessage({ type: "success", text });
            loadStock();
            loadSales();
          }}
        />
      )}

      {editingSaleLines.length > 0 && (
        <EditSaleModal
          saleLines={editingSaleLines}
          onClose={() => setEditingSaleId(null)}
          onSaved={(text) => {
            setActionMessage({ type: "success", text });
            loadStock();
            loadSales();
          }}
        />
      )}

      {slipSaleLines.length > 0 && (
        <DispatchSlipModal
          saleLines={slipSaleLines}
          onClose={() => setSlipSaleId(null)}
        />
      )}

      {voidTarget && (
        <EditPasswordGate
          danger
          title={`Void Sale ${voidTarget.code}`}
          description="Voiding restores sold stock back to the original GR lot(s). Enter the edit password to confirm."
          confirmLabel="Confirm Void"
          onUnlocked={(pw) => executeVoid(voidTarget.id, pw)}
          onClose={() => setVoidTarget(null)}
        />
      )}
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-sm text-muted">
          Loading dashboard...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
