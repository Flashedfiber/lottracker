import { NextRequest, NextResponse } from "next/server";
import {
  formatBackupHealthTelegramText,
  getBackupHealthReport,
} from "@/lib/backup-health";
import { sendTelegramMessage } from "@/lib/daily-summary";

export async function GET() {
  const report = await getBackupHealthReport();
  return NextResponse.json(report);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const mode =
    body.mode === "alert_if_issues"
      ? "alert_if_issues"
      : body.mode === "alert_if_critical"
        ? "alert_if_critical"
        : "always";

  const report = await getBackupHealthReport();

  if (mode === "alert_if_issues" && report.overall === "healthy") {
    return NextResponse.json({
      success: true,
      sent: false,
      reason: "All backup and integrity checks are healthy.",
      report,
    });
  }

  if (mode === "alert_if_critical" && report.overall !== "critical") {
    return NextResponse.json({
      success: true,
      sent: false,
      reason: `No critical issues (status: ${report.overall}).`,
      report,
    });
  }

  const text = formatBackupHealthTelegramText(report);
  const res = await sendTelegramMessage(text);
  if (!res.ok) {
    return NextResponse.json({ error: res.error, report }, { status: 400 });
  }

  return NextResponse.json({ success: true, sent: true, report });
}
