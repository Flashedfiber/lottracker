"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inbound", label: "Inbound" },
  { href: "/outbound", label: "Outbound" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="border-b sticky top-0 bg-black/95 backdrop-blur z-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 flex items-center h-14 gap-1 overflow-x-auto">
        <span className="font-semibold mr-4 whitespace-nowrap">Lot Tracker</span>
        {links.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                active ? "bg-white text-black font-medium" : "text-gray-300 hover:bg-gray-800"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
