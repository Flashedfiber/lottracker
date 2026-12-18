import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { verifyEditRequest } from "@/lib/edit-auth";

const QTY = /^\d+(\.\d{1,2})?$/;

class SaleEditError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type LinePatch = {
  lineId?: string;
  quantity?: string | number;
  saleRate?: string | number | null;
};

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = verifyEditRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const saleCode = String(body.saleCode ?? "").trim().toUpperCase();
  const outboundPartyInput = typeof body.outboundParty === "string" ? body.outboundParty.trim() : "";
  const buyerRef = String(body.buyerRef ?? "").trim();
  const soldDate = body.soldDate ? String(body.soldDate).trim() : "";
  const rawLines: LinePatch[] = Array.isArray(body.lines) ? body.lines : [];

  if (!saleCode) {
    return NextResponse.json({ error: "Sale Code is required." }, { status: 400 });
  }
  if (!outboundPartyInput && !buyerRef) {
    return NextResponse.json(
      { error: "Select an Outbound Party or enter a Buyer / Invoice Ref." },
      { status: 400 }
    );
  }
  if (!soldDate || Number.isNaN(new Date(soldDate).getTime())) {
    return NextResponse.json({ error: "Valid sale date is required." }, { status: 400 });
  }

  const lineUpdates = rawLines.map((l) => ({
    lineId: String(l.lineId ?? "").trim(),
    qty: String(l.quantity ?? "").trim(),
    hasRate: l.saleRate !== undefined,
    rate: l.saleRate !== undefined && l.saleRate !== null ? String(l.saleRate).trim() : "",
  }));

  for (const l of lineUpdates) {
    if (!l.lineId) {
      return NextResponse.json({ error: "Invalid sale line ID." }, { status: 400 });
    }
    if (!QTY.test(l.qty) || Number(l.qty) <= 0) {
      return NextResponse.json({ error: "Each line quantity must be greater than 0 (max 2 decimals)." }, { status: 400 });
    }
    if (l.hasRate && l.rate !== "" && !QTY.test(l.rate)) {
      return NextResponse.json({ error: "Invalid sale rate (max 2 decimals)." }, { status: 400 });
    }
  }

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
    await prisma.$transaction(async (tx) => {
      const existingSale = await tx.$queryRaw<
        {
          id: string;
          sale_code: string;
          outbound_party_name: string | null;
          buyer_ref: string | null;
          sold_date: Date;
          voided_at: Date | null;
        }[]
      >`
        SELECT id, sale_code, outbound_party_name, buyer_ref, sold_date, voided_at
        FROM sales
        WHERE id = ${id}
        FOR UPDATE
      `;
      if (existingSale.length === 0) {
        throw new SaleEditError("Sale not found.", 404);
      }
      const prev = existingSale[0];
      const isVoided = Boolean(prev.voided_at);
      const nextSoldDate = new Date(soldDate);

      await tx.$executeRaw`
        UPDATE sales
        SET sale_code = ${saleCode},
            outbound_party_name = ${outboundPartyCanonical},
            buyer_ref = ${buyerRef || null},
            sold_date = ${nextSoldDate}
        WHERE id = ${id}
      `;

      const lineChangeDescriptions: string[] = [];
      const lineChangesDetail: { gr_number: string; before: string; after: string; field: string }[] = [];

      if (lineUpdates.length > 0) {
        const currentLines = await tx.$queryRaw<
          { id: string; parcel_id: string; quantity_sold: string; sale_rate: string | null; gr_number: string }[]
        >`
          SELECT o.id, o.parcel_id,
                 trim_scale(o.quantity_sold)::text AS quantity_sold,
                 trim_scale(o.sale_rate)::text AS sale_rate,
                 p.gr_number
          FROM outbound_entries o
          JOIN parcels p ON p.id = o.parcel_id
          WHERE o.sale_id = ${id}
          ORDER BY p.gr_number
        `;

        const currentById = new Map(currentLines.map((c) => [c.id, c]));
        const changedQtyLines: {
          lineId: string;
          parcelId: string;
          grNumber: string;
          oldQty: number;
          oldQtyStr: string;
          newQty: string;
        }[] = [];

        for (const u of lineUpdates) {
          const cur = currentById.get(u.lineId);
          if (!cur) {
            throw new SaleEditError("One or more sale lines were not found on this sale.", 400);
          }
          const oldH = Math.round(Number(cur.quantity_sold) * 100);
          const newH = Math.round(Number(u.qty) * 100);
          if (oldH !== newH) {
            changedQtyLines.push({
              lineId: u.lineId,
              parcelId: cur.parcel_id,
              grNumber: cur.gr_number,
              oldQty: Number(cur.quantity_sold),
              oldQtyStr: cur.quantity_sold,
              newQty: u.qty,
            });
          }

          if (u.hasRate) {
            const oldRateNum = cur.sale_rate !== null ? Number(cur.sale_rate) : null;
            const nextRateNum = u.rate !== "" ? Number(u.rate) : null;
            if (oldRateNum !== nextRateNum) {
              const rateSqlVal = u.rate !== "" ? u.rate : null;
              await tx.$executeRaw`
                UPDATE outbound_entries SET sale_rate = ${rateSqlVal}::numeric WHERE id = ${u.lineId}
              `;
              lineChangeDescriptions.push(`GR ${cur.gr_number} rate ${cur.sale_rate ?? "none"} -> ${u.rate || "none"}`);
              lineChangesDetail.push({
                gr_number: cur.gr_number,
                field: "sale_rate",
                before: cur.sale_rate ?? "none",
                after: u.rate || "none",
              });
            }
          }
        }

        if (changedQtyLines.length > 0) {
          if (isVoided) {
            throw new SaleEditError("Voided sale: line quantities are locked.", 409);
          }

          const parcelIds = Array.from(new Set(changedQtyLines.map((c) => c.parcelId)));
          const lockedParcels = await tx.$queryRaw<
            { id: string; gr_number: string; quantity_in: string; quantity_sold: string }[]
          >`
            SELECT id, gr_number,
                   trim_scale(quantity_in)::text AS quantity_in,
                   trim_scale(quantity_sold)::text AS quantity_sold
            FROM parcels
            WHERE id = ANY(${parcelIds}::text[])
            ORDER BY gr_number
            FOR UPDATE
          `;
          const parcelMap = new Map(lockedParcels.map((p) => [p.id, p]));

          const deltaByParcel = new Map<string, number>();
          for (const ch of changedQtyLines) {
            const deltaH = Math.round(Number(ch.newQty) * 100) - Math.round(ch.oldQty * 100);
            deltaByParcel.set(ch.parcelId, (deltaByParcel.get(ch.parcelId) || 0) + deltaH);
          }

          for (const [parcelId, deltaH] of deltaByParcel.entries()) {
            const p = parcelMap.get(parcelId);
            if (!p) throw new SaleEditError("Parcel not found.", 404);
            const inH = Math.round(Number(p.quantity_in) * 100);
            const soldH = Math.round(Number(p.quantity_sold) * 100);
            const nextSoldH = soldH + deltaH;
            if (nextSoldH > inH) {
              const avail = (inH - soldH) / 100;
              throw new SaleEditError(
                `Not enough stock on ${p.gr_number} (only ${avail} additional available).`,
                409
              );
            }
            if (nextSoldH < 0) {
              throw new SaleEditError(`Invalid stock adjustment for ${p.gr_number}.`, 409);
            }
            const nextSoldStr = (nextSoldH / 100).toFixed(2);
            await tx.$executeRaw`
              UPDATE parcels SET quantity_sold = ${nextSoldStr}::numeric WHERE id = ${parcelId}
            `;
          }

          for (const ch of changedQtyLines) {
            await tx.$executeRaw`
              UPDATE outbound_entries SET quantity_sold = ${ch.newQty}::numeric WHERE id = ${ch.lineId}
            `;
            lineChangeDescriptions.push(`GR ${ch.grNumber} qty ${ch.oldQtyStr} -> ${ch.newQty}`);
            lineChangesDetail.push({
              gr_number: ch.grNumber,
              field: "quantity_sold",
              before: ch.oldQtyStr,
              after: ch.newQty,
            });
          }
        }
      }

      const diffs: string[] = [];
      if (prev.sale_code !== saleCode) diffs.push(`code ${prev.sale_code} -> ${saleCode}`);
      if ((prev.outbound_party_name || null) !== outboundPartyCanonical) {
        diffs.push(`buyer_party ${prev.outbound_party_name || "none"} -> ${outboundPartyCanonical || "none"}`);
      }
      if ((prev.buyer_ref || null) !== (buyerRef || null)) {
        diffs.push(`ref ${prev.buyer_ref || "none"} -> ${buyerRef || "none"}`);
      }
      const prevDateStr = prev.sold_date.toISOString().slice(0, 10);
      const nextDateStr = nextSoldDate.toISOString().slice(0, 10);
      if (prevDateStr !== nextDateStr) {
        diffs.push(`sold_date ${prevDateStr} -> ${nextDateStr}`);
      }
      diffs.push(...lineChangeDescriptions);

      await logChange(tx, {
        action: "SALE_UPDATED",
        entityType: "sale",
        entityId: id,
        entityRef: saleCode,
        summary:
          diffs.length > 0
            ? `Edited sale ${saleCode}: ${diffs.join("; ")}`
            : `Saved sale ${saleCode} (no field changes)`,
        details: {
          changes: diffs,
          before: {
            sale_code: prev.sale_code,
            outbound_party_name: prev.outbound_party_name,
            buyer_ref: prev.buyer_ref,
            sold_date: prevDateStr,
          },
          after: {
            sale_code: saleCode,
            outbound_party_name: outboundPartyCanonical,
            buyer_ref: buyerRef || null,
            sold_date: nextDateStr,
          },
          line_changes: lineChangesDetail,
        },
      });
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof SaleEditError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const pgErr = err as { code?: string; meta?: { code?: string } };
    if (pgErr?.code === "P2002" || pgErr?.code === "23505" || pgErr?.meta?.code === "23505") {
      return NextResponse.json({ error: `Sale Code "${saleCode}" already exists.` }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to update sale." }, { status: 500 });
  }
}
