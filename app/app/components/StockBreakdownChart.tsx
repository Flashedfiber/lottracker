"use client";

import { useMemo, useState } from "react";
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
  inH: number;
  soldH: number;
  activeCount: number;
  totalCount: number;
  color: string;
};

type PieSlice = {
  name: string;
  remainingH: number;
  activeCount: number;
  color: string;
  share: number;
  isOther?: boolean;
  otherGroupsCount?: number;
};

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function donutArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
) {
  const startOuter = polarToCartesian(cx, cy, outerR, startAngle);
  const endOuter = polarToCartesian(cx, cy, outerR, endAngle);
  const startInner = polarToCartesian(cx, cy, innerR, endAngle);
  const endInner = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${startOuter.x.toFixed(2)} ${startOuter.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${endOuter.x.toFixed(2)} ${endOuter.y.toFixed(2)}`,
    `L ${startInner.x.toFixed(2)} ${startInner.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${endInner.x.toFixed(2)} ${endInner.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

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
        if (!cur) continue; // Only include groups with present stock in this breakdown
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
        activeCount: g.activeCount,
        color: g.color,
        share: g.remainingH / totalRemainingH,
      })),
      {
        name: `Other (${tail.length})`,
        remainingH: otherRemainingH,
        activeCount: otherActiveCount,
        color: OTHER_SLICE_COLOR,
        share: otherRemainingH / totalRemainingH,
        isOther: true,
        otherGroupsCount: tail.length,
      },
    ];
  }, [groups, maxSlices, totalRemainingH]);

  const hoveredSlice = hoveredKey ? slices.find((s) => s.name === hoveredKey) ?? null : null;

  const arcSegments = useMemo(() => {
    const out: (PieSlice & { start: number; end: number })[] = [];
    let cursor = 0;
    for (const s of slices) {
      const sweep = s.share * 360;
      const start = cursor;
      const end = cursor + sweep;
      cursor = end;
      out.push({ ...s, start, end });
    }
    return out;
  }, [slices]);

  if (activeRows.length === 0 || totalRemainingH === 0) {
    return (
      <div className="rounded-xl border bg-surface p-5 text-center text-sm text-muted">
        No active stock to chart for the current filter.
      </div>
    );
  }

  const maxBarVal =
    barMetric === "sellthrough"
      ? Math.max(...groups.map((g) => g.inH), 1)
      : Math.max(...groups.map((g) => g.remainingH), 1);

  const svgSize = compact ? 204 : 234;
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const outerR = compact ? 86 : 98;
  const innerR = compact ? 54 : 62;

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
            {groupBy === "item" ? (groups.length === 1 ? "item" : "items") : groups.length === 1 ? "party" : "parties"})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {units.length > 1 && (
            <div className="inline-flex rounded-lg border overflow-hidden">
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

          <div className="inline-flex rounded-lg border overflow-hidden">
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
            <div className="inline-flex rounded-lg border overflow-hidden">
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
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0" style={{ width: svgSize, height: svgSize }}>
            <svg
              width={svgSize}
              height={svgSize}
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              role="img"
              aria-label={`Present stock distribution by ${groupBy}`}
            >
              {arcSegments.length === 1 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  stroke={arcSegments[0].color}
                  strokeWidth={outerR - innerR}
                  className={onSelectGroup && !arcSegments[0].isOther ? "cursor-pointer" : undefined}
                  onMouseEnter={() => setHoveredKey(arcSegments[0].name)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => {
                    if (onSelectGroup && !arcSegments[0].isOther) onSelectGroup(arcSegments[0].name);
                  }}
                />
              ) : (
                arcSegments.map((seg) => {
                  const isHovered = hoveredKey === seg.name;
                  const dimmed = hoveredKey !== null && !isHovered;
                  const rOut = isHovered ? outerR + 4 : outerR;
                  const gap = seg.end - seg.start > 2.5 ? 0.8 : 0;
                  const pathD = donutArcPath(cx, cy, rOut, innerR, seg.start + gap / 2, seg.end - gap / 2);
                  return (
                    <path
                      key={seg.name}
                      d={pathD}
                      fill={seg.color}
                      opacity={dimmed ? 0.35 : 1}
                      className={`transition-all duration-150 ${
                        onSelectGroup && !seg.isOther ? "cursor-pointer" : "cursor-default"
                      }`}
                      onMouseEnter={() => setHoveredKey(seg.name)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => {
                        if (onSelectGroup && !seg.isOther) onSelectGroup(seg.name);
                        else if (seg.isOther) setChartMode("bar");
                      }}
                    />
                  );
                })
              )}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              {hoveredSlice ? (
                <>
                  <span className="text-[11px] text-muted truncate max-w-full leading-tight">
                    {hoveredSlice.name}
                  </span>
                  <span className="text-base font-semibold leading-tight mt-0.5">
                    {formatHundredths(hoveredSlice.remainingH)}
                  </span>
                  <span className="text-[11px] text-subtle leading-tight">
                    {(hoveredSlice.share * 100).toFixed(1)}% · {hoveredSlice.activeCount} GR
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] text-muted leading-tight">Total</span>
                  <span className="text-base font-semibold leading-tight mt-0.5">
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
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-left text-xs transition-colors ${
                    isHovered ? "bg-soft" : "hover:bg-soft/60"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate font-medium">{s.name}</span>
                  </span>
                  <span className="shrink-0 flex items-center gap-2 tabular-nums">
                    <span className="font-medium">
                      {formatHundredths(s.remainingH)}{" "}
                      <span className="text-subtle font-normal">{effectiveUnit}</span>
                    </span>
                    <span className="text-muted w-11 text-right">{pct}%</span>
                  </span>
                </button>
              );
            })}
            {slices.some((s) => s.isOther) && (
              <p className="text-[11px] text-muted pt-1 px-2">
                Click &ldquo;Other&rdquo; or switch to <strong className="font-medium">Bar</strong> to view all{" "}
                {groups.length} {groupBy === "item" ? "items" : "parties"}.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {barMetric === "sellthrough" && (
            <div className="flex items-center gap-4 text-[11px] text-muted mb-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0ea5e9]" />
                Remaining
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]/75" />
                Sold (all-time)
              </span>
            </div>
          )}

          {groups.map((g) => {
            const sharePct = totalRemainingH > 0 ? (g.remainingH / totalRemainingH) * 100 : 0;
            const sellThroughPct = g.inH > 0 ? Math.round((g.soldH / g.inH) * 100) : 0;
            const remWidth =
              barMetric === "sellthrough"
                ? (g.remainingH / maxBarVal) * 100
                : (g.remainingH / maxBarVal) * 100;
            const soldWidth = barMetric === "sellthrough" ? (g.soldH / maxBarVal) * 100 : 0;

            return (
              <button
                key={g.name}
                type="button"
                onClick={() => onSelectGroup?.(g.name)}
                className={`w-full text-left rounded-lg px-2 py-1.5 transition-colors ${
                  onSelectGroup ? "hover:bg-soft cursor-pointer" : "cursor-default"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                  <span className="font-medium truncate">{g.name}</span>
                  <span className="shrink-0 tabular-nums text-right">
                    <span className="font-medium">{formatHundredths(g.remainingH)}</span>{" "}
                    <span className="text-subtle">{effectiveUnit}</span>
                    {barMetric === "remaining" ? (
                      <span className="text-muted">
                        {" "}
                        · {sharePct < 0.1 ? "<0.1" : sharePct.toFixed(1)}% · {g.activeCount} GR
                      </span>
                    ) : (
                      <span className="text-muted">
                        {" "}
                        / {formatHundredths(g.inH)} in ({sellThroughPct}% sold)
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-soft overflow-hidden flex">
                  {barMetric === "remaining" ? (
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(remWidth, g.remainingH > 0 ? 0.8 : 0)}%`,
                        backgroundColor: g.color,
                      }}
                    />
                  ) : (
                    <>
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${Math.max(remWidth, g.remainingH > 0 ? 0.6 : 0)}%`,
                          backgroundColor: "#0ea5e9",
                        }}
                      />
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${soldWidth}%`,
                          backgroundColor: "rgba(16, 185, 129, 0.72)",
                        }}
                      />
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
