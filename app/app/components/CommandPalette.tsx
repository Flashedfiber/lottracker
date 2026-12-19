"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useEditMode } from "./EditModeProvider";

type SearchParcel = {
  id: string;
  gr_number: string;
  item_description: string;
  party_name: string | null;
  bill_number: string | null;
  quantity_remaining: string;
  primary_unit: string | null;
  is_active: boolean;
  paid_at: string | null;
};

type SearchSale = {
  id: string;
  sale_code: string;
  outbound_party_name: string | null;
  buyer_ref: string | null;
  sold_date: string;
  voided_at: string | null;
};

type SearchPayload = {
  parcels: SearchParcel[];
  sales: SearchSale[];
  suppliers: string[];
  buyers: string[];
  items: string[];
};

type PaletteEntry = {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  href?: string;
  keywords?: string;
  onSelect?: () => void;
};

const QUICK_NAV: PaletteEntry[] = [
  { id: "nav-dash", group: "Quick Jump", title: "Stock Dashboard", subtitle: "Shortcut: G then D", href: "/dashboard" },
  { id: "nav-in", group: "Quick Jump", title: "Log Inbound Parcel", subtitle: "Shortcut: G then I", href: "/inbound" },
  { id: "nav-out", group: "Quick Jump", title: "Record Outbound Sale", subtitle: "Shortcut: G then O", href: "/outbound" },
  { id: "nav-ana", group: "Quick Jump", title: "Inventory Analytics", subtitle: "Shortcut: G then A", href: "/analytics" },
  { id: "nav-set", group: "Quick Jump", title: "Settled / Paid Archive", subtitle: "Shortcut: G then S", href: "/settled" },
  { id: "nav-logs", group: "Quick Jump", title: "Daily Logs & Telegram Summary", subtitle: "Shortcut: G then L", href: "/logs" },
  { id: "nav-items", group: "Quick Jump", title: "Items Directory", href: "/items" },
  { id: "nav-parties", group: "Quick Jump", title: "Parties Directory", href: "/parties" },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export default function CommandPalette() {
  const router = useRouter();
  const { editMode, remainingMinutes, openUnlockModal, lockEditMode } = useEditMode();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [data, setData] = useState<SearchPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastGTimeRef = useRef<number>(0);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K, "/" to search, and "G + key" quick navigation.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery("");
            setHighlight(0);
          }
          return next;
        });
        return;
      }

      if (open) {
        if (e.key === "Escape") {
          e.preventDefault();
          setOpen(false);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;

      const key = e.key.toLowerCase();
      if (key === "/") {
        e.preventDefault();
        setQuery("");
        setHighlight(0);
        setOpen(true);
        return;
      }

      const now = Date.now();
      if (key === "g") {
        lastGTimeRef.current = now;
        return;
      }

      if (now - lastGTimeRef.current < 900) {
        lastGTimeRef.current = 0;
        const map: Record<string, string> = {
          d: "/dashboard",
          i: "/inbound",
          o: "/outbound",
          a: "/analytics",
          s: "/settled",
          l: "/logs",
          p: "/parties",
          t: "/items",
        };
        if (map[key]) {
          e.preventDefault();
          router.push(map[key]);
        }
      }
    }

    function onOpenEvent() {
      setQuery("");
      setHighlight(0);
      setOpen(true);
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("lt-open-command", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("lt-open-command", onOpenEvent);
    };
  }, [open, router]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 10);
    return () => clearTimeout(t);
  }, [open]);

  // Debounced live search when palette is open.
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json: SearchPayload | null) => {
          if (active && json) {
            setData(json);
            setHighlight(0);
          }
          if (active) setLoading(false);
        })
        .catch(() => {
          if (active) setLoading(false);
        });
    }, query.trim() ? 120 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    // Edit Mode quick action
    const editAction: PaletteEntry = editMode
      ? {
          id: "act-edit-mode",
          group: "Quick Actions",
          title: "Exit / Lock Edit Mode",
          subtitle: "Hide edit, remnant close, void & unmark buttons",
          badge: `${remainingMinutes}m left`,
          keywords: "edit mode lock exit close remnant void",
          onSelect: () => {
            lockEditMode();
          },
        }
      : {
          id: "act-edit-mode",
          group: "Quick Actions",
          title: "Unlock Edit Mode",
          subtitle: "Enter edit password once to edit entries & close remnants",
          badge: "Locked",
          keywords: "edit mode unlock password close remnant void",
          onSelect: () => {
            openUnlockModal();
          },
        };
    if (
      !q ||
      editAction.title.toLowerCase().includes(q) ||
      (editAction.keywords && editAction.keywords.includes(q))
    ) {
      list.push(editAction);
    }

    // Matching quick navigation pages
    const matchingPages = q
      ? QUICK_NAV.filter((n) => n.title.toLowerCase().includes(q))
      : QUICK_NAV;
    list.push(...matchingPages);

    if (data) {
      for (const p of data.parcels) {
        const settled = !p.is_active && Boolean(p.paid_at);
        const href = settled
          ? `/settled?q=${encodeURIComponent(p.gr_number)}`
          : `/dashboard?gr=${encodeURIComponent(p.gr_number)}`;
        list.push({
          id: `parcel-${p.id}`,
          group: "GR Parcels",
          title: `GR ${p.gr_number} — ${p.item_description}`,
          subtitle: [p.party_name, p.bill_number ? `Bill ${p.bill_number}` : null]
            .filter(Boolean)
            .join(" · "),
          badge: settled
            ? "Settled"
            : p.is_active
              ? `${p.quantity_remaining} ${p.primary_unit || ""}`.trim()
              : "Sold Out",
          href,
        });
      }

      for (const s of data.sales) {
        const buyer = [s.outbound_party_name, s.buyer_ref].filter(Boolean).join(" · ");
        list.push({
          id: `sale-${s.id}`,
          group: "Sales",
          title: `${s.sale_code}${buyer ? ` — ${buyer}` : ""}`,
          subtitle: new Date(s.sold_date).toLocaleDateString(),
          badge: s.voided_at ? "Voided" : "Sale",
          href: `/dashboard?q=${encodeURIComponent(s.sale_code)}#sales`,
        });
      }

      for (const sup of data.suppliers) {
        list.push({
          id: `sup-${sup}`,
          group: "Suppliers (Inbound)",
          title: sup,
          subtitle: "Filter Dashboard by supplier",
          href: `/dashboard?q=${encodeURIComponent(sup)}`,
        });
      }

      for (const buyer of data.buyers) {
        list.push({
          id: `buy-${buyer}`,
          group: "Buyers (Outbound)",
          title: buyer,
          subtitle: "View buyer sales on Dashboard",
          href: `/dashboard?q=${encodeURIComponent(buyer)}#sales`,
        });
      }

      for (const item of data.items) {
        list.push({
          id: `item-${item}`,
          group: "Items",
          title: item,
          subtitle: "Filter Dashboard by quality",
          href: `/dashboard?q=${encodeURIComponent(item)}`,
        });
      }
    }

    return list;
  }, [query, data, editMode, remainingMinutes, openUnlockModal, lockEditMode]);

  const activeIndex = entries.length === 0 ? -1 : Math.min(highlight, entries.length - 1);

  function go(entry: PaletteEntry) {
    setOpen(false);
    if (entry.onSelect) {
      entry.onSelect();
    } else if (entry.href) {
      router.push(entry.href);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (entries.length > 0) setHighlight((i) => (i + 1) % entries.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (entries.length > 0) setHighlight((i) => (i - 1 + entries.length) % entries.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && entries[activeIndex]) {
        go(entries[activeIndex]);
      }
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-start justify-center p-4 pt-[10vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border bg-surface text-ink shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-line">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="text-subtle shrink-0"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to GR Number, Sale Code, Supplier, Buyer, Item, or page..."
            className="flex-1 bg-transparent border-0 text-sm focus:ring-0 focus:shadow-none px-0 py-0.5"
            style={{ backgroundColor: "transparent", boxShadow: "none" }}
          />
          {loading && <span className="text-[11px] text-subtle">Searching…</span>}
          <kbd className="rounded border px-1.5 py-0.5 text-[10px] font-mono text-subtle">ESC</kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto py-2">
          {entries.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted">
              No matches for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            entries.map((entry, idx) => {
              const showGroupHeader = idx === 0 || entries[idx - 1].group !== entry.group;
              const isSelected = idx === activeIndex;
              return (
                <div key={entry.id}>
                  {showGroupHeader && (
                    <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-subtle">
                      {entry.group}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setHighlight(idx)}
                    onClick={() => go(entry)}
                    className={`w-full px-4 py-2 text-left flex items-center justify-between gap-3 text-xs transition-colors ${
                      isSelected ? "bg-accent-soft text-accent" : "hover:bg-soft text-ink"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{entry.title}</p>
                      {entry.subtitle && (
                        <p className="text-[11px] text-muted truncate">{entry.subtitle}</p>
                      )}
                    </div>
                    {entry.badge && (
                      <span className="shrink-0 rounded-full bg-soft px-2 py-0.5 text-[10px] font-medium text-muted">
                        {entry.badge}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-line bg-soft/40 flex flex-wrap items-center justify-between gap-2 text-[11px] text-subtle">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <kbd className="font-mono border rounded px-1">↑↓</kbd> navigate
            </span>
            <span>
              <kbd className="font-mono border rounded px-1">↵</kbd> open
            </span>
            <span>
              <kbd className="font-mono border rounded px-1">G</kbd> +{" "}
              <kbd className="font-mono border rounded px-1">D/I/O/A/S/L</kbd> jump
            </span>
          </div>
          <span>
            <kbd className="font-mono border rounded px-1">Ctrl+K</kbd>
          </span>
        </div>
      </div>
    </div>
  );
}
