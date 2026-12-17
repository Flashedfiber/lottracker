"use client";

import { useMemo, useState } from "react";
import { StockRow, formatHundredths, toHundredths } from "@/lib/stock";

type SortMode = "remaining" | "lowest_sellthrough" | "volume" | "highest_sellthrough";

export default function SellThroughSection({
  stock,
  unit,
  groupBy,
}: {
  stock: StockRow[];
  unit: string;
  groupBy: "item" | "party";
}) {
  const [sortBy, setSortBy] = useState<SortMode>("remaining");

  const rows = useMemo(() => {
    const keyOf = (s: StockRow) => (groupBy === "item" ? s.item_description : s.party_name || "No party");
    const map = new Map<
      string,
      { inH: number; soldH: number; remainingH: number; activeGrs: number; totalGrs: number }
    >();

    for (const r of stock) {
      if ((r.primary_unit || "unknown") !== unit) continue;
      const k = keyOf(r);
      const cur = map.get(k) ?? { inH: 0, soldH: 0, remainingH: 0, activeGrs: 0, totalGrs: 0 };
      cur.inH += toHundredths(r.quantity_in);
      cur.soldH += toHundredths(r.quantity_sold);
      cur.remainingH += toHundredths(r.quantity_remaining);
      cur.totalGrs += 1;
      if (r.is_active) cur.activeGrs += 1;
      map.set(k, cur);
    }

    const list = Array.from(map.entries()).map(([name, m]) => ({
      name,
      ...m,
      sellThrough: m.inH > 0 ? (m.soldH / m.inH) * 100 : 0,
    }));

    list.sort((a, b) => {
      if (sortBy === "remaining") return b.remainingH - a.remainingH;
      if (sortBy === "volume") return b.inH - a.inH;
      if (sortBy === "lowest_sellthrough") return a.sellThrough - b.sellThrough || b.remainingH - a.remainingH;
      return b.sellThrough - a.sellThrough || b.inH - a.inH;
    });

    return list;
  }, [stock, unit, groupBy, sortBy]);

  if (rows.length === 0) return null;

  return (
    <section className="border rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold">
            Sell-Through by {groupBy === "item" ? "Item" : "Party"}
          </h3>
          <p className="text-xs text-muted">
            All-time received vs. sold across active and sold-out GRs ({unit}).
          </p>
        </div>

        <select
          aria-label="Sort sell-through table"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          className="border rounded-lg px-2.5 py-1 text-xs bg-transparent"
        >
          <option value="remaining">Most Remaining</option>
          <option value="lowest_sellthrough">Lowest Sell-Through</option>
          <option value="highest_sellthrough">Fastest Moving</option>
          <option value="volume">Highest Volume</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b text-left text-muted">
              <th className="py-1.5 pr-3">{groupBy === "item" ? "Item" : "Party"}</th>
              <th className="py-1.5 pr-3 text-right">GRs</th>
              <th className="py-1.5 pr-3 text-right">Received</th>
              <th className="py-1.5 pr-3 text-right">Sold</th>
              <th className="py-1.5 pr-3 text-right">Remaining</th>
              <th className="py-1.5 w-36 sm:w-44">Sell-Through</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const barColor =
                r.sellThrough >= 75 ? "#10b981" : r.sellThrough >= 40 ? "#0ea5e9" : "#f59e0b";
              return (
                <tr key={r.name} className="border-b border-line">
                  <td className="py-1.5 pr-3 font-medium">{r.name}</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums text-muted whitespace-nowrap">
                    {r.activeGrs}/{r.totalGrs}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums whitespace-nowrap">
                    {formatHundredths(r.inH)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums whitespace-nowrap">
                    {formatHundredths(r.soldH)}
                  </td>
                  <td className="py-1.5 pr-3 text-right tabular-nums font-medium whitespace-nowrap">
                    {formatHundredths(r.remainingH)}
                  </td>
                  <td className="py-1.5">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-soft overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, r.sellThrough))}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      <span className="w-9 text-right tabular-nums text-muted">
                        {Math.round(r.sellThrough)}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
