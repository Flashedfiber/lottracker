import { prisma } from "@/lib/prisma";
import { SaleRow, SalesFilterOptions, matchesSalesFilters } from "@/lib/stock";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseSalesFilterParams(searchParams: URLSearchParams): SalesFilterOptions {
  const q = (searchParams.get("q") ?? "").trim();
  const rawFrom = (searchParams.get("from") ?? "").trim();
  const rawTo = (searchParams.get("to") ?? "").trim();
  const rawStatus = (searchParams.get("status") ?? "all").trim().toLowerCase();
  const saleId = (searchParams.get("saleId") ?? "").trim();
  const rawTz = Number(searchParams.get("tz") ?? "0");

  const status: "all" | "active" | "voided" =
    rawStatus === "active" || rawStatus === "voided" ? rawStatus : "all";
  const tzOffsetMinutes = Number.isFinite(rawTz) && Math.abs(rawTz) <= 840 ? Math.trunc(rawTz) : 0;

  return {
    q: q || undefined,
    from: ISO_DATE.test(rawFrom) ? rawFrom : undefined,
    to: ISO_DATE.test(rawTo) ? rawTo : undefined,
    status,
    saleId: saleId || undefined,
    tzOffsetMinutes,
  };
}

export async function queryFilteredSales(filters: SalesFilterOptions): Promise<SaleRow[]> {
  const rows: SaleRow[] = await prisma.$queryRaw`
    SELECT s.id AS sale_id, o.id AS line_id, s.sale_code, s.outbound_party_name, s.buyer_ref, s.sold_date, s.voided_at,
           trim_scale(o.quantity_sold)::text AS quantity_sold,
           trim_scale(o.sale_rate)::text AS sale_rate,
           p.gr_number, p.item_description, p.party_name, p.bill_number, p.primary_unit
    FROM outbound_entries o
    JOIN sales s ON s.id = o.sale_id
    JOIN parcels p ON p.id = o.parcel_id
    ORDER BY s.created_at DESC, s.sale_code DESC, o.created_at, p.gr_number
  `;

  return rows.filter((row) => matchesSalesFilters(row, filters));
}

export function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[\u0000-\u0020\uFEFF]*[=+@-]/.test(str)) str = `'${str}`;
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildExportFilename(prefix: string, ext: string, filters: SalesFilterOptions): string {
  const parts = [prefix];
  if (filters.from && filters.to) {
    parts.push(`${filters.from}_to_${filters.to}`);
  } else if (filters.from) {
    parts.push(`from_${filters.from}`);
  } else if (filters.to) {
    parts.push(`to_${filters.to}`);
  } else {
    parts.push(new Date().toISOString().slice(0, 10));
  }
  if (filters.status && filters.status !== "all") {
    parts.push(filters.status);
  }
  return `${parts.join("_")}.${ext}`;
}
