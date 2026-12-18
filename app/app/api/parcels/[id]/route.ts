import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { verifyEditRequest } from "@/lib/edit-auth";

const QTY = /^\d+(\.\d{1,2})?$/;

class ParcelEditError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const gr = String(body.grNumber ?? "").trim();
  const itemInput = String(body.itemDescription ?? "").trim();
  const qty = String(body.quantityIn ?? "").trim();
  const primaryUnit = String(body.primaryUnit ?? "").trim();
  const receivedDate = body.receivedDate ? String(body.receivedDate).trim() : "";
  const unitQuantity = body.unitQuantity !== undefined && body.unitQuantity !== null ? String(body.unitQuantity).trim() : "";
  const purchaseRateStr = body.purchaseRate !== undefined && body.purchaseRate !== null ? String(body.purchaseRate).trim() : "";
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
  if (purchaseRateStr && !QTY.test(purchaseRateStr)) {
    return NextResponse.json({ error: "Invalid purchase rate." }, { status: 400 });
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
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.$queryRaw<
        {
          id: string;
          gr_number: string;
          item_description: string;
          quantity_in: string;
          quantity_sold: string;
          primary_unit: string | null;
          unit_quantity: string | null;
          purchase_rate: string | null;
          party_name: string | null;
          bill_number: string | null;
          received_date: Date;
        }[]
      >`
        SELECT id, gr_number, item_description,
               trim_scale(quantity_in)::text AS quantity_in,
               trim_scale(quantity_sold)::text AS quantity_sold,
               primary_unit,
               trim_scale(unit_quantity)::text AS unit_quantity,
               trim_scale(purchase_rate)::text AS purchase_rate,
               party_name, bill_number, received_date
        FROM parcels
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (existing.length === 0) {
        throw new ParcelEditError("Parcel not found.", 404);
      }

      const prev = existing[0];
      const soldAlready = Number(prev.quantity_sold);
      if (Number(qty) < soldAlready) {
        throw new ParcelEditError(
          `Quantity In (${qty}) cannot be less than already sold (${prev.quantity_sold}).`,
          409
        );
      }

      const nextReceived = new Date(receivedDate);
      const nextBill = billNumber || null;
      const nextUnitQty = unitQuantity ? Number(unitQuantity) : null;
      const nextRate = purchaseRateStr !== "" ? Number(purchaseRateStr) : null;

      const saved = await tx.parcels.update({
        where: { id },
        data: {
          gr_number: gr,
          item_description: preset[0].name,
          quantity_in: Number(qty),
          primary_unit: primaryUnit,
          received_date: nextReceived,
          unit_quantity: nextUnitQty,
          quantity_unit: unitQuantity ? "taka_bale" : null,
          purchase_rate: nextRate,
          party_name: partyCanonical,
          bill_number: nextBill,
        },
      });

      const diffs: string[] = [];
      if (prev.gr_number !== gr) diffs.push(`GR ${prev.gr_number} -> ${gr}`);
      if (prev.item_description !== preset[0].name) diffs.push(`item ${prev.item_description} -> ${preset[0].name}`);
      if (Number(prev.quantity_in) !== Number(qty)) diffs.push(`qty_in ${prev.quantity_in} -> ${qty}`);
      if (prev.primary_unit !== primaryUnit) diffs.push(`unit ${prev.primary_unit || "none"} -> ${primaryUnit}`);
      if ((prev.party_name || null) !== partyCanonical) {
        diffs.push(`party ${prev.party_name || "none"} -> ${partyCanonical || "none"}`);
      }
      if ((prev.bill_number || null) !== nextBill) {
        diffs.push(`bill ${prev.bill_number || "none"} -> ${nextBill || "none"}`);
      }
      const prevUnitQtyNum = prev.unit_quantity !== null ? Number(prev.unit_quantity) : null;
      if (prevUnitQtyNum !== nextUnitQty) {
        diffs.push(`taka/bales ${prev.unit_quantity ?? "none"} -> ${unitQuantity || "none"}`);
      }
      const prevRateNum = prev.purchase_rate !== null ? Number(prev.purchase_rate) : null;
      if (prevRateNum !== nextRate) {
        diffs.push(`purchase_rate ${prev.purchase_rate ?? "none"} -> ${purchaseRateStr || "none"}`);
      }
      const prevDateStr = prev.received_date.toISOString().slice(0, 10);
      const nextDateStr = nextReceived.toISOString().slice(0, 10);
      if (prevDateStr !== nextDateStr) {
        diffs.push(`received_date ${prevDateStr} -> ${nextDateStr}`);
      }

      await logChange(tx, {
        action: "PARCEL_UPDATED",
        entityType: "parcel",
        entityId: id,
        entityRef: gr,
        summary:
          diffs.length > 0
            ? `Edited parcel GR ${gr}: ${diffs.join(", ")}`
            : `Saved parcel GR ${gr} (no field changes)`,
        details: {
          changes: diffs,
          before: {
            gr_number: prev.gr_number,
            item_description: prev.item_description,
            quantity_in: prev.quantity_in,
            primary_unit: prev.primary_unit,
            party_name: prev.party_name,
            bill_number: prev.bill_number,
            unit_quantity: prev.unit_quantity,
            purchase_rate: prev.purchase_rate,
            received_date: prevDateStr,
          },
          after: {
            gr_number: gr,
            item_description: preset[0].name,
            quantity_in: qty,
            primary_unit: primaryUnit,
            party_name: partyCanonical,
            bill_number: nextBill,
            unit_quantity: unitQuantity || null,
            purchase_rate: purchaseRateStr || null,
            received_date: nextDateStr,
          },
        },
      });

      return saved;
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
