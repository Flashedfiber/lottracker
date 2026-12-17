import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const QTY = /^\d+(\.\d{1,2})?$/;

export async function POST(req: NextRequest) {
  const { grNumber, itemDescription, quantityIn, primaryUnit, receivedDate, unitQuantity, partyName, billNumber } = await req.json();
  const cleanPartyName = typeof partyName === "string" ? partyName.trim() : "";
  const gr = String(grNumber ?? "").trim();
  const itemInput = String(itemDescription ?? "").trim();
  const qty = String(quantityIn ?? "").trim();

  if (!gr || !itemInput || !qty || !primaryUnit) {
    return NextResponse.json(
      { error: "GR Number, Item, Quantity, and Unit (Meters/Pieces) are required." },
      { status: 400 }
    );
  }
  if (!QTY.test(qty) || Number(qty) <= 0) {
    return NextResponse.json({ error: "Invalid quantity." }, { status: 400 });
  }
  if (primaryUnit !== "meters" && primaryUnit !== "pieces") {
    return NextResponse.json({ error: "Unit must be meters or pieces." }, { status: 400 });
  }
  if (unitQuantity && !QTY.test(String(unitQuantity))) {
    return NextResponse.json({ error: "Invalid Taka/Bales quantity." }, { status: 400 });
  }
  if (receivedDate && Number.isNaN(new Date(receivedDate).getTime())) {
    return NextResponse.json({ error: "Invalid received date." }, { status: 400 });
  }

  // Item must be one of the preset items; use the stored spelling.
  const preset = await prisma.$queryRaw<{ name: string }[]>`
    SELECT name FROM items WHERE lower(name) = lower(${itemInput})
  `;
  if (preset.length === 0) {
    return NextResponse.json({ error: `Item "${itemInput}" is not in the item list. Add it on the Items page first.` }, { status: 400 });
  }

  // Party (optional) must be a saved party; use the stored spelling.
  let partyCanonical: string | null = null;
  if (cleanPartyName) {
    const party = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM parties WHERE lower(name) = lower(${cleanPartyName})
    `;
    if (party.length === 0) {
      return NextResponse.json({ error: `Party "${cleanPartyName}" is not in the party list. Add it on the Parties page first.` }, { status: 400 });
    }
    partyCanonical = party[0].name;
  }

  try {
    const parcel = await prisma.parcels.create({
      data: {
        gr_number: gr,
        item_description: preset[0].name,
        quantity_in: Number(qty),
        primary_unit: primaryUnit,
        received_date: receivedDate ? new Date(receivedDate) : new Date(),
        unit_quantity: unitQuantity ? Number(unitQuantity) : null,
        quantity_unit: unitQuantity ? "taka_bale" : null,
        party_name: partyCanonical,
        bill_number: billNumber ? String(billNumber).trim() : null,
      },
    });
    return NextResponse.json({ success: true, parcel });
  } catch (err: unknown) {
    const prismaErr = err as { code?: string };
    if (prismaErr?.code === "P2002") {
      return NextResponse.json({ error: `GR Number "${gr}" already exists.` }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to save parcel." }, { status: 500 });
  }
}
