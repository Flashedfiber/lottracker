import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type PartyRow = { name: string };

export async function GET() {
  const parties = await prisma.$queryRaw<PartyRow[]>`
    SELECT name FROM parties ORDER BY name
  `;
  return NextResponse.json(parties.map((party) => party.name));
}
