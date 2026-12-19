import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { firstZodError, inboundSchema } from "@/lib/schemas";

export async function POST(req: NextRequest) {
  const rawBody = await req.json().catch(() => ({}));
  const parsed = inboundSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const {
    grNumber: gr,
    itemDescription: itemInput,
    quantityIn: qty,
    primaryUnit,
    receivedDate,
    unitQuantity,
    partyName: cleanPartyName,
    billNumber,
    purchaseRate: rateStr,
  } = parsed.data;
  const cleanBill = billNumber || null;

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
      SELECT name FROM parties WHERE party_type = 'inbound' AND lower(name) = lower(${cleanPartyName})
    `;
    if (party.length === 0) {
      return NextResponse.json(
        { error: `Inbound party "${cleanPartyName}" is not in the party list. Add it on the Parties page first.` },
        { status: 400 }
      );
    }
    partyCanonical = party[0].name;
  }

  try {
    const recDate = receivedDate ? new Date(receivedDate) : new Date();
    const rateNum = rateStr !== "" ? Number(rateStr) : null;

    const parcel = await prisma.$transaction(async (tx) => {
      const created = await tx.parcels.create({
        data: {
          gr_number: gr,
          item_description: preset[0].name,
          quantity_in: Number(qty),
          primary_unit: primaryUnit,
          received_date: recDate,
          unit_quantity: unitQuantity ? Number(unitQuantity) : null,
          quantity_unit: unitQuantity ? "taka_bale" : null,
          party_name: partyCanonical,
          bill_number: cleanBill,
          purchase_rate: rateNum,
        },
      });

      const metaParts = [
        partyCanonical ? `Party: ${partyCanonical}` : null,
        cleanBill ? `Bill: ${cleanBill}` : null,
        unitQuantity ? `${unitQuantity} T/B` : null,
        rateNum !== null ? `Rate: ₹${rateStr}/${primaryUnit}` : null,
      ].filter(Boolean);

      await logChange(tx, {
        action: "PARCEL_CREATED",
        entityType: "parcel",
        entityId: created.id,
        entityRef: gr,
        summary: `Logged inbound parcel GR ${gr} — ${preset[0].name}, ${qty} ${primaryUnit}${metaParts.length ? ` (${metaParts.join(", ")})` : ""}`,
        details: {
          gr_number: gr,
          item_description: preset[0].name,
          party_name: partyCanonical,
          bill_number: cleanBill,
          quantity_in: Number(qty),
          primary_unit: primaryUnit,
          unit_quantity: unitQuantity ? Number(unitQuantity) : null,
          purchase_rate: rateNum,
          received_date: recDate.toISOString(),
        },
      });

      return created;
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
