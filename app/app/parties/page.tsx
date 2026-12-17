"use client";

import { useEffect, useState } from "react";

export default function PartiesPage() {
  const [parties, setParties] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    const res = await fetch("/api/parties");
    const data: unknown = res.ok ? await res.json() : [];
    setParties(Array.isArray(data) ? data.filter((n): n is string => typeof n === "string") : []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/parties")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (active) {
          setParties(Array.isArray(data) ? data.filter((n): n is string => typeof n === "string") : []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    const res = await fetch("/api/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage({ type: "success", text: `Party "${data.name}" added.` });
      setName("");
      load();
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Parties</h1>

      <form onSubmit={handleSubmit} className="space-y-4 mb-8">
        <div>
          <label className="block text-sm font-medium mb-1">Party Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="e.g. HENIT FASHIONS LLP"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-accent text-accent-ink rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading ? "Saving..." : "Add Party"}
        </button>
        {message && (
          <p className={`text-sm ${message.type === "success" ? "text-ok" : "text-danger"}`}>{message.text}</p>
        )}
      </form>

      <h2 className="text-lg font-semibold mb-2">
        Saved Parties <span className="text-sm font-normal text-subtle">({parties.length})</span>
      </h2>
      <table className="w-full text-sm border-collapse">
        <tbody>
          {parties.map((party) => (
            <tr key={party} className="border-b border-line">
              <td className="py-1.5">{party}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {parties.length === 0 && <p className="text-muted text-sm py-4">No parties yet.</p>}
    </main>
  );
}
