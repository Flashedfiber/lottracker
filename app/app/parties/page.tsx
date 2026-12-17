"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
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

  const inboundParties = allParties.filter((p) => p.party_type === "inbound");
  const outboundParties = allParties.filter((p) => p.party_type === "outbound");
  const visibleParties = activeType === "inbound" ? inboundParties : outboundParties;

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
    <main className="max-w-lg mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-2">Parties</h1>
      <p className="text-xs text-muted mb-5">
        Manage Inbound Parties (suppliers you receive parcels from) and Outbound Parties (buyers you sell to) separately.
      </p>

      {/* Type tabs */}
      <div className="grid grid-cols-2 gap-2 mb-6">
        <button
          type="button"
          onClick={() => {
            setActiveType("inbound");
            setMessage(null);
          }}
          className={`border rounded-xl p-3 text-left transition-colors ${
            activeType === "inbound"
              ? "bg-pill text-pill-ink font-medium"
              : "hover:bg-soft text-ink"
          }`}
        >
          <p className="text-sm font-medium">Inbound Parties</p>
          <p className={`text-xs ${activeType === "inbound" ? "opacity-80" : "text-muted"}`}>
            Suppliers · {inboundParties.length} saved
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveType("outbound");
            setMessage(null);
          }}
          className={`border rounded-xl p-3 text-left transition-colors ${
            activeType === "outbound"
              ? "bg-pill text-pill-ink font-medium"
              : "hover:bg-soft text-ink"
          }`}
        >
          <p className="text-sm font-medium">Outbound Parties</p>
          <p className={`text-xs ${activeType === "outbound" ? "opacity-80" : "text-muted"}`}>
            Buyers · {outboundParties.length} saved
          </p>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 mb-8 border rounded-xl p-4">
        <div>
          <label className="block text-sm font-medium mb-1">
            {activeType === "inbound" ? "Inbound Party Name (Supplier)" : "Outbound Party Name (Buyer)"}
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder={
              activeType === "inbound" ? "e.g. HENIT FASHIONS LLP" : "e.g. VANDANA SAREES"
            }
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-accent text-accent-ink rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading
            ? "Saving..."
            : activeType === "inbound"
              ? "Add Inbound Party"
              : "Add Outbound Party"}
        </button>
        {message && (
          <p className={`text-sm ${message.type === "success" ? "text-ok" : "text-danger"}`}>
            {message.text}
          </p>
        )}
      </form>

      <h2 className="text-lg font-semibold mb-2">
        Saved {activeType === "inbound" ? "Inbound Parties (Suppliers)" : "Outbound Parties (Buyers)"}{" "}
        <span className="text-sm font-normal text-subtle">({visibleParties.length})</span>
      </h2>
      <table className="w-full text-sm border-collapse">
        <tbody>
          {visibleParties.map((party) => (
            <tr key={party.id} className="border-b border-line">
              <td className="py-1.5">{party.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {visibleParties.length === 0 && (
        <p className="text-muted text-sm py-4">
          No {activeType} parties saved yet.
        </p>
      )}
    </main>
  );
}

export default function PartiesPage() {
  return (
    <Suspense fallback={<main className="max-w-lg mx-auto p-6 text-sm text-muted">Loading parties...</main>}>
      <PartiesContent />
    </Suspense>
  );
}
