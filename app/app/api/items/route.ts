import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { getActorFromRequest } from "@/lib/session";

type ItemRow = { name: string; default_unit: string | null };

export async function GET() {
  const items = await prisma.$queryRaw<ItemRow[]>`
    SELECT name, default_unit FROM items ORDER BY name
  `;
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  const unit = body.defaultUnit ? String(body.defaultUnit) : null;

  if (!name) return NextResponse.json({ error: "Item name is required." }, { status: 400 });
  if (name.length > 100) return NextResponse.json({ error: "Item name is too long." }, { status: 400 });
  if (unit && unit !== "meters" && unit !== "pieces") {
    return NextResponse.json({ error: "Unit must be meters or pieces." }, { status: 400 });
  }

  const created = await prisma.$transaction(async (tx) => {
    const inserted = await tx.$queryRaw<{ id: string; name: string; default_unit: string | null }[]>`
      INSERT INTO items (name, default_unit)
      VALUES (${name}, ${unit})
      ON CONFLICT DO NOTHING
      RETURNING id, name, default_unit
    `;
    if (inserted.length === 0) return null;

    await logChange(tx, {
      action: "ITEM_ADDED",
      entityType: "item",
      entityId: inserted[0].id,
      entityRef: inserted[0].name,
      summary: `Added preset item "${inserted[0].name}"${unit ? ` (default unit: ${unit})` : ""}`,
      details: { name: inserted[0].name, default_unit: unit },
      actor: getActorFromRequest(req),
    });

    return inserted[0];
  });

  if (!created) {
    return NextResponse.json({ error: `Item "${name}" already exists.` }, { status: 409 });
  }
  return NextResponse.json({ success: true, name: created.name, default_unit: created.default_unit });
}
