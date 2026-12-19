"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CHART_COLORS,
  OTHER_SLICE_COLOR,
  StockRow,
  formatHundredths,
  getAvailableUnits,
  toHundredths,
} from "@/lib/stock";

type GroupMetric = {
  name: string;
  remainingH: number;
  remaining: number;
  inH: number;
  soldH: number;
  sold: number;
  activeCount: number;
  totalCount: number;
  color: string;
};

type PieSlice = {
  name: string;
  remainingH: number;
  value: number;
  activeCount: number;
  color: string;
  share: number;
  isOther?: boolean;
};

export default function StockBreakdownChart({
  activeRows,
  allRows,
  groupBy,
  selectedUnit,
  onUnitChange,
  onSelectGroup,
  compact = false,
  maxSlices = 7,
}: {
  activeRows: StockRow[];
  allRows?: StockRow[];
  groupBy: "item" | "party";
  selectedUnit?: string;
  onUnitChange?: (unit: string) => void;
  onSelectGroup?: (name: string) => void;
  compact?: boolean;
  maxSlices?: number;
}) {
  const [chartMode, setChartMode] = useState<"donut" | "bar">("donut");
  const [barMetric, setBarMetric] = useState<"remaining" | "sellthrough">("remaining");
  const [internalUnit, setInternalUnit] = useState<string>("");
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const units = useMemo(() => getAvailableUnits(activeRows), [activeRows]);
  const effectiveUnit = useMemo(() => {
    const candidate = selectedUnit ?? internalUnit;
    if (candidate && units.includes(candidate)) return candidate;
    return units[0] ?? "";
  }, [selectedUnit, internalUnit, units]);

  function setUnit(u: string) {
    if (onUnitChange) onUnitChange(u);
    else setInternalUnit(u);
  }

  const { groups, totalRemainingH, totalActiveGrs } = useMemo(() => {
    const keyOf = (s: StockRow) => (groupBy === "item" ? s.item_description : s.party_name || "No party");
    const map = new Map<
      string,
      { remainingH: number; inH: number; soldH: number; activeCount: number; totalCount: number }
    >();

    const unitActive = activeRows.filter((r) => (r.primary_unit || "unknown") === effectiveUnit);
    for (const r of unitActive) {
      const k = keyOf(r);
      const cur = map.get(k) ?? { remainingH: 0, inH: 0, soldH: 0, activeCount: 0, totalCount: 0 };
      cur.remainingH += toHundredths(r.quantity_remaining);
      cur.activeCount += 1;
      if (!allRows) {
        cur.inH += toHundredths(r.quantity_in);
        cur.soldH += toHundredths(r.quantity_sold);
        cur.totalCount += 1;
      }
      map.set(k, cur);
    }

    if (allRows) {
      const unitAll = allRows.filter((r) => (r.primary_unit || "unknown") === effectiveUnit);
      for (const r of unitAll) {
        const k = keyOf(r);
        const cur = map.get(k);
        if (!cur) continue;
        cur.inH += toHundredths(r.quantity_in);
        cur.soldH += toHundredths(r.quantity_sold);
        cur.totalCount += 1;
      }
    }

    const sorted: GroupMetric[] = Array.from(map.entries())
      .sort((a, b) => b[1].remainingH - a[1].remainingH || a[0].localeCompare(b[0]))
      .map(([name, m], idx) => ({
        name,
        ...m,
        remaining: m.remainingH / 100,
        sold: m.soldH / 100,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }));

    const totalH = sorted.reduce((acc, g) => acc + g.remainingH, 0);
    const totalGr = sorted.reduce((acc, g) => acc + g.activeCount, 0);

    return { groups: sorted, totalRemainingH: totalH, totalActiveGrs: totalGr };
  }, [activeRows, allRows, effectiveUnit, groupBy]);

  const slices: PieSlice[] = useMemo(() => {
    if (totalRemainingH <= 0 || groups.length === 0) return [];
    if (groups.length <= maxSlices + 1) {
      return groups.map((g) => ({
        name: g.name,
        remainingH: g.remainingH,
        value: g.remaining,
        activeCount: g.activeCount,
        color: g.color,
        share: g.remainingH / totalRemainingH,
      }));
    }

    const head = groups.slice(0, maxSlices);
    const tail = groups.slice(maxSlices);
    const otherRemainingH = tail.reduce((acc, g) => acc + g.remainingH, 0);
    const otherActiveCount = tail.reduce((acc, g) => acc + g.activeCount, 0);

    return [
      ...head.map((g) => ({
        name: g.name,
        remainingH: g.remainingH,
        value: g.remaining,
        activeCount: g.activeCount,
        color: g.color,
        share: g.remainingH / totalRemainingH,
      })),
      {
        name: `Other (${tail.length})`,
        remainingH: otherRemainingH,
        value: otherRemainingH / 100,
        activeCount: otherActiveCount,
        color: OTHER_SLICE_COLOR,
        share: otherRemainingH / totalRemainingH,
        isOther: true,
      },
    ];
  }, [groups, maxSlices, totalRemainingH]);

  const hoveredSlice = hoveredKey ? slices.find((s) => s.name === hoveredKey) ?? null : null;

  if (activeRows.length === 0 || totalRemainingH === 0) {
    return (
      <div className="rounded-xl border bg-surface p-5 text-center text-sm text-muted">
        No active stock to chart for the current filter.
      </div>
    );
  }

  const barChartHeight = Math.max(220, Math.min(groups.length * 34 + 32, 560));

  return (
    <section className="rounded-xl border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold">
            Present Stock by {groupBy === "item" ? "Item" : "Supplier"}
          </h3>
          <p className="text-xs text-muted">
            {formatHundredths(totalRemainingH)} {effectiveUnit} across {totalActiveGrs} active GR
            {totalActiveGrs === 1 ? "" : "s"} ({groups.length}{" "}
            {groupBy === "item"
              ? groups.length === 1
                ? "item"
                : "items"
              : groups.length === 1
                ? "supplier"
                : "suppliers"}
            )
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {units.length > 1 && (
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              {units.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => {
                    setUnit(u);
                    setHoveredKey(null);
                  }}
                  className={`px-2.5 py-1 capitalize transition-colors ${
                    effectiveUnit === u ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex rounded-lg border overflow-hidden bg-input">
            <button
              type="button"
              onClick={() => setChartMode("donut")}
              className={`px-2.5 py-1 transition-colors ${
                chartMode === "donut" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
              }`}
            >
              Donut
            </button>
            <button
              type="button"
              onClick={() => setChartMode("bar")}
              className={`px-2.5 py-1 transition-colors ${
                chartMode === "bar" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
              }`}
            >
              Bar
            </button>
          </div>

          {chartMode === "bar" && (
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              <button
                type="button"
                onClick={() => setBarMetric("remaining")}
                className={`px-2 py-1 transition-colors ${
                  barMetric === "remaining" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                Remaining
              </button>
              <button
                type="button"
                onClick={() => setBarMetric("sellthrough")}
                className={`px-2 py-1 transition-colors ${
                  barMetric === "sellthrough" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                Sold vs Rem
              </button>
            </div>
          )}
        </div>
      </div>

      {chartMode === "donut" ? (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div
            className="relative shrink-0"
            style={{ width: compact ? 220 : 250, height: compact ? 220 : 250 }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={compact ? 58 : 68}
                  outerRadius={compact ? 92 : 106}
                  paddingAngle={slices.length > 1 ? 1.5 : 0}
                  stroke="none"
                  isAnimationActive={false}
                  onMouseEnter={(_, idx) => setHoveredKey(slices[idx]?.name ?? null)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={(_, idx) => {
                    const s = slices[idx];
                    if (!s) return;
                    if (s.isOther) setChartMode("bar");
                    else if (onSelectGroup) onSelectGroup(s.name);
                  }}
                >
                  {slices.map((s) => (
                    <Cell
                      key={s.name}
                      fill={s.color}
                      fillOpacity={hoveredKey && hoveredKey !== s.name ? 0.35 : 1}
                      className="cursor-pointer"
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${Number(value ?? 0).toLocaleString()} ${effectiveUnit}`, "Remaining"]}
                  contentStyle={{
                    backgroundColor: "var(--t-menu)",
                    border: "1px solid var(--t-border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "var(--t-ink)",
                  }}
                  itemStyle={{ color: "var(--t-ink)" }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-8">
              {hoveredSlice ? (
                <>
                  <span className="text-[11px] text-muted truncate max-w-full leading-tight">
                    {hoveredSlice.name}
                  </span>
                  <span className="text-base font-semibold tabular-nums leading-tight mt-0.5">
                    {formatHundredths(hoveredSlice.remainingH)}
                  </span>
                  <span className="text-[11px] text-subtle leading-tight">
                    {(hoveredSlice.share * 100).toFixed(1)}% · {hoveredSlice.activeCount} GR
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] text-muted leading-tight">Total</span>
                  <span className="text-base font-semibold tabular-nums leading-tight mt-0.5">
                    {formatHundredths(totalRemainingH)}
                  </span>
                  <span className="text-[11px] text-subtle capitalize leading-tight">
                    {effectiveUnit}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 w-full min-w-0 space-y-1">
            {slices.map((s) => {
              const isHovered = hoveredKey === s.name;
              const pct = (s.share * 100).toFixed(1);
              return (
                <button
                  key={s.name}
                  type="button"
                  onMouseEnter={() => setHoveredKey(s.name)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => {
                    if (s.isOther) setChartMode("bar");
                    else if (onSelectGroup) onSelectGroup(s.name);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors ${
                    isHovered ? "bg-soft" : "hover:bg-soft/60"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: s.color }} />
                    <span className="truncate font-medium">{s.name}</span>
                  </span>
                  <span className="shrink-0 flex items-center gap-2 tabular-nums">
                    <span className="font-semibold">
                      {formatHundredths(s.remainingH)}{" "}
                      <span className="text-subtle font-normal">{effectiveUnit}</span>
                    </span>
                    <span className="text-muted w-11 text-right">{pct}%</span>
                  </span>
                </button>
              );
            })}
            {slices.some((s) => s.isOther) && (
              <p className="text-[11px] text-muted pt-1 px-2.5">
                Click &ldquo;Other&rdquo; or switch to <strong className="font-medium">Bar</strong> to view all{" "}
                {groups.length} {groupBy === "item" ? "items" : "suppliers"}.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {barMetric === "sellthrough" && (
            <div className="flex items-center gap-4 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0ea5e9]" />
                Remaining
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" />
                Sold (all-time)
              </span>
            </div>
          )}

          <div style={{ width: "100%", height: barChartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={groups}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--t-line)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "var(--t-muted)" }}
                  axisLine={{ stroke: "var(--t-line)" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={140}
                  tick={{ fontSize: 11, fill: "var(--t-ink)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--t-soft)", fillOpacity: 0.5 }}
                  formatter={(val, name) => [
                    `${Number(val ?? 0).toLocaleString()} ${effectiveUnit}`,
                    name === "remaining" ? "Remaining" : "Sold (all-time)",
                  ]}
                  contentStyle={{
                    backgroundColor: "var(--t-menu)",
                    border: "1px solid var(--t-border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "var(--t-ink)",
                  }}
                />
                {barMetric === "remaining" ? (
                  <Bar
                    dataKey="remaining"
                    radius={[0, 6, 6, 0]}
                    isAnimationActive={false}
                    className={onSelectGroup ? "cursor-pointer" : undefined}
                    onClick={(entry) => {
                      if (onSelectGroup && entry?.name) onSelectGroup(String(entry.name));
                    }}
                  >
                    {groups.map((g) => (
                      <Cell key={g.name} fill={g.color} />
                    ))}
                  </Bar>
                ) : (
                  <>
                    <Bar
                      dataKey="remaining"
                      stackId="a"
                      fill="#0ea5e9"
                      isAnimationActive={false}
                      className={onSelectGroup ? "cursor-pointer" : undefined}
                      onClick={(entry) => {
                        if (onSelectGroup && entry?.name) onSelectGroup(String(entry.name));
                      }}
                    />
                    <Bar
                      dataKey="sold"
                      stackId="a"
                      fill="#10b981"
                      radius={[0, 6, 6, 0]}
                      isAnimationActive={false}
                    />
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
