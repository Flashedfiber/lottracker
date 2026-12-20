"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useBackupHealthQuery } from "@/lib/queries";
import type { HealthSeverity } from "@/lib/backup-health";
import { Skeleton } from "./Skeleton";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function severityClasses(sev: HealthSeverity): { pill: string; icon: string; label: string } {
  if (sev === "ok") {
    return { pill: "bg-ok-soft text-ok", icon: "text-ok", label: "Healthy" };
  }
  if (sev === "warning") {
    return { pill: "bg-warn-soft text-warn", icon: "text-warn", label: "Warning" };
  }
  return { pill: "bg-danger-soft text-danger", icon: "text-danger", label: "Action Needed" };
}

export default function BackupHealthCard() {
  const { data: report, isLoading, isFetching, refetch } = useBackupHealthQuery();
  const [sending, setSending] = useState(false);
  const [showRawLogs, setShowRawLogs] = useState(false);

  async function handleSendHealth() {
    setSending(true);
    try {
      const res = await fetch("/api/health/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "always" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success("Backup & SSD Health report sent to Telegram!");
      } else {
        toast.error(json.error || "Failed to send health report.");
      }
    } catch {
      toast.error("Could not reach server.");
    } finally {
      setSending(false);
    }
  }

  if (isLoading || !report) {
    return (
      <section className="rounded-xl border bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-7 w-36" />
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </section>
    );
  }

  const overallBadge =
    report.overall === "healthy"
      ? { cls: "bg-ok-soft text-ok", label: "All Systems Healthy", Icon: ShieldCheck }
      : report.overall === "warning"
        ? { cls: "bg-warn-soft text-warn", label: `${report.issues.length} Warning${report.issues.length === 1 ? "" : "s"}`, Icon: AlertTriangle }
        : { cls: "bg-danger-soft text-danger", label: "Action Needed", Icon: ShieldAlert };

  const OverallIcon = overallBadge.Icon;
  const smartStyle = severityClasses(report.smartDisk.status);
  const dumpStyle = severityClasses(report.dbDump.status);
  const archiveStyle = severityClasses(report.appArchive.status);
  const dailyStyle = severityClasses(report.dailyLog.status);
  const gdriveStyle = severityClasses(report.gdriveSync.status);
  const integrityStyle = severityClasses(report.integrity.status);

  const hasRawLogData =
    report.errorLog.recentLines.length > 0 || report.gdriveSync.lastLines.length > 0;

  return (
    <section className="rounded-xl border bg-surface p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">Backup, SSD SMART &amp; DB Health Monitor</h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${overallBadge.cls}`}
            >
              <OverallIcon className="w-3.5 h-3.5" />
              {overallBadge.label}
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">
            Live SQL dump integrity, NVMe/SATA SMART disk telemetry, Google Drive sync, and stock math verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium hover:bg-soft disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Re-check
          </button>
          <button
            type="button"
            onClick={handleSendHealth}
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent text-accent-ink px-3 py-1.5 font-medium hover:opacity-90 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? "Sending..." : "Send Health to Telegram"}
          </button>
        </div>
      </div>

      {/* 6 Health Tiles */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {/* 1. SSD SMART */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <HardDrive className={`w-4 h-4 ${smartStyle.icon}`} />
              SSD / Disk SMART
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${smartStyle.pill}`}>
              {report.smartDisk.available
                ? report.smartDisk.passed === false
                  ? "FAILED"
                  : smartStyle.label
                : "Disk Only"}
            </span>
          </div>
          <p className="text-[11px] font-medium text-ink truncate" title={report.smartDisk.model || undefined}>
            {report.smartDisk.model || report.smartDisk.device || "Host storage"}
          </p>
          <p className="text-[11px] text-muted leading-relaxed">{report.smartDisk.detail}</p>
          {report.smartDisk.available && (
            <p className="text-[10px] text-subtle tabular-nums">
              {report.smartDisk.availableSparePercent !== null && (
                <span>Spare {report.smartDisk.availableSparePercent}% · </span>
              )}
              {report.smartDisk.powerOnHours !== null && (
                <span>{report.smartDisk.powerOnHours.toLocaleString()}h on</span>
              )}
              {report.smartDisk.dataWrittenTb !== null && (
                <span> · {report.smartDisk.dataWrittenTb} TBW</span>
              )}
              {report.smartDisk.unsafeShutdowns !== null && (
                <span> · {report.smartDisk.unsafeShutdowns} unsafe poweroffs</span>
              )}
            </p>
          )}
        </div>

        {/* 2. PostgreSQL DB Dump */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Database className={`w-4 h-4 ${dumpStyle.icon}`} />
              PostgreSQL Dump
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${dumpStyle.pill}`}>
              {report.dbDump.verified ? "Verified" : dumpStyle.label}
            </span>
          </div>
          <p className="text-[11px] font-mono text-ink truncate">
            {report.dbDump.filename || "None found"}
          </p>
          <p className="text-[11px] text-muted leading-relaxed">{report.dbDump.detail}</p>
          <p className="text-[10px] text-subtle">{report.dbDump.totalFiles} SQL files in backups/</p>
        </div>

        {/* 3. App Code Archive */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Archive className={`w-4 h-4 ${archiveStyle.icon}`} />
              App Archive
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${archiveStyle.pill}`}>
              {archiveStyle.label}
            </span>
          </div>
          <p className="text-[11px] font-mono text-ink truncate">
            {report.appArchive.filename || "None found"}
          </p>
          <p className="text-[11px] text-muted leading-relaxed">{report.appArchive.detail}</p>
          <p className="text-[10px] text-subtle">{report.appArchive.totalFiles} .tar.gz archives</p>
        </div>

        {/* 4. Daily .txt Logs */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <FileText className={`w-4 h-4 ${dailyStyle.icon}`} />
              Midnight .txt Logs
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${dailyStyle.pill}`}>
              {dailyStyle.label}
            </span>
          </div>
          <p className="text-[11px] font-mono text-ink truncate">
            {report.dailyLog.filename || "None found"}
          </p>
          <p className="text-[11px] text-muted leading-relaxed">{report.dailyLog.detail}</p>
          <p className="text-[10px] text-subtle">{report.dailyLog.totalFiles} daily text files</p>
        </div>

        {/* 5. Google Drive Sync */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Cloud className={`w-4 h-4 ${gdriveStyle.icon}`} />
              Google Drive Sync
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${gdriveStyle.pill}`}>
              {gdriveStyle.label}
            </span>
          </div>
          <p className="text-[11px] text-muted leading-relaxed">{report.gdriveSync.detail}</p>
          {report.gdriveSync.hasDeprecationNotice && (
            <p className="text-[10px] text-warn font-medium">
              Tip: create your own OAuth client_id in rclone before shared ID retires.
            </p>
          )}
        </div>

        {/* 6. Live DB Integrity */}
        <div className="rounded-xl border bg-input/60 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <CheckCircle2 className={`w-4 h-4 ${integrityStyle.icon}`} />
              DB Math Integrity
            </span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${integrityStyle.pill}`}>
              {report.integrity.mismatchCount === 0 ? "0 Drift" : `${report.integrity.mismatchCount} Drift`}
            </span>
          </div>
          <p className="text-[11px] text-muted leading-relaxed">{report.integrity.detail}</p>
          <p className="text-[10px] text-subtle tabular-nums">
            Live DB size: {formatBytes(report.integrity.dbSizeBytes)}
          </p>
        </div>
      </div>

      {/* Issues list */}
      {report.issues.length > 0 && (
        <div className="rounded-lg border border-line bg-soft/40 p-3 space-y-1.5 text-xs">
          <p className="font-semibold text-ink">
            Active Alerts ({report.issues.length})
          </p>
          <ul className="space-y-1">
            {report.issues.map((iss, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-1.5 py-0.25 text-[10px] font-semibold uppercase ${
                    iss.severity === "critical"
                      ? "bg-danger-soft text-danger"
                      : "bg-warn-soft text-warn"
                  }`}
                >
                  {iss.source}
                </span>
                <span className="text-muted">{iss.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Footer + expandable raw logs */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line text-[11px] text-subtle">
        <span className="tabular-nums">
          Backups folder: <strong className="text-ink">{formatBytes(report.diskSummary.totalBytes)}</strong> ·{" "}
          {report.diskSummary.sqlCount} SQL · {report.diskSummary.archiveCount} tar.gz ·{" "}
          {report.diskSummary.dailyLogCount} daily logs · Checked{" "}
          {new Date(report.checkedAt).toLocaleTimeString()}
        </span>
        {hasRawLogData && (
          <button
            type="button"
            onClick={() => setShowRawLogs((v) => !v)}
            className="text-accent hover:underline font-medium"
          >
            {showRawLogs ? "Hide sync/error logs" : "View sync/error logs"}
          </button>
        )}
      </div>

      {showRawLogs && hasRawLogData && (
        <div className="space-y-2 text-[11px]">
          {report.errorLog.recentLines.length > 0 && (
            <div>
              <p className="font-semibold text-danger mb-1">backups/backup_errors.log (latest)</p>
              <pre className="rounded-lg border bg-input p-2.5 font-mono overflow-x-auto text-muted">
                {report.errorLog.recentLines.join("\n")}
              </pre>
            </div>
          )}
          {report.gdriveSync.lastLines.length > 0 && (
            <div>
              <p className="font-semibold text-muted mb-1">backups/gdrive_sync.log (latest)</p>
              <pre className="rounded-lg border bg-input p-2.5 font-mono overflow-x-auto text-muted">
                {report.gdriveSync.lastLines.join("\n")}
              </pre>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
