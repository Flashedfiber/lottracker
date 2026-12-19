import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { firstZodError, itemCreateSchema } from "@/lib/schemas";

type ItemRow = { name: string; default_unit: string | null };

export async function GET() {
  const items = await prisma.$queryRaw<ItemRow[]>`
    SELECT name, default_unit FROM items ORDER BY name
  `;
  return NextResponse.json(items);
}

export async function POST(req: NextRequest) {
  const rawBody = await req.json().catch(() => ({}));
  const parsed = itemCreateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const { name, defaultUnit: unit } = parsed.data;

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
    });

    return inserted[0];
  });

  if (!created) {
    return NextResponse.json({ error: `Item "${name}" already exists.` }, { status: 409 });
  }
  return NextResponse.json({ success: true, name: created.name, default_unit: created.default_unit });
}
