"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { StockRow, toDateInputValue } from "@/lib/stock";
import { useItemsQuery, usePartiesQuery } from "@/lib/queries";
import SearchableSelect from "./SearchableSelect";
import { AppDialog } from "./ModalShell";
import { useEditMode } from "./EditModeProvider";

export default function EditParcelModal({
  parcel,
  onClose,
  onSaved,
}: {
  parcel: StockRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { editMode, openUnlockModal, handleEditAuthError } = useEditMode();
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

  const { data: items = [] } = useItemsQuery();
  const { data: parties = [] } = usePartiesQuery("inbound");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMode) {
      openUnlockModal();
      return;
    }
    if (!grNumber.trim()) {
      setError("GR Number is required.");
      return;
    }
    if (!partyName.trim()) {
      setError("Inbound Party Name is required.");
      return;
    }
    if (!billNumber.trim()) {
      setError("Bill Number is required.");
      return;
    }
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/parcels/${parcel.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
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
        setError(data.error || "Edit Mode expired. Unlock Edit Mode and save again.");
        handleEditAuthError(data.error);
      } else {
        setError(data.error || "Failed to update parcel.");
      }
    } catch {
      setError("Network error while updating parcel.");
    } finally {
      setSaving(false);
    }
  }

  const itemList = items.some((i) => i.name === itemDescription)
    ? items
    : [{ name: itemDescription, default_unit: primaryUnit }, ...items];

  const partyList = !partyName || parties.includes(partyName) ? parties : [partyName, ...parties];

  return (
    <AppDialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Edit Parcel"
      description={`Already sold: ${parcel.quantity_sold} ${parcel.primary_unit || ""}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">
              GR Number <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={grNumber}
              onChange={(e) => setGrNumber(e.target.value)}
              className="w-full border rounded-lg px-3 py-1.5"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Item <span className="text-danger">*</span>
            </label>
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
            <label className="block text-xs font-medium mb-1">
              Inbound Party <span className="text-danger">*</span>
            </label>
            <SearchableSelect
              required
              options={partyList.map((party) => ({ value: party, label: party }))}
              value={partyName}
              onChange={setPartyName}
              placeholder="Type or select inbound supplier..."
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              Bill Number <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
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

          {!editMode && (
            <div className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn flex items-center justify-between gap-2">
              <span>Edit Mode is locked. Unlock to save your changes.</span>
              <button
                type="button"
                onClick={openUnlockModal}
                className="inline-flex items-center gap-1 rounded-md border border-warn/40 bg-surface px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-soft shrink-0"
              >
                <Lock className="w-3 h-3 text-warn" />
                Unlock
              </button>
            </div>
          )}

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
              disabled={saving || !editMode}
              className="bg-accent text-accent-ink rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
    </AppDialog>
  );
}
