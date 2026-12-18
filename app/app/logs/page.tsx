"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeLogRow } from "@/lib/changelog";
import { dateKeyInOffset } from "@/lib/stock";

const ACTION_BADGE: Record<string, { label: string; color: string }> = {
  PARCEL_CREATED: { label: "Inbound", color: "#0ea5e9" },
  PARCEL_UPDATED: { label: "Parcel Edit", color: "#8b5cf6" },
  PARCEL_SHORT_CLOSED: { label: "Short Close", color: "#f59e0b" },
  PARCEL_MARKED_PAID: { label: "Bill Paid", color: "#10b981" },
  PARCEL_MARKED_UNPAID: { label: "Bill Unpaid", color: "#f59e0b" },
  SALE_CREATED: { label: "Sale", color: "#10b981" },
  SALE_UPDATED: { label: "Sale Edit", color: "#6366f1" },
  SALE_VOIDED: { label: "Voided", color: "#f43f5e" },
  ITEM_ADDED: { label: "New Item", color: "#06b6d4" },
  PARTY_ADDED: { label: "New Party", color: "#ec4899" },
};

type SummaryPreview = {
  date: string;
  text: string;
  telegramConfigured: boolean;
};

function todayLocalDate(): string {
  const now = new Date();
  return dateKeyInOffset(now.toISOString(), now.getTimezoneOffset());
}

function offsetLocalDate(daysDelta: number): string {
  const d = new Date(Date.now() + daysDelta * 86_400_000);
  return dateKeyInOffset(d.toISOString(), d.getTimezoneOffset());
}

