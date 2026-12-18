import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { StockRow } from "@/lib/stock";

export async function GET() {
  const stock: StockRow[] = await prisma.$queryRaw`
    SELECT
      id,
      gr_number,
      item_description,
      received_date,
      quantity_in,
      primary_unit,
      quantity_sold,
      (quantity_in - quantity_sold) AS quantity_remaining,
      unit_quantity,
      quantity_unit,
      party_name,
      bill_number,
      CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active,
      paid_at,
      payment_note,
      purchase_rate
    FROM parcels
    ORDER BY received_date DESC
  `;
  return NextResponse.json(stock);
}
