import { NextRequest, NextResponse } from "next/server";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { ChangeLogRow, formatDailyLogText } from "@/lib/changelog";
import { dateKeyInOffset } from "@/lib/stock";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function getLogsForDate(dateStr: string, tzOffsetMinutes: number): Promise<ChangeLogRow[]> {
  const startUtc = new Date(`${dateStr}T00:00:00.000Z`);
  startUtc.setUTCDate(startUtc.getUTCDate() - 1);
  const endUtc = new Date(`${dateStr}T23:59:59.999Z`);
  endUtc.setUTCDate(endUtc.getUTCDate() + 1);

  const rows = await prisma.$queryRaw<ChangeLogRow[]>`
    SELECT id, created_at, action, entity_type, entity_id, entity_ref, summary, details, actor_username, actor_name
    FROM change_logs
    WHERE created_at >= ${startUtc} AND created_at <= ${endUtc}
    ORDER BY created_at ASC
  `;

  return rows.filter((r) => dateKeyInOffset(r.created_at, tzOffsetMinutes) === dateStr);
}

function parseDateAndTz(dateRaw: string | null | undefined, tzRaw: unknown) {
  const tzNum = Number(tzRaw ?? 0);
  const tzOffsetMinutes = Number.isFinite(tzNum) && Math.abs(tzNum) <= 840 ? Math.trunc(tzNum) : 0;
  const trimmed = (dateRaw ?? "").trim();
  const dateStr = trimmed && ISO_DATE.test(trimmed)
    ? trimmed
    : dateKeyInOffset(new Date().toISOString(), tzOffsetMinutes);
  return { dateStr, tzOffsetMinutes };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const { dateStr, tzOffsetMinutes } = parseDateAndTz(sp.get("date"), sp.get("tz"));
  const rows = await getLogsForDate(dateStr, tzOffsetMinutes);
  const text = formatDailyLogText(dateStr, rows, tzOffsetMinutes);
  const filename = `changes_${dateStr}.txt`;

  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { dateStr, tzOffsetMinutes } = parseDateAndTz(body.date, body.tz);
  const rows = await getLogsForDate(dateStr, tzOffsetMinutes);
  const text = formatDailyLogText(dateStr, rows, tzOffsetMinutes);

  const backupDir =
    process.env.LOTTRACKER_DAILY_LOG_DIR ||
    path.resolve(process.cwd(), "..", "backups", "daily-logs");

  const filename = `changes_${dateStr}.txt`;
  const targetPath = path.join(backupDir, filename);
  const tmpPath = `${targetPath}.tmp-${Date.now()}`;

  await mkdir(backupDir, { recursive: true });
  await writeFile(tmpPath, text, "utf8");
  await rename(tmpPath, targetPath);

  return NextResponse.json({
    success: true,
    date: dateStr,
    count: rows.length,
    filename,
    path: targetPath,
  });
}