export default function LogsPage() {
  const [mode, setMode] = useState<"day" | "recent">("day");
  const [date, setDate] = useState<string>(() => todayLocalDate());
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [logs, setLogs] = useState<ChangeLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingBackup, setSavingBackup] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [summaryPreview, setSummaryPreview] = useState<SummaryPreview | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const tzOffset = useMemo(() => new Date().getTimezoneOffset(), []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    const url =
      mode === "day"
        ? `/api/logs?date=${encodeURIComponent(date)}&tz=${tzOffset}`
        : `/api/logs`;
    const res = await fetch(url);
    if (res.ok) {
      setLogs(await res.json());
    }
    setLoading(false);
  }, [mode, date, tzOffset]);

  useEffect(() => {
    let active = true;
    const url =
      mode === "day"
        ? `/api/logs?date=${encodeURIComponent(date)}&tz=${tzOffset}`
        : `/api/logs`;
    fetch(url)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: ChangeLogRow[]) => {
        if (active) {
          setLogs(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, date, tzOffset]);

  // Load EOD summary preview for the selected date.
  useEffect(() => {
    let active = true;
    fetch(`/api/summary/daily?date=${encodeURIComponent(date)}&tz=${tzOffset}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: SummaryPreview | null) => {
        if (active && json) setSummaryPreview(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [date, tzOffset]);

  const actionCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of logs) {
      map.set(l.action, (map.get(l.action) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [logs]);

  const filteredLogs = useMemo(
    () => (actionFilter === "ALL" ? logs : logs.filter((l) => l.action === actionFilter)),
    [logs, actionFilter]
  );

  async function handleSaveToBackup() {
    setSavingBackup(true);
    setBanner(null);
    const res = await fetch("/api/logs/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, tz: tzOffset }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBanner({
        type: "success",
        text: `Saved ${data.filename} (${data.count} change${data.count === 1 ? "" : "s"}) to backups/daily-logs/.`,
      });
    } else {
      setBanner({ type: "error", text: data.error || "Failed to save backup file." });
    }
    setSavingBackup(false);
  }

  async function handleSendTelegram() {
    setSendingTelegram(true);
    setBanner(null);
    const res = await fetch("/api/summary/daily", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, tz: tzOffset }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBanner({
        type: "success",
        text: `End-of-Day summary for ${date} sent to Telegram!`,
      });
    } else {
      setBanner({
        type: "error",
        text: data.error || "Failed to send Telegram summary.",
      });
    }
    setSendingTelegram(false);
  }

  async function handleCopySummary() {
    if (!summaryPreview) return;
    try {
      await navigator.clipboard.writeText(summaryPreview.text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {}
  }

  return (
    <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Change Log &amp; EOD Summary</h1>
          <p className="text-xs text-muted mt-0.5">
            Full audit trail auto-exported to{" "}
            <code className="font-mono text-ink bg-soft px-1.5 py-0.5 rounded">
              backups/daily-logs/changes_YYYY-MM-DD.txt
            </code>{" "}
            at 12:00 AM, plus automated 8:00 PM Telegram summary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href={`/api/logs/export?date=${encodeURIComponent(date)}&tz=${tzOffset}`}
            className="rounded-lg border bg-surface px-3 py-2 font-medium hover:bg-soft transition-colors"
          >
            Download .txt
          </a>
          <button
            type="button"
            onClick={handleSaveToBackup}
            disabled={savingBackup}
            className="rounded-lg bg-accent text-accent-ink px-3.5 py-2 font-medium hover:opacity-90 disabled:opacity-50"
          >
            {savingBackup ? "Saving..." : "Save to Backup Folder"}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
            banner.type === "success"
              ? "bg-ok-soft border-ok/30 text-ok"
              : "bg-danger-soft border-danger/30 text-danger"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      {/* End-of-Day Telegram Summary Card */}
      <section className="rounded-xl border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">End-of-Day Summary ({date})</h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  summaryPreview?.telegramConfigured
                    ? "bg-ok-soft text-ok"
                    : "bg-warn-soft text-warn"
                }`}
              >
                {summaryPreview?.telegramConfigured
                  ? "Telegram Connected · 8:00 PM IST"
                  : "Set TELEGRAM_BOT_TOKEN & CHAT_ID in .env"}
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Totals received, dispatched, net stock change, closing inventory, and any edits/voids.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleCopySummary}
              disabled={!summaryPreview}
              className="rounded-lg border px-3 py-1.5 font-medium hover:bg-soft disabled:opacity-50"
            >
              {copiedSummary ? "Copied!" : "Copy Text"}
            </button>
            <button
              type="button"
              onClick={handleSendTelegram}
              disabled={sendingTelegram}
              className="rounded-lg bg-accent text-accent-ink px-3.5 py-1.5 font-medium hover:opacity-90 disabled:opacity-50"
            >
              {sendingTelegram ? "Sending..." : "Send to Telegram Now"}
            </button>
          </div>
        </div>

        {summaryPreview && (
          <pre className="rounded-lg border bg-input p-3 text-xs font-mono whitespace-pre-wrap text-ink leading-relaxed">
            {summaryPreview.text}
          </pre>
        )}
      </section>

      {/* Filter toolbar */}
      <div className="rounded-xl border bg-surface p-3 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border overflow-hidden bg-input">
              <button
                type="button"
                onClick={() => {
                  setMode("day");
                  setDate(todayLocalDate());
                  setActionFilter("ALL");
                }}
                className={`px-3 py-1.5 ${
                  mode === "day" && date === todayLocalDate()
                    ? "bg-pill text-pill-ink font-medium"
                    : "text-muted hover:bg-soft"
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("day");
                  setDate(offsetLocalDate(-1));
                  setActionFilter("ALL");
                }}
                className={`px-3 py-1.5 ${
                  mode === "day" && date === offsetLocalDate(-1)
                    ? "bg-pill text-pill-ink font-medium"
                    : "text-muted hover:bg-soft"
                }`}
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("recent");
                  setActionFilter("ALL");
                }}
                className={`px-3 py-1.5 ${
                  mode === "recent" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
                }`}
              >
                All Recent
              </button>
            </div>

            <input
              type="date"
              aria-label="Log date"
              value={date}
              onChange={(e) => {
                setMode("day");
                setDate(e.target.value);
                setActionFilter("ALL");
              }}
              className="border rounded-lg px-2.5 py-1.5"
            />
          </div>

          <button
            type="button"
            onClick={() => fetchLogs()}
            className="rounded-lg border px-3 py-1.5 font-medium hover:bg-soft"
          >
            Refresh
          </button>
        </div>

        {actionCounts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => setActionFilter("ALL")}
              className={`rounded-full border px-2.5 py-1 ${
                actionFilter === "ALL" ? "bg-pill text-pill-ink font-medium" : "text-muted hover:bg-soft"
              }`}
            >
              All ({logs.length})
            </button>
            {actionCounts.map(([action, count]) => {
              const meta = ACTION_BADGE[action] ?? { label: action, color: "#64748b" };
              return (
                <button
                  key={action}
                  type="button"
                  onClick={() => setActionFilter((cur) => (cur === action ? "ALL" : action))}
                  className={`rounded-full border px-2.5 py-1 inline-flex items-center gap-1.5 ${
                    actionFilter === action
                      ? "bg-pill text-pill-ink font-medium"
                      : "text-muted hover:bg-soft"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
                  {meta.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Activity Feed */}
      <section className="rounded-xl border bg-surface overflow-hidden">
        {loading ? (
          <p className="text-sm text-muted py-12 text-center">Loading activity log...</p>
        ) : filteredLogs.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">
            No changes recorded {mode === "day" ? `on ${date}` : "yet"}.
          </p>
        ) : (
          <div className="divide-y divide-line">
            {filteredLogs.map((row) => {
              const meta = ACTION_BADGE[row.action] ?? { label: row.action, color: "#64748b" };
              const isOpen = expandedId === row.id;
              const dt = new Date(row.created_at);
              return (
                <div key={row.id} className="px-4 py-3.5 hover:bg-surface-hover transition-colors text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                      >
                        {meta.label}
                      </span>
                      {row.entity_ref && (
                        <span className="font-mono font-semibold text-ink">{row.entity_ref}</span>
                      )}
                      <span className="text-subtle capitalize">· {row.entity_type}</span>
                    </div>
                    <div className="flex items-center gap-3 text-subtle">
                      <span className="tabular-nums">
                        {mode === "recent" ? dt.toLocaleString() : dt.toLocaleTimeString()}
                      </span>
                      {row.details && (
                        <button
                          type="button"
                          onClick={() => setExpandedId((cur) => (cur === row.id ? null : row.id))}
                          className="text-accent hover:underline font-medium"
                        >
                          {isOpen ? "Hide details" : "Details"}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm text-ink">{row.summary}</p>
                  {isOpen && row.details && (
                    <pre className="mt-2.5 p-3 rounded-lg bg-input border overflow-x-auto text-[11px] font-mono text-muted">
                      {JSON.stringify(row.details, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
