import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export type DuplicateSaleMatch = {
  sale_id: string;
  sale_code: string;
  outbound_party_name: string | null;
  buyer_ref: string | null;
  sold_date: string;
  line_count: number;
  items_summary: string;
};

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ref = (sp.get("ref") ?? "").trim();
  const excludeId = (sp.get("excludeId") ?? "").trim();

  if (!ref) {
    return NextResponse.json({ refMatches: [] }, { headers: NO_STORE });
  }

  const refMatches = excludeId
    ? await prisma.$queryRaw<DuplicateSaleMatch[]>`
        SELECT
          s.id AS sale_id,
          s.sale_code,
          s.outbound_party_name,
          s.buyer_ref,
          s.sold_date,
          COUNT(o.id)::int AS line_count,
          COALESCE(
            string_agg(
              p.gr_number || ' × ' || trim_scale(o.quantity_sold)::text || COALESCE(' ' || p.primary_unit, ''),
              ', ' ORDER BY p.gr_number
            ),
            ''
          ) AS items_summary
        FROM sales s
        LEFT JOIN outbound_entries o ON o.sale_id = s.id
        LEFT JOIN parcels p ON p.id = o.parcel_id
        WHERE s.voided_at IS NULL
          AND s.buyer_ref IS NOT NULL
          AND lower(btrim(s.buyer_ref)) = lower(${ref})
          AND s.id <> ${excludeId}
        GROUP BY s.id
        ORDER BY s.sold_date DESC, s.created_at DESC
        LIMIT 5
      `
    : await prisma.$queryRaw<DuplicateSaleMatch[]>`
        SELECT
          s.id AS sale_id,
          s.sale_code,
          s.outbound_party_name,
          s.buyer_ref,
          s.sold_date,
          COUNT(o.id)::int AS line_count,
          COALESCE(
            string_agg(
              p.gr_number || ' × ' || trim_scale(o.quantity_sold)::text || COALESCE(' ' || p.primary_unit, ''),
              ', ' ORDER BY p.gr_number
            ),
            ''
          ) AS items_summary
        FROM sales s
        LEFT JOIN outbound_entries o ON o.sale_id = s.id
        LEFT JOIN parcels p ON p.id = o.parcel_id
        WHERE s.voided_at IS NULL
          AND s.buyer_ref IS NOT NULL
          AND lower(btrim(s.buyer_ref)) = lower(${ref})
        GROUP BY s.id
        ORDER BY s.sold_date DESC, s.created_at DESC
        LIMIT 5
      `;

  return NextResponse.json({ refMatches }, { headers: NO_STORE });
}
