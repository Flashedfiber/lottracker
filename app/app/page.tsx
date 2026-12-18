"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  SaleRow,
  StockRow,
  computeInventoryValuation,
  daysSince,
  formatHundredths,
  formatInr,
  sumByUnit,
} from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";
import type { ChangeLogRow } from "@/lib/changelog";

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const MODULES = [
  {
    href: "/dashboard",
    title: "Stock Dashboard",
    desc: "Live GR inventory grouped by item or supplier, sold-out archive, and filterable sales ledger.",
    accent: "#3b82f6",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/analytics",
    title: "Inventory Analytics",
    desc: "Interactive donut & bar charts, inbound vs. outbound flow, stock aging, sell-through, and remnants.",
    accent: "#10b981",
    icon: (
      <svg {...iconProps}>
        <path d="M3 3v18h18" />
        <path d="M7 14l4-4 4 3 5-6" />
      </svg>
    ),
  },
  {
    href: "/inbound",
    title: "Log Inbound Parcel",
    desc: "Record incoming GR lots with preset items, supplier parties, bill numbers, and Taka/Bales.",
    accent: "#06b6d4",
    icon: (
      <svg {...iconProps}>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </svg>
    ),
  },
  {
    href: "/outbound",
    title: "Record Outbound Sale",
    desc: "Multi-line dispatch against active GRs with outbound buyer directory and oversell protection.",
    accent: "#f59e0b",
    icon: (
      <svg {...iconProps}>
        <path d="M12 15V3" />
        <path d="m7 8 5-5 5 5" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </svg>
    ),
  },
  {
    href: "/parties",
    title: "Parties Directory",
    desc: "Manage separate Inbound Suppliers and Outbound Buyers with case-insensitive deduplication.",
    accent: "#8b5cf6",
    icon: (
      <svg {...iconProps}>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    href: "/logs",
    title: "Daily Change Logs",
    desc: "Full audit trail of every stock change with one-click .txt downloads and 12:00 AM auto-backups.",
    accent: "#ec4899",
    icon: (
      <svg {...iconProps}>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h8" />
        <path d="M8 17h5" />
      </svg>
    ),
  },
];

export default function Home() {
  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [recentLogs, setRecentLogs] = useState<ChangeLogRow[]>([]);
  const [loadedAt, setLoadedAt] = useState<number>(0);
  const [showRates] = useShowRates();

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/stock").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/sales").then((r) => (r.ok ? r.json() : [])),
      fetch("/api/logs").then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([stockData, salesData, logsData]) => {
        if (!active) return;
        setStock(Array.isArray(stockData) ? stockData : []);
        setSales(Array.isArray(salesData) ? salesData : []);
        setRecentLogs(Array.isArray(logsData) ? logsData.slice(0, 5) : []);
        setLoadedAt(Date.now());
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const activeStock = stock.filter((s) => s.is_active);
    const totals = sumByUnit(activeStock);
    const aging60 = loadedAt
      ? activeStock.filter((s) => daysSince(s.received_date, loadedAt) > 60).length
      : 0;
    const distinctActiveSales = new Set(
      sales.filter((s) => !s.voided_at).map((s) => s.sale_id)
    ).size;

    const valuation = computeInventoryValuation(activeStock);

    return {
      activeGrs: activeStock.length,
      totalGrs: stock.length,
      totals,
      aging60,
      distinctActiveSales,
      valuation,
    };
  }, [stock, sales, loadedAt]);

  return (
    <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Workspace Overview</h1>
          <p className="text-sm text-muted mt-0.5">
            Central inventory console for textile GR lots, dispatches, parties, and daily audit trails.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/export/xlsx?rates=${showRates ? "1" : "0"}`}
            className="rounded-lg border bg-surface px-3.5 py-2 text-sm font-medium hover:bg-soft transition-colors"
          >
            Export Excel (.xlsx)
          </a>
          <Link
            href="/inbound"
            className="rounded-lg bg-accent text-accent-ink px-4 py-2 text-sm font-medium hover:opacity-90 transition-opacity"
          >
            + Log Inbound Parcel
          </Link>
          <Link
            href="/outbound"
            className="rounded-lg border bg-surface px-4 py-2 text-sm font-medium hover:bg-soft transition-colors"
          >
            + Record Sale
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className={`grid grid-cols-2 ${showRates ? "lg:grid-cols-5" : "lg:grid-cols-4"} gap-3.5`}>
        <div className="rounded-xl border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Active GR Lots</p>
          <p className="text-2xl font-semibold tabular-nums mt-1">{stats.activeGrs}</p>
          <p className="text-xs text-subtle mt-1">
            {stats.totalGrs - stats.activeGrs} sold out · {stats.totalGrs} total
          </p>
        </div>

        <div className="rounded-xl border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Remaining Stock</p>
          <div className="mt-1 space-y-0.5">
            {Object.entries(stats.totals).length === 0 ? (
              <p className="text-2xl font-semibold tabular-nums">0</p>
            ) : (
              Object.entries(stats.totals).map(([unit, h]) => (
                <p key={unit} className="text-xl font-semibold tabular-nums leading-tight">
                  {formatHundredths(h)}{" "}
                  <span className="text-xs font-normal capitalize text-subtle">{unit}</span>
                </p>
              ))
            )}
          </div>
        </div>

        {showRates && (
          <div className="rounded-xl border bg-surface p-4">
            <p className="text-xs font-medium text-muted">Live Stock Value</p>
            <p className="text-2xl font-semibold tabular-nums mt-1 text-ok">
              {formatInr(stats.valuation.totalValue)}
            </p>
            <p className="text-xs text-subtle mt-1">
              {stats.valuation.pricedCount}/{stats.valuation.totalCount} active GRs priced
            </p>
          </div>
        )}

        <div className="rounded-xl border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Active Sales Logged</p>
          <p className="text-2xl font-semibold tabular-nums mt-1">{stats.distinctActiveSales}</p>
          <p className="text-xs text-subtle mt-1">{sales.length} total dispatch lines</p>
        </div>

        <Link
          href="/analytics"
          className="rounded-xl border bg-surface p-4 hover:bg-surface-hover transition-colors block"
        >
          <p className="text-xs font-medium text-muted">Aging Lots (60d+)</p>
          <p className="text-2xl font-semibold tabular-nums mt-1 text-warn">{stats.aging60}</p>
          <p className="text-xs text-subtle mt-1">View aging breakdown →</p>
        </Link>
      </div>

      {/* Module Grid */}
      <div>
        <h2 className="text-sm font-semibold text-muted uppercase tracking-wider mb-3">
          Modules
        </h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className="group rounded-xl border bg-surface p-5 hover:bg-surface-hover hover:border-line-strong transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: `${m.accent}1f`, color: m.accent }}
                >
                  {m.icon}
                </div>
                <span className="text-xs text-subtle group-hover:text-ink transition-colors">
                  Open →
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-ink">{m.title}</h3>
                <p className="text-xs text-muted mt-1 leading-relaxed">{m.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <section className="rounded-xl border bg-surface overflow-hidden">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Recent Activity</h2>
            <p className="text-xs text-muted">Latest logged inventory changes</p>
          </div>
          <Link href="/logs" className="text-xs font-medium text-accent hover:underline">
            View all logs →
          </Link>
        </div>

        {recentLogs.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-muted">
            Activity will appear here as parcels, sales, items, or parties are added or edited.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {recentLogs.map((log) => (
              <div key={log.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono text-[11px] rounded bg-soft px-1.5 py-0.5 text-muted mr-2">
                    {log.action}
                  </span>
                  <span className="text-ink">{log.summary}</span>
                </div>
                <span className="text-[11px] text-subtle tabular-nums shrink-0">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
