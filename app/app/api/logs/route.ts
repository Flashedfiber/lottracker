import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ChangeLogRow } from "@/lib/changelog";
import { dateKeyInOffset } from "@/lib/stock";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const dateParam = (sp.get("date") ?? "").trim();
  const rawTz = Number(sp.get("tz") ?? "0");
  const tzOffsetMinutes = Number.isFinite(rawTz) && Math.abs(rawTz) <= 840 ? Math.trunc(rawTz) : 0;

  if (dateParam && !ISO_DATE.test(dateParam)) {
    return NextResponse.json({ error: "Invalid date format. Use YYYY-MM-DD." }, { status: 400 });
  }

  if (dateParam) {
    // Query with +/- 1 day padding around UTC date, then filter accurately using client tz offset.
    const startUtc = new Date(`${dateParam}T00:00:00.000Z`);
    startUtc.setUTCDate(startUtc.getUTCDate() - 1);
    const endUtc = new Date(`${dateParam}T23:59:59.999Z`);
    endUtc.setUTCDate(endUtc.getUTCDate() + 1);

    const rows = await prisma.$queryRaw<ChangeLogRow[]>`
      SELECT id, created_at, action, entity_type, entity_id, entity_ref, summary, details, actor_username, actor_name
      FROM change_logs
      WHERE created_at >= ${startUtc} AND created_at <= ${endUtc}
      ORDER BY created_at DESC
    `;

    const filtered = rows.filter(
      (r) => dateKeyInOffset(r.created_at, tzOffsetMinutes) === dateParam
    );
    return NextResponse.json(filtered);
  }

  const rows = await prisma.$queryRaw<ChangeLogRow[]>`
    SELECT id, created_at, action, entity_type, entity_id, entity_ref, summary, details, actor_username, actor_name
    FROM change_logs
    ORDER BY created_at DESC
    LIMIT 250
  `;
  return NextResponse.json(rows);
}
