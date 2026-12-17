"use client";

import { useEffect, useState } from "react";
import { SaleRow, formatTotals, sumSalesByUnit } from "@/lib/stock";

export default function DispatchSlipModal({
  saleLines,
  onClose,
}: {
  saleLines: SaleRow[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const header = saleLines[0];
  const isVoided = Boolean(header.voided_at);
  const totals = sumSalesByUnit(saleLines, true);
  const formattedTotal = formatTotals(totals);
  const dateDisplay = new Date(header.sold_date).toLocaleDateString();

  const buyerDisplay =
    header.outbound_party_name && header.buyer_ref
      ? `${header.outbound_party_name} (${header.buyer_ref})`
      : header.outbound_party_name || header.buyer_ref || "—";

  function buildWhatsAppText(): string {
    const linesText = saleLines.map(
      (l, idx) =>
        `${idx + 1}. GR ${l.gr_number} — ${l.item_description}${
          l.party_name ? ` (${l.party_name})` : ""
        }: ${l.quantity_sold} ${l.primary_unit || ""}`.trim()
    );
    return [
      `*Dispatch Slip — ${header.sale_code}*${isVoided ? " [VOIDED]" : ""}`,
      `Date: ${dateDisplay}`,
      `Buyer / Ref: ${buyerDisplay}`,
      "",
      ...linesText,
      "",
      `*Total (${saleLines.length} item${saleLines.length > 1 ? "s" : ""}): ${formattedTotal}*`,
    ].join("\n");
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildWhatsAppText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4 print:static print:bg-white print:p-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border bg-surface text-ink p-5 shadow-2xl print:max-w-none print:max-h-none print:border-0 print:shadow-none print:bg-white print:text-black print:p-2">
        {/* Printable slip container */}
        <div id="dispatch-slip-print" className="space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-line pb-3 print:border-gray-300">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted print:text-gray-600">
                Lot Tracker · Dispatch Slip
              </p>
              <h2 className="text-xl font-semibold mt-0.5 flex items-center gap-2">
                {header.sale_code}
                {isVoided && (
                  <span className="rounded px-2 py-0.5 text-xs font-medium bg-[#f43f5e]/15 text-[#f43f5e]">
                    VOIDED
                  </span>
                )}
              </h2>
            </div>
            <div className="text-right text-xs">
              <p className="text-muted print:text-gray-600">Sale Date</p>
              <p className="font-medium">{dateDisplay}</p>
            </div>
          </div>

          <div className="text-xs flex flex-wrap justify-between gap-2 bg-soft/60 rounded-lg px-3 py-2 print:bg-gray-100">
            <div>
              <span className="text-muted print:text-gray-600">Buyer / Invoice Ref: </span>
              <span className="font-semibold">{buyerDisplay}</span>
            </div>
            <div>
              <span className="text-muted print:text-gray-600">Items: </span>
              <span className="font-semibold">{saleLines.length}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b text-left text-muted print:text-gray-600 print:border-gray-300">
                  <th className="py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-3">GR Number</th>
                  <th className="py-1.5 pr-3">Item</th>
                  <th className="py-1.5 pr-3">Party</th>
                  <th className="py-1.5 pr-3">Bill</th>
                  <th className="py-1.5 text-right">Qty</th>
                </tr>
              </thead>
              <tbody>
                {saleLines.map((line, idx) => (
                  <tr
                    key={line.line_id}
                    className="border-b border-line print:border-gray-200"
                  >
                    <td className="py-1.5 pr-2 text-muted">{idx + 1}</td>
                    <td className="py-1.5 pr-3 font-medium whitespace-nowrap">{line.gr_number}</td>
                    <td className="py-1.5 pr-3">{line.item_description}</td>
                    <td className="py-1.5 pr-3">{line.party_name || "—"}</td>
                    <td className="py-1.5 pr-3">{line.bill_number || "—"}</td>
                    <td className="py-1.5 text-right font-medium tabular-nums whitespace-nowrap">
                      {line.quantity_sold} {line.primary_unit}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={5} className="pt-2.5 pr-3 text-right">
                    Total
                  </td>
                  <td className="pt-2.5 text-right whitespace-nowrap tabular-nums">
                    {formattedTotal}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Non-print action buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 mt-4 border-t border-line print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="border rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-soft transition-colors"
            >
              {copied ? "Copied for WhatsApp!" : "Copy for WhatsApp"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="bg-accent text-accent-ink rounded-lg px-3.5 py-1.5 text-xs font-medium"
            >
              Print Slip
            </button>
            <a
              href={`/api/sales/export/pdf?saleId=${encodeURIComponent(header.sale_id)}&tz=${new Date().getTimezoneOffset()}`}
              className="border rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-soft transition-colors"
            >
              Download PDF
            </a>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border rounded-lg px-3 py-1.5 text-xs text-muted hover:text-ink hover:bg-soft"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
