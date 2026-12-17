import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type PartyRow = { name: string };

export async function GET() {
  const parties = await prisma.$queryRaw<PartyRow[]>`
    SELECT name FROM parties ORDER BY name
  `;
  return NextResponse.json(parties.map((party) => party.name));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().replace(/\s+/g, " ").toUpperCase();

  if (!name) return NextResponse.json({ error: "Party name is required." }, { status: 400 });
  if (name.length > 100) return NextResponse.json({ error: "Party name is too long." }, { status: 400 });

  const inserted = await prisma.$executeRaw`
    INSERT INTO parties (name) VALUES (${name})
    ON CONFLICT DO NOTHING
  `;
  if (inserted === 0) {
    return NextResponse.json({ error: `Party "${name}" already exists.` }, { status: 409 });
  }
  return NextResponse.json({ success: true, name });
}
