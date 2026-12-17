"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeSwitcher from "./ThemeSwitcher";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/analytics", label: "Analytics" },
  { href: "/inbound", label: "Inbound" },
  { href: "/outbound", label: "Outbound" },
  { href: "/items", label: "Items" },
  { href: "/parties", label: "Parties" },
  { href: "/logs", label: "Logs" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="border-b sticky top-0 bg-nav backdrop-blur z-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 flex items-center h-14 gap-1 overflow-x-auto">
        <span className="font-semibold mr-4 whitespace-nowrap">Lot Tracker</span>
        {links.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                active ? "bg-pill text-pill-ink font-medium" : "text-nav-ink hover:bg-soft"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
        <ThemeSwitcher />
      </div>
    </nav>
  );
}
