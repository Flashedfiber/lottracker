import { NextRequest, NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  buildExportFilename,
  parseSalesFilterParams,
  queryFilteredSales,
} from "@/lib/sales-export";
import { dateKeyInOffset, formatTotals, sumSalesByUnit } from "@/lib/stock";

export async function GET(req: NextRequest) {
  const filters = parseSalesFilterParams(req.nextUrl.searchParams);
  const sales = await queryFilteredSales(filters);

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 36;

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text("Lot Tracker — Sales Report", marginX, 38);

  // Filter metadata line
  const filterParts: string[] = [];
  if (filters.from || filters.to) {
    filterParts.push(`Date: ${filters.from || "Start"} to ${filters.to || "Today"}`);
  } else {
    filterParts.push("Date: All time");
  }
  filterParts.push(`Status: ${filters.status ? filters.status.toUpperCase() : "ALL"}`);
  if (filters.q) {
    filterParts.push(`Search: "${filters.q}"`);
  }

  const generatedDate = dateKeyInOffset(new Date().toISOString(), filters.tzOffsetMinutes ?? 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`${filterParts.join("  |  ")}  |  Generated: ${generatedDate}`, marginX, 54);

  // Summary strip
  const distinctSales = new Set(sales.map((s) => s.sale_id)).size;
  const activeLines = sales.filter((s) => !s.voided_at).length;
  const voidedLines = sales.length - activeLines;
  const activeTotals = sumSalesByUnit(sales, false);
  const totalSummary = formatTotals(activeTotals);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, 64, pageWidth - marginX * 2, 28, 4, 4, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  const summaryText = [
    `Sales: ${distinctSales} (${sales.length} lines)`,
    `Active Sold Total: ${totalSummary}`,
    ...(voidedLines > 0 ? [`Voided Lines: ${voidedLines}`] : []),
  ].join("    •    ");
  doc.text(summaryText, marginX + 10, 81);

  const tableRows = sales.map((s) => {
    const buyerDisplay =
      s.outbound_party_name && s.buyer_ref
        ? `${s.outbound_party_name} (${s.buyer_ref})`
        : s.outbound_party_name || s.buyer_ref || "—";
    return [
      s.sale_code,
      dateKeyInOffset(s.sold_date, filters.tzOffsetMinutes ?? 0),
      s.gr_number,
      s.item_description,
      s.party_name || "—",
      s.bill_number || "—",
      `${s.quantity_sold} ${s.primary_unit || ""}`.trim(),
      buyerDisplay,
      s.voided_at ? "Voided" : "Active",
    ];
  });

  if (tableRows.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text("No sales match the selected filters.", marginX, 124);
  } else {
    autoTable(doc, {
      startY: 102,
      margin: { left: marginX, right: marginX, bottom: 32 },
      head: [["Code", "Date", "GR Number", "Item", "Party", "Bill", "Qty Sold", "Buyer / Ref", "Status"]],
      body: tableRows,
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 4,
        textColor: [17, 24, 39],
        lineColor: [226, 232, 240],
        lineWidth: 0.4,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 56 },
        1: { cellWidth: 62 },
        2: { cellWidth: 72 },
        6: { halign: "right", cellWidth: 76 },
        8: { cellWidth: 46 },
      },
      didParseCell(data) {
        if (data.section === "body") {
          const statusVal = tableRows[data.row.index]?.[8];
          if (statusVal === "Voided") {
            data.cell.styles.textColor = [148, 163, 184];
            data.cell.styles.fontStyle = "italic";
          }
        }
      },
    });
  }

  // Page numbers
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - marginX, pageHeight - 16, { align: "right" });
  }

  const pdfBytes = Buffer.from(doc.output("arraybuffer"));
  const filename = buildExportFilename("sales_report", "pdf", filters);

  return new NextResponse(pdfBytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
