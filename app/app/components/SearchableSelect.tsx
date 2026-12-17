"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type SelectOption = {
  value: string;
  label: string;
  sublabel?: string;
};

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Type or select...",
  emptyLabel,
  required = false,
  disabled = false,
  noMatchesText = "No matching options.",
  className = "",
}: {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyLabel?: string;
  required?: boolean;
  disabled?: boolean;
  noMatchesText?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel ? o.sublabel.toLowerCase().includes(q) : false)
    );
  }, [options, query]);

  const listItems = useMemo(() => {
    const items: { value: string; label: string; sublabel?: string; isEmpty?: boolean }[] = [];
    if (emptyLabel && !query.trim()) {
      items.push({ value: "", label: emptyLabel, isEmpty: true });
    }
    for (const o of filtered) {
      items.push(o);
    }
    return items;
  }, [emptyLabel, filtered, query]);

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  const clampedHighlight =
    listItems.length === 0 ? -1 : Math.min(Math.max(highlightIdx, 0), listItems.length - 1);

  function pick(nextVal: string) {
    onChange(nextVal);
    setOpen(false);
    setQuery("");
    setHighlightIdx(0);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightIdx(0);
      } else if (listItems.length > 0) {
        setHighlightIdx((i) => (i + 1) % listItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightIdx(Math.max(0, listItems.length - 1));
      } else if (listItems.length > 0) {
        setHighlightIdx((i) => (i - 1 + listItems.length) % listItems.length);
      }
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (clampedHighlight >= 0 && listItems[clampedHighlight]) {
        pick(listItems[clampedHighlight].value);
      }
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setQuery("");
      }
    } else if (e.key === "Tab") {
      setOpen(false);
      setQuery("");
    }
  }

  const displayValue = open ? query : selectedOption?.label ?? value;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={displayValue}
          placeholder={open && selectedOption ? selectedOption.label : placeholder}
          autoComplete="off"
          onFocus={() => {
            if (disabled) return;
            setOpen(true);
            setQuery("");
            setHighlightIdx(0);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setHighlightIdx(0);
          }}
          onKeyDown={handleKeyDown}
          className="w-full border rounded-lg pl-3 pr-14 py-2 text-sm disabled:opacity-50"
        />

        {/* Hidden native input to preserve HTML5 required form validation */}
        {required && (
          <input
            type="text"
            required
            tabIndex={-1}
            aria-hidden="true"
            value={value}
            onChange={() => {}}
            className="pointer-events-none absolute inset-0 opacity-0 w-full h-full"
          />
        )}

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear selection"
              onClick={() => {
                onChange("");
                setQuery("");
                setOpen(false);
                inputRef.current?.focus();
              }}
              className="text-xs text-muted hover:text-ink px-1 py-0.5 rounded"
            >
              ✕
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label="Toggle options"
            onClick={() => {
              if (disabled) return;
              if (open) {
                setOpen(false);
                setQuery("");
              } else {
                setOpen(true);
                setQuery("");
                setHighlightIdx(0);
                inputRef.current?.focus();
              }
            }}
            className="text-muted hover:text-ink px-1 py-0.5"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <ul className="absolute z-30 mt-1 w-full bg-menu border rounded-xl max-h-60 overflow-y-auto shadow-xl divide-y divide-line">
          {listItems.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-muted">{noMatchesText}</li>
          ) : (
            listItems.map((item, idx) => {
              const isHighlighted = idx === clampedHighlight;
              const isSelected = !item.isEmpty && item.value === value;
              return (
                <li
                  key={item.isEmpty ? "__empty__" : item.value}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(item.value);
                  }}
                  className={`px-3 py-2 cursor-pointer text-xs flex items-center justify-between gap-2 transition-colors ${
                    isHighlighted
                      ? "bg-soft text-ink"
                      : isSelected
                        ? "bg-accent-soft text-accent"
                        : "hover:bg-soft"
                  }`}
                >
                  <span className={`truncate ${item.isEmpty ? "text-muted italic" : "font-medium"}`}>
                    {item.label}
                  </span>
                  {item.sublabel && (
                    <span className="shrink-0 text-[11px] text-subtle tabular-nums">
                      {item.sublabel}
                    </span>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
