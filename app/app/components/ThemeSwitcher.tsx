"use client";

import { useEffect, useState } from "react";

const THEMES = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "midnight", label: "Midnight" },
  { id: "emerald", label: "Emerald" },
  { id: "sand", label: "Sand" },
];

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("lt-theme");
      if (saved && THEMES.some((t) => t.id === saved)) setTheme(saved);
    } catch {}
  }, []);

  function change(id: string) {
    setTheme(id);
    document.documentElement.setAttribute("data-theme", id);
    try {
      localStorage.setItem("lt-theme", id);
    } catch {}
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
