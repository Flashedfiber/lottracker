import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { csvEscape } from "@/lib/sales-export";
import type { StockRow } from "@/lib/stock";

export async function GET(req: NextRequest) {
  const scope = (req.nextUrl.searchParams.get("scope") ?? "all").trim().toLowerCase();

  const allStock: StockRow[] = await prisma.$queryRaw`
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
      payment_note
    FROM parcels
    ORDER BY received_date DESC
  `;

  const stock = allStock.filter((row) => {
    const settled = !row.is_active && Boolean(row.paid_at);
    if (scope === "settled") return settled;
    if (scope === "dashboard") return !settled;
    if (scope === "active") return row.is_active;
    return true;
  });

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
    "Paid",
    "Paid Date",
    "Payment Note",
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
      csvEscape(row.paid_at ? "Yes" : "No"),
      csvEscape(row.paid_at ? new Date(row.paid_at).toLocaleDateString("en-GB") : ""),
      csvEscape(row.payment_note),
    ].join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const prefix = scope === "settled" ? "settled_purchases" : "stock_export";
  const filename = `${prefix}_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
