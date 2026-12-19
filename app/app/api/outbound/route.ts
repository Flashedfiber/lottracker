import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { firstZodError, outboundSchema } from "@/lib/schemas";

class LineError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.json().catch(() => ({}));
  const parsed = outboundSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: firstZodError(parsed.error) }, { status: 400 });
  }

  const {
    outboundParty: outboundPartyInput,
    buyerRef,
    soldDate: soldDateInput,
    lines: parsedLines,
  } = parsed.data;

  const lines = parsedLines
    .map((l) => ({ gr: l.grNumber, qty: l.quantity, rate: l.saleRate }))
    .sort((a, b) => a.gr.localeCompare(b.gr)); // consistent lock order

  let outboundPartyCanonical: string | null = null;
  if (outboundPartyInput) {
    const found = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM parties WHERE party_type = 'outbound' AND lower(name) = lower(${outboundPartyInput})
    `;
    if (found.length === 0) {
      return NextResponse.json(
        { error: `Outbound party "${outboundPartyInput}" is not in the party list. Add it on the Parties page first.` },
        { status: 400 }
      );
    }
    outboundPartyCanonical = found[0].name;
  }

  try {
    const soldDateVal = soldDateInput ? new Date(soldDateInput) : new Date();
    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.$queryRaw<{ id: string; sale_code: string }[]>`
        INSERT INTO sales (outbound_party_name, buyer_ref, sold_date)
        VALUES (${outboundPartyCanonical}, ${buyerRef || null}, ${soldDateVal})
        RETURNING id, sale_code
      `;

      const loggedLines: {
        gr: string;
        qty: string;
        rate: number | null;
        item: string;
        unit: string | null;
      }[] = [];

      for (const l of lines) {
        const upd = await tx.$queryRaw<{ id: string; item_description: string; primary_unit: string | null }[]>`
          UPDATE parcels SET quantity_sold = quantity_sold + ${l.qty}::numeric
          WHERE gr_number = ${l.gr} AND quantity_in - quantity_sold >= ${l.qty}::numeric
          RETURNING id, item_description, primary_unit
        `;
        if (upd.length === 0) {
          const p = await tx.$queryRaw<{ remaining: string }[]>`
            SELECT trim_scale(quantity_in - quantity_sold)::text AS remaining FROM parcels WHERE gr_number = ${l.gr}
          `;
          if (p.length === 0) throw new LineError(`GR Number "${l.gr}" not found.`, 404);
          throw new LineError(`Only ${p[0].remaining} remaining for ${l.gr}.`, 409);
        }

        const rateVal = l.rate !== "" ? l.rate : null;
        await tx.$executeRaw`
          INSERT INTO outbound_entries (parcel_id, sale_id, quantity_sold, sale_rate)
          VALUES (${upd[0].id}, ${sale[0].id}, ${l.qty}::numeric, ${rateVal}::numeric)
        `;

        loggedLines.push({
          gr: l.gr,
          qty: l.qty,
          rate: rateVal !== null ? Number(rateVal) : null,
          item: upd[0].item_description,
          unit: upd[0].primary_unit,
        });
      }

      const buyerLabel = [
        outboundPartyCanonical,
        buyerRef ? (outboundPartyCanonical ? `Ref: ${buyerRef}` : buyerRef) : null,
      ]
        .filter(Boolean)
        .join(" · ");

      const lineSummary = loggedLines
        .map(
          (x) =>
            `${x.gr} x ${x.qty}${x.unit ? ` ${x.unit}` : ""}${x.rate !== null ? ` @ ₹${x.rate}` : ""}`
        )
        .join(", ");

      await logChange(tx, {
        action: "SALE_CREATED",
        entityType: "sale",
        entityId: sale[0].id,
        entityRef: sale[0].sale_code,
        summary: `Logged sale ${sale[0].sale_code} (${buyerLabel}${soldDateInput ? ` · Date: ${soldDateInput}` : ""}) — ${lines.length} item${lines.length > 1 ? "s" : ""}: ${lineSummary}`,
        details: {
          sale_code: sale[0].sale_code,
          outbound_party_name: outboundPartyCanonical,
          buyer_ref: buyerRef || null,
          sold_date: soldDateVal.toISOString(),
          lines: loggedLines,
        },
      });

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
