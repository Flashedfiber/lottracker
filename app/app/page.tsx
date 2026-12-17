import Link from "next/link";

const cards = [
  { href: "/dashboard", title: "Dashboard", desc: "View current stock across all GR numbers" },
  { href: "/analytics", title: "Analytics", desc: "Stock charts, aging, sell-through, and trends" },
  { href: "/inbound", title: "Inbound", desc: "Log a newly received parcel" },
  { href: "/outbound", title: "Outbound", desc: "Log a sale against an existing GR number" },
  { href: "/parties", title: "Parties", desc: "Manage inbound suppliers and outbound buyers" },
  { href: "/logs", title: "Daily Logs", desc: "Review daily activity and export text logs" },
];

export default function Home() {
  return (
    <main className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-6">Lot Tracker</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="border rounded-xl p-5 hover:bg-soft transition-colors"
          >
            <h2 className="font-medium mb-1">{c.title}</h2>
            <p className="text-sm text-muted">{c.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
