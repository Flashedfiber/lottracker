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

function csvEscape(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  const stock: StockRow[] = await prisma.$queryRaw`
    SELECT * FROM stock_summary
  `;

  const headers = [
    "GR Number",
    "Item Description",
    "Party Name",
    "Bill Number",
    "Received Date",
    "Quantity In",
    "Unit",
    "Quantity Sold",
    "Quantity Remaining",
    "Taka/Bales",
    "Active",
  ];

  const rows = stock.map((row) =>
    [
      csvEscape(row.gr_number),
      csvEscape(row.item_description),
      csvEscape(row.party_name),
      csvEscape(row.bill_number),
      csvEscape(new Date(row.received_date).toLocaleDateString("en-GB")),
      csvEscape(row.quantity_in),
      csvEscape(row.primary_unit),
      csvEscape(row.quantity_sold),
      csvEscape(row.quantity_remaining),
      csvEscape(row.unit_quantity),
      csvEscape(row.is_active ? "Yes" : "No"),
    ].join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const filename = `stock_export_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
