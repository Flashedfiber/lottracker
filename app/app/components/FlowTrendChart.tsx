"use client";

import { useMemo, useState } from "react";
import { SaleRow, StockRow, formatHundredths, toHundredths } from "@/lib/stock";

type PeriodBucket = {
  key: string;
  label: string;
  inboundH: number;
  outboundH: number;
  inboundCount: number;
  outboundCount: number;
};

function startOfIsoWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function periodKeyAndLabel(isoDate: string, granularity: "month" | "week"): { key: string; label: string } | null {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;

  if (granularity === "month") {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const label = d.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
    return { key: `${y}-${m}`, label };
  }

  const monday = startOfIsoWeek(d);
  const y = monday.getFullYear();
  const m = String(monday.getMonth() + 1).padStart(2, "0");
  const day = String(monday.getDate()).padStart(2, "0");
  const label = monday.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { key: `${y}-${m}-${day}`, label };
}

export default function FlowTrendChart({
  stock,
  sales,
  unit,
  granularity,
  onGranularityChange,
}: {
  stock: StockRow[];
  sales: SaleRow[];
  unit: string;
  granularity: "month" | "week";
  onGranularityChange: (g: "month" | "week") => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const buckets = useMemo(() => {
    const map = new Map<string, PeriodBucket>();

    const ensure = (key: string, label: string) => {
      let b = map.get(key);
      if (!b) {
        b = { key, label, inboundH: 0, outboundH: 0, inboundCount: 0, outboundCount: 0 };
        map.set(key, b);
      }
      return b;
    };

    for (const p of stock) {
      if ((p.primary_unit || "unknown") !== unit) continue;
      const meta = periodKeyAndLabel(p.received_date, granularity);
      if (!meta) continue;
      const b = ensure(meta.key, meta.label);
      b.inboundH += toHundredths(p.quantity_in);
      b.inboundCount += 1;
    }

    for (const s of sales) {
      if (s.voided_at) continue;
      if ((s.primary_unit || "unknown") !== unit) continue;
      const meta = periodKeyAndLabel(s.sold_date, granularity);
      if (!meta) continue;
      const b = ensure(meta.key, meta.label);
      b.outboundH += toHundredths(s.quantity_sold);
      b.outboundCount += 1;
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    // Keep up to 16 recent weeks so weekly bars stay crisp and readable.
    return granularity === "week" ? sorted.slice(-16) : sorted;
  }, [stock, sales, unit, granularity]);

  const totalInH = useMemo(() => buckets.reduce((a, b) => a + b.inboundH, 0), [buckets]);
  const totalOutH = useMemo(() => buckets.reduce((a, b) => a + b.outboundH, 0), [buckets]);
  const netH = totalInH - totalOutH;

  const activeBucket = hoveredKey ? buckets.find((b) => b.key === hoveredKey) ?? null : null;

  if (buckets.length === 0) {
    return (
      <section className="rounded-xl border bg-surface p-5 text-sm text-muted text-center">
        No inbound or outbound history for {unit}.
      </section>
    );
  }

  const maxH = Math.max(...buckets.map((b) => Math.max(b.inboundH, b.outboundH)), 1);
  const svgW = Math.max(560, buckets.length * 52 + 64);
  const svgH = 220;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 34;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
    valH: Math.round(maxH * frac),
    y: padTop + plotH * (1 - frac),
  }));

  const slotW = plotW / buckets.length;
  const barW = Math.max(6, Math.min(18, slotW * 0.32));
  const barGap = 3;

  return (
    <section className="rounded-xl border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-semibold">Inbound vs. Outbound Flow</h3>
          <p className="text-xs text-muted">
            Received vs. active sales ({unit}) ·{" "}
            <span className="text-ink font-medium">In: {formatHundredths(totalInH)}</span> ·{" "}
            <span className="text-ink font-medium">Out: {formatHundredths(totalOutH)}</span> · Net:{" "}
            <span className={netH >= 0 ? "text-ok font-medium" : "text-danger font-medium"}>
              {netH >= 0 ? "+" : ""}
              {formatHundredths(netH)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0ea5e9]" />
              Inbound
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" />
              Outbound
            </span>
          </div>
          <div className="inline-flex rounded-lg border overflow-hidden">
            <button
              type="button"
              onClick={() => onGranularityChange("month")}
              className={`px-2.5 py-1 transition-colors ${
                granularity === "month" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => onGranularityChange("week")}
              className={`px-2.5 py-1 transition-colors ${
                granularity === "week" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
              }`}
            >
              Weekly
            </button>
          </div>
        </div>
      </div>

      {/* Hover detail banner */}
      <div className="mb-2 min-h-[24px] rounded-lg bg-soft/60 px-3 py-1 text-xs flex flex-wrap items-center justify-between gap-2">
        {activeBucket ? (
          <>
            <span className="font-medium">
              {granularity === "week" ? `Week of ${activeBucket.label}` : activeBucket.label}
            </span>
            <span className="tabular-nums flex flex-wrap items-center gap-3">
              <span>
                In: <strong className="text-[#0ea5e9]">{formatHundredths(activeBucket.inboundH)}</strong>{" "}
                <span className="text-muted">({activeBucket.inboundCount} GR)</span>
              </span>
              <span>
                Out: <strong className="text-[#10b981]">{formatHundredths(activeBucket.outboundH)}</strong>{" "}
                <span className="text-muted">({activeBucket.outboundCount} lines)</span>
              </span>
              <span>
                Net:{" "}
                <strong
                  className={
                    activeBucket.inboundH - activeBucket.outboundH >= 0 ? "text-ok" : "text-danger"
                  }
                >
                  {activeBucket.inboundH - activeBucket.outboundH >= 0 ? "+" : ""}
                  {formatHundredths(activeBucket.inboundH - activeBucket.outboundH)} {unit}
                </strong>
              </span>
            </span>
          </>
        ) : (
          <span className="text-muted">Hover or tap a period to inspect inbound, outbound, and net change.</span>
        )}
      </div>

      <div className="overflow-x-auto">
        <svg
          width="100%"
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="min-w-[520px]"
          role="img"
          aria-label="Inbound versus outbound stock flow chart"
        >
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={svgW - padRight}
                y1={t.y}
                y2={t.y}
                stroke="currentColor"
                strokeOpacity={idx === 0 ? 0.25 : 0.1}
                strokeDasharray={idx === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={t.y + 3}
                textAnchor="end"
                fontSize={10}
                fill="currentColor"
                opacity={0.6}
              >
                {t.valH >= 100_000 ? `${(t.valH / 100_000).toFixed(1)}k` : formatHundredths(t.valH)}
              </text>
            </g>
          ))}

          {buckets.map((b, i) => {
            const xCenter = padLeft + slotW * i + slotW / 2;
            const inH = (b.inboundH / maxH) * plotH;
            const outH = (b.outboundH / maxH) * plotH;
            const isHovered = hoveredKey === b.key;

            return (
              <g
                key={b.key}
                onMouseEnter={() => setHoveredKey(b.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => setHoveredKey((cur) => (cur === b.key ? null : b.key))}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + slotW * i + 2}
                  y={padTop}
                  width={Math.max(slotW - 4, 4)}
                  height={plotH}
                  rx={4}
                  fill="currentColor"
                  opacity={isHovered ? 0.08 : 0}
                />
                <rect
                  x={xCenter - barW - barGap / 2}
                  y={padTop + plotH - inH}
                  width={barW}
                  height={Math.max(inH, b.inboundH > 0 ? 2 : 0)}
                  rx={2}
                  fill="#0ea5e9"
                  opacity={hoveredKey && !isHovered ? 0.45 : 0.95}
                />
                <rect
                  x={xCenter + barGap / 2}
                  y={padTop + plotH - outH}
                  width={barW}
                  height={Math.max(outH, b.outboundH > 0 ? 2 : 0)}
                  rx={2}
                  fill="#10b981"
                  opacity={hoveredKey && !isHovered ? 0.45 : 0.95}
                />
                <text
                  x={xCenter}
                  y={svgH - 12}
                  textAnchor="middle"
                  fontSize={10}
                  fill="currentColor"
                  opacity={isHovered ? 1 : 0.65}
                  fontWeight={isHovered ? 600 : 400}
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
