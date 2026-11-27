import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type ActiveParcelRow = {
  gr_number: string;
  item_description: string;
  quantity_remaining: number;
  primary_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
};

export async function GET() {
  const parcels: ActiveParcelRow[] = await prisma.$queryRaw`
    SELECT gr_number, item_description, quantity_remaining, primary_unit, party_name, bill_number
    FROM stock_summary
    WHERE quantity_remaining > 0
    ORDER BY received_date DESC
  `;

  return NextResponse.json(parcels);
}
