import { prisma } from "@/lib/prisma";
import { dateKeyInOffset, formatHundredths, toHundredths } from "@/lib/stock";
import type { ChangeLogRow } from "@/lib/changelog";
import { getBackupHealthReport } from "@/lib/backup-health";

export type DailySummaryData = {
  date: string;
  tzOffsetMinutes: number;
  inboundCount: number;
  inboundByUnit: Record<string, number>;
  outboundSaleCount: number;
  outboundLineCount: number;
  outboundByUnit: Record<string, number>;
  netByUnit: Record<string, number>;
  closingActiveGrs: number;
  closingByUnit: Record<string, number>;
  notableChanges: {
    action: string;
    entity_ref: string | null;
    summary: string;
    time: string;
  }[];
  totalLogCount: number;
  text: string;
};

function formatTime(isoDate: string, tzOffsetMinutes: number): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "--:--";
  const shifted = new Date(ts - tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(11, 16);
}

function formatUnitRecord(rec: Record<string, number>, signed = false): string {
  const entries = Object.entries(rec).filter(([, v]) => v !== 0);
  if (entries.length === 0) return "0";
  return entries
    .map(([unit, h]) => {
      const prefix = signed && h > 0 ? "+" : "";
      return `${prefix}${formatHundredths(h)} ${unit}`;
    })
    .join(" · ");
}

