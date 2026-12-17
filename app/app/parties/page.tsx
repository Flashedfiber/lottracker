"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

type PartyType = "inbound" | "outbound";
type PartyRecord = { id: string; name: string; party_type: PartyType };

function PartiesContent() {
  const searchParams = useSearchParams();
  const initialType: PartyType =
    searchParams.get("type")?.toLowerCase() === "outbound" ? "outbound" : "inbound";

  const [activeType, setActiveType] = useState<PartyType>(initialType);
  const [allParties, setAllParties] = useState<PartyRecord[]>([]);
  const [name, setName] = useState("");
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/parties?all=1");
    const data: unknown = res.ok ? await res.json() : [];
    setAllParties(Array.isArray(data) ? (data as PartyRecord[]) : []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/parties?all=1")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (active && Array.isArray(data)) {
          setAllParties(data as PartyRecord[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const inboundParties = useMemo(
    () => allParties.filter((p) => p.party_type === "inbound"),
    [allParties]
  );
  const outboundParties = useMemo(
    () => allParties.filter((p) => p.party_type === "outbound"),
    [allParties]
  );

  const visibleParties = useMemo(() => {
    const base = activeType === "inbound" ? inboundParties : outboundParties;
    const q = filter.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => p.name.toLowerCase().includes(q));
  }, [activeType, inboundParties, outboundParties, filter]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    const res = await fetch("/api/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type: activeType }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage({
        type: "success",
        text: `${activeType === "inbound" ? "Inbound" : "Outbound"} party "${data.name}" added.`,
      });
      setName("");
      load();
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Parties Directory</h1>
        <p className="text-xs text-muted mt-0.5">
          Separately manage Inbound Parties (suppliers) and Outbound Parties (buyers).
        </p>
      </div>

      {/* Type selector cards */}
      <div className="grid sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveType("inbound");
            setMessage(null);
          }}
          className={`rounded-xl border p-4 text-left transition-all ${
            activeType === "inbound"
              ? "bg-accent-soft border-accent/40 ring-1 ring-accent/30"
              : "bg-surface hover:bg-surface-hover"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Inbound Parties</p>
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink">
              {inboundParties.length}
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Suppliers &amp; mills you receive GR parcels from
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveType("outbound");
            setMessage(null);
          }}
          className={`rounded-xl border p-4 text-left transition-all ${
            activeType === "outbound"
              ? "bg-accent-soft border-accent/40 ring-1 ring-accent/30"
              : "bg-surface hover:bg-surface-hover"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Outbound Parties</p>
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink">
              {outboundParties.length}
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Buyers &amp; wholesale customers you dispatch sales to
          </p>
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <form onSubmit={handleSubmit} className="rounded-xl border bg-surface p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
            Add {activeType === "inbound" ? "Inbound Supplier" : "Outbound Buyer"}
          </h2>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Party Name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder={
                activeType === "inbound" ? "e.g. HENIT FASHIONS LLP" : "e.g. VANDANA SAREES"
              }
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-accent text-accent-ink py-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading
              ? "Saving..."
              : activeType === "inbound"
                ? "Add Inbound Party"
                : "Add Outbound Party"}
          </button>
          {message && (
            <p className={`text-xs ${message.type === "success" ? "text-ok" : "text-danger"}`}>
              {message.text}
            </p>
          )}
        </form>

        <section className="lg:col-span-2 rounded-xl border bg-surface overflow-hidden">
          <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">
              Saved {activeType === "inbound" ? "Inbound Suppliers" : "Outbound Buyers"}{" "}
              <span className="text-xs font-normal text-subtle">({visibleParties.length})</span>
            </h2>
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Search ${activeType} parties...`}
              className="border rounded-lg px-3 py-1.5 text-xs w-48 sm:w-56"
            />
          </div>

          {visibleParties.length === 0 ? (
            <p className="text-muted text-sm py-8 text-center">
              {filter ? `No ${activeType} parties matching "${filter}".` : `No ${activeType} parties saved yet.`}
            </p>
          ) : (
            <div className="divide-y divide-line max-h-[540px] overflow-y-auto">
              {visibleParties.map((party, idx) => (
                <div
                  key={party.id}
                  className="px-4 py-2.5 flex items-center justify-between text-xs hover:bg-surface-hover transition-colors"
                >
                  <span className="font-medium text-ink">{party.name}</span>
                  <span className="text-[11px] font-mono text-subtle">#{idx + 1}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function PartiesPage() {
  return (
    <Suspense
      fallback={
        <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-sm text-muted">
          Loading parties...
        </main>
      }
    >
      <PartiesContent />
    </Suspense>
  );
}
