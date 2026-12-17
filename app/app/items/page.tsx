"use client";

import { useEffect, useState } from "react";

type Item = { name: string; default_unit: string | null };

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [defaultUnit, setDefaultUnit] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    const res = await fetch("/api/items");
    setItems(res.ok ? await res.json() : []);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/items")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Item[]) => {
        if (active) setItems(data);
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
    const res = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, defaultUnit }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage({ type: "success", text: `Item "${data.name}" added.` });
      setName("");
      setDefaultUnit("");
      load();
    } else {
      setMessage({ type: "error", text: data.error });
    }
    setLoading(false);
  }

  return (
    <main className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Items</h1>

      <form onSubmit={handleSubmit} className="space-y-4 mb-8">
        <div>
          <label className="block text-sm font-medium mb-1">Item Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
            placeholder="e.g. NATURAL CREAP"
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">
            Default Unit <span className="text-muted font-normal">(optional)</span>
          </label>
          <select
            value={defaultUnit}
            onChange={(e) => setDefaultUnit(e.target.value)}
            className="w-full border rounded-lg px-3 py-2"
          >
            <option value="">None</option>
            <option value="meters">Meters</option>
            <option value="pieces">Pieces</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-accent text-accent-ink rounded-lg py-2 font-medium disabled:opacity-50"
        >
          {loading ? "Saving..." : "Add Item"}
        </button>
        {message && (
          <p className={`text-sm ${message.type === "success" ? "text-ok" : "text-danger"}`}>{message.text}</p>
        )}
      </form>

      <h2 className="text-lg font-semibold mb-2">
        Saved Items <span className="text-sm font-normal text-subtle">({items.length})</span>
      </h2>
      <table className="w-full text-sm border-collapse">
        <tbody>
          {items.map((item) => (
            <tr key={item.name} className="border-b border-line">
              <td className="py-1.5 pr-3">{item.name}</td>
              <td className="py-1.5 text-right text-subtle capitalize">{item.default_unit || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {items.length === 0 && <p className="text-muted text-sm py-4">No items yet.</p>}
    </main>
  );
}
