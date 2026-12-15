"use client";

import { useEffect, useState } from "react";

type StockRow = {
  gr_number: string;
  item_description: string;
  received_date: string;
  quantity_in: number | string;
  primary_unit: string | null;
  quantity_sold: number | string;
  quantity_remaining: number | string;
  unit_quantity: number | string | null;
  quantity_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
  is_active: boolean;
};

type SaleRow = {
  sale_id: string;
  line_id: string;
  sale_code: string;
  gr_number: string;
  item_description: string;
  party_name: string | null;
  bill_number: string | null;
  quantity_sold: number;
  primary_unit: string | null;
  buyer_ref: string | null;
  sold_date: string;
  voided_at: string | null;
};

function StockTable({ rows, hideItem = false }: { rows: StockRow[]; hideItem?: boolean }) {
  return (
    <table className="w-full text-xs border-collapse">
      <thead>
        <tr className="border-b text-left text-muted">
          <th className="py-1.5 pr-3">GR Number</th>
          {!hideItem && <th className="py-1.5 pr-3">Item</th>}
          <th className="py-1.5 pr-3">Party</th>
          <th className="py-1.5 pr-3">Bill</th>
          <th className="py-1.5 pr-3">Received</th>
          <th className="py-1.5 pr-3 text-right">In</th>
          <th className="py-1.5 pr-3 text-right">Sold</th>
          <th className="py-1.5 pr-3 text-right">Remaining</th>
          <th className="py-1.5 pr-3">Taka/Bales</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.gr_number} className={`border-b border-line ${!row.is_active ? "text-subtle" : ""}`}>
            <td className="py-1 pr-3 font-medium">{row.gr_number}</td>
            {!hideItem && <td className="py-1 pr-3">{row.item_description}</td>}
            <td className="py-1 pr-3">{row.party_name || "—"}</td>
            <td className="py-1 pr-3">{row.bill_number || "—"}</td>
            <td className="py-1 pr-3 whitespace-nowrap">{new Date(row.received_date).toLocaleDateString()}</td>
            <td className="py-1 pr-3 text-right whitespace-nowrap">
              {row.quantity_in} <span className="text-subtle">{row.primary_unit}</span>
            </td>
            <td className="py-1 pr-3 text-right">{row.quantity_sold}</td>
            <td className="py-1 pr-3 text-right font-medium whitespace-nowrap">
              {row.quantity_remaining} <span className="text-subtle font-normal">{row.primary_unit}</span>
            </td>
            <td className="py-1 pr-3 whitespace-nowrap">
              {row.unit_quantity ? `${row.unit_quantity} T/B` : "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const SALES_PAGE_SIZE = 25;

// Sum remaining stock per unit in integer hundredths (Meters and Pieces can't be added together).
function sumByUnit(rows: StockRow[]) {
  return rows.reduce<Record<string, number>>((acc, s) => {
    const unit = s.primary_unit || "unknown";
    acc[unit] = (acc[unit] || 0) + Math.round(Number(s.quantity_remaining) * 100);
    return acc;
  }, {});
}

function formatTotals(totals: Record<string, number>) {
  const entries = Object.entries(totals);
  if (entries.length === 0) return "0";
  return entries.map(([unit, total]) => `${total / 100} ${unit}`).join(" + ");
}

const itemAnchor = (name: string) => "item-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export default function DashboardPage() {
  const [stock, setStock] = useState<StockRow[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [search, setSearch] = useState("");
  const [showSoldOut, setShowSoldOut] = useState(false);
  const [salesShown, setSalesShown] = useState(SALES_PAGE_SIZE);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidMessage, setVoidMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function loadStock() {
    const res = await fetch("/api/stock");
    const data = await res.json();
    setStock(data);
    setLastUpdated(new Date());
  }

  async function loadSales() {
    const res = await fetch("/api/sales");
    const data = await res.json();
    setSales(data);
  }

  useEffect(() => {
    loadStock();
    loadSales();
    const interval = setInterval(() => {
      loadStock();
      loadSales();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  async function handleVoid(id: string) {
    if (!confirm("Void this sale? Stock will be restored.")) return;
    setVoidingId(id);
    setVoidMessage(null);

    const res = await fetch(`/api/sales/${id}/void`, { method: "POST" });
    const data = await res.json();

    if (res.ok) {
      setVoidMessage({ type: "success", text: "Sale voided, stock restored." });
      loadStock();
      loadSales();
    } else {
      setVoidMessage({ type: "error", text: data.error });
    }
    setVoidingId(null);
  }

  const q = search.trim().toLowerCase();

  const filteredStock = stock.filter((s) => {
    if (!q) return true;
    return (
      s.gr_number.toLowerCase().includes(q) ||
      s.item_description.toLowerCase().includes(q) ||
      (s.bill_number || "").toLowerCase().includes(q) ||
      (s.party_name || "").toLowerCase().includes(q)
    );
  });

  const filteredSales = sales.filter((s) => {
    if (!q) return true;
    return (
      s.gr_number.toLowerCase().includes(q) ||
      s.item_description.toLowerCase().includes(q) ||
      (s.bill_number || "").toLowerCase().includes(q) ||
      (s.buyer_ref || "").toLowerCase().includes(q) ||
      (s.sale_code || "").toLowerCase().includes(q) ||
      (s.party_name || "").toLowerCase().includes(q)
    );
  });

  const pendingStock = filteredStock.filter((s) => s.is_active);
  const soldOutStock = filteredStock.filter((s) => !s.is_active);
  const visibleSales = filteredSales.slice(0, salesShown);
  const seenSales = new Set<string>();
  const firstLine = new Set<string>();
  for (const s of visibleSales) {
    if (!seenSales.has(s.sale_id)) {
      seenSales.add(s.sale_id);
      firstLine.add(s.line_id);
    }
  }

  // Totals split by unit, since Meters and Pieces can't be summed together
  const totalsByUnit = sumByUnit(pendingStock);

  // Pending stock grouped by item
  const pendingByItem = new Map<string, StockRow[]>();
  for (const s of pendingStock) {
    const list = pendingByItem.get(s.item_description) ?? [];
    list.push(s);
    pendingByItem.set(s.item_description, list);
  }
  const itemGroups = Array.from(pendingByItem.entries()).sort(([a], [b]) => a.localeCompare(b));

  return (
    <main className="max-w-5xl mx-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold">Stock Dashboard</h1>
        {lastUpdated && (
          <span className="text-xs text-muted">
            Updated {lastUpdated.toLocaleTimeString()}
          </span>
        )}
      </div>

      <div className="mb-3 flex gap-3">
        <input
          type="text"
          placeholder="Search by GR Number, Quality Name, Party, Bill No, or Buyer/Ref..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 border rounded-lg px-3 py-1.5 text-sm"
        />
        <a href="/api/stock/export"
          className="shrink-0 border rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-soft transition-colors"
        >
          Export CSV
        </a>
      </div>

      {/* Jump nav */}
      <div className="flex gap-4 mb-4 text-xs text-muted sticky top-14 bg-nav backdrop-blur py-2 z-[5] border-b">
        <a href="#pending" className="hover:text-ink">Pending ({pendingStock.length})</a>
        <a href="#soldout" className="hover:text-ink">Sold Out ({soldOutStock.length})</a>
        <a href="#sales" className="hover:text-ink">All Sales ({filteredSales.length})</a>
      </div>

      <div className="mb-3 p-3 border rounded-lg bg-panel text-panel-ink flex gap-8">
        <div>
          <p className="text-xs text-subtle">Pending GR Numbers</p>
          <p className="text-xl font-semibold">{pendingStock.length}</p>
        </div>
        <div>
          <p className="text-xs text-subtle">Remaining Stock</p>
          {Object.entries(totalsByUnit).length === 0 ? (
            <p className="text-xl font-semibold">0</p>
          ) : (
            <div className="flex gap-3">
              {Object.entries(totalsByUnit).map(([unit, total]) => (
                <p key={unit} className="text-xl font-semibold">
                  {total / 100} <span className="text-sm font-normal capitalize text-subtle">{unit}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {itemGroups.length > 0 && (
        <div className="mb-5 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {itemGroups.map(([name, rows]) => (
            <a
              key={name}
              href={`#${itemAnchor(name)}`}
              className="p-2.5 border rounded-lg bg-panel text-panel-ink hover:bg-panel-hover transition-colors"
            >
              <p className="text-xs text-subtle truncate">{name}</p>
              <p className="text-base font-semibold">{formatTotals(sumByUnit(rows))}</p>
              <p className="text-xs text-subtle">{rows.length} GR number{rows.length > 1 ? "s" : ""}</p>
            </a>
          ))}
        </div>
      )}

      <h2 id="pending" className="text-lg font-semibold mb-2 scroll-mt-28">
        Pending Stock <span className="text-sm font-normal text-subtle">({pendingStock.length})</span>
      </h2>
      <div className="overflow-x-auto mb-6">
        {itemGroups.map(([name, rows]) => (
          <section key={name} id={itemAnchor(name)} className="mb-6 scroll-mt-28">
            <div className="flex items-baseline justify-between border-b border-line-strong pb-1 mb-1">
              <h3 className="text-base font-semibold">{name}</h3>
              <span className="text-xs text-muted">
                {rows.length} GR · {formatTotals(sumByUnit(rows))} remaining
              </span>
            </div>
            <StockTable rows={rows} hideItem />
          </section>
        ))}
        {stock.length === 0 && (
          <p className="text-center text-muted py-6 text-sm">No parcels logged yet.</p>
        )}
        {stock.length > 0 && pendingStock.length === 0 && (
          <p className="text-center text-muted py-6 text-sm">
            {search ? `No pending matches for "${search}".` : "No pending stock — everything is sold out."}
          </p>
        )}
      </div>

      <button
        id="soldout"
        onClick={() => setShowSoldOut((v) => !v)}
        className="flex items-center gap-2 text-sm font-medium mb-2 text-muted hover:text-ink transition-colors scroll-mt-28"
      >
        <span>{showSoldOut ? "▼" : "▶"}</span>
        Sold Out ({soldOutStock.length})
      </button>
      {showSoldOut && (
        <div className="overflow-x-auto mb-6">
          <StockTable rows={soldOutStock} />
          {soldOutStock.length === 0 && (
            <p className="text-center text-muted py-6 text-sm">No sold-out GR numbers.</p>
          )}
        </div>
      )}

      <h2 id="sales" className="text-lg font-semibold mt-2 mb-2 scroll-mt-28">
        All Sales <span className="text-sm font-normal text-subtle">({filteredSales.length})</span>
      </h2>
      {voidMessage && (
        <p className={`mb-2 text-sm ${voidMessage.type === "success" ? "text-ok" : "text-danger"}`}>
          {voidMessage.text}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b text-left text-muted">
              <th className="py-1.5 pr-3">Code</th>
              <th className="py-1.5 pr-3">GR Number</th>
              <th className="py-1.5 pr-3">Item</th>
              <th className="py-1.5 pr-3">Party</th>
              <th className="py-1.5 pr-3">Bill</th>
              <th className="py-1.5 pr-3 text-right">Qty Sold</th>
              <th className="py-1.5 pr-3">Buyer/Ref</th>
              <th className="py-1.5 pr-3">Status</th>
              <th className="py-1.5 pr-3"></th>
            </tr>
          </thead>
          <tbody>
            {visibleSales.map((sale) => (
              <tr key={sale.line_id} className={`border-b border-line ${sale.voided_at ? "text-subtle line-through" : ""}`}>
                <td className="py-1 pr-3 text-muted whitespace-nowrap">{sale.sale_code}</td>
                <td className="py-1 pr-3 font-medium">{sale.gr_number}</td>
                <td className="py-1 pr-3">{sale.item_description}</td>
                <td className="py-1 pr-3">{sale.party_name || "—"}</td>
                <td className="py-1 pr-3">{sale.bill_number || "—"}</td>
                <td className="py-1 pr-3 text-right whitespace-nowrap">
                  {sale.quantity_sold} {sale.primary_unit}
                </td>
                <td className="py-1 pr-3">{sale.buyer_ref || "—"}</td>
                <td className="py-1 pr-3">{sale.voided_at ? "Voided" : "Active"}</td>
                <td className="py-1 pr-3">
                  {!sale.voided_at && firstLine.has(sale.line_id) && (
                    <button
                      onClick={() => handleVoid(sale.sale_id)}
                      disabled={voidingId === sale.sale_id}
                      className="text-danger hover:underline text-xs font-medium disabled:opacity-50"
                    >
                      {voidingId === sale.sale_id ? "Voiding..." : "Void"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {sales.length === 0 && (
          <p className="text-center text-muted py-6 text-sm">No sales logged yet.</p>
        )}
        {sales.length > 0 && filteredSales.length === 0 && (
          <p className="text-center text-muted py-6 text-sm">No matches for "{search}".</p>
        )}
        {filteredSales.length > salesShown && (
          <button
            onClick={() => setSalesShown((n) => n + SALES_PAGE_SIZE)}
            className="w-full text-center text-sm text-muted hover:text-ink py-3 border-t border-line"
          >
            Show {Math.min(SALES_PAGE_SIZE, filteredSales.length - salesShown)} more ({filteredSales.length - salesShown} remaining)
          </button>
        )}
      </div>
    </main>
  );
}
