import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  const pattern = `%${q}%`;

  const [parcels, sales, suppliers, buyers, items] = await Promise.all([
    q
      ? prisma.$queryRaw<
          {
            id: string;
            gr_number: string;
            item_description: string;
            party_name: string | null;
            bill_number: string | null;
            quantity_remaining: string;
            primary_unit: string | null;
            is_active: boolean;
            paid_at: Date | null;
          }[]
        >`
          SELECT id, gr_number, item_description, party_name, bill_number,
                 trim_scale(quantity_in - quantity_sold)::text AS quantity_remaining,
                 primary_unit,
                 (quantity_in - quantity_sold > 0) AS is_active,
                 paid_at
          FROM parcels
          WHERE gr_number ILIKE ${pattern}
             OR item_description ILIKE ${pattern}
             OR COALESCE(party_name, '') ILIKE ${pattern}
             OR COALESCE(bill_number, '') ILIKE ${pattern}
          ORDER BY (quantity_in - quantity_sold > 0) DESC, received_date DESC
          LIMIT 8
        `
      : prisma.$queryRaw<
          {
            id: string;
            gr_number: string;
            item_description: string;
            party_name: string | null;
            bill_number: string | null;
            quantity_remaining: string;
            primary_unit: string | null;
            is_active: boolean;
            paid_at: Date | null;
          }[]
        >`
          SELECT id, gr_number, item_description, party_name, bill_number,
                 trim_scale(quantity_in - quantity_sold)::text AS quantity_remaining,
                 primary_unit,
                 (quantity_in - quantity_sold > 0) AS is_active,
                 paid_at
          FROM parcels
          WHERE quantity_in - quantity_sold > 0
          ORDER BY received_date DESC
          LIMIT 5
        `,
    q
      ? prisma.$queryRaw<
          {
            id: string;
            sale_code: string;
            outbound_party_name: string | null;
            buyer_ref: string | null;
            sold_date: Date;
            voided_at: Date | null;
          }[]
        >`
          SELECT id, sale_code, outbound_party_name, buyer_ref, sold_date, voided_at
          FROM sales
          WHERE sale_code ILIKE ${pattern}
             OR COALESCE(outbound_party_name, '') ILIKE ${pattern}
             OR COALESCE(buyer_ref, '') ILIKE ${pattern}
          ORDER BY created_at DESC
          LIMIT 6
        `
      : prisma.$queryRaw<
          {
            id: string;
            sale_code: string;
            outbound_party_name: string | null;
            buyer_ref: string | null;
            sold_date: Date;
            voided_at: Date | null;
          }[]
        >`
          SELECT id, sale_code, outbound_party_name, buyer_ref, sold_date, voided_at
          FROM sales
          ORDER BY created_at DESC
          LIMIT 4
        `,
    q
      ? prisma.$queryRaw<{ name: string }[]>`
          SELECT name FROM parties WHERE party_type = 'inbound' AND name ILIKE ${pattern} ORDER BY name LIMIT 5
        `
      : Promise.resolve([]),
    q
      ? prisma.$queryRaw<{ name: string }[]>`
          SELECT name FROM parties WHERE party_type = 'outbound' AND name ILIKE ${pattern} ORDER BY name LIMIT 5
        `
      : Promise.resolve([]),
    q
      ? prisma.$queryRaw<{ name: string }[]>`
          SELECT name FROM items WHERE name ILIKE ${pattern} ORDER BY name LIMIT 5
        `
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    parcels,
    sales,
    suppliers: suppliers.map((s) => s.name),
    buyers: buyers.map((b) => b.name),
    items: items.map((i) => i.name),
  });
}
