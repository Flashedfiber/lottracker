import { execFile } from "node:child_process";
import { open, readdir, readFile, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { prisma } from "@/lib/prisma";

const execFileAsync = promisify(execFile);

export type HealthSeverity = "ok" | "warning" | "critical";

export type FileCheckStatus = {
  status: HealthSeverity;
  filename: string | null;
  sizeBytes: number;
  modifiedAt: string | null;
  ageHours: number | null;
  totalFiles: number;
  verified?: boolean;
  detail: string;
};

export type GdriveSyncStatus = {
  status: HealthSeverity;
  lastRunAt: string | null;
  ageHours: number | null;
  hasErrors: boolean;
  hasDeprecationNotice: boolean;
  lastLines: string[];
  detail: string;
};

export type ErrorLogStatus = {
  status: HealthSeverity;
  sizeBytes: number;
  modifiedAt: string | null;
  recentLines: string[];
  detail: string;
};

export type DbIntegrityStatus = {
  status: HealthSeverity;
  parcelCount: number;
  saleCount: number;
  mismatchCount: number;
  mismatchedGrs: string[];
  outOfBoundsCount: number;
  emptySalesCount: number;
  dbSizeBytes: number;
  detail: string;
};

export type SmartDiskStatus = {
  status: HealthSeverity;
  available: boolean;
  source: "snapshot" | "live" | "disk_only";
  device: string | null;
  model: string | null;
  protocol: string | null;
  passed: boolean | null;
  temperatureC: number | null;
  wearPercent: number | null;
  availableSparePercent: number | null;
  availableSpareThreshold: number | null;
  mediaErrors: number | null;
  criticalWarning: number | null;
  powerOnHours: number | null;
  unsafeShutdowns: number | null;
  dataWrittenTb: number | null;
  checkedAt: string | null;
  snapshotAgeHours: number | null;
  diskTotalBytes: number | null;
  diskFreeBytes: number | null;
  diskUsedPercent: number | null;
  detail: string;
};

export type BackupHealthReport = {
  overall: "healthy" | "warning" | "critical";
  checkedAt: string;
  backupsDir: string;
  smartDisk: SmartDiskStatus;
  dbDump: FileCheckStatus;
  appArchive: FileCheckStatus;
  dailyLog: FileCheckStatus;
  gdriveSync: GdriveSyncStatus;
  errorLog: ErrorLogStatus;
  integrity: DbIntegrityStatus;
  diskSummary: {
    totalBytes: number;
    sqlCount: number;
    archiveCount: number;
    dailyLogCount: number;
  };
  issues: { severity: "warning" | "critical"; source: string; message: string }[];
  telegramConfigured: boolean;
};

function resolveBackupDirs() {
  const backupsDir =
    process.env.LOTTRACKER_BACKUP_DIR?.trim() ||
    path.resolve(process.cwd(), "..", "backups");
  const dailyLogsDir =
    process.env.LOTTRACKER_DAILY_LOG_DIR?.trim() ||
    path.join(backupsDir, "daily-logs");
  return { backupsDir, dailyLogsDir };
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatAgeShort(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m ago`;
  if (hours < 48) return `${hours.toFixed(1)}h ago`;
  return `${(hours / 24).toFixed(1)}d ago`;
}

async function verifySqlDumpMarkers(filePath: string, sizeBytes: number): Promise<boolean> {
  if (sizeBytes < 200) return false;
  let handle;
  try {
    handle = await open(filePath, "r");
    const headLen = Math.min(512, sizeBytes);
    const headBuf = Buffer.alloc(headLen);
    await handle.read(headBuf, 0, headLen, 0);

    const tailLen = Math.min(512, sizeBytes);
    const tailBuf = Buffer.alloc(tailLen);
    await handle.read(tailBuf, 0, tailLen, Math.max(0, sizeBytes - tailLen));

    const headText = headBuf.toString("utf8");
    const tailText = tailBuf.toString("utf8");
    return (
      headText.includes("PostgreSQL database dump") &&
      tailText.includes("PostgreSQL database dump complete")
    );
  } catch {
    return false;
  } finally {
    await handle?.close();
  }
}

async function readTailLines(
  filePath: string,
  maxLines = 8
): Promise<{ lines: string[]; sizeBytes: number; mtimeMs: number } | null> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return null;
    const readLen = Math.min(32_768, info.size);
    let text = "";
    if (readLen > 0) {
      const handle = await open(filePath, "r");
      try {
        const buf = Buffer.alloc(readLen);
        await handle.read(buf, 0, readLen, Math.max(0, info.size - readLen));
        text = buf.toString("utf8");
      } finally {
        await handle.close();
      }
    }
    const allLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      lines: allLines.slice(-maxLines),
      sizeBytes: info.size,
      mtimeMs: info.mtimeMs,
    };
  } catch {
    return null;
  }
}

function classifyAge(ageHours: number): HealthSeverity {
  if (ageHours <= 28) return "ok";
  if (ageHours <= 52) return "warning";
  return "critical";
}

function parseRcloneTimestamp(line: string): Date | null {
  const m = line.match(/^(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

type RawSmartJson = {
  device?: { name?: string; protocol?: string };
  model_name?: string;
  smart_status?: { passed?: boolean };
  temperature?: { current?: number };
  power_on_time?: { hours?: number };
  nvme_smart_health_information_log?: {
    critical_warning?: number;
    temperature?: number;
    available_spare?: number;
    available_spare_threshold?: number;
    percentage_used?: number;
    data_units_written?: number;
    power_on_hours?: number;
    unsafe_shutdowns?: number;
    media_errors?: number;
    num_err_log_entries?: number;
  };
  ata_smart_attributes?: {
    table?: { id: number; name: string; value?: number; raw?: { value?: number } }[];
  };
  local_time?: { time_t?: number };
};

async function detectRootBlockDevice(): Promise<string | null> {
  if (process.env.SMART_DEVICE?.trim()) return process.env.SMART_DEVICE.trim();
  try {
    const { stdout } = await execFileAsync("findmnt", ["-no", "SOURCE", "/"], { timeout: 2500 });
    const src = stdout.trim();
    if (!src.startsWith("/dev/")) return null;
    try {
      const { stdout: pk } = await execFileAsync("lsblk", ["-no", "PKNAME", src], { timeout: 2500 });
      const parent = pk.trim().split(/\s+/)[0];
      if (parent) return `/dev/${parent}`;
    } catch {}
    // Fallback strip partition suffix
    return src.replace(/p?\d+$/, "");
  } catch {
    return null;
  }
}

async function readLiveSmartJson(): Promise<RawSmartJson | null> {
  const dev = await detectRootBlockDevice();
  if (!dev) return null;
  const tryCmd = async (bin: string, args: string[]) => {
    try {
      const { stdout } = await execFileAsync(bin, args, { timeout: 5000, maxBuffer: 512 * 1024 });
      return JSON.parse(stdout) as RawSmartJson;
    } catch (err: unknown) {
      // smartctl uses bitmask exit codes even when valid JSON is printed on stdout
      const execErr = err as { stdout?: string };
      if (execErr?.stdout && execErr.stdout.trim().startsWith("{")) {
        try {
          return JSON.parse(execErr.stdout) as RawSmartJson;
        } catch {}
      }
      return null;
    }
  };

  const viaSudo = await tryCmd("sudo", ["-n", "smartctl", "-j", "-a", dev]);
  if (viaSudo && (viaSudo.smart_status || viaSudo.nvme_smart_health_information_log || viaSudo.ata_smart_attributes)) {
    return viaSudo;
  }
  const direct = await tryCmd("smartctl", ["-j", "-a", dev]);
  if (direct && (direct.smart_status || direct.nvme_smart_health_information_log || direct.ata_smart_attributes)) {
    return direct;
  }
  return null;
}

async function checkSmartDisk(
  backupsDir: string,
  dailyLogsDir: string,
  nowMs: number,
  issues: BackupHealthReport["issues"]
): Promise<SmartDiskStatus> {
  let diskTotalBytes: number | null = null;
  let diskFreeBytes: number | null = null;
  let diskUsedPercent: number | null = null;

  try {
    const fsStats = await statfs(backupsDir).catch(() => statfs("/"));
    const total = Number(fsStats.blocks) * Number(fsStats.bsize);
    const avail = Number(fsStats.bavail) * Number(fsStats.bsize);
    if (total > 0) {
      diskTotalBytes = total;
      diskFreeBytes = avail;
      diskUsedPercent = Math.round(((total - avail) / total) * 1000) / 10;
    }
  } catch {}

  let smartJson: RawSmartJson | null = null;
  let source: SmartDiskStatus["source"] = "disk_only";
  let checkedAtMs: number | null = null;
  let snapshotAgeHours: number | null = null;

  const snapPath = path.join(dailyLogsDir, "smart_health.json");
  try {
    const snapStat = await stat(snapPath);
    const snapAge = Math.max(0, (nowMs - snapStat.mtimeMs) / 3_600_000);
    if (snapStat.size > 20 && snapAge <= 36) {
      const parsed = JSON.parse(await readFile(snapPath, "utf8")) as RawSmartJson;
      if (parsed && (parsed.smart_status || parsed.nvme_smart_health_information_log || parsed.ata_smart_attributes)) {
        smartJson = parsed;
        source = "snapshot";
        checkedAtMs = snapStat.mtimeMs;
        snapshotAgeHours = Math.round(snapAge * 10) / 10;
      }
    }
  } catch {}

  if (!smartJson || (snapshotAgeHours !== null && snapshotAgeHours > 6)) {
    const live = await readLiveSmartJson();
    if (live) {
      smartJson = live;
      source = "live";
      checkedAtMs = nowMs;
      snapshotAgeHours = 0;
    }
  }

  let status: HealthSeverity = "ok";
  if (diskUsedPercent !== null) {
    if (diskUsedPercent >= 92) {
      status = "critical";
      issues.push({
        severity: "critical",
        source: "SSD Disk Space",
        message: `Disk is ${diskUsedPercent}% full (${formatBytesShort(diskFreeBytes ?? 0)} free).`,
      });
    } else if (diskUsedPercent >= 85) {
      status = "warning";
      issues.push({
        severity: "warning",
        source: "SSD Disk Space",
        message: `Disk is ${diskUsedPercent}% full (${formatBytesShort(diskFreeBytes ?? 0)} free).`,
      });
    }
  }

  if (!smartJson) {
    const diskPart =
      diskUsedPercent !== null && diskFreeBytes !== null
        ? `${diskUsedPercent}% used (${formatBytesShort(diskFreeBytes)} free)`
        : "Disk metrics unavailable";
    return {
      status,
      available: false,
      source: "disk_only",
      device: null,
      model: null,
      protocol: null,
      passed: null,
      temperatureC: null,
      wearPercent: null,
      availableSparePercent: null,
      availableSpareThreshold: null,
      mediaErrors: null,
      criticalWarning: null,
      powerOnHours: null,
      unsafeShutdowns: null,
      dataWrittenTb: null,
      checkedAt: new Date(nowMs).toISOString(),
      snapshotAgeHours: null,
      diskTotalBytes,
      diskFreeBytes,
      diskUsedPercent,
      detail: `SMART telemetry pending (run check-backup-health.sh) · ${diskPart}`,
    };
  }

  const nvme = smartJson.nvme_smart_health_information_log;
  const ataTable = smartJson.ata_smart_attributes?.table ?? [];
  const ataRaw = (names: string[]): number | null => {
    const hit = ataTable.find((a) => names.includes(a.name));
    return hit && typeof hit.raw?.value === "number" ? hit.raw.value : null;
  };
  const ataVal = (names: string[]): number | null => {
    const hit = ataTable.find((a) => names.includes(a.name));
    return hit && typeof hit.value === "number" ? hit.value : null;
  };

  const passed = typeof smartJson.smart_status?.passed === "boolean" ? smartJson.smart_status.passed : null;
  const temperatureC = nvme?.temperature ?? smartJson.temperature?.current ?? null;
  const criticalWarning = nvme?.critical_warning ?? 0;

  let wearPercent: number | null = null;
  if (typeof nvme?.percentage_used === "number") {
    wearPercent = nvme.percentage_used;
  } else {
    const pctUsed = ataRaw(["Percent_Lifetime_Used", "Media_Wearout_Indicator"]);
    const pctRemain = ataVal(["Percent_Lifetime_Remain", "Wear_Leveling_Count"]);
    if (pctUsed !== null && pctUsed <= 100) wearPercent = pctUsed;
    else if (pctRemain !== null && pctRemain <= 100) wearPercent = 100 - pctRemain;
  }

  const availableSparePercent = typeof nvme?.available_spare === "number" ? nvme.available_spare : null;
  const availableSpareThreshold =
    typeof nvme?.available_spare_threshold === "number" ? nvme.available_spare_threshold : null;

  let mediaErrors: number | null = null;
  if (nvme) {
    mediaErrors = (nvme.media_errors ?? 0) + (nvme.num_err_log_entries ?? 0);
  } else if (ataTable.length > 0) {
    mediaErrors =
      (ataRaw(["Reallocated_Sector_Ct"]) ?? 0) +
      (ataRaw(["Current_Pending_Sector"]) ?? 0) +
      (ataRaw(["Offline_Uncorrectable"]) ?? 0);
  }

  const powerOnHours = nvme?.power_on_hours ?? smartJson.power_on_time?.hours ?? ataRaw(["Power_On_Hours"]);
  const unsafeShutdowns = nvme?.unsafe_shutdowns ?? null;
  const dataWrittenTb =
    typeof nvme?.data_units_written === "number"
      ? Math.round(((nvme.data_units_written * 512_000) / 1e12) * 100) / 100
      : null;

  const escalate = (sev: "warning" | "critical", message: string) => {
    if (sev === "critical") status = "critical";
    else if (status === "ok") status = "warning";
    issues.push({ severity: sev, source: "SSD SMART", message });
  };

  if (passed === false) {
    escalate("critical", "SSD SMART overall self-assessment FAILED! Replace drive immediately.");
  }
  if (criticalWarning && criticalWarning > 0) {
    escalate("critical", `NVMe critical_warning flag active (code ${criticalWarning}).`);
  }
  if (mediaErrors !== null && mediaErrors > 0) {
    escalate("critical", `SSD reported ${mediaErrors} media / bad-sector error(s)!`);
  }
  if (wearPercent !== null) {
    if (wearPercent >= 90) escalate("critical", `SSD wear is critically high (${wearPercent}% used).`);
    else if (wearPercent >= 80) escalate("warning", `SSD wear reaching high threshold (${wearPercent}% used).`);
  }
  if (availableSparePercent !== null && availableSpareThreshold !== null) {
    if (availableSparePercent <= availableSpareThreshold) {
      escalate("critical", `SSD available spare (${availableSparePercent}%) hit threshold (${availableSpareThreshold}%).`);
    } else if (availableSparePercent <= Math.max(20, availableSpareThreshold + 10)) {
      escalate("warning", `SSD available spare is low (${availableSparePercent}%).`);
    }
  }
  if (temperatureC !== null) {
    if (temperatureC >= 70) escalate("critical", `SSD temperature critically high (${temperatureC}°C).`);
    else if (temperatureC >= 60) escalate("warning", `SSD temperature elevated (${temperatureC}°C).`);
  }
  if (snapshotAgeHours !== null && snapshotAgeHours > 30) {
    escalate("warning", `SMART snapshot is ${formatAgeShort(snapshotAgeHours)} old.`);
  }

  const parts: string[] = [
    passed === true ? "PASSED" : passed === false ? "FAILED" : "SMART OK",
    ...(wearPercent !== null ? [`${wearPercent}% wear`] : []),
    ...(temperatureC !== null ? [`${temperatureC}°C`] : []),
    ...(mediaErrors !== null ? [`${mediaErrors} errors`] : []),
    ...(diskUsedPercent !== null && diskFreeBytes !== null
      ? [`${diskUsedPercent}% full (${formatBytesShort(diskFreeBytes)} free)`]
      : []),
  ];

  return {
    status,
    available: true,
    source,
    device: smartJson.device?.name ?? null,
    model: smartJson.model_name ?? null,
    protocol: smartJson.device?.protocol ?? null,
    passed,
    temperatureC,
    wearPercent,
    availableSparePercent,
    availableSpareThreshold,
    mediaErrors,
    criticalWarning,
    powerOnHours,
    unsafeShutdowns,
    dataWrittenTb,
    checkedAt: checkedAtMs ? new Date(checkedAtMs).toISOString() : new Date(nowMs).toISOString(),
    snapshotAgeHours,
    diskTotalBytes,
    diskFreeBytes,
    diskUsedPercent,
    detail: parts.join(" · "),
  };
}

async function checkDatabaseIntegrity(): Promise<DbIntegrityStatus> {
  const [countsRows, mismatchRows, boundsRows, emptySalesRows, dbSizeRows] = await Promise.all([
    prisma.$queryRaw<{ parcels: string; sales: string }[]>`
      SELECT
        (SELECT count(*)::text FROM parcels) AS parcels,
        (SELECT count(*)::text FROM sales) AS sales
    `,
    prisma.$queryRaw<{ gr_number: string }[]>`
      SELECT p.gr_number
      FROM parcels p
      LEFT JOIN (
        SELECT o.parcel_id, COALESCE(SUM(o.quantity_sold), 0) AS active_sold
        FROM outbound_entries o
        JOIN sales s ON s.id = o.sale_id
        WHERE s.voided_at IS NULL
        GROUP BY o.parcel_id
      ) agg ON agg.parcel_id = p.id
      WHERE p.quantity_sold <> COALESCE(agg.active_sold, 0)
      ORDER BY p.gr_number
      LIMIT 10
    `,
    prisma.$queryRaw<{ cnt: string }[]>`
      SELECT count(*)::text AS cnt
      FROM parcels
      WHERE quantity_sold < 0 OR quantity_sold > quantity_in
    `,
    prisma.$queryRaw<{ cnt: string }[]>`
      SELECT count(*)::text AS cnt
      FROM sales s
      WHERE s.voided_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM outbound_entries o WHERE o.sale_id = s.id)
    `,
    prisma.$queryRaw<{ bytes: string }[]>`
      SELECT pg_database_size(current_database())::text AS bytes
    `,
  ]);

  const parcelCount = Number(countsRows[0]?.parcels ?? 0);
  const saleCount = Number(countsRows[0]?.sales ?? 0);
  const mismatchedGrs = mismatchRows.map((r) => r.gr_number);
  const mismatchCount = mismatchedGrs.length;
  const outOfBoundsCount = Number(boundsRows[0]?.cnt ?? 0);
  const emptySalesCount = Number(emptySalesRows[0]?.cnt ?? 0);
  const dbSizeBytes = Number(dbSizeRows[0]?.bytes ?? 0);

  let status: HealthSeverity = "ok";
  let detail = `${parcelCount} parcels & ${saleCount} sales verified — 0 stock math mismatches.`;

  if (mismatchCount > 0 || outOfBoundsCount > 0) {
    status = "critical";
    detail = `${mismatchCount} parcel(s) have stock math drift${mismatchedGrs.length ? ` (${mismatchedGrs.join(", ")})` : ""}; ${outOfBoundsCount} out-of-bounds.`;
  } else if (emptySalesCount > 0) {
    status = "warning";
    detail = `${emptySalesCount} active sale header(s) have no outbound line items.`;
  }

  return {
    status,
    parcelCount,
    saleCount,
    mismatchCount,
    mismatchedGrs,
    outOfBoundsCount,
    emptySalesCount,
    dbSizeBytes,
    detail,
  };
}

export async function getBackupHealthReport(): Promise<BackupHealthReport> {
  const nowMs = Date.now();
  const { backupsDir, dailyLogsDir } = resolveBackupDirs();
  const issues: BackupHealthReport["issues"] = [];

  let totalBytes = 0;
  type FileEntry = { name: string; fullPath: string; size: number; mtimeMs: number };
  const sqlFiles: FileEntry[] = [];
  const scheduledDumps: FileEntry[] = [];
  const appArchives: FileEntry[] = [];
  const dailyLogFiles: FileEntry[] = [];

  try {
    const entries = await readdir(/*turbopackIgnore: true*/ backupsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(/*turbopackIgnore: true*/ backupsDir, entry.name);
      try {
        const st = await stat(/*turbopackIgnore: true*/ fullPath);
        totalBytes += st.size;
        const item: FileEntry = {
          name: entry.name,
          fullPath,
          size: st.size,
          mtimeMs: st.mtimeMs,
        };
        if (entry.name.endsWith(".sql")) {
          sqlFiles.push(item);
          if (/^dump_\d{4}-\d{2}-\d{2}\.sql$/.test(entry.name)) {
            scheduledDumps.push(item);
          }
        } else if (/^full_app_\d{4}-\d{2}-\d{2}.*\.tar\.gz$/.test(entry.name)) {
          appArchives.push(item);
        }
      } catch {}
    }
  } catch {}

  try {
    const logEntries = await readdir(/*turbopackIgnore: true*/ dailyLogsDir, { withFileTypes: true });
    for (const entry of logEntries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(/*turbopackIgnore: true*/ dailyLogsDir, entry.name);
      try {
        const st = await stat(/*turbopackIgnore: true*/ fullPath);
        totalBytes += st.size;
        if (/^changes_\d{4}-\d{2}-\d{2}\.txt$/.test(entry.name)) {
          dailyLogFiles.push({
            name: entry.name,
            fullPath,
            size: st.size,
            mtimeMs: st.mtimeMs,
          });
        }
      } catch {}
    }
  } catch {}

  // 1. SMART SSD & Disk Space Health
  const smartDisk = await checkSmartDisk(backupsDir, dailyLogsDir, nowMs, issues);

  // 2. Latest SQL Dump check
  const sortNewest = (arr: FileEntry[]) =>
    arr.slice().sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

  const latestDump = sortNewest(scheduledDumps)[0] ?? sortNewest(sqlFiles)[0] ?? null;
  let dbDump: FileCheckStatus;
  if (!latestDump) {
    dbDump = {
      status: "critical",
      filename: null,
      sizeBytes: 0,
      modifiedAt: null,
      ageHours: null,
      totalFiles: 0,
      verified: false,
      detail: "No PostgreSQL .sql dump found in backups/.",
    };
    issues.push({ severity: "critical", source: "DB Dump", message: dbDump.detail });
  } else {
    const ageHours = Math.max(0, (nowMs - latestDump.mtimeMs) / 3_600_000);
    const verified = await verifySqlDumpMarkers(latestDump.fullPath, latestDump.size);
    let status = classifyAge(ageHours);
    if (!verified || latestDump.size < 1024) status = "critical";

    const detail = !verified
      ? `${latestDump.name} (${formatBytesShort(latestDump.size)}) failed PostgreSQL dump integrity marker check.`
      : `${latestDump.name} · ${formatBytesShort(latestDump.size)} · ${formatAgeShort(ageHours)} (SQL verified)`;

    dbDump = {
      status,
      filename: latestDump.name,
      sizeBytes: latestDump.size,
      modifiedAt: new Date(latestDump.mtimeMs).toISOString(),
      ageHours: Math.round(ageHours * 10) / 10,
      totalFiles: sqlFiles.length,
      verified,
      detail,
    };

    if (status !== "ok") {
      issues.push({
        severity: status,
        source: "DB Dump",
        message: !verified
          ? `Latest DB dump ${latestDump.name} appears incomplete or corrupted.`
          : `Latest DB dump (${latestDump.name}) is stale (${formatAgeShort(ageHours)}).`,
      });
    }
  }

  // 3. Latest App Archive check
  const latestArchive = sortNewest(appArchives)[0] ?? null;
  let appArchive: FileCheckStatus;
  if (!latestArchive) {
    appArchive = {
      status: "warning",
      filename: null,
      sizeBytes: 0,
      modifiedAt: null,
      ageHours: null,
      totalFiles: 0,
      detail: "No scheduled full_app_*.tar.gz archive found.",
    };
    issues.push({ severity: "warning", source: "App Archive", message: appArchive.detail });
  } else {
    const ageHours = Math.max(0, (nowMs - latestArchive.mtimeMs) / 3_600_000);
    let status = classifyAge(ageHours);
    if (latestArchive.size < 1024) status = "critical";
    const detail = `${latestArchive.name} · ${formatBytesShort(latestArchive.size)} · ${formatAgeShort(ageHours)}`;
    appArchive = {
      status,
      filename: latestArchive.name,
      sizeBytes: latestArchive.size,
      modifiedAt: new Date(latestArchive.mtimeMs).toISOString(),
      ageHours: Math.round(ageHours * 10) / 10,
      totalFiles: appArchives.length,
      detail,
    };
    if (status !== "ok") {
      issues.push({
        severity: status,
        source: "App Archive",
        message: `Latest app archive (${latestArchive.name}) is ${formatAgeShort(ageHours)}.`,
      });
    }
  }

  // 4. Latest Midnight Daily Change Log (.txt)
  const latestDaily = sortNewest(dailyLogFiles)[0] ?? null;
  let dailyLog: FileCheckStatus;
  if (!latestDaily) {
    dailyLog = {
      status: "warning",
      filename: null,
      sizeBytes: 0,
      modifiedAt: null,
      ageHours: null,
      totalFiles: 0,
      detail: "No daily change log .txt files found in backups/daily-logs/.",
    };
    issues.push({ severity: "warning", source: "Daily Logs", message: dailyLog.detail });
  } else {
    const ageHours = Math.max(0, (nowMs - latestDaily.mtimeMs) / 3_600_000);
    const status = classifyAge(ageHours);
    dailyLog = {
      status,
      filename: latestDaily.name,
      sizeBytes: latestDaily.size,
      modifiedAt: new Date(latestDaily.mtimeMs).toISOString(),
      ageHours: Math.round(ageHours * 10) / 10,
      totalFiles: dailyLogFiles.length,
      detail: `${latestDaily.name} · ${formatBytesShort(latestDaily.size)} · ${formatAgeShort(ageHours)}`,
    };
    if (status !== "ok") {
      issues.push({
        severity: status,
        source: "Daily Logs",
        message: `Latest midnight .txt log (${latestDaily.name}) is ${formatAgeShort(ageHours)}.`,
      });
    }
  }

  // 5. Google Drive Sync log (`backups/gdrive_sync.log`)
  const gdriveTail = await readTailLines(path.join(backupsDir, "gdrive_sync.log"), 8);
  let gdriveSync: GdriveSyncStatus;
  if (!gdriveTail) {
    gdriveSync = {
      status: "warning",
      lastRunAt: null,
      ageHours: null,
      hasErrors: false,
      hasDeprecationNotice: false,
      lastLines: [],
      detail: "gdrive_sync.log not found (rclone Drive sync may not be configured on this host).",
    };
  } else {
    const lastLine = gdriveTail.lines[gdriveTail.lines.length - 1] ?? "";
    const parsedDt = parseRcloneTimestamp(lastLine);
    const effectiveMs = parsedDt ? Math.max(parsedDt.getTime(), gdriveTail.mtimeMs) : gdriveTail.mtimeMs;
    const ageHours = Math.max(0, (nowMs - effectiveMs) / 3_600_000);
    const hasErrors = gdriveTail.lines.some((l) => /\b(ERROR|CRITICAL|Failed|fatal)\b/i.test(l));
    const hasDeprecationNotice = gdriveTail.lines.some((l) =>
      /shared Google Drive client_id|retiring|retired/i.test(l)
    );

    let status: HealthSeverity = classifyAge(ageHours);
    if (hasErrors) status = "critical";
    else if (hasDeprecationNotice && status === "ok") status = "warning";

    const detail = hasErrors
      ? `Sync errors detected in gdrive_sync.log (${formatAgeShort(ageHours)}).`
      : hasDeprecationNotice
        ? `Last synced ${formatAgeShort(ageHours)} — rclone shared Google Drive client_id deprecation warning.`
        : `Last synced ${formatAgeShort(ageHours)} with no errors.`;

    gdriveSync = {
      status,
      lastRunAt: new Date(effectiveMs).toISOString(),
      ageHours: Math.round(ageHours * 10) / 10,
      hasErrors,
      hasDeprecationNotice,
      lastLines: gdriveTail.lines.slice(-4),
      detail,
    };

    if (hasErrors) {
      issues.push({
        severity: "critical",
        source: "Google Drive Sync",
        message: "Recent rclone sync errors detected in backups/gdrive_sync.log.",
      });
    } else if (ageHours > 28) {
      issues.push({
        severity: ageHours > 52 ? "critical" : "warning",
        source: "Google Drive Sync",
        message: `Google Drive sync has not logged activity for ${formatAgeShort(ageHours)}.`,
      });
    } else if (hasDeprecationNotice) {
      issues.push({
        severity: "warning",
        source: "Google Drive Sync",
        message: "rclone uses shared Google Drive client_id (retiring in 2026) — set your own OAuth client_id.",
      });
    }
  }

  // 6. Backup Errors Log (`backups/backup_errors.log`)
  const errLogPath = path.join(backupsDir, "backup_errors.log");
  let errorLog: ErrorLogStatus;
  try {
    const st = await stat(errLogPath);
    if (st.size === 0) {
      errorLog = {
        status: "ok",
        sizeBytes: 0,
        modifiedAt: new Date(st.mtimeMs).toISOString(),
        recentLines: [],
        detail: "No errors recorded in backup_errors.log.",
      };
    } else {
      const text = await readFile(errLogPath, "utf8");
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !/^(Exported |Sent Telegram |Health check completed)/.test(l));
      if (lines.length === 0) {
        errorLog = {
          status: "ok",
          sizeBytes: 0,
          modifiedAt: new Date(st.mtimeMs).toISOString(),
          recentLines: [],
          detail: "No errors recorded in backup_errors.log.",
        };
      } else {
        const recentLines = lines.slice(-6);
        const errAgeHours = Math.max(0, (nowMs - st.mtimeMs) / 3_600_000);
        const status: HealthSeverity = errAgeHours <= 48 ? "critical" : "warning";
        errorLog = {
          status,
          sizeBytes: st.size,
          modifiedAt: new Date(st.mtimeMs).toISOString(),
          recentLines,
          detail: `${lines.length} error line(s) logged (last error ${formatAgeShort(errAgeHours)}).`,
        };
        issues.push({
          severity: status,
          source: "Backup Errors",
          message: `backup_errors.log is non-empty (${lines.length} line(s), updated ${formatAgeShort(errAgeHours)}).`,
        });
      }
    }
  } catch {
    errorLog = {
      status: "ok",
      sizeBytes: 0,
      modifiedAt: null,
      recentLines: [],
      detail: "No backup_errors.log file present (no errors).",
    };
  }

  // 7. Live PostgreSQL Integrity Self-Check
  const integrity = await checkDatabaseIntegrity();
  if (integrity.status !== "ok") {
    issues.push({
      severity: integrity.status,
      source: "DB Integrity",
      message: integrity.detail,
    });
  }

  const hasCritical = issues.some((i) => i.severity === "critical");
  const hasWarning = issues.some((i) => i.severity === "warning");
  const overall: BackupHealthReport["overall"] = hasCritical
    ? "critical"
    : hasWarning
      ? "warning"
      : "healthy";

  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
  );

  return {
    overall,
    checkedAt: new Date(nowMs).toISOString(),
    backupsDir,
    smartDisk,
    dbDump,
    appArchive,
    dailyLog,
    gdriveSync,
    errorLog,
    integrity,
    diskSummary: {
      totalBytes,
      sqlCount: sqlFiles.length,
      archiveCount: appArchives.length,
      dailyLogCount: dailyLogFiles.length,
    },
    issues,
    telegramConfigured,
  };
}

export function formatBackupHealthTelegramText(report: BackupHealthReport): string {
  const icon =
    report.overall === "healthy" ? "✅" : report.overall === "warning" ? "⚠️" : "🚨";
  const badge =
    report.overall === "healthy"
      ? "ALL HEALTHY"
      : report.overall === "warning"
        ? "WARNINGS"
        : "ACTION NEEDED";

  const lines: string[] = [
    `${icon} Lot Tracker — Backup & SSD Health (${badge})`,
    "",
    `💿 SSD SMART${report.smartDisk.model ? ` (${report.smartDisk.model})` : ""}: ${report.smartDisk.detail}`,
    `🗄️ DB Dump: ${report.dbDump.detail}`,
    `📦 App Archive: ${report.appArchive.detail}`,
    `📝 Daily .txt Log: ${report.dailyLog.detail}`,
    `☁️ Google Drive: ${report.gdriveSync.detail}`,
    `🔍 DB Integrity: ${report.integrity.detail}`,
    `💾 Backups Folder: ${formatBytesShort(report.diskSummary.totalBytes)} (${report.diskSummary.sqlCount} SQL, ${report.diskSummary.archiveCount} tar.gz, ${report.diskSummary.dailyLogCount} logs)`,
  ];

  if (report.issues.length > 0) {
    lines.push("");
    lines.push(`Issues (${report.issues.length}):`);
    for (const iss of report.issues) {
      lines.push(`${iss.severity === "critical" ? "🔴" : "🟡"} [${iss.source}] ${iss.message}`);
    }
  }

  return lines.join("\n");
}
