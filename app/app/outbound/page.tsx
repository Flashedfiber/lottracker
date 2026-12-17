"use client";

import { useEffect, useState } from "react";

type ActiveParcel = {
  gr_number: string;
  item_description: string;
  quantity_remaining: number;
  primary_unit: string | null;
  party_name: string | null;
  bill_number: string | null;
};

type Line = { item: string; party: string; text: string; gr: string; qty: string };
const emptyLine = (): Line => ({ item: "", party: "", text: "", gr: "", qty: "" });

export default function OutboundPage() {
  const [parcels, setParcels] = useState<ActiveParcel[]>([]);
  const [outboundParties, setOutboundParties] = useState<string[]>([]);
  const [outboundParty, setOutboundParty] = useState("");
  const [buyerRef, setBuyerRef] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function loadParcels() {
    const res = await fetch("/api/parcels/active");
    if (res.ok) setParcels(await res.json());
  }

  useEffect(() => {
    let active = true;
    fetch("/api/parcels/active")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: ActiveParcel[]) => {
        if (active) setParcels(data);
      })
      .catch(() => {});

    fetch("/api/parties?type=outbound")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (active) {
          setOutboundParties(
            Array.isArray(data) ? data.filter((n): n is string => typeof n === "string") : []
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest("[data-combo]")) setOpenIdx(null);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const supplierNames = Array.from(
    new Set(parcels.map((p) => p.party_name).filter((n): n is string => !!n))
  ).sort((a, b) => a.localeCompare(b));
  const itemNames = Array.from(new Set(parcels.map((p) => p.item_description))).sort((a, b) =>
    a.localeCompare(b)
  );

  const chosen = new Set(lines.map((l) => l.gr).filter(Boolean));

  function optionsFor(i: number) {
    const q = lines[i].text.trim().toLowerCase();
    return parcels.filter((p) => {
      if (chosen.has(p.gr_number) && lines[i].gr !== p.gr_number) return false;
      if (lines[i].item && p.item_description !== lines[i].item) return false;
      if (lines[i].party && p.party_name !== lines[i].party) return false;
      if (!q) return true;
      return (
        p.gr_number.toLowerCase().includes(q) ||
        p.item_description.toLowerCase().includes(q) ||
        (p.bill_number || "").toLowerCase().includes(q)
      );
    });
  }

  const ready =
    (outboundParty.trim() !== "" || buyerRef.trim() !== "") &&
    lines.every((l) => l.gr && l.qty);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const res = await fetch("/api/outbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outboundParty,
        buyerRef,
        lines: lines.map((l) => ({ grNumber: l.gr, quantity: l.qty })),
      }),
    });
    const data = await res.json();

    if (res.ok) {
      setMessage({
        type: "success",
        text: `Sale ${data.saleCode} logged (${data.lines} item${data.lines > 1 ? "s" : ""}).`,
      });
      setOutboundParty("");
      setBuyerRef("");
      setLines([emptyLine()]);
      setOpenIdx(null);
      loadParcels();
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Outbound Sale</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">
            Outbound Party <span className="text-muted font-normal">(buyer, optional)</span>
          </label>
          <select
            value={outboundParty}
            onChange={(e) => setOutboundParty(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
          >
            <option value="">Select outbound party</option>
            {outboundParties.map((party) => (
              <option key={party} value={party}>
                {party}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            Not listed?{" "}
            <a href="/parties?type=outbound" className="underline">
              Add a new outbound party
            </a>{" "}
            first.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Invoice / Buyer Ref{" "}
            <span className="text-muted font-normal">
              ({outboundParty ? "optional" : "required if no party selected"})
            </span>
          </label>
          <input
            type="text"
            required={!outboundParty}
            value={buyerRef}
            onChange={(e) => setBuyerRef(e.target.value)}
            placeholder="e.g. Inv 388 or reference note"
            className="w-full border rounded-lg px-3 py-2"
          />
        </div>

        {lines.map((line, i) => {
          const p = parcels.find((x) => x.gr_number === line.gr);
          const opts = openIdx === i ? optionsFor(i) : [];
          return (
            <div key={i} className="border rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted">Item {i + 1}</span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLines((ls) => ls.filter((_, idx) => idx !== i));
                      setOpenIdx(null);
                    }}
                    className="text-xs text-danger hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Item</label>
                <select
                  value={line.item}
                  onChange={(e) => {
                    update(i, { item: e.target.value, gr: "", text: "" });
                    setOpenIdx(null);
                  }}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="">All items</option>
                  {itemNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Supplier Party</label>
                <select
                  value={line.party}
                  onChange={(e) => {
                    update(i, { party: e.target.value, gr: "", text: "" });
                    setOpenIdx(null);
                  }}
                  className="w-full border rounded-lg px-3 py-2"
                >
                  <option value="">All suppliers</option>
                  {supplierNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div data-combo className="relative">
                <label className="block text-sm font-medium mb-1">GR Number</label>
                <input
                  type="text"
                  required
                  value={line.text}
                  onChange={(e) => {
                    update(i, { text: e.target.value, gr: "" });
                    setOpenIdx(i);
                  }}
                  onFocus={() => setOpenIdx(i)}
                  placeholder="Type to search GR Number, Item, or Bill No..."
                  className="w-full border rounded-lg px-3 py-2"
                  autoComplete="off"
                />
                {openIdx === i && opts.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full bg-menu border rounded-lg max-h-60 overflow-y-auto shadow-lg">
                    {opts.map((o) => (
                      <li
                        key={o.gr_number}
                        onClick={() => {
                          update(i, { gr: o.gr_number, text: o.gr_number });
                          setOpenIdx(null);
                        }}
                        className="px-3 py-2 cursor-pointer hover:bg-soft text-sm border-b last:border-b-0"
                      >
                        <div>
                          <span className="font-medium">{o.gr_number}</span> — {o.item_description}{" "}
                          <span className="text-muted">
                            ({o.quantity_remaining} {o.primary_unit} remaining)
                          </span>
                        </div>
                        {(o.party_name || o.bill_number) && (
                          <div className="text-xs text-subtle mt-0.5">
                            {o.party_name && <span>{o.party_name}</span>}
                            {o.party_name && o.bill_number && <span> · </span>}
                            {o.bill_number && <span>Bill: {o.bill_number}</span>}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {openIdx === i && line.text && opts.length === 0 && (
                  <div className="absolute z-20 mt-1 w-full bg-menu border rounded-lg px-3 py-2 text-sm text-muted">
                    No matching GR numbers in stock.
                  </div>
                )}
              </div>

              {p && (
                <p className="text-sm text-subtle">
                  <span className="font-medium">{p.item_description}</span>
                  {p.party_name ? ` · ${p.party_name}` : ""} · Available:{" "}
                  <span className="font-medium">{p.quantity_remaining}</span> {p.primary_unit}
                </p>
              )}

              <div>
                <label className="block text-sm font-medium mb-1">Quantity Sold</label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  max={p?.quantity_remaining}
                  value={line.qty}
                  onChange={(e) => update(i, { qty: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setLines((ls) => [...ls, emptyLine()])}
          className="w-full border rounded-lg py-2 text-sm font-medium hover:bg-soft transition-colors"
        >
          + Add another item
        </button>

        <button
          type="submit"
          disabled={loading || !ready}
          className="w-full bg-accent text-accent-ink rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading ? "Processing..." : `Log Sale (${lines.length} item${lines.length > 1 ? "s" : ""})`}
        </button>
      </form>

      {message && (
        <p className={`mt-4 text-sm ${message.type === "success" ? "text-ok" : "text-danger"}`}>
          {message.text}
        </p>
      )}
    </main>
  );
}
