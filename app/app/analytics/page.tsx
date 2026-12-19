"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import {
  DEFAULT_REMNANT_THRESHOLD,
  StockRow,
  computeInventoryValuation,
  dateKeyInOffset,
  daysSince,
  formatHundredths,
  formatInr,
  formatNumber,
  getAvailableUnits,
  isRemnantRow,
  toHundredths,
} from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";
import { useInvalidateInventory, useSalesQuery, useStockQuery } from "@/lib/queries";
import { DashboardSkeleton } from "../components/Skeleton";
import StockBreakdownChart from "../components/StockBreakdownChart";
import FlowTrendChart from "../components/FlowTrendChart";
import StockAgingSection from "../components/StockAgingSection";
import SellThroughSection from "../components/SellThroughSection";
import EditParcelModal from "../components/EditParcelModal";
import EditSaleModal from "../components/EditSaleModal";
import GrDetailDrawer from "../components/GrDetailDrawer";
import DispatchSlipModal from "../components/DispatchSlipModal";
import MarkPaidModal from "../components/MarkPaidModal";
import ConfirmActionModal from "../components/ConfirmActionModal";
import ShortCloseModal from "../components/ShortCloseModal";
import { EditModeButton, useEditMode } from "../components/EditModeProvider";

const REMNANT_THRESHOLDS = [5, 10, 25];

