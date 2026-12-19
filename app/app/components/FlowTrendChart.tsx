"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SaleRow, StockRow, formatHundredths, toHundredths } from "@/lib/stock";

type PeriodBucket = {
  key: string;
  label: string;
  inboundH: number;
  outboundH: number;
  inbound: number;
  outbound: number;
};

function startOfIsoWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function periodKeyAndLabel(
  isoDate: string,
  granularity: "month" | "week"
): { key: string; label: string } | null {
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
  const buckets = useMemo(() => {
    const map = new Map<string, PeriodBucket>();

    const ensure = (key: string, label: string) => {
      let b = map.get(key);
      if (!b) {
        b = { key, label, inboundH: 0, outboundH: 0, inbound: 0, outbound: 0 };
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
    }

    for (const s of sales) {
      if (s.voided_at) continue;
      if ((s.primary_unit || "unknown") !== unit) continue;
      const meta = periodKeyAndLabel(s.sold_date, granularity);
      if (!meta) continue;
      const b = ensure(meta.key, meta.label);
      b.outboundH += toHundredths(s.quantity_sold);
    }

    const sorted = Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((b) => ({
        ...b,
        inbound: b.inboundH / 100,
        outbound: b.outboundH / 100,
      }));

    return granularity === "week" ? sorted.slice(-16) : sorted;
  }, [stock, sales, unit, granularity]);

  const totalInH = useMemo(() => buckets.reduce((a, b) => a + b.inboundH, 0), [buckets]);
  const totalOutH = useMemo(() => buckets.reduce((a, b) => a + b.outboundH, 0), [buckets]);
  const netH = totalInH - totalOutH;

  if (buckets.length === 0) {
    return (
      <section className="rounded-xl border bg-surface p-5 text-sm text-muted text-center">
        No inbound or outbound history for {unit}.
      </section>
    );
  }

  return (
    <section className="rounded-xl border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold">Inbound vs. Outbound Flow</h3>
          <p className="text-xs text-muted mt-0.5">
            Received vs. active sales ({unit}) ·{" "}
            <span className="text-ink font-medium">In: {formatHundredths(totalInH)}</span> ·{" "}
            <span className="text-ink font-medium">Out: {formatHundredths(totalOutH)}</span> · Net:{" "}
            <span className={netH >= 0 ? "text-ok font-medium" : "text-danger font-medium"}>
              {netH >= 0 ? "+" : ""}
              {formatHundredths(netH)}
            </span>
          </p>
        </div>

        <div className="inline-flex rounded-lg border overflow-hidden bg-input text-xs">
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

      <div style={{ width: "100%", height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--t-line)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: "var(--t-muted)" }}
              axisLine={{ stroke: "var(--t-line)" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "var(--t-muted)" }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
            />
            <Tooltip
              cursor={{ fill: "var(--t-soft)", fillOpacity: 0.45 }}
              formatter={(value, name) => [
                `${Number(value ?? 0).toLocaleString()} ${unit}`,
                name === "inbound" ? "Inbound" : "Outbound",
              ]}
              contentStyle={{
                backgroundColor: "var(--t-menu)",
                border: "1px solid var(--t-border)",
                borderRadius: "10px",
                fontSize: "12px",
                color: "var(--t-ink)",
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "11px" }}
              formatter={(val) => (val === "inbound" ? "Inbound" : "Outbound")}
            />
            <Bar
              dataKey="inbound"
              fill="#0ea5e9"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
            <Bar
              dataKey="outbound"
              fill="#10b981"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
