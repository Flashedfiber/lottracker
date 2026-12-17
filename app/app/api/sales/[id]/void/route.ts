import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    await prisma.$transaction(async (tx) => {
      const s = await tx.$queryRaw<{ voided_at: Date | null }[]>`
        SELECT voided_at FROM sales WHERE id = ${id} FOR UPDATE
      `;
      if (s.length === 0) throw new Error("NOT_FOUND");
      if (s[0].voided_at) throw new Error("ALREADY_VOIDED");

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
