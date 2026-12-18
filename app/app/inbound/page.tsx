"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SearchableSelect, { SelectOption } from "../components/SearchableSelect";
import { formatInr } from "@/lib/stock";
import { useShowRates } from "@/lib/rates-pref";

const LAST_INBOUND_KEY = "lt-last-inbound";

type LastInboundPref = {
  partyName?: string;
  itemDescription?: string;
  primaryUnit?: string;
  receivedDate?: string;
};

type DuplicateCheck = {
  grExists: { gr_number: string; item_description: string; received_date: string } | null;
  billMatches: {
    gr_number: string;
    item_description: string;
    quantity_in: string;
    primary_unit: string | null;
    received_date: string;
  }[];
};

export default function InboundPage() {
  const [grNumber, setGrNumber] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [quantityIn, setQuantityIn] = useState("");
  const [primaryUnit, setPrimaryUnit] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [unitQuantity, setUnitQuantity] = useState("");
  const [partyName, setPartyName] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [purchaseRate, setPurchaseRate] = useState("");
  const [keepBatchFields, setKeepBatchFields] = useState(true);
  const [lastUsed, setLastUsed] = useState<LastInboundPref | null>(null);

  const [parties, setParties] = useState<string[]>([]);
  const [items, setItems] = useState<{ name: string; default_unit: string | null }[]>([]);
  const [dupCheck, setDupCheck] = useState<DuplicateCheck>({ grExists: null, billMatches: [] });
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const [showRates, setShowRates] = useShowRates();

  useEffect(() => {
    fetch("/api/parties?type=inbound")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) =>
        setParties(Array.isArray(data) ? data.filter((name): name is string => typeof name === "string") : [])
      )
      .catch(() => setParties([]));

    fetch("/api/items")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]));

    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem(LAST_INBOUND_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as LastInboundPref;
          setLastUsed(parsed);
        }
      } catch {}
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Debounced live check for duplicate GR number or existing Bill Number + Supplier.
  useEffect(() => {
    const gr = grNumber.trim();
    const bill = billNumber.trim();
    const party = partyName.trim();

    if (!gr && !bill) {
      const t = setTimeout(() => setDupCheck({ grExists: null, billMatches: [] }), 0);
      return () => clearTimeout(t);
    }

    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (gr) params.set("gr", gr);
      if (bill) params.set("bill", bill);
      if (party) params.set("party", party);
      fetch(`/api/inbound/check?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json: DuplicateCheck | null) => {
          if (active && json) setDupCheck(json);
        })
        .catch(() => {});
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [grNumber, billNumber, partyName]);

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

  const previewValue = useMemo(() => {
    const q = Number(quantityIn);
    const r = Number(purchaseRate);
    if (!Number.isFinite(q) || !Number.isFinite(r) || q <= 0 || purchaseRate.trim() === "") {
      return null;
    }
    return Math.round(q * r * 100) / 100;
  }, [quantityIn, purchaseRate]);

  function applyLastUsed() {
    if (!lastUsed) return;
    if (lastUsed.partyName) setPartyName(lastUsed.partyName);
    if (lastUsed.itemDescription) setItemDescription(lastUsed.itemDescription);
    if (lastUsed.primaryUnit) setPrimaryUnit(lastUsed.primaryUnit);
    if (lastUsed.receivedDate) setReceivedDate(lastUsed.receivedDate);
  }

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
        purchaseRate: purchaseRate.trim() !== "" ? purchaseRate.trim() : null,
      }),
    });
    const data = await res.json();

    if (res.ok) {
      setMessage({ type: "success", text: `Parcel ${grNumber.trim()} logged (${quantityIn} ${primaryUnit}).` });

      const nextLast: LastInboundPref = {
        partyName,
        itemDescription,
        primaryUnit,
        receivedDate,
      };
      setLastUsed(nextLast);
      try {
        localStorage.setItem(LAST_INBOUND_KEY, JSON.stringify(nextLast));
      } catch {}

      setGrNumber("");
      setQuantityIn("");
      setUnitQuantity("");
      setPurchaseRate("");
      setDupCheck({ grExists: null, billMatches: [] });
      if (!keepBatchFields) {
        setItemDescription("");
        setPrimaryUnit("");
        setReceivedDate("");
        setPartyName("");
        setBillNumber("");
      }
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
            Register newly received stock under a unique GR Number with live duplicate detection.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {lastUsed && (lastUsed.partyName || lastUsed.itemDescription) && (
            <button
              type="button"
              onClick={applyLastUsed}
              className="rounded-lg border bg-surface px-3 py-1.5 font-medium text-accent hover:bg-soft transition-colors"
              title="Fill supplier, item, unit, and date from your last logged parcel"
            >
              Auto-fill Last ({lastUsed.partyName || lastUsed.itemDescription})
            </button>
          )}
          <Link
            href="/dashboard"
            className="rounded-lg border bg-surface px-3 py-1.5 font-medium hover:bg-soft transition-colors"
          >
            View Dashboard →
          </Link>
        </div>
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
                  className={`w-full border rounded-lg px-3 py-2 text-sm font-mono ${
                    dupCheck.grExists ? "border-danger" : ""
                  }`}
                  placeholder="e.g. GR-10234"
                />
                {dupCheck.grExists && (
                  <p className="mt-1.5 rounded-lg bg-danger-soft border border-danger/30 px-2.5 py-1.5 text-[11px] text-danger">
                    Duplicate GR! <strong className="font-mono">{dupCheck.grExists.gr_number}</strong> already
                    exists ({dupCheck.grExists.item_description}, received{" "}
                    {new Date(dupCheck.grExists.received_date).toLocaleDateString()}).
                  </p>
                )}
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

            {dupCheck.billMatches.length > 0 && (
              <div className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-xs text-warn">
                <p className="font-semibold">
                  Note: Bill <span className="font-mono">{billNumber.trim()}</span>
                  {partyName ? ` (${partyName})` : ""} already has {dupCheck.billMatches.length} parcel
                  {dupCheck.billMatches.length > 1 ? "s" : ""} logged:
                </p>
                <ul className="mt-1 space-y-0.5 text-[11px] opacity-90">
                  {dupCheck.billMatches.map((m) => (
                    <li key={m.gr_number}>
                      • <span className="font-mono font-medium">{m.gr_number}</span> — {m.item_description} (
                      {m.quantity_in} {m.primary_unit}, {new Date(m.received_date).toLocaleDateString()})
                    </li>
                  ))}
                </ul>
              </div>
            )}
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

            {/* Optional Private Purchase Rate */}
            <div className="rounded-lg border bg-soft/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-muted">
                  Purchase Rate (₹ / {primaryUnit || "unit"}){" "}
                  <span className="text-subtle font-normal">(optional, private)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowRates(!showRates)}
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  {showRates ? "Hide ₹ fields" : "Show ₹ field"}
                </button>
              </div>
              {showRates && (
                <div className="mt-2 flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={purchaseRate}
                    onChange={(e) => setPurchaseRate(e.target.value)}
                    placeholder="e.g. 145.00"
                    className="w-44 border rounded-lg px-3 py-1.5 text-sm tabular-nums"
                  />
                  {previewValue !== null && (
                    <span className="text-xs text-muted tabular-nums">
                      Total value: <strong className="text-ink">{formatInr(previewValue)}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line">
            <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={keepBatchFields}
                onChange={(e) => setKeepBatchFields(e.target.checked)}
              />
              <span>Keep Supplier, Bill, Item &amp; Date after saving (rapid batch entry)</span>
            </label>

            <button
              type="submit"
              disabled={loading || Boolean(dupCheck.grExists)}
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
            {showRates && (
              <div className="flex justify-between gap-2 py-1.5 border-b border-line">
                <dt className="text-muted">Purchase Rate</dt>
                <dd className="tabular-nums text-right">
                  {purchaseRate.trim() !== ""
                    ? `₹${purchaseRate}${previewValue !== null ? ` (${formatInr(previewValue)})` : ""}`
                    : "—"}
                </dd>
              </div>
            )}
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
