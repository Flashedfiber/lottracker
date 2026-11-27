import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type SaleLine = {
  sale_id: string;
  line_id: string;
  sale_code: string;
  buyer_ref: string | null;
  sold_date: string;
  voided_at: string | null;
  quantity_sold: string;
  gr_number: string;
  item_description: string;
  party_name: string | null;
  bill_number: string | null;
  primary_unit: string | null;
};

export async function GET() {
  const rows: SaleLine[] = await prisma.$queryRaw`
    SELECT s.id AS sale_id, o.id AS line_id, s.sale_code, s.buyer_ref, s.sold_date, s.voided_at,
           trim_scale(o.quantity_sold)::text AS quantity_sold,
           p.gr_number, p.item_description, p.party_name, p.bill_number, p.primary_unit
    FROM outbound_entries o
    JOIN sales s ON s.id = o.sale_id
    JOIN parcels p ON p.id = o.parcel_id
    ORDER BY s.created_at DESC, s.sale_code DESC, o.created_at, p.gr_number
  `;
  return NextResponse.json(rows);
}
