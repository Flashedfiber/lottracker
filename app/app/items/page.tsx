"use client";

import { useEffect, useMemo, useState } from "react";

type Item = { name: string; default_unit: string | null };

export default function ItemsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [defaultUnit, setDefaultUnit] = useState("");
  const [filter, setFilter] = useState("");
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

  const filteredItems = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.name.toLowerCase().includes(q) || (i.default_unit || "").toLowerCase().includes(q)
    );
  }, [items, filter]);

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
    <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Items Directory</h1>
        <p className="text-xs text-muted mt-0.5">
          Standardized fabric qualities and default measurement units for inbound parcels.
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <form onSubmit={handleSubmit} className="rounded-xl border bg-surface p-5 space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle border-b border-line pb-2">
            Add New Item
          </h2>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Item / Quality Name <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              placeholder="e.g. NATURAL CREAP"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Default Unit <span className="text-subtle font-normal">(optional)</span>
            </label>
            <select
              value={defaultUnit}
              onChange={(e) => setDefaultUnit(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            >
              <option value="">None</option>
              <option value="meters">Meters</option>
              <option value="pieces">Pieces</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-accent text-accent-ink py-2 text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {loading ? "Saving..." : "Add Item"}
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
              Saved Items{" "}
              <span className="text-xs font-normal text-subtle">({filteredItems.length})</span>
            </h2>
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter items..."
              className="border rounded-lg px-3 py-1.5 text-xs w-48 sm:w-56"
            />
          </div>

          {filteredItems.length === 0 ? (
            <p className="text-muted text-sm py-8 text-center">
              {items.length === 0 ? "No items yet." : `No items matching "${filter}".`}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-soft/45 text-left text-[11px] uppercase tracking-wider text-subtle">
                    <th className="py-2.5 pl-4 pr-3 font-medium">Item Name</th>
                    <th className="py-2.5 pr-4 text-right font-medium">Default Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredItems.map((item) => (
                    <tr key={item.name} className="hover:bg-surface-hover transition-colors">
                      <td className="py-2.5 pl-4 pr-3 font-medium">{item.name}</td>
                      <td className="py-2.5 pr-4 text-right">
                        {item.default_unit ? (
                          <span className="inline-block rounded-full bg-soft px-2.5 py-0.5 text-[11px] capitalize text-muted font-medium">
                            {item.default_unit}
                          </span>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
