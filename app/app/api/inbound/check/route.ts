import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const gr = (sp.get("gr") ?? "").trim();
  const bill = (sp.get("bill") ?? "").trim();
  const party = (sp.get("party") ?? "").trim();

  let grExists: { gr_number: string; item_description: string; received_date: string } | null = null;
  let billMatches: {
    gr_number: string;
    item_description: string;
    quantity_in: string;
    primary_unit: string | null;
    received_date: string;
  }[] = [];

  if (gr) {
    const rows = await prisma.$queryRaw<
      { gr_number: string; item_description: string; received_date: string }[]
    >`
      SELECT gr_number, item_description, received_date
      FROM parcels
      WHERE lower(gr_number) = lower(${gr})
      LIMIT 1
    `;
    grExists = rows[0] ?? null;
  }

  if (bill) {
    billMatches = party
      ? await prisma.$queryRaw<
          {
            gr_number: string;
            item_description: string;
            quantity_in: string;
            primary_unit: string | null;
            received_date: string;
          }[]
        >`
          SELECT gr_number, item_description, trim_scale(quantity_in)::text AS quantity_in,
                 primary_unit, received_date
          FROM parcels
          WHERE lower(btrim(bill_number)) = lower(${bill})
            AND lower(COALESCE(party_name, '')) = lower(${party})
          ORDER BY received_date DESC
          LIMIT 5
        `
      : await prisma.$queryRaw<
          {
            gr_number: string;
            item_description: string;
            quantity_in: string;
            primary_unit: string | null;
            received_date: string;
          }[]
        >`
          SELECT gr_number, item_description, trim_scale(quantity_in)::text AS quantity_in,
                 primary_unit, received_date
          FROM parcels
          WHERE lower(btrim(bill_number)) = lower(${bill})
          ORDER BY received_date DESC
          LIMIT 5
        `;
  }

  return NextResponse.json({ grExists, billMatches }, { headers: { "Cache-Control": "no-store" } });
}
