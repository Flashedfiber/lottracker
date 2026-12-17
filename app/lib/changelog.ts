import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { dateKeyInOffset } from "@/lib/stock";

export type ChangeAction =
  | "PARCEL_CREATED"
  | "PARCEL_UPDATED"
  | "PARCEL_SHORT_CLOSED"
  | "PARCEL_MARKED_PAID"
  | "PARCEL_MARKED_UNPAID"
  | "SALE_CREATED"
  | "SALE_UPDATED"
  | "SALE_VOIDED"
  | "ITEM_ADDED"
  | "PARTY_ADDED"
  | "USER_ADDED"
  | "USER_UPDATED";

export type ChangeEntityType = "parcel" | "sale" | "item" | "party" | "user";

export type ChangeActor = {
  username: string;
  name: string;
};

export type ChangeLogRow = {
  id: string;
  created_at: string;
  action: ChangeAction | string;
  entity_type: ChangeEntityType | string;
  entity_id: string | null;
  entity_ref: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  actor_username: string | null;
  actor_name: string | null;
};

type DbExecutor = PrismaClient | Prisma.TransactionClient;

export async function logChange(
  db: DbExecutor,
  entry: {
    action: ChangeAction;
    entityType: ChangeEntityType;
    entityId?: string | null;
    entityRef?: string | null;
    summary: string;
    details?: Record<string, unknown> | null;
    actor?: ChangeActor | null;
  }
) {
  const detailsJson = entry.details ? JSON.stringify(entry.details) : null;
  await db.$executeRaw`
    INSERT INTO change_logs (action, entity_type, entity_id, entity_ref, summary, details, actor_username, actor_name)
    VALUES (
      ${entry.action},
      ${entry.entityType},
      ${entry.entityId ?? null},
      ${entry.entityRef ?? null},
      ${entry.summary},
      ${detailsJson}::jsonb,
      ${entry.actor?.username ?? null},
      ${entry.actor?.name ?? null}
    )
  `;
}

function formatTimeInOffset(isoDate: string, tzOffsetMinutes = 0): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "--:--:--";
  const shifted = new Date(ts - tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(11, 19);
}

function formatOffsetLabel(tzOffsetMinutes: number): string {
  const totalMins = -tzOffsetMinutes;
  const sign = totalMins >= 0 ? "+" : "-";
  const abs = Math.abs(totalMins);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}

function formatActorLabel(row: { actor_name: string | null; actor_username: string | null }): string {
  if (row.actor_name && row.actor_username) return `${row.actor_name} (@${row.actor_username})`;
  if (row.actor_username) return `@${row.actor_username}`;
  if (row.actor_name) return row.actor_name;
  return "System";
}

export function formatDailyLogText(
  dateStr: string,
  rows: ChangeLogRow[],
  tzOffsetMinutes = 0
): string {
  const exportedAt = new Date().toISOString();
  const exportedDate = dateKeyInOffset(exportedAt, tzOffsetMinutes);
  const exportedTime = formatTimeInOffset(exportedAt, tzOffsetMinutes);
  const tzLabel = formatOffsetLabel(tzOffsetMinutes);

  const lines: string[] = [
    "========================================================================",
    "LOT TRACKER — DAILY CHANGE LOG",
    `Date     : ${dateStr} (${tzLabel})`,
    `Exported : ${exportedDate} ${exportedTime} (${tzLabel})`,
    `Changes  : ${rows.length}`,
    "========================================================================",
    "",
  ];

  if (rows.length === 0) {
    lines.push(`No changes recorded on ${dateStr}.`);
    lines.push("");
    return lines.join("\n");
  }

  const actionCounts = new Map<string, number>();
  const actorCounts = new Map<string, number>();
  for (const r of rows) {
    actionCounts.set(r.action, (actionCounts.get(r.action) || 0) + 1);
    const actor = formatActorLabel(r);
    actorCounts.set(actor, (actorCounts.get(actor) || 0) + 1);
  }

  lines.push("Summary by Action:");
  for (const [action, count] of Array.from(actionCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    lines.push(`  - ${action.padEnd(22)} : ${count}`);
  }

  lines.push("");
  lines.push("Summary by Person:");
  for (const [person, count] of Array.from(actorCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    lines.push(`  - ${person.padEnd(22)} : ${count}`);
  }

  lines.push("");
  lines.push("------------------------------------------------------------------------");
  lines.push("DETAILED LOG (chronological)");
  lines.push("------------------------------------------------------------------------");
  lines.push("");

  const chronological = rows
    .slice()
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  chronological.forEach((row, idx) => {
    const timeStr = formatTimeInOffset(row.created_at, tzOffsetMinutes);
    const actorStr = formatActorLabel(row);
    const refPart = row.entity_ref ? ` | ${row.entity_ref}` : "";
    lines.push(`[${idx + 1}] ${timeStr} | ${row.action} | by ${actorStr} | ${row.entity_type}${refPart}`);
    lines.push(`    ${row.summary}`);
    lines.push("");
  });

  return lines.join("\n");
}
