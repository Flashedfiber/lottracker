import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { verifyEditRequest } from "@/lib/edit-auth";
import { getActorFromRequest } from "@/lib/session";

class CloseParcelError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const rawReason = String(body.reason ?? "").trim();
  const reason = rawReason || "SHORT CLOSE / WASTAGE";

  if (reason.length > 150) {
    return NextResponse.json({ error: "Reason is too long." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string; gr_number: string; quantity_in: string; quantity_sold: string; primary_unit: string | null }[]
      >`
        SELECT id, gr_number,
               trim_scale(quantity_in)::text AS quantity_in,
               trim_scale(quantity_sold)::text AS quantity_sold,
               primary_unit
        FROM parcels
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (rows.length === 0) {
        throw new CloseParcelError("Parcel not found.", 404);
      }

      const parcel = rows[0];
      const inH = Math.round(Number(parcel.quantity_in) * 100);
      const soldH = Math.round(Number(parcel.quantity_sold) * 100);
      const remainingH = inH - soldH;

      if (remainingH <= 0) {
        throw new CloseParcelError(`GR "${parcel.gr_number}" is already sold out.`, 409);
      }

      const remainingStr = (remainingH / 100).toFixed(2);
      const closedQuantity = remainingH / 100;

      const sale = await tx.$queryRaw<{ id: string; sale_code: string }[]>`
        INSERT INTO sales (buyer_ref) VALUES (${reason}) RETURNING id, sale_code
      `;

      await tx.$executeRaw`
        UPDATE parcels SET quantity_sold = quantity_in WHERE id = ${id}
      `;

      await tx.$executeRaw`
        INSERT INTO outbound_entries (parcel_id, sale_id, quantity_sold)
        VALUES (${id}, ${sale[0].id}, ${remainingStr}::numeric)
      `;

      await logChange(tx, {
        action: "PARCEL_SHORT_CLOSED",
        entityType: "parcel",
        entityId: id,
        entityRef: parcel.gr_number,
        summary: `Short-closed GR ${parcel.gr_number}: ${closedQuantity} ${parcel.primary_unit || ""} written off as ${sale[0].sale_code} (Reason: ${reason})`.trim(),
        details: {
          gr_number: parcel.gr_number,
          sale_id: sale[0].id,
          sale_code: sale[0].sale_code,
          closed_quantity: closedQuantity,
          primary_unit: parcel.primary_unit,
          reason,
        },
        actor: getActorFromRequest(req),
      });

      return {
        saleCode: sale[0].sale_code,
        grNumber: parcel.gr_number,
        closedQuantity,
        primaryUnit: parcel.primary_unit,
      };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    if (err instanceof CloseParcelError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to short-close parcel." }, { status: 500 });
  }
}
