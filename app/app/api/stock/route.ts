import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type StockRow = {
  gr_number: string;
  item_description: string;
  received_date: string;
  quantity_in: number;
  primary_unit: string | null;
  quantity_sold: number;
  quantity_remaining: number;
  unit_quantity: number | null;
  quantity_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
  is_active: boolean;
};

export async function GET() {
  const stock: StockRow[] = await prisma.$queryRaw`
    SELECT * FROM stock_summary
  `;
  return NextResponse.json(stock);
}
