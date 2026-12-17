"use client";

import { useSyncExternalStore } from "react";

const THEMES = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "midnight", label: "Midnight" },
  { id: "emerald", label: "Emerald" },
  { id: "sand", label: "Sand" },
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

export default function ThemeSwitcher() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function change(id: string) {
    document.documentElement.setAttribute("data-theme", id);
    try {
      localStorage.setItem("lt-theme", id);
    } catch {}
    listeners.forEach((cb) => cb());
  }

  return (
    <select
      aria-label="Theme"
      value={theme}
      onChange={(e) => change(e.target.value)}
      className="ml-auto shrink-0 rounded-lg border bg-transparent px-2 py-1 text-xs text-nav-ink"
    >
      {THEMES.map((t) => (
        <option key={t.id} value={t.id}>{t.label}</option>
      ))}
    </select>
  );
}
