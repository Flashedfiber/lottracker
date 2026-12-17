"use client";

import { useEffect, useState } from "react";

export default function InboundPage() {
  const [grNumber, setGrNumber] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [quantityIn, setQuantityIn] = useState("");
  const [primaryUnit, setPrimaryUnit] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [unitQuantity, setUnitQuantity] = useState("");
  const [partyName, setPartyName] = useState("");
  const [parties, setParties] = useState<string[]>([]);
  const [items, setItems] = useState<{ name: string; default_unit: string | null }[]>([]);
  const [billNumber, setBillNumber] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/parties?type=inbound")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setParties(Array.isArray(data) ? data.filter((name): name is string => typeof name === "string") : []))
      .catch(() => setParties([]));
  }, []);

  useEffect(() => {
    fetch("/api/items")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const res = await fetch("/api/inbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grNumber, itemDescription, quantityIn, primaryUnit, receivedDate, unitQuantity, partyName, billNumber }),
    });
    const data = await res.json();

    if (res.ok) {
      setMessage({ type: "success", text: `Parcel ${grNumber} logged (${quantityIn} ${primaryUnit}).` });
      setGrNumber("");
      setItemDescription("");
      setQuantityIn("");
      setPrimaryUnit("");
      setReceivedDate("");
      setUnitQuantity("");
      setPartyName("");
      setParties((current) =>
        partyName.trim() && !current.includes(partyName.trim())
          ? [...current, partyName.trim()].sort((a, b) => a.localeCompare(b))
          : current
      );
      setBillNumber("");
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Inbound Parcel</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1">GR Number</label>
          <input
            type="text"
            required
            value={grNumber}
            onChange={(e) => setGrNumber(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="e.g. GR-10234"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Party Name <span className="text-muted font-normal">(supplier, optional)</span></label>
          <select
            value={partyName}
            onChange={(e) => setPartyName(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
          >
            <option value="">No party</option>
            {parties.map((party) => (
              <option key={party} value={party}>{party}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            Not listed? <a href="/parties?type=inbound" className="underline">Add a new inbound party</a> first.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Bill Number <span className="text-muted font-normal">(optional)</span></label>
          <input
            type="text"
            value={billNumber}
            onChange={(e) => setBillNumber(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="e.g. INV-4521"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Item</label>
          <select
            required
            value={itemDescription}
            onChange={(e) => {
              const name = e.target.value;
              setItemDescription(name);
              const unit = items.find((i) => i.name === name)?.default_unit;
              if (unit) setPrimaryUnit(unit);
            }}
            className="w-full border rounded-lg px-3 py-2"
          >
            <option value="">Select item</option>
            {items.map((item) => (
              <option key={item.name} value={item.name}>{item.name}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted">
            Not listed? <a href="/items" className="underline">Add a new item</a> first.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium mb-1">Quantity (Meters/Pieces)</label>
            <input
              type="number"
              required
              min={0.01}
              step="0.01"
              value={quantityIn}
              onChange={(e) => setQuantityIn(e.target.value)}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Unit</label>
            <select
              required
              value={primaryUnit}
              onChange={(e) => setPrimaryUnit(e.target.value)}
              className="w-full border rounded-lg px-3 py-2"
            >
              <option value="">Select</option>
              <option value="meters">Meters</option>
              <option value="pieces">Pieces</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Taka/Bales Quantity <span className="text-muted font-normal">(optional)</span>
          </label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={unitQuantity}
            onChange={(e) => setUnitQuantity(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="e.g. 40"
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Received Date</label>
          <input
            type="date"
            value={receivedDate}
            onChange={(e) => setReceivedDate(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-accent text-accent-ink rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading ? "Saving..." : "Log Parcel"}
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
