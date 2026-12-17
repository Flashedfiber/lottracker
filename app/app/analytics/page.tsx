"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_REMNANT_THRESHOLD,
  SaleRow,
  StockRow,
  dateKeyInOffset,
  daysSince,
  formatHundredths,
  formatNumber,
  getAvailableUnits,
  isRemnantRow,
  toHundredths,
} from "@/lib/stock";
import StockBreakdownChart from "../components/StockBreakdownChart";
import FlowTrendChart from "../components/FlowTrendChart";
import StockAgingSection from "../components/StockAgingSection";
import SellThroughSection from "../components/SellThroughSection";
import EditParcelModal from "../components/EditParcelModal";
import EditSaleModal from "../components/EditSaleModal";
import GrDetailDrawer from "../components/GrDetailDrawer";
import DispatchSlipModal from "../components/DispatchSlipModal";

const REMNANT_THRESHOLDS = [5, 10, 25];

export default function AnalyticsPage() {
  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [selectedUnit, setSelectedUnit] = useState<string>("");
  const [groupBy, setGroupBy] = useState<"item" | "party">("item");
  const [granularity, setGranularity] = useState<"month" | "week">("month");
  const [remnantThreshold, setRemnantThreshold] = useState<number>(DEFAULT_REMNANT_THRESHOLD);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [drawerState, setDrawerState] = useState<{ id: string; openClose: boolean } | null>(null);
  const [editingParcel, setEditingParcel] = useState<StockRow | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [slipSaleId, setSlipSaleId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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
  const tzOffsetMinutes = lastUpdated ? lastUpdated.getTimezoneOffset() : 0;

  const units = useMemo(() => getAvailableUnits(stock), [stock]);
  const unit = useMemo(() => {
    if (selectedUnit && units.includes(selectedUnit)) return selectedUnit;
    return units[0] ?? "meters";
  }, [selectedUnit, units]);

  const unitStock = useMemo(
    () => stock.filter((s) => (s.primary_unit || "unknown") === unit),
    [stock, unit]
  );

  const activeUnitStock = useMemo(() => unitStock.filter((s) => s.is_active), [unitStock]);

  // Date-range filtered stock & sales for the Inbound vs Outbound Flow section.
  const flowStock = useMemo(() => {
    if (!dateFrom && !dateTo) return stock;
    return stock.filter((s) => {
      const k = dateKeyInOffset(s.received_date, tzOffsetMinutes);
      if (dateFrom && k < dateFrom) return false;
      if (dateTo && k > dateTo) return false;
      return true;
    });
  }, [stock, dateFrom, dateTo, tzOffsetMinutes]);

  const flowSales = useMemo(() => {
    if (!dateFrom && !dateTo) return sales;
    return sales.filter((s) => {
      const k = dateKeyInOffset(s.sold_date, tzOffsetMinutes);
      if (dateFrom && k < dateFrom) return false;
      if (dateTo && k > dateTo) return false;
      return true;
    });
  }, [sales, dateFrom, dateTo, tzOffsetMinutes]);

  const exportQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    params.set("status", "active");
    params.set("tz", String(tzOffsetMinutes));
    return params.toString();
  }, [dateFrom, dateTo, tzOffsetMinutes]);

  function applyQuickRange(days: number | null) {
    if (days === null) {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const baseMs = nowMs > 0 ? nowMs : Date.now();
    const endIso = new Date(baseMs).toISOString();
    const startIso = new Date(baseMs - days * 86_400_000).toISOString();
    setDateFrom(dateKeyInOffset(startIso, tzOffsetMinutes));
    setDateTo(dateKeyInOffset(endIso, tzOffsetMinutes));
  }

  const kpis = useMemo(() => {
    let totalInH = 0;
    let totalSoldH = 0;
    let totalRemH = 0;
    let aging60Grs = 0;
    let aging60H = 0;
    let aging90Grs = 0;
    const remnants: (StockRow & { ageDays: number })[] = [];

    for (const r of unitStock) {
      totalInH += toHundredths(r.quantity_in);
      totalSoldH += toHundredths(r.quantity_sold);
      if (r.is_active) {
        const remH = toHundredths(r.quantity_remaining);
        const ageDays = nowMs > 0 ? daysSince(r.received_date, nowMs) : 0;
        totalRemH += remH;
        if (ageDays > 60) {
          aging60Grs += 1;
          aging60H += remH;
        }
        if (ageDays > 90) {
          aging90Grs += 1;
        }
        if (isRemnantRow(r, remnantThreshold)) {
          remnants.push({ ...r, ageDays });
        }
      }
    }

    remnants.sort((a, b) => toHundredths(a.quantity_remaining) - toHundredths(b.quantity_remaining));
    const sellThroughPct = totalInH > 0 ? (totalSoldH / totalInH) * 100 : 0;
    const remnantH = remnants.reduce((acc, r) => acc + toHundredths(r.quantity_remaining), 0);

    return {
      totalInH,
      totalSoldH,
      totalRemH,
      sellThroughPct,
      aging60Grs,
      aging60H,
      aging90Grs,
      remnants,
      remnantH,
    };
  }, [unitStock, remnantThreshold, nowMs]);

  const drawerParcel = useMemo(
    () => (drawerState ? stock.find((s) => s.id === drawerState.id) ?? null : null),
    [drawerState, stock]
  );

  const editingSaleLines = useMemo(
    () => (editingSaleId ? sales.filter((s) => s.sale_id === editingSaleId) : []),
    [editingSaleId, sales]
  );

  const slipSaleLines = useMemo(
    () => (slipSaleId ? sales.filter((s) => s.sale_id === slipSaleId) : []),
    [slipSaleId, sales]
  );

  return (
    <main className="max-w-5xl mx-auto p-6 space-y-5">
      <div className={slipSaleLines.length > 0 ? "print:hidden space-y-5" : "space-y-5"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Inventory Analytics</h1>
            <p className="text-xs text-muted">
              Stock breakdown, inbound vs. outbound velocity, aging, sell-through, and remnant lots.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            {lastUpdated && <span>Updated {lastUpdated.toLocaleTimeString()}</span>}
            <button
              type="button"
              onClick={() => loadAll()}
              className="border rounded-lg px-2.5 py-1 hover:bg-soft text-ink"
            >
              Refresh
            </button>
          </div>
        </div>

        {statusMsg && <p className="text-sm text-ok">{statusMsg}</p>}

        {/* Controls bar */}
        <div className="flex flex-wrap items-center gap-3 text-xs border-b border-line pb-3">
          {units.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-muted">Unit</span>
              <div className="inline-flex rounded-lg border overflow-hidden">
                {units.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setSelectedUnit(u)}
                    className={`px-2.5 py-1 capitalize transition-colors ${
                      unit === u ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-muted">Group by</span>
            <div className="inline-flex rounded-lg border overflow-hidden">
              {(["item", "party"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupBy(g)}
                  className={`px-2.5 py-1 capitalize transition-colors ${
                    groupBy === g ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted">Remnant ≤</span>
            <div className="inline-flex rounded-lg border overflow-hidden">
              {REMNANT_THRESHOLDS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRemnantThreshold(t)}
                  className={`px-2 py-1 transition-colors ${
                    remnantThreshold === t ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <Link href="/dashboard" className="ml-auto text-muted hover:text-ink underline">
            Back to Dashboard →
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-muted py-12 text-center">Loading inventory analytics...</p>
        ) : stock.length === 0 ? (
          <p className="text-sm text-muted py-12 text-center">No parcels logged yet.</p>
        ) : (
          <>
            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 border rounded-xl bg-panel text-panel-ink">
                <p className="text-xs text-subtle">Present Stock ({unit})</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {formatHundredths(kpis.totalRemH)}
                </p>
                <p className="text-xs text-subtle mt-0.5">
                  {activeUnitStock.length} active of {unitStock.length} GRs
                </p>
              </div>

              <div className="p-3 border rounded-xl bg-panel text-panel-ink">
                <p className="text-xs text-subtle">All-Time Sell-Through</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {kpis.sellThroughPct.toFixed(1)}%
                </p>
                <p className="text-xs text-subtle mt-0.5 tabular-nums">
                  {formatHundredths(kpis.totalSoldH)} / {formatHundredths(kpis.totalInH)} {unit}
                </p>
              </div>

              <div className="p-3 border rounded-xl bg-panel text-panel-ink">
                <p className="text-xs text-subtle">Aging Stock (60d+)</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {kpis.aging60Grs} <span className="text-sm font-normal text-subtle">GRs</span>
                </p>
                <p className="text-xs text-subtle mt-0.5 tabular-nums">
                  {formatHundredths(kpis.aging60H)} {unit} ({kpis.aging90Grs} over 90d)
                </p>
              </div>

              <div className="p-3 border rounded-xl bg-panel text-panel-ink">
                <p className="text-xs text-subtle">Remnant Lots (≤{remnantThreshold})</p>
                <p className="text-xl font-semibold tabular-nums mt-0.5">
                  {kpis.remnants.length} <span className="text-sm font-normal text-subtle">GRs</span>
                </p>
                <p className="text-xs text-subtle mt-0.5 tabular-nums">
                  {formatHundredths(kpis.remnantH)} {unit} total
                </p>
              </div>
            </div>

            {/* Present stock Donut / Bar */}
            <StockBreakdownChart
              activeRows={activeUnitStock}
              allRows={unitStock}
              groupBy={groupBy}
              selectedUnit={unit}
              onUnitChange={setSelectedUnit}
            />

            {/* Date range + Sales Export bar for Flow Trend */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <span>Flow Range:</span>
                <div className="inline-flex rounded-lg border overflow-hidden">
                  <button
                    type="button"
                    onClick={() => applyQuickRange(null)}
                    className={`px-2 py-1 ${!dateFrom && !dateTo ? "bg-pill text-pill-ink font-medium" : "hover:bg-soft"}`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickRange(30)}
                    className="px-2 py-1 hover:bg-soft"
                  >
                    30d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickRange(60)}
                    className="px-2 py-1 hover:bg-soft"
                  >
                    60d
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickRange(90)}
                    className="px-2 py-1 hover:bg-soft"
                  >
                    90d
                  </button>
                </div>
                <input
                  type="date"
                  aria-label="Flow from date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="border rounded-lg px-2 py-1 text-ink bg-transparent"
                />
                <span>to</span>
                <input
                  type="date"
                  aria-label="Flow to date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="border rounded-lg px-2 py-1 text-ink bg-transparent"
                />
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/api/sales/export?${exportQuery}`}
                  className="border rounded-lg px-2.5 py-1 text-ink font-medium hover:bg-soft"
                >
                  Sales CSV
                </a>
                <a
                  href={`/api/sales/export/pdf?${exportQuery}`}
                  className="border rounded-lg px-2.5 py-1 text-ink font-medium hover:bg-soft"
                >
                  Sales PDF
                </a>
              </div>
            </div>

            {/* Inbound vs Outbound Trend */}
            <FlowTrendChart
              stock={flowStock}
              sales={flowSales}
              unit={unit}
              granularity={granularity}
              onGranularityChange={setGranularity}
            />

            {/* Stock Aging */}
            <StockAgingSection
              activeRows={activeUnitStock}
              unit={unit}
              nowMs={nowMs}
              onSelectParcel={(row) => setDrawerState({ id: row.id, openClose: false })}
              onEditParcel={(row) => {
                setStatusMsg(null);
                setEditingParcel(row);
              }}
            />

            {/* Sell-through Table */}
            <SellThroughSection stock={stock} unit={unit} groupBy={groupBy} />

            {/* Remnants Table */}
            <section className="border rounded-xl p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-semibold">
                    Remnant Lots ≤ {remnantThreshold} {unit}{" "}
                    <span className="text-xs font-normal text-muted">({kpis.remnants.length})</span>
                  </h3>
                  <p className="text-xs text-muted">
                    Active GRs with small leftover quantities — click Close to write off wastage (reversible via Void).
                  </p>
                </div>
              </div>

              {kpis.remnants.length === 0 ? (
                <p className="text-xs text-muted py-3">
                  No active GRs with ≤ {remnantThreshold} {unit} remaining.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b text-left text-muted">
                        <th className="py-1.5 pr-3">GR Number</th>
                        <th className="py-1.5 pr-3">Item</th>
                        <th className="py-1.5 pr-3">Party</th>
                        <th className="py-1.5 pr-3">Age</th>
                        <th className="py-1.5 pr-3 text-right">In</th>
                        <th className="py-1.5 pr-3 text-right">Remaining</th>
                        <th className="py-1.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {kpis.remnants.map((r) => (
                        <tr key={r.id} className="border-b border-line">
                          <td className="py-1.5 pr-3 font-medium whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDrawerState({ id: r.id, openClose: false })}
                              className="hover:underline text-left font-medium"
                            >
                              {r.gr_number}
                            </button>
                          </td>
                          <td className="py-1.5 pr-3">{r.item_description}</td>
                          <td className="py-1.5 pr-3">{r.party_name || "—"}</td>
                          <td className="py-1.5 pr-3 whitespace-nowrap text-muted">{r.ageDays}d</td>
                          <td className="py-1.5 pr-3 text-right tabular-nums text-muted whitespace-nowrap">
                            {formatNumber(r.quantity_in)} {r.primary_unit}
                          </td>
                          <td className="py-1.5 pr-3 text-right tabular-nums font-medium whitespace-nowrap">
                            {formatNumber(r.quantity_remaining)}{" "}
                            <span className="text-subtle font-normal">{r.primary_unit}</span>
                          </td>
                          <td className="py-1.5 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusMsg(null);
                                  setDrawerState({ id: r.id, openClose: true });
                                }}
                                className="text-xs text-danger hover:underline font-medium"
                              >
                                Close
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusMsg(null);
                                  setEditingParcel(r);
                                }}
                                className="text-xs text-muted hover:text-ink underline"
                              >
                                Edit
                              </button>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {drawerParcel && drawerState && (
        <GrDetailDrawer
          key={`${drawerParcel.id}-${drawerState.openClose}`}
          parcel={drawerParcel}
          sales={sales}
          nowMs={nowMs}
          defaultShowClose={drawerState.openClose}
          onClose={() => setDrawerState(null)}
          onEditParcel={(row) => {
            setDrawerState(null);
            setStatusMsg(null);
            setEditingParcel(row);
          }}
          onEditSale={(saleId) => {
            setDrawerState(null);
            setStatusMsg(null);
            setEditingSaleId(saleId);
          }}
          onViewSlip={(saleId) => {
            setDrawerState(null);
            setSlipSaleId(saleId);
          }}
          onClosed={(msg) => {
            setStatusMsg(msg);
            loadAll();
          }}
        />
      )}

      {editingParcel && (
        <EditParcelModal
          parcel={editingParcel}
          onClose={() => setEditingParcel(null)}
          onSaved={(msg) => {
            setStatusMsg(msg);
            loadAll();
          }}
        />
      )}

      {editingSaleLines.length > 0 && (
        <EditSaleModal
          saleLines={editingSaleLines}
          onClose={() => setEditingSaleId(null)}
          onSaved={(msg) => {
            setStatusMsg(msg);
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
    </main>
  );
}
