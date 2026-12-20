"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  FileText,
  LayoutDashboard,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  computeInventoryValuation,
  daysSince,
  formatHundredths,
  formatInr,
  sumByUnit,
} from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";
import { useBackupHealthQuery, useLogsQuery, useSalesQuery, useStockQuery } from "@/lib/queries";

const MODULES = [
  {
    href: "/dashboard",
    title: "Stock Dashboard",
    desc: "Live GR inventory grouped by item or supplier, sold-out archive, and filterable sales ledger.",
    accent: "#3b82f6",
    Icon: LayoutDashboard,
  },
  {
    href: "/analytics",
    title: "Inventory Analytics",
    desc: "Interactive Recharts donut & bar charts, inbound vs. outbound flow, aging, sell-through, and remnants.",
    accent: "#10b981",
    Icon: TrendingUp,
  },
  {
    href: "/inbound",
    title: "Log Inbound Parcel",
    desc: "Record incoming GR lots with preset items, supplier parties, duplicate warnings, and smart auto-fill.",
    accent: "#06b6d4",
    Icon: ArrowDownToLine,
  },
  {
    href: "/outbound",
    title: "Record Outbound Sale",
    desc: "Multi-line dispatch against active GRs with outbound buyer directory and oversell protection.",
    accent: "#f59e0b",
    Icon: ArrowUpFromLine,
  },
  {
    href: "/parties",
    title: "Parties Directory",
    desc: "Manage separate Inbound Suppliers and Outbound Buyers with case-insensitive deduplication.",
    accent: "#8b5cf6",
    Icon: Users,
  },
  {
    href: "/logs",
    title: "Daily Change Logs",
    desc: "Full audit trail with 8:00 PM Telegram EOD summary, .txt downloads, and 12:00 AM auto-backups.",
    accent: "#ec4899",
    Icon: FileText,
  },
];

export default function Home() {
  const stockQuery = useStockQuery();
  const salesQuery = useSalesQuery();
  const logsQuery = useLogsQuery("recent", "", 0);
  const healthQuery = useBackupHealthQuery();
  const stock = useMemo(() => stockQuery.data ?? [], [stockQuery.data]);
  const sales = useMemo(() => salesQuery.data ?? [], [salesQuery.data]);
  const recentLogs = useMemo(() => (logsQuery.data ?? []).slice(0, 5), [logsQuery.data]);
  const loadedAt = stockQuery.dataUpdatedAt || 0;
  const [showRates] = useShowRates();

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

      {/* Critical Backup / SSD / DB Integrity Alert Banner (only shown when action needed) */}
      {healthQuery.data && healthQuery.data.overall === "critical" && (
        <Link
          href="/logs"
          className="rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-xs text-danger flex flex-wrap items-center justify-between gap-2 hover:opacity-90 transition-opacity"
        >
          <span>
            <strong>System Health Alert:</strong>{" "}
            {healthQuery.data.issues
              .filter((i) => i.severity === "critical")
              .slice(0, 2)
              .map((i) => `${i.source} — ${i.message}`)
              .join(" · ")}
          </span>
          <span className="font-semibold underline shrink-0">Inspect in Daily Logs →</span>
        </Link>
      )}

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
          {MODULES.map(({ href, title, desc, accent, Icon }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border bg-surface p-5 hover:bg-surface-hover hover:border-line-strong transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: `${accent}1f`, color: accent }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-xs text-subtle group-hover:text-ink transition-colors">
                  Open →
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-sm text-ink">{title}</h3>
                <p className="text-xs text-muted mt-1 leading-relaxed">{desc}</p>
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
