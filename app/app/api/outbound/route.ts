import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

class LineError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const QTY = /^\d+(\.\d{1,2})?$/;

export async function POST(req: NextRequest) {
  const body = await req.json();
  const buyerRef = String(body.buyerRef ?? "").trim();
  const raw: { grNumber?: string; quantity?: string | number }[] = Array.isArray(body.lines) ? body.lines : [];

  if (!buyerRef) return NextResponse.json({ error: "Buyer / Invoice Ref is required." }, { status: 400 });
  if (raw.length === 0) return NextResponse.json({ error: "Add at least one item." }, { status: 400 });

  const lines = raw.map((l) => ({ gr: String(l.grNumber ?? "").trim(), qty: String(l.quantity ?? "").trim() }));
  for (const l of lines) {
    if (!l.gr) return NextResponse.json({ error: "Every item needs a GR Number." }, { status: 400 });
    if (!QTY.test(l.qty) || Number(l.qty) <= 0) {
      return NextResponse.json({ error: `Invalid quantity for ${l.gr}.` }, { status: 400 });
    }
  }
  if (new Set(lines.map((l) => l.gr)).size !== lines.length) {
    return NextResponse.json({ error: "Each GR Number can appear only once per sale." }, { status: 400 });
  }
  lines.sort((a, b) => a.gr.localeCompare(b.gr)); // consistent lock order

  try {
    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.$queryRaw<{ id: string; sale_code: string }[]>`
        INSERT INTO sales (buyer_ref) VALUES (${buyerRef}) RETURNING id, sale_code
      `;

      for (const l of lines) {
        // atomic: only deducts if enough stock remains
        const upd = await tx.$queryRaw<{ id: string }[]>`
          UPDATE parcels SET quantity_sold = quantity_sold + ${l.qty}::numeric
          WHERE gr_number = ${l.gr} AND quantity_in - quantity_sold >= ${l.qty}::numeric
          RETURNING id
        `;
        if (upd.length === 0) {
          const p = await tx.$queryRaw<{ remaining: string }[]>`
            SELECT trim_scale(quantity_in - quantity_sold)::text AS remaining FROM parcels WHERE gr_number = ${l.gr}
          `;
          if (p.length === 0) throw new LineError(`GR Number "${l.gr}" not found.`, 404);
          throw new LineError(`Only ${p[0].remaining} remaining for ${l.gr}.`, 409);
        }
        await tx.$executeRaw`
          INSERT INTO outbound_entries (parcel_id, sale_id, quantity_sold)
          VALUES (${upd[0].id}, ${sale[0].id}, ${l.qty}::numeric)
        `;
      }
      return { saleCode: sale[0].sale_code, lines: lines.length };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof LineError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return NextResponse.json({ error: "Transaction failed." }, { status: 500 });
  }
}
