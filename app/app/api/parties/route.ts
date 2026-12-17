import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { getActorFromRequest } from "@/lib/session";

type PartyRow = { id: string; name: string; party_type: "inbound" | "outbound" };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("all") === "1") {
    const parties = await prisma.$queryRaw<PartyRow[]>`
      SELECT id, name, party_type FROM parties ORDER BY party_type, name
    `;
    return NextResponse.json(parties);
  }

  const rawType = (sp.get("type") ?? "inbound").trim().toLowerCase();
  if (rawType !== "inbound" && rawType !== "outbound") {
    return NextResponse.json({ error: "Party type must be inbound or outbound." }, { status: 400 });
  }

  const parties = await prisma.$queryRaw<{ name: string }[]>`
    SELECT name FROM parties WHERE party_type = ${rawType} ORDER BY name
  `;
  return NextResponse.json(parties.map((party) => party.name));
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  const type = String(body.type ?? "inbound").trim().toLowerCase();

  if (!name) return NextResponse.json({ error: "Party name is required." }, { status: 400 });
  if (name.length > 100) return NextResponse.json({ error: "Party name is too long." }, { status: 400 });
  if (type !== "inbound" && type !== "outbound") {
    return NextResponse.json({ error: "Party type must be inbound or outbound." }, { status: 400 });
  }

  const created = await prisma.$transaction(async (tx) => {
    const inserted = await tx.$queryRaw<{ id: string; name: string; party_type: string }[]>`
      INSERT INTO parties (name, party_type)
      VALUES (${name}, ${type})
      ON CONFLICT DO NOTHING
      RETURNING id, name, party_type
    `;
    if (inserted.length === 0) return null;

    await logChange(tx, {
      action: "PARTY_ADDED",
      entityType: "party",
      entityId: inserted[0].id,
      entityRef: inserted[0].name,
      summary: `Added ${type} party "${inserted[0].name}"`,
      details: { name: inserted[0].name, party_type: type },
      actor: getActorFromRequest(req),
    });

    return inserted[0];
  });

  if (!created) {
    return NextResponse.json(
      { error: `${type === "inbound" ? "Inbound" : "Outbound"} party "${name}" already exists.` },
      { status: 409 }
    );
  }

  return NextResponse.json({ success: true, name: created.name, party_type: created.party_type });
}
