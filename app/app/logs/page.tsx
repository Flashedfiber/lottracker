"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeLogRow } from "@/lib/changelog";
import { dateKeyInOffset } from "@/lib/stock";

const ACTION_BADGE: Record<string, { label: string; color: string }> = {
  PARCEL_CREATED: { label: "Inbound", color: "#0ea5e9" },
  PARCEL_UPDATED: { label: "Parcel Edit", color: "#8b5cf6" },
  PARCEL_SHORT_CLOSED: { label: "Short Close", color: "#f59e0b" },
  SALE_CREATED: { label: "Sale", color: "#10b981" },
  SALE_UPDATED: { label: "Sale Edit", color: "#6366f1" },
  SALE_VOIDED: { label: "Voided", color: "#f43f5e" },
  ITEM_ADDED: { label: "New Item", color: "#06b6d4" },
  PARTY_ADDED: { label: "New Party", color: "#ec4899" },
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

  return (
    <main className="max-w-4xl mx-auto p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Daily Change Log</h1>
          <p className="text-xs text-muted mt-0.5">
            Tracks every inbound parcel, sale, edit, void, short-close, item, and party added. Auto-exported to{" "}
            <code className="text-ink">backups/daily-logs/changes_YYYY-MM-DD.txt</code> every night at 12:00 AM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href={`/api/logs/export?date=${encodeURIComponent(date)}&tz=${tzOffset}`}
            className="border rounded-lg px-3 py-1.5 font-medium hover:bg-soft transition-colors"
          >
            Download .txt
          </a>
          <button
            type="button"
            onClick={handleSaveToBackup}
            disabled={savingBackup}
            className="bg-accent text-accent-ink rounded-lg px-3 py-1.5 font-medium disabled:opacity-50"
          >
            {savingBackup ? "Saving..." : "Save to Backup Folder"}
          </button>
        </div>
      </div>

      {banner && (
        <p className={`text-sm ${banner.type === "success" ? "text-ok" : "text-danger"}`}>
          {banner.text}
        </p>
      )}

      {/* Filter controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setMode("day");
                setDate(todayLocalDate());
                setActionFilter("ALL");
              }}
              className={`px-2.5 py-1 ${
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
              className={`px-2.5 py-1 ${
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
              className={`px-2.5 py-1 ${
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
            className="border rounded-lg px-2 py-1 bg-transparent"
          />
        </div>

        <button
          type="button"
          onClick={() => fetchLogs()}
          className="border rounded-lg px-2.5 py-1 hover:bg-soft"
        >
          Refresh
        </button>
      </div>

      {/* Action filter chips */}
      {actionCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActionFilter("ALL")}
            className={`rounded-lg border px-2.5 py-1 ${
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
                className={`rounded-lg border px-2.5 py-1 inline-flex items-center gap-1.5 ${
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

      {/* Timeline list */}
      {loading ? (
        <p className="text-sm text-muted py-10 text-center">Loading activity log...</p>
      ) : filteredLogs.length === 0 ? (
        <div className="border rounded-xl p-8 text-center text-sm text-muted">
          No changes recorded {mode === "day" ? `on ${date}` : "yet"}.
        </div>
      ) : (
        <div className="space-y-2">
          {filteredLogs.map((row) => {
            const meta = ACTION_BADGE[row.action] ?? { label: row.action, color: "#64748b" };
            const isOpen = expandedId === row.id;
            const dt = new Date(row.created_at);
            return (
              <div key={row.id} className="border rounded-xl p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded px-2 py-0.5 text-[11px] font-medium"
                      style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                    >
                      {meta.label}
                    </span>
                    {row.entity_ref && <span className="font-semibold">{row.entity_ref}</span>}
                    <span className="text-muted capitalize">({row.entity_type})</span>
                  </div>
                  <div className="flex items-center gap-3 text-muted">
                    <span className="tabular-nums">
                      {mode === "recent" ? dt.toLocaleString() : dt.toLocaleTimeString()}
                    </span>
                    {row.details && (
                      <button
                        type="button"
                        onClick={() => setExpandedId((cur) => (cur === row.id ? null : row.id))}
                        className="underline hover:text-ink"
                      >
                        {isOpen ? "Hide details" : "Details"}
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-ink">{row.summary}</p>
                {isOpen && row.details && (
                  <pre className="mt-2 p-2.5 rounded-lg bg-soft overflow-x-auto text-[11px] text-ink">
                    {JSON.stringify(row.details, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
