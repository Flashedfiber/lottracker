import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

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

  const inserted = await prisma.$executeRaw`
    INSERT INTO items (name, default_unit) VALUES (${name}, ${unit})
    ON CONFLICT DO NOTHING
  `;
  if (inserted === 0) {
    return NextResponse.json({ error: `Item "${name}" already exists.` }, { status: 409 });
  }
  return NextResponse.json({ success: true, name, default_unit: unit });
}
