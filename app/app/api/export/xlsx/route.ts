import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { SaleRow, StockRow, dateKeyInOffset, isSettledRow, toHundredths } from "@/lib/stock";

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F172A" },
  };
  row.alignment = { vertical: "middle" };
  row.height = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

function autoWidth(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((col) => {
    let maxLen = 10;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const val = cell.value === null || cell.value === undefined ? "" : String(cell.value);
      maxLen = Math.max(maxLen, Math.min(val.length + 3, 42));
    });
    col.width = maxLen;
  });
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const includeRates = sp.get("rates") === "1";
  const rawTz = Number(sp.get("tz") ?? "-330");
  const tzOffset = Number.isFinite(rawTz) && Math.abs(rawTz) <= 840 ? Math.trunc(rawTz) : -330;

  const [stock, sales] = await Promise.all([
    prisma.$queryRaw<StockRow[]>`
      SELECT
        id, gr_number, item_description, received_date,
        quantity_in, primary_unit, quantity_sold,
        (quantity_in - quantity_sold) AS quantity_remaining,
        unit_quantity, quantity_unit, party_name, bill_number,
        CASE WHEN quantity_in - quantity_sold > 0 THEN true ELSE false END AS is_active,
        paid_at, payment_note, purchase_rate
      FROM parcels
      ORDER BY received_date DESC
    `,
    prisma.$queryRaw<SaleRow[]>`
      SELECT s.id AS sale_id, o.id AS line_id, s.sale_code, s.outbound_party_name, s.buyer_ref,
             s.sold_date, s.voided_at,
             trim_scale(o.quantity_sold)::text AS quantity_sold,
             trim_scale(o.sale_rate)::text AS sale_rate,
             p.gr_number, p.item_description, p.party_name, p.bill_number, p.primary_unit
      FROM outbound_entries o
      JOIN sales s ON s.id = o.sale_id
      JOIN parcels p ON p.id = o.parcel_id
      ORDER BY s.created_at DESC, s.sale_code DESC, o.created_at, p.gr_number
    `,
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Lot Tracker";
  wb.created = new Date();

  const pending = stock.filter((s) => s.is_active);
  const settled = stock.filter((s) => isSettledRow(s));

  // 1. Pending Stock
  const pendingSheet = wb.addWorksheet("Pending Stock");
  pendingSheet.columns = [
    { header: "GR Number", key: "gr" },
    { header: "Item", key: "item" },
    { header: "Supplier Party", key: "party" },
    { header: "Bill No", key: "bill" },
    { header: "Received Date", key: "received" },
    { header: "Qty In", key: "qty_in" },
    { header: "Qty Sold", key: "qty_sold" },
    { header: "Remaining", key: "remaining" },
    { header: "Unit", key: "unit" },
    { header: "Taka/Bales", key: "tb" },
    { header: "Bill Paid", key: "paid" },
    ...(includeRates
      ? [
          { header: "Purchase Rate (₹)", key: "rate" },
          { header: "Stock Value (₹)", key: "value" },
        ]
      : []),
  ];
  for (const r of pending) {
    const remNum = toHundredths(r.quantity_remaining) / 100;
    const rateNum = r.purchase_rate !== null && r.purchase_rate !== undefined ? Number(r.purchase_rate) : null;
    pendingSheet.addRow({
      gr: r.gr_number,
      item: r.item_description,
      party: r.party_name || "",
      bill: r.bill_number || "",
      received: dateKeyInOffset(r.received_date, tzOffset),
      qty_in: toHundredths(r.quantity_in) / 100,
      qty_sold: toHundredths(r.quantity_sold) / 100,
      remaining: remNum,
      unit: r.primary_unit || "",
      tb: r.unit_quantity !== null && r.unit_quantity !== undefined ? Number(r.unit_quantity) : "",
      paid: r.paid_at ? dateKeyInOffset(r.paid_at, tzOffset) : "Unpaid",
      ...(includeRates
        ? {
            rate: rateNum !== null ? rateNum : "",
            value: rateNum !== null ? Math.round(remNum * rateNum * 100) / 100 : "",
          }
        : {}),
    });
  }
  styleHeader(pendingSheet);
  autoWidth(pendingSheet);

  // 2. Sales
  const salesSheet = wb.addWorksheet("Sales");
  salesSheet.columns = [
    { header: "Sale Code", key: "code" },
    { header: "Sale Date", key: "date" },
    { header: "GR Number", key: "gr" },
    { header: "Item", key: "item" },
    { header: "Supplier Party", key: "supplier" },
    { header: "Bill No", key: "bill" },
    { header: "Qty Sold", key: "qty" },
    { header: "Unit", key: "unit" },
    { header: "Buyer Party", key: "buyer" },
    { header: "Invoice / Ref", key: "ref" },
    { header: "Status", key: "status" },
    ...(includeRates
      ? [
          { header: "Sale Rate (₹)", key: "rate" },
          { header: "Line Amount (₹)", key: "amount" },
        ]
      : []),
  ];
  for (const s of sales) {
    const qtyNum = toHundredths(s.quantity_sold) / 100;
    const rateNum = s.sale_rate !== null && s.sale_rate !== undefined ? Number(s.sale_rate) : null;
    salesSheet.addRow({
      code: s.sale_code,
      date: dateKeyInOffset(s.sold_date, tzOffset),
      gr: s.gr_number,
      item: s.item_description,
      supplier: s.party_name || "",
      bill: s.bill_number || "",
      qty: qtyNum,
      unit: s.primary_unit || "",
      buyer: s.outbound_party_name || "",
      ref: s.buyer_ref || "",
      status: s.voided_at ? "Voided" : "Active",
      ...(includeRates
        ? {
            rate: rateNum !== null ? rateNum : "",
            amount: rateNum !== null && !s.voided_at ? Math.round(qtyNum * rateNum * 100) / 100 : "",
          }
        : {}),
    });
  }
  styleHeader(salesSheet);
  autoWidth(salesSheet);

  // 3. Item Summary (split by Item + Unit so meters & pieces never mix)
  const itemSheet = wb.addWorksheet("Item Summary");
  itemSheet.columns = [
    { header: "Item", key: "item" },
    { header: "Unit", key: "unit" },
    { header: "Active GRs", key: "active_grs" },
    { header: "Total GRs", key: "total_grs" },
    { header: "Total Received", key: "in_qty" },
    { header: "Total Sold", key: "sold_qty" },
    { header: "Remaining", key: "rem_qty" },
    { header: "Sell-Through %", key: "sell_pct" },
    ...(includeRates ? [{ header: "Remaining Value (₹)", key: "value" }] : []),
  ];
  const itemMap = new Map<
    string,
    { item: string; unit: string; active: number; total: number; inH: number; soldH: number; remH: number; val: number; hasVal: boolean }
  >();
  for (const r of stock) {
    const unit = r.primary_unit || "unknown";
    const k = `${r.item_description}__${unit}`;
    const cur = itemMap.get(k) ?? {
      item: r.item_description,
      unit,
      active: 0,
      total: 0,
      inH: 0,
      soldH: 0,
      remH: 0,
      val: 0,
      hasVal: false,
    };
    cur.total += 1;
    if (r.is_active) cur.active += 1;
    cur.inH += toHundredths(r.quantity_in);
    cur.soldH += toHundredths(r.quantity_sold);
    cur.remH += toHundredths(r.quantity_remaining);
    if (r.is_active && r.purchase_rate !== null && r.purchase_rate !== undefined) {
      cur.val += (toHundredths(r.quantity_remaining) / 100) * Number(r.purchase_rate);
      cur.hasVal = true;
    }
    itemMap.set(k, cur);
  }
  for (const m of Array.from(itemMap.values()).sort((a, b) => b.remH - a.remH || a.item.localeCompare(b.item))) {
    itemSheet.addRow({
      item: m.item,
      unit: m.unit,
      active_grs: m.active,
      total_grs: m.total,
      in_qty: m.inH / 100,
      sold_qty: m.soldH / 100,
      rem_qty: m.remH / 100,
      sell_pct: m.inH > 0 ? Math.round((m.soldH / m.inH) * 1000) / 10 : 0,
      ...(includeRates ? { value: m.hasVal ? Math.round(m.val * 100) / 100 : "" } : {}),
    });
  }
  styleHeader(itemSheet);
  autoWidth(itemSheet);

  // 4. Supplier Summary (split by Supplier + Unit)
  const supSheet = wb.addWorksheet("Supplier Summary");
  supSheet.columns = [
    { header: "Supplier Party", key: "party" },
    { header: "Unit", key: "unit" },
    { header: "Active GRs", key: "active_grs" },
    { header: "Total GRs", key: "total_grs" },
    { header: "Unpaid GRs", key: "unpaid_grs" },
    { header: "Total Received", key: "in_qty" },
    { header: "Total Sold", key: "sold_qty" },
    { header: "Remaining", key: "rem_qty" },
    { header: "Sell-Through %", key: "sell_pct" },
    ...(includeRates ? [{ header: "Remaining Value (₹)", key: "value" }] : []),
  ];
  const supMap = new Map<
    string,
    { party: string; unit: string; active: number; total: number; unpaid: number; inH: number; soldH: number; remH: number; val: number; hasVal: boolean }
  >();
  for (const r of stock) {
    const party = r.party_name || "(No supplier)";
    const unit = r.primary_unit || "unknown";
    const k = `${party}__${unit}`;
    const cur = supMap.get(k) ?? {
      party,
      unit,
      active: 0,
      total: 0,
      unpaid: 0,
      inH: 0,
      soldH: 0,
      remH: 0,
      val: 0,
      hasVal: false,
    };
    cur.total += 1;
    if (r.is_active) cur.active += 1;
    if (!r.paid_at) cur.unpaid += 1;
    cur.inH += toHundredths(r.quantity_in);
    cur.soldH += toHundredths(r.quantity_sold);
    cur.remH += toHundredths(r.quantity_remaining);
    if (r.is_active && r.purchase_rate !== null && r.purchase_rate !== undefined) {
      cur.val += (toHundredths(r.quantity_remaining) / 100) * Number(r.purchase_rate);
      cur.hasVal = true;
    }
    supMap.set(k, cur);
  }
  for (const m of Array.from(supMap.values()).sort((a, b) => b.remH - a.remH || a.party.localeCompare(b.party))) {
    supSheet.addRow({
      party: m.party,
      unit: m.unit,
      active_grs: m.active,
      total_grs: m.total,
      unpaid_grs: m.unpaid,
      in_qty: m.inH / 100,
      sold_qty: m.soldH / 100,
      rem_qty: m.remH / 100,
      sell_pct: m.inH > 0 ? Math.round((m.soldH / m.inH) * 1000) / 10 : 0,
      ...(includeRates ? { value: m.hasVal ? Math.round(m.val * 100) / 100 : "" } : {}),
    });
  }
  styleHeader(supSheet);
  autoWidth(supSheet);

  // 5. Settled Bills
  const settledSheet = wb.addWorksheet("Settled Bills");
  settledSheet.columns = [
    { header: "GR Number", key: "gr" },
    { header: "Item", key: "item" },
    { header: "Supplier Party", key: "party" },
    { header: "Bill No", key: "bill" },
    { header: "Received Date", key: "received" },
    { header: "Qty In", key: "qty_in" },
    { header: "Unit", key: "unit" },
    { header: "Paid Date", key: "paid_at" },
    { header: "Payment Note", key: "note" },
    ...(includeRates
      ? [
          { header: "Purchase Rate (₹)", key: "rate" },
          { header: "Bill Amount (₹)", key: "amount" },
        ]
      : []),
  ];
  for (const r of settled) {
    const qtyNum = toHundredths(r.quantity_in) / 100;
    const rateNum = r.purchase_rate !== null && r.purchase_rate !== undefined ? Number(r.purchase_rate) : null;
    settledSheet.addRow({
      gr: r.gr_number,
      item: r.item_description,
      party: r.party_name || "",
      bill: r.bill_number || "",
      received: dateKeyInOffset(r.received_date, tzOffset),
      qty_in: qtyNum,
      unit: r.primary_unit || "",
      paid_at: r.paid_at ? dateKeyInOffset(r.paid_at, tzOffset) : "",
      note: r.payment_note || "",
      ...(includeRates
        ? {
            rate: rateNum !== null ? rateNum : "",
            amount: rateNum !== null ? Math.round(qtyNum * rateNum * 100) / 100 : "",
          }
        : {}),
    });
  }
  styleHeader(settledSheet);
  autoWidth(settledSheet);

  const arrayBuffer = await wb.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const datePart = dateKeyInOffset(new Date().toISOString(), tzOffset);
  const filename = `lottracker_workbook_${datePart}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
