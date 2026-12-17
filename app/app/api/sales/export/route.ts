import { NextRequest, NextResponse } from "next/server";
import {
  buildExportFilename,
  csvEscape,
  parseSalesFilterParams,
  queryFilteredSales,
} from "@/lib/sales-export";
import { dateKeyInOffset } from "@/lib/stock";

export async function GET(req: NextRequest) {
  const filters = parseSalesFilterParams(req.nextUrl.searchParams);
  const sales = await queryFilteredSales(filters);

  const headers = [
    "Sale Code",
    "Sale Date",
    "GR Number",
    "Item Description",
    "Supplier Party",
    "Bill Number",
    "Qty Sold",
    "Unit",
    "Buyer Party",
    "Buyer / Invoice Ref",
    "Status",
  ];

  const rows = sales.map((row) =>
    [
      csvEscape(row.sale_code),
      csvEscape(dateKeyInOffset(row.sold_date, filters.tzOffsetMinutes ?? 0)),
      csvEscape(row.gr_number),
      csvEscape(row.item_description),
      csvEscape(row.party_name),
      csvEscape(row.bill_number),
      csvEscape(row.quantity_sold),
      csvEscape(row.primary_unit),
      csvEscape(row.outbound_party_name),
      csvEscape(row.buyer_ref),
      csvEscape(row.voided_at ? "Voided" : "Active"),
    ].join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const filename = buildExportFilename("sales_export", "csv", filters);

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