export async function buildDailySummary(
  dateStr: string,
  tzOffsetMinutes = -330 // Default IST (+05:30)
): Promise<DailySummaryData> {
  const startUtc = new Date(`${dateStr}T00:00:00.000Z`);
  startUtc.setUTCDate(startUtc.getUTCDate() - 1);
  const endUtc = new Date(`${dateStr}T23:59:59.999Z`);
  endUtc.setUTCDate(endUtc.getUTCDate() + 1);

  const [inboundRows, outboundRows, closingRows, logRows] = await Promise.all([
    prisma.$queryRaw<
      { gr_number: string; quantity_in: string; primary_unit: string | null; created_at: Date }[]
    >`
      SELECT gr_number, trim_scale(quantity_in)::text AS quantity_in, primary_unit, created_at
      FROM parcels
      WHERE created_at >= ${startUtc} AND created_at <= ${endUtc}
    `,
    prisma.$queryRaw<
      { sale_id: string; sale_code: string; quantity_sold: string; primary_unit: string | null; created_at: Date }[]
    >`
      SELECT s.id AS sale_id, s.sale_code,
             trim_scale(o.quantity_sold)::text AS quantity_sold,
             p.primary_unit, s.created_at
      FROM outbound_entries o
      JOIN sales s ON s.id = o.sale_id
      JOIN parcels p ON p.id = o.parcel_id
      WHERE s.voided_at IS NULL
        AND s.created_at >= ${startUtc} AND s.created_at <= ${endUtc}
    `,
    prisma.$queryRaw<
      { primary_unit: string | null; active_grs: string; remaining: string }[]
    >`
      SELECT primary_unit,
             count(*)::text AS active_grs,
             COALESCE(sum(quantity_in - quantity_sold), 0)::text AS remaining
      FROM parcels
      WHERE quantity_in - quantity_sold > 0
      GROUP BY primary_unit
      ORDER BY primary_unit
    `,
    prisma.$queryRaw<ChangeLogRow[]>`
      SELECT id, created_at, action, entity_type, entity_id, entity_ref, summary, details
      FROM change_logs
      WHERE created_at >= ${startUtc} AND created_at <= ${endUtc}
      ORDER BY created_at ASC
    `,
  ]);

  const dayInbound = inboundRows.filter(
    (r) => dateKeyInOffset(r.created_at.toISOString(), tzOffsetMinutes) === dateStr
  );
  const dayOutbound = outboundRows.filter(
    (r) => dateKeyInOffset(r.created_at.toISOString(), tzOffsetMinutes) === dateStr
  );
  const dayLogs = logRows.filter(
    (r) => dateKeyInOffset(r.created_at, tzOffsetMinutes) === dateStr
  );

  const inboundByUnit: Record<string, number> = {};
  for (const r of dayInbound) {
    const u = r.primary_unit || "units";
    inboundByUnit[u] = (inboundByUnit[u] || 0) + toHundredths(r.quantity_in);
  }

  const outboundByUnit: Record<string, number> = {};
  const distinctSales = new Set<string>();
  for (const r of dayOutbound) {
    distinctSales.add(r.sale_id);
    const u = r.primary_unit || "units";
    outboundByUnit[u] = (outboundByUnit[u] || 0) + toHundredths(r.quantity_sold);
  }

  const allUnits = Array.from(new Set([...Object.keys(inboundByUnit), ...Object.keys(outboundByUnit)]));
  const netByUnit: Record<string, number> = {};
  for (const u of allUnits) {
    netByUnit[u] = (inboundByUnit[u] || 0) - (outboundByUnit[u] || 0);
  }

  const closingByUnit: Record<string, number> = {};
  let closingActiveGrs = 0;
  for (const c of closingRows) {
    closingActiveGrs += Number(c.active_grs);
    const u = c.primary_unit || "units";
    closingByUnit[u] = toHundredths(c.remaining);
  }

  const notableActions = new Set([
    "SALE_VOIDED",
    "PARCEL_UPDATED",
    "SALE_UPDATED",
    "PARCEL_SHORT_CLOSED",
    "PARCEL_MARKED_UNPAID",
  ]);
  const notableChanges = dayLogs
    .filter((l) => notableActions.has(l.action))
    .map((l) => ({
      action: l.action,
      entity_ref: l.entity_ref,
      summary: l.summary,
      time: formatTime(l.created_at, tzOffsetMinutes),
    }));

  const lines: string[] = [
    `📦 Lot Tracker — End-of-Day Summary (${dateStr})`,
    "",
    `📥 Inbound: ${formatUnitRecord(inboundByUnit)} (${dayInbound.length} GR${dayInbound.length === 1 ? "" : "s"})`,
    `📤 Outbound: ${formatUnitRecord(outboundByUnit)} (${distinctSales.size} sale${distinctSales.size === 1 ? "" : "s"}, ${dayOutbound.length} line${dayOutbound.length === 1 ? "" : "s"})`,
    `📊 Net Change: ${formatUnitRecord(netByUnit, true)}`,
    `🏷️ Closing Stock: ${formatUnitRecord(closingByUnit)} (${closingActiveGrs} active GRs)`,
  ];

  if (notableChanges.length > 0) {
    lines.push("");
    lines.push(`⚠️ Edits / Voids / Closures (${notableChanges.length}):`);
    for (const c of notableChanges.slice(0, 12)) {
      lines.push(`• [${c.time}] ${c.summary}`);
    }
    if (notableChanges.length > 12) {
      lines.push(`…and ${notableChanges.length - 12} more in Daily Logs.`);
    }
  } else {
    lines.push("");
    lines.push(`✅ No voids or edits today (${dayLogs.length} total log entries).`);
  }

  // Append concise backup & DB integrity status.
  try {
    const health = await getBackupHealthReport();
    if (health.overall === "healthy") {
      lines.push(`🛡️ Backups & DB Integrity: All healthy`);
    } else {
      const icon = health.overall === "critical" ? "🚨" : "⚠️";
      const topIssues = health.issues
        .slice(0, 2)
        .map((i) => `${i.source}: ${i.message}`)
        .join(" | ");
      lines.push(`${icon} Backup Health: ${topIssues}`);
    }
  } catch {}

  return {
    date: dateStr,
    tzOffsetMinutes,
    inboundCount: dayInbound.length,
    inboundByUnit,
    outboundSaleCount: distinctSales.size,
    outboundLineCount: dayOutbound.length,
    outboundByUnit,
    netByUnit,
    closingActiveGrs,
    closingByUnit,
    notableChanges,
    totalLogCount: dayLogs.length,
    text: lines.join("\n"),
  };
}

export async function sendTelegramMessage(text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return {
      ok: false,
      error: "Telegram is not configured yet. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in app/.env.",
    };
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.description || `Telegram API returned HTTP ${res.status}.` };
  }

  return { ok: true };
}
