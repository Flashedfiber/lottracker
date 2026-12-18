"use client";

import { useEffect, useState } from "react";
import { StockRow, toDateInputValue } from "@/lib/stock";
import EditPasswordGate from "./EditPasswordGate";
import SearchableSelect from "./SearchableSelect";

type ItemOption = { name: string; default_unit: string | null };

export default function EditParcelModal({
  parcel,
  onClose,
  onSaved,
}: {
  parcel: StockRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [editPassword, setEditPassword] = useState<string | null>(null);
  const [grNumber, setGrNumber] = useState(parcel.gr_number);
  const [itemDescription, setItemDescription] = useState(parcel.item_description);
  const [partyName, setPartyName] = useState(parcel.party_name || "");
  const [billNumber, setBillNumber] = useState(parcel.bill_number || "");
  const [quantityIn, setQuantityIn] = useState(String(parcel.quantity_in));
  const [primaryUnit, setPrimaryUnit] = useState(parcel.primary_unit || "meters");
  const [unitQuantity, setUnitQuantity] = useState(
    parcel.unit_quantity !== null && parcel.unit_quantity !== undefined ? String(parcel.unit_quantity) : ""
  );
  const [purchaseRate, setPurchaseRate] = useState(
    parcel.purchase_rate !== null && parcel.purchase_rate !== undefined ? String(parcel.purchase_rate) : ""
  );
  const [receivedDate, setReceivedDate] = useState(toDateInputValue(parcel.received_date));

  const [items, setItems] = useState<ItemOption[]>([]);
  const [parties, setParties] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/items")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]));

    fetch("/api/parties?type=inbound")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) =>
        setParties(Array.isArray(data) ? data.filter((n): n is string => typeof n === "string") : [])
      )
      .catch(() => setParties([]));
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editPassword) return;
    setSaving(true);
    setError(null);

    const res = await fetch(`/api/parcels/${parcel.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-edit-password": editPassword,
      },
      body: JSON.stringify({
        grNumber,
        itemDescription,
        partyName,
        billNumber,
        quantityIn,
        primaryUnit,
        unitQuantity,
        purchaseRate,
        receivedDate,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (res.ok) {
      onSaved(`Parcel ${grNumber.trim()} updated.`);
      onClose();
    } else if (res.status === 403) {
      setEditPassword(null);
    } else {
      setError(data.error || "Failed to update parcel.");
    }
    setSaving(false);
  }

  if (!editPassword) {
    return (
      <EditPasswordGate
        title={`Unlock Edit — GR ${parcel.gr_number}`}
        description="Enter the edit password to modify this parcel's details."
        confirmLabel="Unlock Edit"
        onUnlocked={(pw) => setEditPassword(pw)}
        onClose={onClose}
      />
    );
  }

  const itemList = items.some((i) => i.name === itemDescription)
    ? items
    : [{ name: itemDescription, default_unit: primaryUnit }, ...items];

  const partyList = !partyName || parties.includes(partyName) ? parties : [partyName, ...parties];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border bg-surface text-ink p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">Edit Parcel</h2>
            <p className="text-xs text-muted">
              Already sold: {parcel.quantity_sold} {parcel.primary_unit}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-muted hover:text-ink px-2 py-1 rounded"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">GR Number</label>
            <input
              type="text"
              required
              value={grNumber}
              onChange={(e) => setGrNumber(e.target.value)}
              className="w-full border rounded-lg px-3 py-1.5"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Item</label>
            <SearchableSelect
              required
              options={itemList.map((item) => ({
                value: item.name,
                label: item.name,
                sublabel: item.default_unit || undefined,
              }))}
              value={itemDescription}
              onChange={setItemDescription}
              placeholder="Type or select item..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Party Name (optional)</label>
            <SearchableSelect
              options={partyList.map((party) => ({ value: party, label: party }))}
              value={partyName}
              onChange={setPartyName}
              placeholder="Type or select inbound supplier..."
              emptyLabel="No party"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Bill Number (optional)</label>
            <input
              type="text"
              value={billNumber}
              onChange={(e) => setBillNumber(e.target.value)}
              className="w-full border rounded-lg px-3 py-1.5"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Quantity In</label>
              <input
                type="number"
                required
                min={Math.max(0.01, Number(parcel.quantity_sold))}
                step="0.01"
                value={quantityIn}
                onChange={(e) => setQuantityIn(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Unit</label>
              <select
                required
                value={primaryUnit}
                onChange={(e) => setPrimaryUnit(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              >
                <option value="meters">Meters</option>
                <option value="pieces">Pieces</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Taka/Bales (optional)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={unitQuantity}
                onChange={(e) => setUnitQuantity(e.target.value)}
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Purchase Rate ₹ (optional)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={purchaseRate}
                onChange={(e) => setPurchaseRate(e.target.value)}
                placeholder="₹ per unit"
                className="w-full border rounded-lg px-3 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Received Date</label>
            <input
              type="date"
              required
              value={receivedDate}
              onChange={(e) => setReceivedDate(e.target.value)}
              className="w-full border rounded-lg px-3 py-1.5"
            />
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="border rounded-lg px-3 py-1.5 text-xs hover:bg-soft"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-accent text-accent-ink rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
