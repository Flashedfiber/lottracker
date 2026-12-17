import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { verifyEditRequest } from "@/lib/edit-auth";
import { getActorFromRequest } from "@/lib/session";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;

  try {
    await prisma.$transaction(async (tx) => {
      const s = await tx.$queryRaw<
        { sale_code: string; outbound_party_name: string | null; buyer_ref: string | null; voided_at: Date | null }[]
      >`
        SELECT sale_code, outbound_party_name, buyer_ref, voided_at
        FROM sales
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (s.length === 0) throw new Error("NOT_FOUND");
      if (s[0].voided_at) throw new Error("ALREADY_VOIDED");

      const linesToRestore = await tx.$queryRaw<
        { gr_number: string; quantity_sold: string; primary_unit: string | null }[]
      >`
        SELECT p.gr_number, trim_scale(o.quantity_sold)::text AS quantity_sold, p.primary_unit
        FROM outbound_entries o
        JOIN parcels p ON p.id = o.parcel_id
        WHERE o.sale_id = ${id}
        ORDER BY p.gr_number
      `;

      await tx.$queryRaw`
        SELECT id FROM parcels
        WHERE id IN (SELECT parcel_id FROM outbound_entries WHERE sale_id = ${id})
        ORDER BY gr_number FOR UPDATE
      `;
      await tx.$executeRaw`
        UPDATE parcels p SET quantity_sold = p.quantity_sold - l.total
        FROM (SELECT parcel_id, SUM(quantity_sold) AS total FROM outbound_entries WHERE sale_id = ${id} GROUP BY parcel_id) l
        WHERE p.id = l.parcel_id
      `;
      await tx.$executeRaw`UPDATE sales SET voided_at = now() WHERE id = ${id}`;

      const restoredStr = linesToRestore
        .map((l) => `${l.gr_number} +${l.quantity_sold}${l.primary_unit ? ` ${l.primary_unit}` : ""}`)
        .join(", ");

      await logChange(tx, {
        action: "SALE_VOIDED",
        entityType: "sale",
        entityId: id,
        entityRef: s[0].sale_code,
        summary: `Voided sale ${s[0].sale_code} — restored stock: ${restoredStr || "none"}`,
        details: {
          sale_code: s[0].sale_code,
          outbound_party_name: s[0].outbound_party_name,
          buyer_ref: s[0].buyer_ref,
          restored_lines: linesToRestore,
        },
        actor: getActorFromRequest(req),
      });
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message === "NOT_FOUND") {
      return NextResponse.json({ error: "Sale not found." }, { status: 404 });
    }
    if (message === "ALREADY_VOIDED") {
      return NextResponse.json({ error: "This sale is already voided." }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to void sale." }, { status: 500 });
  }
}