export default function AnalyticsPage() {
  const stockQuery = useStockQuery();
  const salesQuery = useSalesQuery();
  const invalidateInventory = useInvalidateInventory();
  const stock = useMemo(() => stockQuery.data ?? [], [stockQuery.data]);
  const sales = useMemo(() => salesQuery.data ?? [], [salesQuery.data]);
  const loading = (stockQuery.isLoading || salesQuery.isLoading) && stock.length === 0;
  const dataUpdatedAt = stockQuery.dataUpdatedAt;
  const lastUpdated = useMemo(
    () => (dataUpdatedAt ? new Date(dataUpdatedAt) : null),
    [dataUpdatedAt]
  );
  const nowMs = dataUpdatedAt || 0;
  const tzOffsetMinutes = useMemo(
    () => (lastUpdated ? lastUpdated.getTimezoneOffset() : 0),
    [lastUpdated]
  );

  const [selectedUnit, setSelectedUnit] = useState<string>("");
  const [groupBy, setGroupBy] = useState<"item" | "party">("item");
  const [granularity, setGranularity] = useState<"month" | "week">("month");
  const [remnantThreshold, setRemnantThreshold] = useState<number>(DEFAULT_REMNANT_THRESHOLD);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [drawerState, setDrawerState] = useState<{ id: string; openClose: boolean } | null>(null);
  const [editingParcel, setEditingParcel] = useState<StockRow | null>(null);
  const [closingParcel, setClosingParcel] = useState<StockRow | null>(null);
  const [markingPaidParcel, setMarkingPaidParcel] = useState<StockRow | null>(null);
  const [unmarkTarget, setUnmarkTarget] = useState<StockRow | null>(null);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [slipSaleId, setSlipSaleId] = useState<string | null>(null);
  const [showRates] = useShowRates();
  const { editMode, openUnlockModal, handleEditAuthError } = useEditMode();

  function loadAll() {
    invalidateInventory();
  }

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
  const unitValuation = useMemo(() => computeInventoryValuation(activeUnitStock), [activeUnitStock]);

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
    const baseMs = nowMs > 0 ? nowMs : new Date().getTime();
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
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className={slipSaleLines.length > 0 ? "print:hidden space-y-5" : "space-y-5"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Inventory Analytics</h1>
            <p className="text-xs text-muted mt-0.5">
              Stock distribution, inbound vs. outbound velocity, aging brackets, sell-through, and remnant lots.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {lastUpdated && (
              <span className="text-subtle">Updated {lastUpdated.toLocaleTimeString()}</span>
            )}
            <EditModeButton className="py-1.5" />
            <a
              href={`/api/export/xlsx?rates=${showRates ? "1" : "0"}&tz=${tzOffsetMinutes}`}
              className="rounded-lg border bg-surface px-3 py-1.5 font-medium hover:bg-soft transition-colors"
            >
              Export Excel (.xlsx)
            </a>
            <button
              type="button"
              onClick={() => loadAll()}
              className="rounded-lg border bg-surface px-3 py-1.5 font-medium hover:bg-soft transition-colors"
            >
              Refresh
            </button>
            <Link
              href="/dashboard"
              className="rounded-lg border bg-surface px-3 py-1.5 font-medium text-accent hover:bg-soft transition-colors"
            >
              Dashboard →
            </Link>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="rounded-xl border bg-surface p-3 flex flex-wrap items-center gap-4 text-xs">
          {units.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-subtle font-medium uppercase tracking-wider text-[10px]">Unit</span>
              <div className="inline-flex rounded-lg border overflow-hidden bg-input">
                {units.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setSelectedUnit(u)}
                    className={`px-3 py-1.5 capitalize transition-colors ${
                      unit === u ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-subtle font-medium uppercase tracking-wider text-[10px]">Group</span>
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              {(["item", "party"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupBy(g)}
                  className={`px-3 py-1.5 capitalize transition-colors ${
                    groupBy === g ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                  }`}
                >
                  {g === "party" ? "Supplier" : "Item"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-subtle font-medium uppercase tracking-wider text-[10px]">Remnant ≤</span>
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              {REMNANT_THRESHOLDS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRemnantThreshold(t)}
                  className={`px-2.5 py-1.5 transition-colors ${
                    remnantThreshold === t ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <DashboardSkeleton />
        ) : stock.length === 0 ? (
          <div className="rounded-xl border bg-surface py-16 text-center text-sm text-muted">
            No parcels logged yet.
          </div>
        ) : (
          <>
            {/* KPI strip */}
            <div className={`grid grid-cols-2 ${showRates ? "lg:grid-cols-5" : "lg:grid-cols-4"} gap-3.5`}>
              <div className="rounded-xl border bg-surface p-4">
                <p className="text-xs font-medium text-muted">Present Stock ({unit})</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {formatHundredths(kpis.totalRemH)}
                </p>
                <p className="text-xs text-subtle mt-1">
                  {activeUnitStock.length} active of {unitStock.length} GRs
                </p>
              </div>

              {showRates && (
                <div className="rounded-xl border bg-surface p-4">
                  <p className="text-xs font-medium text-muted">Live Stock Value</p>
                  <p className="text-2xl font-semibold tabular-nums mt-1 text-ok">
                    {formatInr(unitValuation.totalValue)}
                  </p>
                  <p className="text-xs text-subtle mt-1">
                    {unitValuation.pricedCount}/{unitValuation.totalCount} active GRs priced
                  </p>
                </div>
              )}

              <div className="rounded-xl border bg-surface p-4">
                <p className="text-xs font-medium text-muted">All-Time Sell-Through</p>
                <p className="text-2xl font-semibold tabular-nums mt-1 text-ok">
                  {kpis.sellThroughPct.toFixed(1)}%
                </p>
                <p className="text-xs text-subtle mt-1 tabular-nums">
                  {formatHundredths(kpis.totalSoldH)} / {formatHundredths(kpis.totalInH)} {unit}
                </p>
              </div>

              <div className="rounded-xl border bg-surface p-4">
                <p className="text-xs font-medium text-muted">Aging Stock (60d+)</p>
                <p className="text-2xl font-semibold tabular-nums mt-1 text-warn">
                  {kpis.aging60Grs} <span className="text-sm font-normal text-subtle">GRs</span>
                </p>
                <p className="text-xs text-subtle mt-1 tabular-nums">
                  {formatHundredths(kpis.aging60H)} {unit} · {kpis.aging90Grs} over 90d
                </p>
              </div>

              <div className="rounded-xl border bg-surface p-4">
                <p className="text-xs font-medium text-muted">Remnant Lots (≤{remnantThreshold})</p>
                <p className="text-2xl font-semibold tabular-nums mt-1">
                  {kpis.remnants.length} <span className="text-sm font-normal text-subtle">GRs</span>
                </p>
                <p className="text-xs text-subtle mt-1 tabular-nums">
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

            {/* Date range + Sales Export bar */}
            <div className="rounded-xl border bg-surface p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-subtle font-medium uppercase tracking-wider text-[10px]">
                  Flow Range
                </span>
                <div className="inline-flex rounded-lg border overflow-hidden bg-input">
                  <button
                    type="button"
                    onClick={() => applyQuickRange(null)}
                    className={`px-2.5 py-1 ${!dateFrom && !dateTo ? "bg-pill text-pill-ink font-medium" : "hover:bg-soft"}`}
                  >
                    All
                  </button>
                  <button type="button" onClick={() => applyQuickRange(30)} className="px-2.5 py-1 hover:bg-soft">
                    30d
                  </button>
                  <button type="button" onClick={() => applyQuickRange(60)} className="px-2.5 py-1 hover:bg-soft">
                    60d
                  </button>
                  <button type="button" onClick={() => applyQuickRange(90)} className="px-2.5 py-1 hover:bg-soft">
                    90d
                  </button>
                </div>
                <input
                  type="date"
                  aria-label="Flow from date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="border rounded-lg px-2 py-1 text-ink"
                />
                <span>to</span>
                <input
                  type="date"
                  aria-label="Flow to date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="border rounded-lg px-2 py-1 text-ink"
                />
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/api/sales/export?${exportQuery}`}
                  className="rounded-lg border px-3 py-1.5 text-ink font-medium hover:bg-soft"
                >
                  Sales CSV
                </a>
                <a
                  href={`/api/sales/export/pdf?${exportQuery}`}
                  className="rounded-lg bg-accent text-accent-ink px-3 py-1.5 font-medium hover:opacity-90"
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
              onEditParcel={editMode ? (row) => setEditingParcel(row) : undefined}
            />

            {/* Sell-through Table */}
            <SellThroughSection stock={stock} unit={unit} groupBy={groupBy} />

            {/* Remnants Table */}
            <section className="rounded-xl border bg-surface overflow-hidden">
              <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">
                    Remnant Lots ≤ {remnantThreshold} {unit}{" "}
                    <span className="text-xs font-normal text-subtle">({kpis.remnants.length})</span>
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    {editMode
                      ? "Active GRs with small leftover quantities — click Close to write off wastage without re-entering password (reversible via Void)."
                      : "Active GRs with small leftover quantities — unlock Edit Mode to close remnants or edit lots."}
                  </p>
                </div>
                {!editMode && kpis.remnants.length > 0 && (
                  <button
                    type="button"
                    onClick={openUnlockModal}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-input px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-soft transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5 text-muted" />
                    <span>Unlock Edit Mode to Close</span>
                  </button>
                )}
              </div>

              {kpis.remnants.length === 0 ? (
                <p className="text-xs text-muted px-4 py-8 text-center">
                  No active GRs with ≤ {remnantThreshold} {unit} remaining.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
                        <th className="py-2.5 pl-4 pr-3 font-medium">GR Number</th>
                        <th className="py-2.5 pr-3 font-medium">Item</th>
                        <th className="py-2.5 pr-3 font-medium">Supplier</th>
                        <th className="py-2.5 pr-3 font-medium">Age</th>
                        <th className="py-2.5 pr-3 text-right font-medium">In</th>
                        <th className={`py-2.5 ${editMode ? "pr-3" : "pr-4"} text-right font-medium`}>Remaining</th>
                        {editMode && <th className="py-2.5 pr-4 text-right font-medium">Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {kpis.remnants.map((r) => (
                        <tr key={r.id} className="hover:bg-surface-hover transition-colors">
                          <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setDrawerState({ id: r.id, openClose: false })}
                              className="font-mono font-semibold text-accent hover:underline text-left"
                            >
                              {r.gr_number}
                            </button>
                          </td>
                          <td className="py-2.5 pr-3 font-medium">{r.item_description}</td>
                          <td className="py-2.5 pr-3 text-muted">{r.party_name || "—"}</td>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-muted">{r.ageDays}d</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums text-muted whitespace-nowrap">
                            {formatNumber(r.quantity_in)} {r.primary_unit}
                          </td>
                          <td className={`py-2.5 ${editMode ? "pr-3" : "pr-4"} text-right tabular-nums font-semibold whitespace-nowrap`}>
                            {formatNumber(r.quantity_remaining)}{" "}
                            <span className="text-subtle font-normal">{r.primary_unit}</span>
                          </td>
                          {editMode && (
                            <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setClosingParcel(r)}
                                  className="rounded-md border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] font-medium text-danger hover:opacity-85"
                                >
                                  Close
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingParcel(r)}
                                  className="rounded-md border px-2 py-1 text-[11px] font-medium text-muted hover:text-ink hover:bg-soft"
                                >
                                  Edit
                                </button>
                              </span>
                            </td>
                          )}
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
            setEditingParcel(row);
          }}
          onMarkPaid={(row) => {
            setDrawerState(null);
            setMarkingPaidParcel(row);
          }}
          onUnmarkPaid={(row) => {
            setDrawerState(null);
            setUnmarkTarget(row);
          }}
          onEditSale={(saleId) => {
            setDrawerState(null);
            setEditingSaleId(saleId);
          }}
          onViewSlip={(saleId) => {
            setDrawerState(null);
            setSlipSaleId(saleId);
          }}
          onClosed={(msg) => {
            toast.success(msg);
            loadAll();
          }}
        />
      )}

      {closingParcel && (
        <ShortCloseModal
          parcel={closingParcel}
          remnantThreshold={remnantThreshold}
          onClose={() => setClosingParcel(null)}
          onClosed={(msg) => {
            toast.success(msg);
            loadAll();
          }}
        />
      )}

      {editingParcel && (
        <EditParcelModal
          parcel={editingParcel}
          onClose={() => setEditingParcel(null)}
          onSaved={(msg) => {
            toast.success(msg);
            loadAll();
          }}
        />
      )}

      {editingSaleLines.length > 0 && (
        <EditSaleModal
          saleLines={editingSaleLines}
          onClose={() => setEditingSaleId(null)}
          onSaved={(msg) => {
            toast.success(msg);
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

      {markingPaidParcel && (
        <MarkPaidModal
          parcel={markingPaidParcel}
          allStock={stock}
          onClose={() => setMarkingPaidParcel(null)}
          onSaved={(msg) => {
            toast.success(msg);
            loadAll();
          }}
        />
      )}

      {unmarkTarget && (
        <ConfirmActionModal
          title={`Unmark Paid — GR ${unmarkTarget.gr_number}`}
          description="Clear the paid status for this purchase?"
          confirmLabel="Unmark Paid"
          busyLabel="Updating..."
          onConfirm={async () => {
            try {
              const res = await fetch(`/api/parcels/${unmarkTarget.id}/pay`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ paid: false }),
              });
              const data = await res.json().catch(() => ({}));
              if (res.ok) {
                toast.success(`GR ${unmarkTarget.gr_number} unmarked as paid.`);
                loadAll();
              } else if (res.status === 403) {
                handleEditAuthError(data.error);
              } else {
                toast.error(data.error || "Failed to unmark paid.");
              }
            } catch {
              toast.error("Network error while unmarking paid status.");
            } finally {
              setUnmarkTarget(null);
            }
          }}
          onClose={() => setUnmarkTarget(null)}
        />
      )}
    </main>
  );
}
