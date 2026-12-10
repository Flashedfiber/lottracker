import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const { grNumber, itemDescription, quantityIn, primaryUnit, receivedDate, unitQuantity, partyName, billNumber } = await req.json();
  const cleanPartyName = typeof partyName === "string" ? partyName.trim() : "";

  if (!grNumber || !itemDescription || !quantityIn || Number(quantityIn) <= 0 || !primaryUnit) {
    return NextResponse.json(
      { error: "GR Number, Item Description, Quantity, and Unit (Meters/Pieces) are required." },
      { status: 400 }
    );
  }

  try {
    const parcel = await prisma.$transaction(async (tx) => {
      const created = await tx.parcels.create({
        data: {
          gr_number: grNumber.trim(),
          item_description: itemDescription.trim(),
          quantity_in: Number(quantityIn),
          primary_unit: primaryUnit,
          received_date: receivedDate ? new Date(receivedDate) : new Date(),
          unit_quantity: unitQuantity ? Number(unitQuantity) : null,
          quantity_unit: unitQuantity ? "taka_bale" : null,
          party_name: cleanPartyName || null,
          bill_number: billNumber ? billNumber.trim() : null,
        },
      });

      if (cleanPartyName) {
        await tx.$executeRaw`
          INSERT INTO parties (name) VALUES (${cleanPartyName})
          ON CONFLICT (name) DO NOTHING
        `;
      }

      return created;
    });
    return NextResponse.json({ success: true, parcel });
  } catch (err: any) {
    if (err.code === "P2002") {
      return NextResponse.json({ error: `GR Number "${grNumber}" already exists.` }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to save parcel." }, { status: 500 });
  }
}
