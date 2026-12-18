import { NextRequest, NextResponse } from "next/server";
import { buildDailySummary, sendTelegramMessage } from "@/lib/daily-summary";
import { dateKeyInOffset } from "@/lib/stock";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseDateAndTz(dateRaw: string | null | undefined, tzRaw: unknown) {
  const tzNum = Number(tzRaw ?? -330);
  const tzOffsetMinutes = Number.isFinite(tzNum) && Math.abs(tzNum) <= 840 ? Math.trunc(tzNum) : -330;
  const trimmed = (dateRaw ?? "").trim();
  const dateStr =
    trimmed && ISO_DATE.test(trimmed)
      ? trimmed
      : dateKeyInOffset(new Date().toISOString(), tzOffsetMinutes);
  return { dateStr, tzOffsetMinutes };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const { dateStr, tzOffsetMinutes } = parseDateAndTz(sp.get("date"), sp.get("tz"));
  const summary = await buildDailySummary(dateStr, tzOffsetMinutes);
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
  );
  return NextResponse.json({ ...summary, telegramConfigured });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { dateStr, tzOffsetMinutes } = parseDateAndTz(body.date, body.tz);
  const summary = await buildDailySummary(dateStr, tzOffsetMinutes);
  const sent = await sendTelegramMessage(summary.text);

  if (!sent.ok) {
    return NextResponse.json({ error: sent.error, summary }, { status: 400 });
  }

  return NextResponse.json({ success: true, date: dateStr, summary });
}
