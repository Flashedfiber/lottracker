"use client";

import { useMemo, useState } from "react";
import {
  AGE_BUCKETS,
  AgeBucketId,
  StockRow,
  ageBucketFor,
  daysSince,
  formatHundredths,
  formatNumber,
  toHundredths,
} from "@/lib/stock";

export default function StockAgingSection({
  activeRows,
  unit,
  nowMs,
  onSelectParcel,
  onEditParcel,
}: {
  activeRows: StockRow[];
  unit: string;
  nowMs: number;
  onSelectParcel?: (row: StockRow) => void;
  onEditParcel?: (row: StockRow) => void;
}) {
  const [selectedBucket, setSelectedBucket] = useState<AgeBucketId | null>(null);

  const { buckets, totalH } = useMemo(() => {
    const map = new Map<AgeBucketId, { rows: (StockRow & { ageDays: number })[]; remainingH: number }>();
    for (const b of AGE_BUCKETS) {
      map.set(b.id, { rows: [], remainingH: 0 });
    }

    let total = 0;
    for (const r of activeRows) {
      if ((r.primary_unit || "unknown") !== unit) continue;
      const ageDays = nowMs > 0 ? daysSince(r.received_date, nowMs) : 0;
      const bucketId = ageBucketFor(ageDays);
      const entry = map.get(bucketId)!;
      const remH = toHundredths(r.quantity_remaining);
      entry.rows.push({ ...r, ageDays });
      entry.remainingH += remH;
      total += remH;
    }

    for (const entry of map.values()) {
      entry.rows.sort((a, b) => b.ageDays - a.ageDays);
    }

    return {
      buckets: AGE_BUCKETS.map((meta) => ({
        meta,
        ...map.get(meta.id)!,
      })),
      totalH: total,
    };
  }, [activeRows, unit, nowMs]);

  const activeSelection = selectedBucket ? buckets.find((b) => b.meta.id === selectedBucket) ?? null : null;

  if (totalH === 0) {
    return (
      <section className="rounded-xl border bg-surface p-5 text-sm text-muted text-center">
        No active stock to analyze aging for {unit}.
      </section>
    );
  }

  return (
    <section className="rounded-xl border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold">Stock Aging Breakdown</h3>
          <p className="text-xs text-muted">
            Click any age bracket to inspect those active GRs (oldest first).
          </p>
        </div>
        {selectedBucket && (
          <button
            type="button"
            onClick={() => setSelectedBucket(null)}
            className="text-xs text-muted hover:text-ink underline"
          >
            Clear selection
          </button>
        )}
      </div>

      {/* Stacked proportion bar */}
      <div className="h-3.5 w-full rounded-full bg-soft overflow-hidden flex mb-3">
        {buckets.map((b) => {
          const pct = totalH > 0 ? (b.remainingH / totalH) * 100 : 0;
          if (pct <= 0) return null;
          const isSelected = selectedBucket === b.meta.id;
          return (
            <button
              key={b.meta.id}
              type="button"
              title={`${b.meta.label}: ${formatHundredths(b.remainingH)} ${unit} (${pct.toFixed(1)}%)`}
              onClick={() => setSelectedBucket((cur) => (cur === b.meta.id ? null : b.meta.id))}
              className="h-full transition-opacity cursor-pointer"
              style={{
                width: `${pct}%`,
                backgroundColor: b.meta.color,
                opacity: selectedBucket && !isSelected ? 0.35 : 1,
              }}
            />
          );
        })}
      </div>

      {/* 4 Bucket cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {buckets.map((b) => {
          const pct = totalH > 0 ? (b.remainingH / totalH) * 100 : 0;
          const isSelected = selectedBucket === b.meta.id;
          return (
            <button
              key={b.meta.id}
              type="button"
              onClick={() => setSelectedBucket((cur) => (cur === b.meta.id ? null : b.meta.id))}
              className={`text-left border rounded-lg p-2.5 transition-colors ${
                isSelected ? "bg-soft border-line-strong" : "hover:bg-soft/60"
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: b.meta.color }} />
                  {b.meta.label}
                </span>
                <span className="text-[11px] text-muted">{b.meta.shortLabel}</span>
              </div>
              <p className="text-base font-semibold tabular-nums">
                {formatHundredths(b.remainingH)}{" "}
                <span className="text-xs font-normal text-subtle">{unit}</span>
              </p>
              <p className="text-[11px] text-muted tabular-nums">
                {b.rows.length} GR{b.rows.length === 1 ? "" : "s"} · {pct.toFixed(1)}%
              </p>
            </button>
          );
        })}
      </div>

      {/* Drill-down table */}
      {activeSelection && (
        <div className="mt-4 pt-3 border-t border-line overflow-x-auto">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold">
              {activeSelection.meta.label} ({activeSelection.rows.length} GR
              {activeSelection.rows.length === 1 ? "" : "s"})
            </h4>
          </div>
          {activeSelection.rows.length === 0 ? (
            <p className="text-xs text-muted py-3">No active GRs in this bracket.</p>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b text-left text-muted">
                  <th className="py-1.5 pr-3">Age</th>
                  <th className="py-1.5 pr-3">GR Number</th>
                  <th className="py-1.5 pr-3">Item</th>
                  <th className="py-1.5 pr-3">Party</th>
                  <th className="py-1.5 pr-3">Received</th>
                  <th className="py-1.5 pr-3 text-right">Remaining</th>
                  <th className="py-1.5 pr-3 text-right">Sold %</th>
                  {onEditParcel && <th className="py-1.5" />}
                </tr>
              </thead>
              <tbody>
                {activeSelection.rows.map((r) => {
                  const inH = toHundredths(r.quantity_in);
                  const soldH = toHundredths(r.quantity_sold);
                  const soldPct = inH > 0 ? Math.round((soldH / inH) * 100) : 0;
                  return (
                    <tr key={r.id} className="border-b border-line">
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        <span
                          className="inline-block rounded px-1.5 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: `${activeSelection.meta.color}22`,
                            color: activeSelection.meta.color,
                          }}
                        >
                          {r.ageDays}d
                        </span>
                      </td>
                      <td className="py-1.5 pr-3 font-medium whitespace-nowrap">
                        {onSelectParcel ? (
                          <button
                            type="button"
                            onClick={() => onSelectParcel(r)}
                            className="hover:underline text-left font-medium"
                          >
                            {r.gr_number}
                          </button>
                        ) : (
                          r.gr_number
                        )}
                      </td>
                      <td className="py-1.5 pr-3">{r.item_description}</td>
                      <td className="py-1.5 pr-3">{r.party_name || "—"}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        {new Date(r.received_date).toLocaleDateString()}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums whitespace-nowrap font-medium">
                        {formatNumber(r.quantity_remaining)}{" "}
                        <span className="text-subtle font-normal">{r.primary_unit}</span>
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums text-muted">{soldPct}%</td>
                      {onEditParcel && (
                        <td className="py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => onEditParcel(r)}
                            className="text-xs text-muted hover:text-ink underline"
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
