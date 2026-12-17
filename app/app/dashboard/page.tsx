"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_REMNANT_THRESHOLD,
  SaleRow,
  StockRow,
  daysSince,
  formatHundredths,
  formatTotals,
  groupAnchor,
  isRemnantRow,
  matchesSalesFilters,
  sumByUnit,
  sumSalesByUnit,
  toHundredths,
} from "@/lib/stock";
import StockBreakdownChart from "../components/StockBreakdownChart";
import EditParcelModal from "../components/EditParcelModal";
import EditSaleModal from "../components/EditSaleModal";
import GrDetailDrawer from "../components/GrDetailDrawer";
import DispatchSlipModal from "../components/DispatchSlipModal";

function StockTable({
  rows,
  hideItem = false,
  hideParty = false,
  onSelect,
  onEdit,
  nowMs,
}: {
  rows: StockRow[];
  hideItem?: boolean;
  hideParty?: boolean;
  onSelect: (row: StockRow) => void;
  onEdit: (row: StockRow) => void;
  nowMs: number;
}) {
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b text-left text-muted">
          <th className="py-1.5 pr-3">GR Number</th>
          {!hideItem && <th className="py-1.5 pr-3">Item</th>}
          {!hideParty && <th className="py-1.5 pr-3">Party</th>}
          <th className="py-1.5 pr-3">Bill</th>
          <th className="py-1.5 pr-3">Received</th>
          <th className="py-1.5 pr-3 text-right">In</th>
          <th className="py-1.5 pr-3 text-right">Sold</th>
          <th className="py-1.5 pr-3 text-right">Remaining</th>
          <th className="py-1.5 pr-3">Taka/Bales</th>
          <th className="py-1.5" />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const age = row.is_active && nowMs > 0 ? daysSince(row.received_date, nowMs) : 0;
          const remnant = isRemnantRow(row, DEFAULT_REMNANT_THRESHOLD);
          return (
            <tr key={row.id || row.gr_number} className={`border-b border-line ${!row.is_active ? "text-subtle" : ""}`}>
              <td className="py-1 pr-3 font-medium whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onSelect(row)}
                  className="hover:underline text-left font-medium"
                  title="Inspect GR ledger & history"
                >
                  {row.gr_number}
                </button>
                {remnant && (
                  <span className="ml-1.5 inline-block rounded px-1 py-0.25 text-[10px] font-normal bg-soft text-muted">
                    Remnant
                  </span>
                )}
              </td>
              {!hideItem && <td className="py-1 pr-3">{row.item_description}</td>}
              {!hideParty && <td className="py-1 pr-3">{row.party_name || "—"}</td>}
              <td className="py-1 pr-3">{row.bill_number || "—"}</td>
              <td className="py-1 pr-3 whitespace-nowrap">
                {new Date(row.received_date).toLocaleDateString()}
                {row.is_active && age > 90 && (
                  <span className="ml-1.5 inline-block rounded px-1 text-[10px] font-medium bg-[#f43f5e]/15 text-[#f43f5e]">
                    {age}d
                  </span>
                )}
                {row.is_active && age > 60 && age <= 90 && (
                  <span className="ml-1.5 inline-block rounded px-1 text-[10px] font-medium bg-[#f59e0b]/15 text-[#f59e0b]">
                    {age}d
                  </span>
                )}
              </td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">
                {row.quantity_in} <span className="text-subtle">{row.primary_unit}</span>
              </td>
              <td className="py-1 pr-3 text-right">{row.quantity_sold}</td>
              <td className="py-1 pr-3 text-right font-medium whitespace-nowrap">
                {row.quantity_remaining} <span className="text-subtle font-normal">{row.primary_unit}</span>
              </td>
              <td className="py-1 pr-3 whitespace-nowrap">
                {row.unit_quantity ? `${row.unit_quantity} T/B` : "—"}
              </td>
              <td className="py-1 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onEdit(row)}
                  className="text-muted hover:text-ink hover:underline text-xs"
                >
                  Edit
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const SALES_PAGE_SIZE = 25;

export default function DashboardPage() {
  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [search, setSearch] = useState("");
  const [salesFrom, setSalesFrom] = useState("");
  const [salesTo, setSalesTo] = useState("");
  const [salesStatus, setSalesStatus] = useState<"all" | "active" | "voided">("all");
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [showChart, setShowChart] = useState(true);
  const [hideRemnants, setHideRemnants] = useState(false);
  const [groupBy, setGroupBy] = useState<"item" | "party">("item");
  const [salesShown, setSalesShown] = useState(SALES_PAGE_SIZE);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [editingParcel, setEditingParcel] = useState<StockRow | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [slipSaleId, setSlipSaleId] = useState<string | null>(null);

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

  async function handleVoid(id: string) {
    if (!confirm("Void this sale? Stock will be restored.")) return;
    setVoidingId(id);
    setActionMessage(null);

    const res = await fetch(`/api/sales/${id}/void`, { method: "POST" });
    const data = await res.json();

    if (res.ok) {
      setActionMessage({ type: "success", text: "Sale voided, stock restored." });
      loadStock();
      loadSales();
    } else {
      setActionMessage({ type: "error", text: data.error });
    }
    setVoidingId(null);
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
      sales.filter((s) =>
        matchesSalesFilters(s, {
          q: search,
          from: salesFrom,
          to: salesTo,
          status: salesStatus,
          tzOffsetMinutes,
        })
      ),
    [sales, search, salesFrom, salesTo, salesStatus, tzOffsetMinutes]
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
  const pendingStock = useMemo(
    () =>
      hideRemnants
        ? allPendingStock.filter((s) => !isRemnantRow(s, DEFAULT_REMNANT_THRESHOLD))
        : allPendingStock,
    [allPendingStock, hideRemnants]
  );
  const soldOutStock = useMemo(() => filteredStock.filter((s) => !s.is_active), [filteredStock]);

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

  const sellThroughByGroup = useMemo(() => {
    const keyOf = (s: StockRow) => (groupBy === "item" ? s.item_description : s.party_name || "No party");
    const acc = new Map<string, { inH: number; soldH: number }>();
    for (const s of filteredStock) {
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
  }, [filteredStock, groupBy]);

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
    <main className="max-w-5xl mx-auto p-6">
      <div className={slipSaleLines.length > 0 ? "print:hidden" : undefined}>
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-semibold">Stock Dashboard</h1>
          <div className="flex items-center gap-3">
            <Link href="/analytics" className="text-xs text-muted hover:text-ink underline">
              Full Analytics →
            </Link>
            {lastUpdated && (
              <span className="text-xs text-muted">
                Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>

        {actionMessage && (
          <p className={`mb-3 text-sm ${actionMessage.type === "success" ? "text-ok" : "text-danger"}`}>
            {actionMessage.text}
          </p>
        )}

        <div className="mb-3 flex gap-3">
          <input
            type="text"
            placeholder="Search by GR Number, Quality Name, Party, Bill No, or Buyer/Ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 border rounded-lg px-3 py-1.5 text-sm"
          />
          <a
            href="/api/stock/export"
            className="shrink-0 border rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-soft transition-colors"
          >
            Stock CSV
          </a>
        </div>

        {/* Jump nav */}
        <div className="flex gap-4 mb-4 text-xs text-muted sticky top-14 bg-nav backdrop-blur py-2 z-[5] border-b">
          <a href="#pending" className="hover:text-ink">Pending ({pendingStock.length})</a>
          <a href="#soldout" className="hover:text-ink">Sold Out ({soldOutStock.length})</a>
          <a href="#sales" className="hover:text-ink">All Sales ({filteredSales.length})</a>
        </div>

        <div className="mb-3 p-3 border rounded-lg bg-panel text-panel-ink flex flex-wrap gap-8">
          <div>
            <p className="text-xs text-subtle">Pending GR Numbers</p>
            <p className="text-xl font-semibold">{pendingStock.length}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">Remaining Stock</p>
            {Object.entries(totalsByUnit).length === 0 ? (
              <p className="text-xl font-semibold">0</p>
            ) : (
              <div className="flex flex-wrap gap-4">
                {Object.entries(totalsByUnit).map(([unit, total]) => (
                  <p key={unit} className="text-xl font-semibold">
                    {formatHundredths(total)}{" "}
                    <span className="text-sm font-normal capitalize text-subtle">{unit}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span>Group by</span>
            {(["item", "party"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroupBy(g)}
                className={`rounded-lg border px-2.5 py-1 capitalize ${
                  groupBy === g ? "bg-pill text-pill-ink font-medium" : "hover:bg-soft"
                }`}
              >
                {g}
              </button>
            ))}

            {remnantCount > 0 && (
              <button
                type="button"
                onClick={() => setHideRemnants((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 transition-colors ${
                  hideRemnants ? "bg-pill text-pill-ink font-medium" : "hover:bg-soft"
                }`}
              >
                {hideRemnants ? `Remnants hidden (${remnantCount})` : `Hide remnants ≤${DEFAULT_REMNANT_THRESHOLD} (${remnantCount})`}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowChart((v) => !v)}
            className="rounded-lg border px-2.5 py-1 hover:bg-soft"
          >
            {showChart ? "Hide chart" : "Show chart"}
          </button>
        </div>

        {showChart && pendingStock.length > 0 && (
          <div className="mb-5">
            <StockBreakdownChart
              activeRows={pendingStock}
              allRows={filteredStock}
              groupBy={groupBy}
              onSelectGroup={scrollToGroup}
              compact
            />
          </div>
        )}

        {itemGroups.length > 0 && (
          <div className="mb-5 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {itemGroups.map(([name, rows]) => {
              const sellPct = sellThroughByGroup.get(name) ?? 0;
              return (
                <a
                  key={name}
                  href={`#${groupAnchor(groupBy, name)}`}
                  className="p-2.5 border rounded-lg bg-panel text-panel-ink hover:bg-panel-hover transition-colors"
                >
                  <p className="text-xs text-subtle truncate">{name}</p>
                  <p className="text-base font-semibold">{formatTotals(sumByUnit(rows))}</p>
                  <div className="flex items-center justify-between text-xs text-subtle mt-0.5">
                    <span>
                      {rows.length} GR number{rows.length > 1 ? "s" : ""}
                    </span>
                    <span>{sellPct}% sold</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${sellPct}%`,
                        backgroundColor: sellPct >= 75 ? "#10b981" : sellPct >= 40 ? "#0ea5e9" : "#f59e0b",
                      }}
                    />
                  </div>
                </a>
              );
            })}
          </div>
        )}

        <h2 id="pending" className="text-lg font-semibold mb-2 scroll-mt-28">
          Pending Stock <span className="text-sm font-normal text-subtle">({pendingStock.length})</span>
        </h2>
        <div className="overflow-x-auto mb-6">
          {itemGroups.map(([name, rows]) => {
            const sellPct = sellThroughByGroup.get(name) ?? 0;
            return (
              <section key={name} id={groupAnchor(groupBy, name)} className="mb-6 scroll-mt-28">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line-strong pb-1 mb-1">
                  <h3 className="text-base font-semibold">{name}</h3>
                  <span className="text-xs text-muted">
                    {rows.length} GR · {formatTotals(sumByUnit(rows))} remaining · {sellPct}% sold
                  </span>
                </div>
                <StockTable
                  rows={rows}
                  hideItem={groupBy === "item"}
                  hideParty={groupBy === "party"}
                  onSelect={(row) => setSelectedParcelId(row.id)}
                  onEdit={(row) => {
                    setActionMessage(null);
                    setEditingParcel(row);
                  }}
                  nowMs={nowMs}
                />
              </section>
            );
          })}
          {stock.length === 0 && (
            <p className="text-center text-muted py-6 text-sm">No parcels logged yet.</p>
          )}
          {stock.length > 0 && pendingStock.length === 0 && (
            <p className="text-center text-muted py-6 text-sm">
              {search
                ? `No pending matches for "${search}".`
                : hideRemnants && remnantCount > 0
                  ? "Only remnant lots remain — turn off the remnant filter to view them."
                  : "No pending stock — everything is sold out."}
            </p>
          )}
        </div>

        <button
          id="soldout"
          onClick={() => setShowSoldOut((v) => !v)}
          className="flex items-center gap-2 text-sm font-medium mb-2 text-muted hover:text-ink transition-colors scroll-mt-28"
        >
          <span>{showSoldOut ? "▼" : "▶"}</span>
          Sold Out ({soldOutStock.length})
        </button>
        {showSoldOut && (
          <div className="overflow-x-auto mb-6">
            <StockTable
              rows={soldOutStock}
              onSelect={(row) => setSelectedParcelId(row.id)}
              onEdit={(row) => {
                setActionMessage(null);
                setEditingParcel(row);
              }}
              nowMs={nowMs}
            />
            {soldOutStock.length === 0 && (
              <p className="text-center text-muted py-6 text-sm">No sold-out GR numbers.</p>
            )}
          </div>
        )}

        {/* All Sales header + Date/Status Filter & CSV/PDF Export */}
        <div id="sales" className="mt-2 mb-2 scroll-mt-28 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            All Sales <span className="text-sm font-normal text-subtle">({filteredSales.length})</span>
            {filteredSales.length > 0 && (
              <span className="ml-2 text-xs font-normal text-muted">
                · {formatTotals(filteredSalesTotals)}
              </span>
            )}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={`/api/sales/export?${salesExportQuery}`}
              className="border rounded-lg px-2.5 py-1 font-medium hover:bg-soft transition-colors"
            >
              Export Sales CSV
            </a>
            <a
              href={`/api/sales/export/pdf?${salesExportQuery}`}
              className="border rounded-lg px-2.5 py-1 font-medium hover:bg-soft transition-colors"
            >
              Export Sales PDF
            </a>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <label className="flex items-center gap-1.5">
            <span>From</span>
            <input
              type="date"
              value={salesFrom}
              onChange={(e) => {
                setSalesFrom(e.target.value);
                setSalesShown(SALES_PAGE_SIZE);
              }}
              className="border rounded-lg px-2 py-1 text-ink bg-transparent"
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
              className="border rounded-lg px-2 py-1 text-ink bg-transparent"
            />
          </label>

          <div className="inline-flex rounded-lg border overflow-hidden">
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

          {hasSalesFilter && (
            <button
              type="button"
              onClick={() => {
                setSalesFrom("");
                setSalesTo("");
                setSalesStatus("all");
                setSalesShown(SALES_PAGE_SIZE);
              }}
              className="underline hover:text-ink px-1"
            >
              Reset filters
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-left text-muted">
                <th className="py-1.5 pr-3">Code</th>
                <th className="py-1.5 pr-3">Date</th>
                <th className="py-1.5 pr-3">GR Number</th>
                <th className="py-1.5 pr-3">Item</th>
                <th className="py-1.5 pr-3">Party</th>
                <th className="py-1.5 pr-3">Bill</th>
                <th className="py-1.5 pr-3 text-right">Qty Sold</th>
                <th className="py-1.5 pr-3">Buyer/Ref</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {visibleSales.map((sale) => (
                <tr key={sale.line_id} className={`border-b border-line ${sale.voided_at ? "text-subtle line-through" : ""}`}>
                  <td className="py-1 pr-3 text-muted whitespace-nowrap">{sale.sale_code}</td>
                  <td className="py-1 pr-3 whitespace-nowrap">
                    {new Date(sale.sold_date).toLocaleDateString()}
                  </td>
                  <td className="py-1 pr-3 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openParcelByGr(sale.gr_number)}
                      className="hover:underline text-left font-medium"
                    >
                      {sale.gr_number}
                    </button>
                  </td>
                  <td className="py-1 pr-3">{sale.item_description}</td>
                  <td className="py-1 pr-3">{sale.party_name || "—"}</td>
                  <td className="py-1 pr-3">{sale.bill_number || "—"}</td>
                  <td className="py-1 pr-3 text-right whitespace-nowrap">
                    {sale.quantity_sold} {sale.primary_unit}
                  </td>
                  <td className="py-1 pr-3">
                    {sale.outbound_party_name ? (
                      <>
                        <span className="font-medium">{sale.outbound_party_name}</span>
                        {sale.buyer_ref && <span className="text-muted"> · {sale.buyer_ref}</span>}
                      </>
                    ) : (
                      sale.buyer_ref || "—"
                    )}
                  </td>
                  <td className="py-1 pr-3">{sale.voided_at ? "Voided" : "Active"}</td>
                  <td className="py-1 pr-3 whitespace-nowrap">
                    {firstLine.has(sale.line_id) && (
                      <span className="inline-flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSlipSaleId(sale.sale_id)}
                          className="text-muted hover:text-ink hover:underline text-xs"
                        >
                          Slip
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionMessage(null);
                            setEditingSaleId(sale.sale_id);
                          }}
                          className="text-muted hover:text-ink hover:underline text-xs"
                        >
                          Edit
                        </button>
                        {!sale.voided_at && (
                          <button
                            type="button"
                            onClick={() => handleVoid(sale.sale_id)}
                            disabled={voidingId === sale.sale_id}
                            className="text-danger hover:underline text-xs font-medium disabled:opacity-50"
                          >
                            {voidingId === sale.sale_id ? "Voiding..." : "Void"}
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
            <p className="text-center text-muted py-6 text-sm">No sales logged yet.</p>
          )}
          {sales.length > 0 && filteredSales.length === 0 && (
            <p className="text-center text-muted py-6 text-sm">
              No sales match the current filters.
            </p>
          )}
          {filteredSales.length > salesShown && (
            <button
              onClick={() => setSalesShown((n) => n + SALES_PAGE_SIZE)}
              className="w-full text-center text-sm text-muted hover:text-ink py-3 border-t border-line"
            >
              Show {Math.min(SALES_PAGE_SIZE, filteredSales.length - salesShown)} more ({filteredSales.length - salesShown} remaining)
            </button>
          )}
        </div>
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
    </main>
  );
}
