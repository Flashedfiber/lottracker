import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { SaleRow } from "@/lib/stock";

export async function GET() {
  const rows: SaleRow[] = await prisma.$queryRaw`
    SELECT s.id AS sale_id, o.id AS line_id, s.sale_code, s.outbound_party_name, s.buyer_ref, s.sold_date, s.voided_at,
           trim_scale(o.quantity_sold)::text AS quantity_sold,
           trim_scale(o.sale_rate)::text AS sale_rate,
           p.gr_number, p.item_description, p.party_name, p.bill_number, p.primary_unit,
           (p.quantity_in - p.quantity_sold <= 0 AND p.paid_at IS NOT NULL) AS parcel_settled
    FROM outbound_entries o
    JOIN sales s ON s.id = o.sale_id
    JOIN parcels p ON p.id = o.parcel_id
    ORDER BY s.created_at DESC, s.sale_code DESC, o.created_at, p.gr_number
  `;
  return NextResponse.json(rows);
}
