import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logChange } from "@/lib/changelog";
import { verifyEditRequest } from "@/lib/edit-auth";
import { getActorFromRequest } from "@/lib/session";

class PayParcelError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const paid = body.paid !== false;
  const paidDateRaw = typeof body.paidDate === "string" ? body.paidDate.trim() : "";
  const paymentNote = typeof body.paymentNote === "string" ? body.paymentNote.trim() : "";
  const applyToSameBill = Boolean(body.applyToSameBill);

  // Reversing / unmarking a paid bill requires the Edit Password.
  if (!paid) {
    const auth = verifyEditRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
  }

  if (paymentNote.length > 200) {
    return NextResponse.json({ error: "Payment note is too long (max 200 chars)." }, { status: 400 });
  }
  if (paid && paidDateRaw && Number.isNaN(new Date(paidDateRaw).getTime())) {
    return NextResponse.json({ error: "Invalid payment date." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const targetRows = await tx.$queryRaw<
        {
          id: string;
          gr_number: string;
          party_name: string | null;
          bill_number: string | null;
          is_active: boolean;
          paid_at: Date | null;
        }[]
      >`
        SELECT id, gr_number, party_name, bill_number,
               (quantity_in - quantity_sold > 0) AS is_active,
               paid_at
        FROM parcels
        WHERE id = ${id}
        FOR UPDATE
      `;

      if (targetRows.length === 0) {
        throw new PayParcelError("Parcel not found.", 404);
      }

      const target = targetRows[0];
      let targets = targetRows;

      if (paid && applyToSameBill && target.bill_number && target.bill_number.trim() !== "") {
        const sameBillRows = await tx.$queryRaw<
          {
            id: string;
            gr_number: string;
            party_name: string | null;
            bill_number: string | null;
            is_active: boolean;
            paid_at: Date | null;
          }[]
        >`
          SELECT id, gr_number, party_name, bill_number,
                 (quantity_in - quantity_sold > 0) AS is_active,
                 paid_at
          FROM parcels
          WHERE bill_number = ${target.bill_number}
            AND COALESCE(party_name, '') = COALESCE(${target.party_name}, '')
            AND (paid_at IS NULL OR id = ${id})
          ORDER BY gr_number
          FOR UPDATE
        `;
        if (sameBillRows.length > 0) {
          targets = sameBillRows;
        }
      }

      const targetIds = targets.map((t) => t.id);
      const grNumbers = targets.map((t) => t.gr_number);
      const settledCount = targets.filter((t) => !t.is_active).length;
      const pendingCount = targets.filter((t) => t.is_active).length;

      if (paid) {
        const paidAt = paidDateRaw ? new Date(paidDateRaw) : new Date();
        const noteVal = paymentNote || null;

        await tx.$executeRaw`
          UPDATE parcels
          SET paid_at = ${paidAt}, payment_note = ${noteVal}
          WHERE id = ANY(${targetIds}::text[])
        `;

        const billPart = target.bill_number ? ` (Bill ${target.bill_number})` : "";
        const partyPart = target.party_name ? ` — ${target.party_name}` : "";
        const notePart = noteVal ? ` · Note: ${noteVal}` : "";
        const destPart =
          settledCount === targets.length
            ? " [Moved to Settled Archive]"
            : pendingCount === targets.length
              ? " [Remains in Pending Stock until sold out]"
              : ` [${settledCount} moved to Settled Archive, ${pendingCount} still in Pending Stock]`;

        await logChange(tx, {
          action: "PARCEL_MARKED_PAID",
          entityType: "parcel",
          entityId: target.id,
          entityRef: grNumbers.length === 1 ? grNumbers[0] : `${grNumbers.length} GRs`,
          summary: `Marked paid: GR ${grNumbers.join(", ")}${billPart}${partyPart}${notePart}${destPart}`,
          details: {
            gr_numbers: grNumbers,
            bill_number: target.bill_number,
            party_name: target.party_name,
            paid_at: paidAt.toISOString(),
            payment_note: noteVal,
            settled_count: settledCount,
            pending_count: pendingCount,
          },
          actor: getActorFromRequest(req),
        });
      } else {
        await tx.$executeRaw`
          UPDATE parcels
          SET paid_at = NULL, payment_note = NULL
          WHERE id = ${id}
        `;

        await logChange(tx, {
          action: "PARCEL_MARKED_UNPAID",
          entityType: "parcel",
          entityId: target.id,
          entityRef: target.gr_number,
          summary: `Unmarked paid on GR ${target.gr_number}${target.bill_number ? ` (Bill ${target.bill_number})` : ""} — restored to normal Dashboard`,
          details: {
            gr_number: target.gr_number,
            bill_number: target.bill_number,
            party_name: target.party_name,
          },
          actor: getActorFromRequest(req),
        });
      }

      return {
        paid,
        updatedCount: targets.length,
        settledCount,
        pendingCount,
        grNumbers,
        billNumber: target.bill_number,
      };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    if (err instanceof PayParcelError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return NextResponse.json({ error: "Failed to update payment status." }, { status: 500 });
  }
}
