"use client";

import { useSyncExternalStore } from "react";

const THEMES = [
  { id: "dark", label: "Dark", dot: "#3b82f6" },
  { id: "light", label: "Light", dot: "#2563eb" },
  { id: "midnight", label: "Midnight", dot: "#38bdf8" },
  { id: "emerald", label: "Emerald", dot: "#10b981" },
  { id: "sand", label: "Sand", dot: "#9a3412" },
];

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function getSnapshot(): string {
  try {
    const saved = localStorage.getItem("lt-theme");
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch {}
  return "dark";
}

function getServerSnapshot(): string {
  return "dark";
}

export default function ThemeSwitcher({ fullWidth = false }: { fullWidth?: boolean }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  function change(id: string) {
    document.documentElement.setAttribute("data-theme", id);
    try {
      localStorage.setItem("lt-theme", id);
    } catch {}
    listeners.forEach((cb) => cb());
  }

  return (
    <div className={`inline-flex items-center gap-2 ${fullWidth ? "w-full" : ""}`}>
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{ backgroundColor: current.dot }}
        aria-hidden="true"
      />
      <select
        aria-label="Color theme"
        value={theme}
        onChange={(e) => change(e.target.value)}
        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium text-ink bg-input ${
          fullWidth ? "flex-1" : ""
        }`}
      >
        {THEMES.map((t) => (
          <option key={t.id} value={t.id}>
            Theme: {t.label}
          </option>
        ))}
      </select>
    </div>
  );
}
