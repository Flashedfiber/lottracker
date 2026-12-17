"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SearchableSelect, { SelectOption } from "../components/SearchableSelect";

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
      .then((data: unknown) =>
        setParties(Array.isArray(data) ? data.filter((name): name is string => typeof name === "string") : [])
      )
      .catch(() => setParties([]));
  }, []);

  useEffect(() => {
    fetch("/api/items")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]));
  }, []);

  const partyOptions: SelectOption[] = useMemo(
    () => parties.map((p) => ({ value: p, label: p })),
    [parties]
  );

  const itemOptions: SelectOption[] = useMemo(
    () =>
      items.map((item) => ({
        value: item.name,
        label: item.name,
        sublabel: item.default_unit ? item.default_unit : undefined,
      })),
    [items]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const res = await fetch("/api/inbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grNumber,
        itemDescription,
        quantityIn,
        primaryUnit,
        receivedDate,
        unitQuantity,
        partyName,
        billNumber,
      }),
    });
    const data = await res.json();

    if (res.ok) {
      setMessage({ type: "success", text: `Parcel ${grNumber.trim()} logged (${quantityIn} ${primaryUnit}).` });
      setGrNumber("");
      setItemDescription("");
      setQuantityIn("");
      setPrimaryUnit("");
      setReceivedDate("");
      setUnitQuantity("");
      setPartyName("");
      setBillNumber("");
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Log Inbound Parcel</h1>
          <p className="text-xs text-muted mt-0.5">
            Register newly received stock under a unique GR Number.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-lg border bg-surface px-3 py-1.5 text-xs font-medium hover:bg-soft transition-colors"
        >
          View Dashboard →
        </Link>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-sm flex items-center justify-between ${
            message.type === "success"
              ? "bg-ok-soft border-ok/30 text-ok"
              : "bg-danger-soft border-danger/30 text-danger"
          }`}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} className="text-xs">
            ✕
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        {/* Main Form Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-xl border bg-surface p-5 space-y-5"
        >
          {/* Section 1 */}
          <div className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
              Parcel Identification
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  GR Number <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={grNumber}
                  onChange={(e) => setGrNumber(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                  placeholder="e.g. GR-10234"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Received Date <span className="text-subtle font-normal">(defaults to today)</span>
                </label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Inbound Party <span className="text-subtle font-normal">(supplier, optional)</span>
                </label>
                <SearchableSelect
                  options={partyOptions}
                  value={partyName}
                  onChange={setPartyName}
                  placeholder="Type or select inbound supplier..."
                  emptyLabel="No supplier party"
                  noMatchesText="No matching inbound supplier."
                />
                <p className="mt-1 text-[11px] text-subtle">
                  Missing supplier?{" "}
                  <Link href="/parties?type=inbound" className="text-accent hover:underline">
                    Add inbound party
                  </Link>
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Bill Number <span className="text-subtle font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                  placeholder="e.g. INV-4521"
                />
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="space-y-4 pt-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
              Quality &amp; Stock Quantity
            </h2>

            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">
                Item / Quality <span className="text-danger">*</span>
              </label>
              <SearchableSelect
                required
                options={itemOptions}
                value={itemDescription}
                onChange={(name) => {
                  setItemDescription(name);
                  const unit = items.find((i) => i.name === name)?.default_unit;
                  if (unit) setPrimaryUnit(unit);
                }}
                placeholder="Type or select preset item..."
                noMatchesText="No matching item. Add it on the Items page first."
              />
              <p className="mt-1 text-[11px] text-subtle">
                Not listed?{" "}
                <Link href="/items" className="text-accent hover:underline">
                  Add a new item
                </Link>
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Quantity <span className="text-danger">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={quantityIn}
                  onChange={(e) => setQuantityIn(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm tabular-nums"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Primary Unit <span className="text-danger">*</span>
                </label>
                <SearchableSelect
                  required
                  options={[
                    { value: "meters", label: "Meters" },
                    { value: "pieces", label: "Pieces" },
                  ]}
                  value={primaryUnit}
                  onChange={setPrimaryUnit}
                  placeholder="Type or select unit..."
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1.5">
                  Taka / Bales <span className="text-subtle font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={unitQuantity}
                  onChange={(e) => setUnitQuantity(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm tabular-nums"
                  placeholder="e.g. 40"
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-line">
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-accent text-accent-ink px-5 py-2.5 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {loading ? "Saving Parcel..." : "Log Inbound Parcel"}
            </button>
          </div>
        </form>

        {/* Live Preview Sidebar */}
        <aside className="rounded-xl border bg-surface p-5 space-y-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
              Entry Preview
            </h2>
            <p className="text-xs text-muted mt-0.5">Verify details before logging</p>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">GR Number</dt>
              <dd className="font-mono font-semibold text-right">{grNumber.trim() || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Item</dt>
              <dd className="font-medium text-right">{itemDescription || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Supplier</dt>
              <dd className="text-right">{partyName || "None"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Bill No</dt>
              <dd className="font-mono text-right">{billNumber.trim() || "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Quantity</dt>
              <dd className="font-semibold tabular-nums text-right">
                {quantityIn ? `${quantityIn} ${primaryUnit || ""}`.trim() : "—"}
              </dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5 border-b border-line">
              <dt className="text-muted">Taka / Bales</dt>
              <dd className="tabular-nums text-right">{unitQuantity ? `${unitQuantity} T/B` : "—"}</dd>
            </div>
            <div className="flex justify-between gap-2 py-1.5">
              <dt className="text-muted">Received Date</dt>
              <dd className="text-right">{receivedDate || "Today"}</dd>
            </div>
          </dl>

          <p className="text-[11px] text-subtle leading-relaxed">
            This inbound entry will automatically be recorded in today&apos;s Daily Change Log.
          </p>
        </aside>
      </div>
    </main>
  );
}
