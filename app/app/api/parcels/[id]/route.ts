import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const QTY = /^\d+(\.\d{1,2})?$/;

class ParcelEditError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const gr = String(body.grNumber ?? "").trim();
  const itemInput = String(body.itemDescription ?? "").trim();
  const qty = String(body.quantityIn ?? "").trim();
  const primaryUnit = String(body.primaryUnit ?? "").trim();
  const receivedDate = body.receivedDate ? String(body.receivedDate).trim() : "";
  const unitQuantity = body.unitQuantity !== undefined && body.unitQuantity !== null ? String(body.unitQuantity).trim() : "";
  const cleanPartyName = typeof body.partyName === "string" ? body.partyName.trim() : "";
  const billNumber = typeof body.billNumber === "string" ? body.billNumber.trim() : "";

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
  if (unitQuantity && !QTY.test(unitQuantity)) {
    return NextResponse.json({ error: "Invalid Taka/Bales quantity." }, { status: 400 });
  }
  if (!receivedDate || Number.isNaN(new Date(receivedDate).getTime())) {
    return NextResponse.json({ error: "Valid received date is required." }, { status: 400 });
  }

  const preset = await prisma.$queryRaw<{ name: string }[]>`
    SELECT name FROM items WHERE lower(name) = lower(${itemInput})
  `;
  if (preset.length === 0) {
    return NextResponse.json(
      { error: `Item "${itemInput}" is not in the item list. Add it on the Items page first.` },
      { status: 400 }
    );
  }

  let partyCanonical: string | null = null;
  if (cleanPartyName) {
    const party = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM parties WHERE lower(name) = lower(${cleanPartyName})
    `;
    if (party.length === 0) {
      return NextResponse.json(
        { error: `Party "${cleanPartyName}" is not in the party list. Add it on the Parties page first.` },
        { status: 400 }
      );
    }
    partyCanonical = party[0].name;
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRaw<{ id: string; quantity_sold: string }[]>`
        SELECT id, trim_scale(quantity_sold)::text AS quantity_sold
        FROM parcels
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (existing.length === 0) {
        throw new ParcelEditError("Parcel not found.", 404);
      }

      const soldAlready = Number(existing[0].quantity_sold);
      if (Number(qty) < soldAlready) {
        throw new ParcelEditError(
          `Quantity In (${qty}) cannot be less than already sold (${existing[0].quantity_sold}).`,
          409
        );
      }

      return tx.parcels.update({
        where: { id },
        data: {
          gr_number: gr,
          item_description: preset[0].name,
          quantity_in: Number(qty),
          primary_unit: primaryUnit,
          received_date: new Date(receivedDate),
          unit_quantity: unitQuantity ? Number(unitQuantity) : null,
          quantity_unit: unitQuantity ? "taka_bale" : null,
          party_name: partyCanonical,
          bill_number: billNumber || null,
        },
      });
    });

    return NextResponse.json({ success: true, parcel: updated });
  } catch (err: unknown) {
    if (err instanceof ParcelEditError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const prismaErr = err as { code?: string };
    if (prismaErr?.code === "P2002") {
      return NextResponse.json({ error: `GR Number "${gr}" already exists.` }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to update parcel." }, { status: 500 });
  }
}
